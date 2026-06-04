import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { menusRouter } from './routes/menus.js'
import { stocksRouter } from './routes/stocks.js'
import { ordersRouter } from './routes/orders.js'

dotenv.config()

const app = express()
const port = Number(process.env.PORT) || 3001

app.use(cors())
app.use(express.json())

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.use('/api/menus', menusRouter)
app.use('/api/stocks', stocksRouter)
app.use('/api/orders', ordersRouter)

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' })
})

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`)
})
