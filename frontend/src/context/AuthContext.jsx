import { useCallback, useEffect, useState } from 'react'
import { fetchCurrentUser, loginUser, logoutUser, refreshJwt, registerUser } from '../api/auth'
import { clearStoredAuth, isExpired, readStoredAuth, writeStoredAuth } from '../api/authStorage'
import { registerUnauthorizedHandler } from '../api/client'
import { AuthContext } from './authContextObject'

function getInitialSession() {
  const stored = readStoredAuth()
  if (!stored || isExpired(stored.expiresAt)) {
    clearStoredAuth()
    return null
  }
  return stored
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => getInitialSession())
  const [initializing, setInitializing] = useState(() => Boolean(getInitialSession()))
  const [authNotice, setAuthNotice] = useState('')

  const persistSession = useCallback((tokenPayload) => {
    const next = {
      accessToken: tokenPayload.access_token,
      expiresAt: tokenPayload.expires_at,
      user: tokenPayload.user,
    }
    writeStoredAuth(next)
    setSession(next)
    setAuthNotice('')
    return next
  }, [])

  const clearSession = useCallback((notice = '') => {
    clearStoredAuth()
    setSession(null)
    if (notice) {
      setAuthNotice(notice)
    }
  }, [])

  useEffect(() => {
    registerUnauthorizedHandler((message) => {
      clearSession(message)
    })
    return () => registerUnauthorizedHandler(null)
  }, [clearSession])

  useEffect(() => {
    if (!session?.accessToken) {
      return undefined
    }

    let cancelled = false
    fetchCurrentUser()
      .then((freshUser) => {
        if (cancelled) return
        setSession((prev) => {
          if (!prev) return prev
          const updated = { ...prev, user: freshUser }
          writeStoredAuth(updated)
          return updated
        })
      })
      .catch(() => {
        // 401 is handled by interceptor
      })
      .finally(() => {
        if (!cancelled) setInitializing(false)
      })

    return () => {
      cancelled = true
    }
  }, [session?.accessToken])

  useEffect(() => {
    if (!session?.expiresAt) return undefined
    const msRemaining = Date.parse(session.expiresAt) - Date.now()
    if (msRemaining <= 0) {
      const immediateTimer = setTimeout(() => {
        clearSession('Your session expired. Please sign in again.')
      }, 0)
      return () => clearTimeout(immediateTimer)
    }

    const timer = setTimeout(() => {
      clearSession('Your session expired. Please sign in again.')
    }, msRemaining)

    return () => clearTimeout(timer)
  }, [session?.expiresAt, clearSession])

  const login = async (credentials) => {
    const data = await loginUser(credentials)
    return persistSession(data)
  }

  const register = async (payload) => {
    const data = await registerUser(payload)
    clearSession('Account created successfully. Please sign in.')
    return data
  }

  const refreshSession = async () => {
    const data = await refreshJwt()
    return persistSession(data)
  }

  const logout = async () => {
    try {
      await logoutUser()
    } catch {
      // Clear local session even if token was already expired/revoked
    } finally {
      clearSession('You have been logged out.')
    }
  }

  const value = {
    user: session?.user ?? null,
    token: session?.accessToken ?? null,
    expiresAt: session?.expiresAt ?? null,
    isAuthenticated: Boolean(session?.accessToken && session?.user && !isExpired(session?.expiresAt)),
    isAdmin: session?.user?.role === 'admin',
    initializing,
    authNotice,
    clearAuthNotice: () => setAuthNotice(''),
    login,
    register,
    refreshSession,
    logout,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
