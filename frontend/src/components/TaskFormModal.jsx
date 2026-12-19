import { useState } from 'react'
import { extractApiError } from '../api/client'
import { TASK_PRIORITIES, TASK_STATUSES } from '../api/tasks'

function buildInitialForm(initialTask) {
  if (!initialTask) {
    return {
      title: '',
      description: '',
      status: 'pending',
      priority: 'medium',
      due_date: '',
    }
  }

  return {
    title: initialTask.title || '',
    description: initialTask.description || '',
    status: initialTask.status || 'pending',
    priority: initialTask.priority || 'medium',
    due_date: initialTask.due_date || '',
  }
}

export function TaskFormModal({ initialTask, onClose, onSave }) {
  const [form, setForm] = useState(() => buildInitialForm(initialTask))
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!form.title.trim()) {
      setFieldErrors({ title: ['Task title is required.'] })
      return
    }

    setSubmitting(true)
    setErrorMessage('')
    setFieldErrors({})

    try {
      await onSave({
        title: form.title.trim(),
        description: form.description.trim() || null,
        status: form.status,
        priority: form.priority,
        due_date: form.due_date || null,
      })
      onClose()
    } catch (error) {
      const parsed = extractApiError(error)
      setErrorMessage(parsed.message)
      setFieldErrors(parsed.fieldErrors)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="task-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="task-modal-title">{initialTask ? 'Edit Task' : 'New Task'}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          {errorMessage && <div className="alert-error">{errorMessage}</div>}

          <div className="form-group">
            <label htmlFor="task-title">Title *</label>
            <input
              id="task-title"
              type="text"
              value={form.title}
              maxLength={255}
              placeholder="e.g., Implement API pagination"
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            />
            {fieldErrors.title && <span className="field-error">{fieldErrors.title[0]}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="task-description">Description</label>
            <textarea
              id="task-description"
              rows={3}
              value={form.description}
              placeholder="Add helpful context or acceptance criteria..."
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
            />
            {fieldErrors.description && <span className="field-error">{fieldErrors.description[0]}</span>}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="task-status">Status</label>
              <select
                id="task-status"
                value={form.status}
                onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
              >
                {TASK_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {fieldErrors.status && <span className="field-error">{fieldErrors.status[0]}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="task-priority">Priority</label>
              <select
                id="task-priority"
                value={form.priority}
                onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
              >
                {TASK_PRIORITIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {fieldErrors.priority && <span className="field-error">{fieldErrors.priority[0]}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="task-due-date">Due Date</label>
              <input
                id="task-due-date"
                type="date"
                value={form.due_date}
                onChange={(event) => setForm((prev) => ({ ...prev, due_date: event.target.value }))}
              />
              {fieldErrors.due_date && <span className="field-error">{fieldErrors.due_date[0]}</span>}
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : initialTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
