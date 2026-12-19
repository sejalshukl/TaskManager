import { apiClient } from './client'

export async function loginUser(credentials) {
  const { data } = await apiClient.post('/auth/login', credentials)
  return data
}

export async function registerUser(payload) {
  const { data } = await apiClient.post('/auth/register', payload)
  return data
}

export async function fetchCurrentUser() {
  const { data } = await apiClient.get('/auth/me')
  return data.data
}

export async function refreshJwt() {
  const { data } = await apiClient.post('/auth/refresh')
  return data
}

export async function logoutUser() {
  const { data } = await apiClient.post('/auth/logout')
  return data
}

export async function fetchAdminOverview() {
  const { data } = await apiClient.get('/admin/overview')
  return data
}

export async function fetchAdminAnalytics() {
  const { data } = await apiClient.get('/admin/analytics')
  return data
}

export async function fetchAdminAuditLogs() {
  const { data } = await apiClient.get('/admin/audit-logs')
  return data.data
}

export async function fetchAdminUsers(page = 1) {
  const { data } = await apiClient.get('/admin/users', { params: { page } })
  return data
}

export async function updateUserRole(userId, role) {
  const { data } = await apiClient.patch(`/admin/users/${userId}/role`, { role })
  return data.data
}
