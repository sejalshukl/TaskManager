import { useState } from 'react'
import { TASK_STATUSES } from '../api/tasks'

export function TaskList({
  tasks,
  isLoading,
  busyTaskId,
  aiBusyTaskId,
  showOwner = false,
  onEdit,
  onDelete,
  onStatusChange,
  onSuggestPriority,
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  if (isLoading) {
    return (
      <div className="empty-state" role="status">
        Loading tasks...
      </div>
    )
  }

  if (tasks.length === 0) {
    return (
      <div className="empty-state">
        <h3>No matching tasks found</h3>
        <p>Try clearing filters or add a new task to get started.</p>
      </div>
    )
  }

  return (
    <div className="task-table-wrapper">
      <table className="task-table">
        <thead>
          <tr>
            <th>Task</th>
            {showOwner && <th>Owner</th>}
            <th>Status</th>
            <th>Priority</th>
            <th>Due Date</th>
            <th className="actions-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const isBusy = busyTaskId === task.id
            const isConfirmingDelete = confirmDeleteId === task.id

            return (
              <tr key={task.id} className={task.status === 'completed' ? 'row-completed' : ''}>
                <td>
                  <div className="task-title-cell">
                    <strong>{task.title}</strong>
                    {task.description && <p className="task-desc">{task.description}</p>}
                  </div>
                </td>
                {showOwner && (
                  <td>
                    <span className="owner-label">{task.owner?.name || 'Unassigned'}</span>
                  </td>
                )}
                <td>
                  <select
                    aria-label={`Change status for ${task.title}`}
                    className={`status-select status-${task.status}`}
                    value={task.status}
                    disabled={isBusy}
                    onChange={(event) => onStatusChange(task, event.target.value)}
                  >
                    {TASK_STATUSES.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <span className={`badge priority-${task.priority}`}>{task.priority}</span>
                </td>
                <td>{task.due_date || '—'}</td>
                <td className="actions-col">
                  {isConfirmingDelete ? (
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={isBusy}
                        onClick={async () => {
                          await onDelete(task.id)
                          setConfirmDeleteId(null)
                        }}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="btn btn-ai btn-sm"
                        disabled={isBusy || aiBusyTaskId === task.id}
                        onClick={() => onSuggestPriority(task)}
                      >
                        {aiBusyTaskId === task.id ? 'Thinking...' : 'AI Priority'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={isBusy}
                        onClick={() => onEdit(task)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(task.id)}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
