import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import pg from 'pg'
import dotenv from 'dotenv'

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env') })

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const sqlDir = path.join(__dirname, '..', 'sql')

const baseUrl = process.env.DATABASE_URL ?? 'postgresql://postgres:1234@localhost:5432/my_cafe'
const dbName = 'my_cafe'

async function ensureDatabase() {
  const url = new URL(baseUrl.replace('postgresql://', 'http://'))
  const adminUrl = `postgresql://${url.username}:${url.password}@${url.hostname}:${url.port || '5432'}/postgres`

  const adminPool = new pg.Pool({ connectionString: adminUrl })
  try {
    const exists = await adminPool.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
    if (exists.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE ${dbName}`)
      console.log(`Database "${dbName}" created.`)
    } else {
      console.log(`Database "${dbName}" already exists.`)
    }
  } finally {
    await adminPool.end()
  }
}

async function runSqlFile(pool: pg.Pool, filename: string) {
  const filePath = path.join(sqlDir, filename)
  const sql = fs.readFileSync(filePath, 'utf-8')
  await pool.query(sql)
  console.log(`Executed ${filename}`)
}

async function main() {
  await ensureDatabase()

  const pool = new pg.Pool({ connectionString: baseUrl })
  try {
    await runSqlFile(pool, 'schema.sql')
    await runSqlFile(pool, 'seed.sql')
    console.log('Database initialized successfully.')
  } finally {
    await pool.end()
  }
}

main().catch((err) => {
  console.error('Database init failed:', err.message)
  process.exit(1)
})
