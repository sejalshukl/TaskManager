import { Router } from 'express'
import { VALID_PRIORITIES, VALID_STATUSES } from '../repositories/taskRepository.js'

export function createTasksRouter(taskRepository) {
  const router = Router()

  router.get('/', async (req, res, next) => {
    try {
      const result = await taskRepository.listTasks({
        userId: req.auth.userId,
        role: req.auth.role,
        filters: req.query,
      })
      res.json(result)
    } catch (error) {
      next(error)
    }
  })

  router.post('/', async (req, res, next) => {
    try {
      const { title, description = null, status = 'pending', priority = 'medium', due_date = null } = req.body || {}
      const errors = {}

      if (typeof title !== 'string' || title.trim().length === 0 || title.trim().length > 255) {
        errors.title = ['Title is required and must be 1–255 characters.']
      }
      if (!VALID_STATUSES.includes(status)) {
        errors.status = [`Status must be one of: ${VALID_STATUSES.join(', ')}.`]
      }
      if (!VALID_PRIORITIES.includes(priority)) {
        errors.priority = [`Priority must be one of: ${VALID_PRIORITIES.join(', ')}.`]
      }
      if (due_date && Number.isNaN(Date.parse(due_date))) {
        errors.due_date = ['Due date must be a valid YYYY-MM-DD date.']
      }

      if (Object.keys(errors).length > 0) {
        return res.status(422).json({
          message: 'Validation failed.',
          errors,
        })
      }

      const task = await taskRepository.createTask({
        userId: req.auth.userId,
        title: title.trim(),
        description: typeof description === 'string' ? description.trim() || null : null,
        status,
        priority,
        due_date,
      })

      return res.status(201).json({ data: task })
    } catch (error) {
      return next(error)
    }
  })

  return router
}
