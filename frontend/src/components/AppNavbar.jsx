import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

function formatRemaining(expiresAt, nowMs) {
  if (!expiresAt) return '—'
  const diffSeconds = Math.max(0, Math.floor((Date.parse(expiresAt) - nowMs) / 1000))
  const mins = Math.floor(diffSeconds / 60)
  const secs = diffSeconds % 60
  return `${mins}m ${String(secs).padStart(2, '0')}s`
}

export function AppNavbar() {
  const { user, isAdmin, expiresAt, logout, refreshSession } = useAuth()
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refreshSession()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <nav className="app-navbar" aria-label="Primary navigation">
      <div className="navbar-left">
        <Link to="/" className="brand-link">
          TaskManager
        </Link>

        <div className="nav-links">
          <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            Tasks
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              Admin Panel
            </NavLink>
          )}
        </div>
      </div>

      <div className="navbar-right">
        <span className="token-timer" title="JWT token expiry countdown">
          Token: {formatRemaining(expiresAt, nowMs)}
        </span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleRefresh}
          disabled={refreshing}
        >
          {refreshing ? 'Refreshing...' : 'Refresh Token'}
        </button>

        <div className="user-pill">
          <span>{user?.name}</span>
          <span className={`badge role-${user?.role}`}>{user?.role}</span>
        </div>

        <button type="button" className="btn btn-danger-outline btn-sm" onClick={logout}>
          Logout
        </button>
      </div>
    </nav>
  )
}
