import axios from 'axios'
import { clearStoredAuth, isExpired, readStoredAuth } from './authStorage'

let unauthorizedHandler = null

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  const stored = readStoredAuth()
  if (stored?.accessToken) {
    if (isExpired(stored.expiresAt)) {
      clearStoredAuth()
      if (unauthorizedHandler) {
        unauthorizedHandler('Your session expired. Please sign in again.')
      }
      return Promise.reject(new axios.Cancel('Session expired'))
    }
    config.headers.Authorization = `Bearer ${stored.accessToken}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error?.config?.url || ''
    const isAuthEndpoint = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register')

    if (error?.response?.status === 401 && !isAuthEndpoint) {
      clearStoredAuth()
      if (unauthorizedHandler) {
        unauthorizedHandler('Your session expired or was revoked. Please sign in again.')
      }
    }

    return Promise.reject(error)
  },
)

export function extractApiError(error) {
  const responseData = error?.response?.data
  if (!responseData) {
    return {
      message: error?.message || 'Unable to reach the API server.',
      fieldErrors: {},
    }
  }

  return {
    message: responseData.message || 'Request failed.',
    fieldErrors: responseData.errors || {},
  }
}
