const STORAGE_KEY = 'taskmanager_auth'

export function readStoredAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.accessToken) return null
    return parsed
  } catch {
    return null
  }
}

export function writeStoredAuth(authState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(authState))
}

export function clearStoredAuth() {
  localStorage.removeItem(STORAGE_KEY)
}

export function isExpired(expiresAt) {
  if (!expiresAt) return true
  const timestamp = Date.parse(expiresAt)
  return Number.isNaN(timestamp) || Date.now() >= timestamp
}
