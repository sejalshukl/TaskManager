import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPoolFromEnv } from './pool.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const sqlPath = path.resolve(__dirname, '../../sql/001_init.sql')

async function run() {
  const pool = createPoolFromEnv()
  try {
    const sql = await fs.readFile(sqlPath, 'utf8')
    await pool.query(sql)
    console.log('PostgreSQL migration 001_init.sql applied successfully.')
  } finally {
    await pool.end()
  }
}

run().catch((error) => {
  console.error('Migration failed:', error)
  process.exit(1)
})
