import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { extractApiError } from '../api/client'
import { useAuth } from '../hooks/useAuth'

export function LoginPage() {
  const { login, authNotice, clearAuthNotice } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname || '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  const handleSubmit = async (event) => {
    event.preventDefault()
    clearAuthNotice()
    setSubmitting(true)
    setErrorMessage('')
    setFieldErrors({})

    try {
      await login({ email: email.trim(), password })
      navigate(redirectTo, { replace: true })
    } catch (error) {
      const parsed = extractApiError(error)
      setErrorMessage(parsed.message)
      setFieldErrors(parsed.fieldErrors)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <p className="eyebrow">TaskManager</p>
        <h1>Sign in to your account</h1>
        <p className="subtitle">Access your tasks with JWT authentication.</p>

        {authNotice && <div className="alert-info">{authNotice}</div>}
        {errorMessage && <div className="alert-error">{errorMessage}</div>}

        <form className="modal-form auth-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              placeholder="you@example.com"
              onChange={(event) => setEmail(event.target.value)}
            />
            {fieldErrors.email && <span className="field-error">{fieldErrors.email[0]}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              placeholder="••••••••"
              onChange={(event) => setPassword(event.target.value)}
            />
            {fieldErrors.password && <span className="field-error">{fieldErrors.password[0]}</span>}
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="auth-footer">
          <span>Don&apos;t have an account?</span> <Link to="/register">Create one</Link>
        </div>

        <div className="demo-credentials">
          <strong>Seeded accounts (password: <code>password</code>)</strong>
          <span>Admin: <code>admin@taskmanager.local</code></span>
          <span>User: <code>user@taskmanager.local</code></span>
        </div>
      </div>
    </div>
  )
}
