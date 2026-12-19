import cors from 'cors'
import express from 'express'
import { createAuthenticateJwt } from './middleware/authenticateJwt.js'
import { TaskRepository } from './repositories/taskRepository.js'
import { createTasksRouter } from './routes/tasks.js'

export function createApp({ pool, jwtSecret = process.env.JWT_SECRET, allowedOrigins = [] }) {
  const app = express()

  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    }),
  )
  app.use(express.json())

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1')
      return res.json({
        status: 'ok',
        service: 'express-tasks-service',
        database: 'postgresql',
      })
    } catch (error) {
      return res.status(503).json({
        status: 'degraded',
        service: 'express-tasks-service',
        database: 'postgresql',
        error: error.message,
      })
    }
  })

  const taskRepository = new TaskRepository(pool)
  const authenticateJwt = createAuthenticateJwt(jwtSecret)

  app.use('/api/tasks', authenticateJwt, createTasksRouter(taskRepository))

  app.use((err, _req, res, _next) => {
    console.error('[express-tasks-service]', err)
    res.status(500).json({ message: 'Internal server error.' })
  })

  return app
}
