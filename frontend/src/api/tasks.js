import { apiClient } from './client'

export const TASK_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
]

export const TASK_PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

export async function listTasks(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined),
  )
  const { data } = await apiClient.get('/tasks', { params: cleanParams })
  return data
}

export async function createTask(payload) {
  const { data } = await apiClient.post('/tasks', payload)
  return data.data
}

export async function updateTask(id, payload) {
  const { data } = await apiClient.patch(`/tasks/${id}`, payload)
  return data.data
}

export async function deleteTask(id) {
  const { data } = await apiClient.delete(`/tasks/${id}`)
  return data
}

export async function suggestTaskPriority(id, apply = false) {
  const { data } = await apiClient.post(`/tasks/${id}/ai-priority`, { apply })
  return data
}

export async function applyTaskPrioritySuggestion(id, priority) {
  const { data } = await apiClient.post(`/tasks/${id}/ai-priority/apply`, { priority })
  return data.data
}

export async function suggestBatchTaskPriorities(taskIds, apply = false) {
  const { data } = await apiClient.post('/tasks/ai-priority/batch', {
    task_ids: taskIds,
    apply,
  })
  return data
}
