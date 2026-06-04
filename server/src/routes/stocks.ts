import { Router } from 'express'
import { pool } from '../db.js'

export const stocksRouter = Router()

stocksRouter.get('/', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.menu_id AS "menuId", m.name, s.quantity
       FROM stocks s
       JOIN menus m ON m.id = s.menu_id
       ORDER BY s.menu_id`,
    )
    res.json(result.rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: '재고 목록을 불러오지 못했습니다.' })
  }
})

stocksRouter.patch('/:menuId', async (req, res) => {
  const { menuId } = req.params
  const delta = Number(req.body?.delta)

  if (!Number.isInteger(delta)) {
    res.status(400).json({ error: 'delta는 정수여야 합니다.' })
    return
  }

  try {
    const result = await pool.query(
      `UPDATE stocks
       SET quantity = GREATEST(quantity + $1, 0)
       WHERE menu_id = $2
       RETURNING menu_id AS "menuId", quantity`,
      [delta, menuId],
    )

    if (result.rowCount === 0) {
      res.status(404).json({ error: '메뉴를 찾을 수 없습니다.' })
      return
    }

    res.json(result.rows[0])
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: '재고를 수정하지 못했습니다.' })
  }
})
