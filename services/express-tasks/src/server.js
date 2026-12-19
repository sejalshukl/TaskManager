import 'dotenv/config'
import { createApp } from './app.js'
import { createPoolFromEnv } from './db/pool.js'

const port = Number(process.env.PORT || 4000)
const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)

const pool = createPoolFromEnv(process.env)
const app = createApp({
  pool,
  jwtSecret: process.env.JWT_SECRET,
  allowedOrigins,
})

const server = app.listen(port, () => {
  console.log(`Express PostgreSQL task service listening on port ${port}`)
})

async function shutdown() {
  server.close(async () => {
    await pool.end()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
