import { useState } from 'react'
import { extractApiError } from '../api/client'
import { applyTaskPrioritySuggestion, suggestBatchTaskPriorities } from '../api/tasks'

export function AiPriorityModal({ mode, singleResult, tasksById, onClose, onApplied }) {
  const [applying, setApplying] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const handleApplySingle = async () => {
    if (!singleResult) return
    setApplying(true)
    setErrorMessage('')
    try {
      await applyTaskPrioritySuggestion(
        singleResult.task.id,
        singleResult.suggestion.suggested_priority,
      )
      await onApplied()
      onClose()
    } catch (error) {
      setErrorMessage(extractApiError(error).message)
    } finally {
      setApplying(false)
    }
  }

  const handleApplyBatch = async () => {
    if (!singleResult?.suggestions?.length) return
    setApplying(true)
    setErrorMessage('')
    try {
      const taskIds = singleResult.suggestions.map((item) => item.task_id)
      await suggestBatchTaskPriorities(taskIds, true)
      await onApplied()
      onClose()
    } catch (error) {
      setErrorMessage(extractApiError(error).message)
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ai-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="ai-modal-title">
            {mode === 'batch' ? 'Gemini AI Priority Suggestions' : 'Gemini AI Priority Suggestion'}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        <div className="modal-form">
          {errorMessage && <div className="alert-error">{errorMessage}</div>}

          {mode === 'single' && singleResult && (
            <div className="ai-suggestion-card">
              <div className="ai-row">
                <strong>{singleResult.task.title}</strong>
                <span className="ai-confidence">
                  Confidence: {Math.round((singleResult.suggestion.confidence ?? 0) * 100)}%
                </span>
              </div>
              <div className="ai-priority-diff">
                <span className={`badge priority-${singleResult.task.priority}`}>
                  Current: {singleResult.task.priority}
                </span>
                <span>→</span>
                <span className={`badge priority-${singleResult.suggestion.suggested_priority}`}>
                  Suggested: {singleResult.suggestion.suggested_priority}
                </span>
              </div>
              <p className="ai-reason">{singleResult.suggestion.reason}</p>
            </div>
          )}

          {mode === 'batch' && singleResult?.suggestions && (
            <div className="ai-batch-list">
              {singleResult.suggestions.map((item) => {
                const task = tasksById[item.task_id]
                return (
                  <div key={item.task_id} className="ai-suggestion-card">
                    <div className="ai-row">
                      <strong>{task?.title || `Task #${item.task_id}`}</strong>
                      <span className={`badge priority-${item.suggested_priority}`}>
                        {item.suggested_priority}
                      </span>
                    </div>
                    <p className="ai-reason">{item.reason}</p>
                  </div>
                )
              })}
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={applying}>
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={applying}
              onClick={mode === 'batch' ? handleApplyBatch : handleApplySingle}
            >
              {applying
                ? 'Applying...'
                : mode === 'batch'
                  ? 'Apply All Suggestions'
                  : 'Apply Suggestion'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
