import { useCallback, useEffect, useState } from 'react'
import { extractApiError } from '../api/client'
import {
  createTask,
  deleteTask,
  listTasks,
  suggestBatchTaskPriorities,
  suggestTaskPriority,
  updateTask,
} from '../api/tasks'
import { AiPriorityModal } from '../components/AiPriorityModal'
import { Pagination } from '../components/Pagination'
import { AppNavbar } from '../components/AppNavbar'
import { TaskFilters } from '../components/TaskFilters'
import { TaskFormModal } from '../components/TaskFormModal'
import { TaskList } from '../components/TaskList'
import { TaskStats } from '../components/TaskStats'
import { useAuth } from '../hooks/useAuth'

const DEFAULT_FILTERS = {
  search: '',
  status: '',
  priority: '',
  sort_by: 'created_at',
  sort_dir: 'desc',
  per_page: 8,
  page: 1,
}

export function DashboardPage() {
  const { isAdmin } = useAuth()
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [tasks, setTasks] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errorBanner, setErrorBanner] = useState('')
  const [aiError, setAiError] = useState('')
  const [busyTaskId, setBusyTaskId] = useState(null)
  const [aiBusyTaskId, setAiBusyTaskId] = useState(null)
  const [aiBatchLoading, setAiBatchLoading] = useState(false)
  const [aiModalState, setAiModalState] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search)
    }, 250)
    return () => clearTimeout(timer)
  }, [filters.search])

  const fetchTaskPage = useCallback(async (activeFilters, searchValue) => {
    const response = await listTasks({
      ...activeFilters,
      search: searchValue,
    })
    return response
  }, [])

  const refreshTasks = useCallback(async () => {
    setLoading(true)
    setErrorBanner('')
    try {
      const response = await fetchTaskPage(filters, debouncedSearch)
      setTasks(response.data || [])
      setMeta(response.meta || null)
    } catch (error) {
      setErrorBanner(extractApiError(error).message)
    } finally {
      setLoading(false)
    }
  }, [fetchTaskPage, filters, debouncedSearch])

  useEffect(() => {
    let cancelled = false

    fetchTaskPage(filters, debouncedSearch)
      .then((response) => {
        if (cancelled) return
        setTasks(response.data || [])
        setMeta(response.meta || null)
        setErrorBanner('')
      })
      .catch((error) => {
        if (cancelled) return
        setErrorBanner(extractApiError(error).message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [fetchTaskPage, filters, debouncedSearch])

  const handleFilterChange = (patch) => {
    setLoading(true)
    setFilters((prev) => ({
      ...prev,
      ...patch,
      page: patch.page ?? 1,
    }))
  }

  const handleSaveTask = async (payload) => {
    if (editingTask) {
      await updateTask(editingTask.id, payload)
    } else {
      await createTask(payload)
    }
    await refreshTasks()
  }

  const handleStatusChange = async (task, nextStatus) => {
    setBusyTaskId(task.id)
    setErrorBanner('')
    try {
      await updateTask(task.id, { status: nextStatus })
      await refreshTasks()
    } catch (error) {
      setErrorBanner(extractApiError(error).message)
    } finally {
      setBusyTaskId(null)
    }
  }

  const handleDeleteTask = async (taskId) => {
    setBusyTaskId(taskId)
    setErrorBanner('')
    try {
      await deleteTask(taskId)
      await refreshTasks()
    } catch (error) {
      setErrorBanner(extractApiError(error).message)
    } finally {
      setBusyTaskId(null)
    }
  }

  const handleSuggestSinglePriority = async (task) => {
    setAiBusyTaskId(task.id)
    setAiError('')
    try {
      const result = await suggestTaskPriority(task.id, false)
      setAiModalState({ mode: 'single', result })
    } catch (error) {
      setAiError(extractApiError(error).message)
    } finally {
      setAiBusyTaskId(null)
    }
  }

  const handleSuggestBatchPriorities = async () => {
    const openTaskIds = tasks.filter((item) => item.status !== 'completed').map((item) => item.id)
    if (openTaskIds.length === 0) {
      setAiError('No open tasks on this page to prioritize.')
      return
    }

    setAiBatchLoading(true)
    setAiError('')
    try {
      const result = await suggestBatchTaskPriorities(openTaskIds, false)
      setAiModalState({ mode: 'batch', result })
    } catch (error) {
      setAiError(extractApiError(error).message)
    } finally {
      setAiBatchLoading(false)
    }
  }

  const tasksById = Object.fromEntries(tasks.map((item) => [item.id, item]))

  return (
    <div className="dashboard-container">
      <AppNavbar />

      <header className="dashboard-header">
        <div>
          <p className="eyebrow">TaskManager</p>
          <h1>Task Dashboard</h1>
          <p className="subtitle">Create, organize, filter, and track tasks across your workspace.</p>
        </div>

        <div className="inline-actions">
          <button
            type="button"
            className="btn btn-ai"
            disabled={loading || aiBatchLoading || tasks.length === 0}
            onClick={handleSuggestBatchPriorities}
          >
            {aiBatchLoading ? 'Analyzing...' : 'AI Prioritize Open Tasks'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingTask(null)
              setModalOpen(true)
            }}
          >
            + Add Task
          </button>
        </div>
      </header>

      <TaskStats counts={meta?.counts} />

      <TaskFilters
        filters={filters}
        onChange={handleFilterChange}
        onReset={() => {
          setLoading(true)
          setFilters(DEFAULT_FILTERS)
        }}
      />

      {errorBanner && (
        <div className="alert-error" role="alert">
          <span>{errorBanner}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={refreshTasks}>
            Retry
          </button>
        </div>
      )}

      {aiError && (
        <div className="alert-info alert-dismissible" role="status">
          <span>
            <strong>AI Priority unavailable:</strong> {aiError} Set{' '}
            <code>GEMINI_API_KEY</code> in <code>backend/task-manager-api/.env</code> and restart{' '}
            <code>php artisan serve</code>.
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAiError('')}>
            Dismiss
          </button>
        </div>
      )}

      <section className="card">
        <TaskList
          tasks={tasks}
          isLoading={loading}
          busyTaskId={busyTaskId}
          aiBusyTaskId={aiBusyTaskId}
          showOwner={isAdmin}
          onEdit={(task) => {
            setEditingTask(task)
            setModalOpen(true)
          }}
          onDelete={handleDeleteTask}
          onStatusChange={handleStatusChange}
          onSuggestPriority={handleSuggestSinglePriority}
        />

        <Pagination
          meta={meta}
          onPageChange={(nextPage) => {
            setLoading(true)
            setFilters((prev) => ({ ...prev, page: nextPage }))
          }}
        />
      </section>

      {modalOpen && (
        <TaskFormModal
          key={editingTask?.id ?? 'new'}
          initialTask={editingTask}
          onClose={() => {
            setModalOpen(false)
            setEditingTask(null)
          }}
          onSave={handleSaveTask}
        />
      )}

      {aiModalState && (
        <AiPriorityModal
          mode={aiModalState.mode}
          singleResult={aiModalState.result}
          tasksById={tasksById}
          onClose={() => setAiModalState(null)}
          onApplied={refreshTasks}
        />
      )}
    </div>
  )
}
