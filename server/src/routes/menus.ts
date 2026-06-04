import { Router } from 'express'
import { pool } from '../db.js'

export const menusRouter = Router()

menusRouter.get('/', async (_req, res) => {
  try {
    const menusResult = await pool.query(
      `SELECT id, name, price, description, image_url AS "imageUrl"
       FROM menus ORDER BY id`,
    )
    const optionsResult = await pool.query(
      `SELECT menu_id AS "menuId", id, label, extra_price AS price
       FROM menu_options ORDER BY menu_id, id`,
    )
    const stocksResult = await pool.query(
      `SELECT menu_id AS "menuId", quantity FROM stocks`,
    )

    const optionsByMenu = new Map<string, { id: string; label: string; price: number }[]>()
    for (const row of optionsResult.rows) {
      const list = optionsByMenu.get(row.menuId) ?? []
      list.push({ id: row.id, label: row.label, price: row.price })
      optionsByMenu.set(row.menuId, list)
    }

    const stockByMenu = new Map<string, number>()
    for (const row of stocksResult.rows) {
      stockByMenu.set(row.menuId, row.quantity)
    }

    const menus = menusResult.rows.map((menu) => ({
      ...menu,
      options: optionsByMenu.get(menu.id) ?? [],
      stock: stockByMenu.get(menu.id) ?? 0,
    }))

    res.json(menus)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: '메뉴 목록을 불러오지 못했습니다.' })
  }
})
