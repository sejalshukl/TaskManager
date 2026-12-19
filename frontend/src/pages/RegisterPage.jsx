import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { extractApiError } from '../api/client'
import { useAuth } from '../hooks/useAuth'

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    password_confirmation: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setErrorMessage('')
    setFieldErrors({})

    try {
      const cleanEmail = form.email.trim()
      await register({
        ...form,
        name: form.name.trim(),
        email: cleanEmail,
      })
      navigate('/login', { replace: true, state: { registeredEmail: cleanEmail } })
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
        <h1>Create an account</h1>
        <p className="subtitle">Register as a User to manage your workspace tasks.</p>

        {errorMessage && <div className="alert-error">{errorMessage}</div>}

        <form className="modal-form auth-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="reg-name">Name</label>
            <input
              id="reg-name"
              type="text"
              required
              value={form.name}
              placeholder="Alex Rivera"
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
            {fieldErrors.name && <span className="field-error">{fieldErrors.name[0]}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              required
              value={form.email}
              placeholder="alex@example.com"
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
            />
            {fieldErrors.email && <span className="field-error">{fieldErrors.email[0]}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="reg-password">Password (min 8 characters)</label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
            />
            {fieldErrors.password && <span className="field-error">{fieldErrors.password[0]}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="reg-password-confirm">Confirm Password</label>
            <input
              id="reg-password-confirm"
              type="password"
              required
              minLength={8}
              value={form.password_confirmation}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, password_confirmation: event.target.value }))
              }
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <div className="auth-footer">
          <span>Already have an account?</span> <Link to="/login">Sign in</Link>
        </div>
      </div>
    </div>
  )
}
