import { Router } from 'express'
import { pool } from '../db.js'
import { formatOrderDate, nextStatus, type OrderStatus } from '../utils.js'

export const ordersRouter = Router()

type OrderItemInput = {
  menuId: string
  quantity: number
  optionIds?: string[]
}

async function buildMenuText(orderId: number): Promise<string> {
  const detailResult = await pool.query(
    `SELECT oi.id, oi.quantity, m.name AS menu_name,
            COALESCE(
              string_agg(mo.label, ', ' ORDER BY mo.id),
              ''
            ) AS option_labels
     FROM order_items oi
     JOIN menus m ON m.id = oi.menu_id
     LEFT JOIN order_item_options oio ON oio.order_item_id = oi.id
     LEFT JOIN menu_options mo ON mo.menu_id = oi.menu_id AND mo.id = oio.option_id
     WHERE oi.order_id = $1
     GROUP BY oi.id, oi.quantity, m.name
     ORDER BY oi.id`,
    [orderId],
  )

  return detailResult.rows
    .map((row) => {
      const optionText =
        row.option_labels && row.option_labels.length > 0 ? `(${row.option_labels})` : ''
      return `${row.menu_name}${optionText} x ${row.quantity}`
    })
    .join(', ')
}

async function mapOrderRow(order: {
  id: number
  ordered_at: Date
  total_amount: number
  status: OrderStatus
}): Promise<{
  id: number
  createdAt: string
  menuText: string
  amount: number
  status: OrderStatus
}> {
  const menuText = await buildMenuText(order.id)
  return {
    id: order.id,
    createdAt: formatOrderDate(new Date(order.ordered_at)),
    menuText,
    amount: order.total_amount,
    status: order.status,
  }
}

ordersRouter.get('/summary', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE status = '주문 접수')::int AS received,
         COUNT(*) FILTER (WHERE status = '제조 중')::int AS making,
         COUNT(*) FILTER (WHERE status = '제조 완료')::int AS done
       FROM orders`,
    )
    res.json(result.rows[0])
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: '주문 집계를 불러오지 못했습니다.' })
  }
})

ordersRouter.get('/', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, ordered_at, total_amount, status
       FROM orders
       ORDER BY ordered_at DESC`,
    )
    const orders = await Promise.all(result.rows.map((row) => mapOrderRow(row)))
    res.json(orders)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: '주문 목록을 불러오지 못했습니다.' })
  }
})

ordersRouter.post('/', async (req, res) => {
  const items = req.body?.items as OrderItemInput[] | undefined

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: '주문 항목이 필요합니다.' })
    return
  }

  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    let totalAmount = 0
    const lineItems: {
      menuId: string
      quantity: number
      unitPrice: number
      optionIds: string[]
    }[] = []

    for (const item of items) {
      if (!item.menuId || !Number.isInteger(item.quantity) || item.quantity < 1) {
        throw new Error('INVALID_ITEM')
      }

      const menuResult = await client.query(
        'SELECT id, name, price FROM menus WHERE id = $1',
        [item.menuId],
      )
      if (menuResult.rowCount === 0) throw new Error('MENU_NOT_FOUND')

      const menu = menuResult.rows[0]
      const optionIds = Array.isArray(item.optionIds) ? item.optionIds : []
      let extraPrice = 0

      for (const optionId of optionIds) {
        const optResult = await client.query(
          'SELECT extra_price FROM menu_options WHERE menu_id = $1 AND id = $2',
          [item.menuId, optionId],
        )
        if (optResult.rowCount === 0) throw new Error('OPTION_NOT_FOUND')
        extraPrice += optResult.rows[0].extra_price
      }

      const unitPrice = menu.price + extraPrice
      totalAmount += unitPrice * item.quantity
      lineItems.push({
        menuId: item.menuId,
        quantity: item.quantity,
        unitPrice,
        optionIds,
      })
    }

    const stockNeeded = new Map<string, number>()
    for (const line of lineItems) {
      stockNeeded.set(line.menuId, (stockNeeded.get(line.menuId) ?? 0) + line.quantity)
    }

    for (const [menuId, needed] of stockNeeded) {
      const stockResult = await client.query(
        'SELECT quantity FROM stocks WHERE menu_id = $1 FOR UPDATE',
        [menuId],
      )
      if (stockResult.rowCount === 0 || stockResult.rows[0].quantity < needed) {
        throw new Error('INSUFFICIENT_STOCK')
      }
    }

    const orderResult = await client.query(
      `INSERT INTO orders (total_amount, status)
       VALUES ($1, '주문 접수')
       RETURNING id, ordered_at, total_amount, status`,
      [totalAmount],
    )
    const order = orderResult.rows[0]

    for (const line of lineItems) {
      const itemResult = await client.query(
        `INSERT INTO order_items (order_id, menu_id, quantity, unit_price)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [order.id, line.menuId, line.quantity, line.unitPrice],
      )
      const orderItemId = itemResult.rows[0].id

      for (const optionId of line.optionIds) {
        await client.query(
          `INSERT INTO order_item_options (order_item_id, option_id)
           VALUES ($1, $2)`,
          [orderItemId, optionId],
        )
      }
    }

    for (const [menuId, needed] of stockNeeded) {
      await client.query(
        `UPDATE stocks SET quantity = quantity - $1 WHERE menu_id = $2`,
        [needed, menuId],
      )
    }

    await client.query('COMMIT')

    const response = await mapOrderRow(order)
    res.status(201).json(response)
  } catch (err) {
    await client.query('ROLLBACK')
    if (err instanceof Error) {
      if (err.message === 'INVALID_ITEM') {
        res.status(400).json({ error: '주문 항목 형식이 올바르지 않습니다.' })
        return
      }
      if (err.message === 'MENU_NOT_FOUND' || err.message === 'OPTION_NOT_FOUND') {
        res.status(400).json({ error: '메뉴 또는 옵션을 찾을 수 없습니다.' })
        return
      }
      if (err.message === 'INSUFFICIENT_STOCK') {
        res.status(400).json({ error: '재고가 부족합니다.' })
        return
      }
    }
    console.error(err)
    res.status(500).json({ error: '주문을 생성하지 못했습니다.' })
  } finally {
    client.release()
  }
})

ordersRouter.patch('/:id/status', async (req, res) => {
  const orderId = Number(req.params.id)
  if (!Number.isInteger(orderId)) {
    res.status(400).json({ error: '주문 ID가 올바르지 않습니다.' })
    return
  }

  try {
    const currentResult = await pool.query(
      'SELECT id, ordered_at, total_amount, status FROM orders WHERE id = $1',
      [orderId],
    )
    if (currentResult.rowCount === 0) {
      res.status(404).json({ error: '주문을 찾을 수 없습니다.' })
      return
    }

    const current = currentResult.rows[0]
    const next = nextStatus(current.status as OrderStatus)
    if (!next) {
      res.status(400).json({ error: '이미 제조 완료된 주문입니다.' })
      return
    }

    const updateResult = await pool.query(
      `UPDATE orders SET status = $1 WHERE id = $2
       RETURNING id, ordered_at, total_amount, status`,
      [next, orderId],
    )

    const response = await mapOrderRow(updateResult.rows[0])
    res.json(response)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: '주문 상태를 변경하지 못했습니다.' })
  }
})
