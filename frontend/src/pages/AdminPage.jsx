import { useEffect, useState } from 'react'
import {
  fetchAdminAnalytics,
  fetchAdminAuditLogs,
  fetchAdminOverview,
  fetchAdminUsers,
  updateUserRole,
} from '../api/auth'
import { extractApiError } from '../api/client'
import { AppNavbar } from '../components/AppNavbar'
import { Pagination } from '../components/Pagination'
import { useAuth } from '../hooks/useAuth'

export function AdminPage() {
  const { user: currentUser } = useAuth()
  const [overview, setOverview] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [auditLogs, setAuditLogs] = useState([])
  const [users, setUsers] = useState([])
  const [meta, setMeta] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [busyUserId, setBusyUserId] = useState(null)
  const [errorBanner, setErrorBanner] = useState('')

  useEffect(() => {
    let cancelled = false

    Promise.all([fetchAdminOverview(), fetchAdminUsers(page), fetchAdminAnalytics(), fetchAdminAuditLogs()])
      .then(([overviewData, usersResponse, analyticsData, logsData]) => {
        if (cancelled) return
        setOverview(overviewData)
        setUsers(usersResponse.data || [])
        setMeta(usersResponse.meta || null)
        setAnalytics(analyticsData)
        setAuditLogs(logsData || [])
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
  }, [page])

  const handleRoleChange = async (targetUser, nextRole) => {
    setBusyUserId(targetUser.id)
    setErrorBanner('')
    try {
      const updated = await updateUserRole(targetUser.id, nextRole)
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      const [refreshedOverview, refreshedAnalytics, refreshedLogs] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminAnalytics(),
        fetchAdminAuditLogs(),
      ])
      setOverview(refreshedOverview)
      setAnalytics(refreshedAnalytics)
      setAuditLogs(refreshedLogs || [])
    } catch (error) {
      setErrorBanner(extractApiError(error).message)
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div className="dashboard-container">
      <AppNavbar />

      <header className="dashboard-header">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>Role &amp; Workspace Overview</h1>
          <p className="subtitle">Manage Admin/User permissions and inspect global task metrics.</p>
        </div>
      </header>

      {overview && (
        <section className="stats-grid" aria-label="Admin overview">
          <article className="stat-card">
            <span className="stat-label">Total Users</span>
            <strong className="stat-value">{overview.total_users}</strong>
          </article>
          <article className="stat-card stat-blue">
            <span className="stat-label">Admins</span>
            <strong className="stat-value">{overview.total_admins}</strong>
          </article>
          <article className="stat-card stat-amber">
            <span className="stat-label">All Workspace Tasks</span>
            <strong className="stat-value">{overview.total_tasks}</strong>
          </article>
          <article className="stat-card stat-green">
            <span className="stat-label">Completed Tasks</span>
            <strong className="stat-value">{overview.tasks_by_status?.completed ?? 0}</strong>
          </article>
        </section>
      )}

      {errorBanner && <div className="alert-error">{errorBanner}</div>}

      <section className="card">
        {loading ? (
          <div className="empty-state">Loading users...</div>
        ) : (
          <div className="task-table-wrapper">
            <table className="task-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Tasks</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {users.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                    </td>
                    <td>{item.email}</td>
                    <td>{item.tasks_count ?? 0}</td>
                    <td>
                      <select
                        aria-label={`Role for ${item.email}`}
                        className="status-select"
                        value={item.role}
                        disabled={busyUserId === item.id || item.id === currentUser?.id}
                        onChange={(event) => handleRoleChange(item, event.target.value)}
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          meta={meta}
          onPageChange={(nextPage) => {
            setLoading(true)
            setPage(nextPage)
          }}
        />
      </section>

      {analytics && (
        <section className="analytics-grid" aria-label="Optimized SQL analytics">
          <div className="card">
            <div className="card-header-bar">
              <h2>Role Workload Summary</h2>
            </div>
            <div className="task-table-wrapper">
              <table className="task-table">
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Users</th>
                    <th>Total</th>
                    <th>Pending</th>
                    <th>In Progress</th>
                    <th>Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {(analytics.role_workload || []).map((row) => (
                    <tr key={row.role_id}>
                      <td>
                        <strong>{row.role_name}</strong>
                      </td>
                      <td>{row.user_count}</td>
                      <td>{row.total_tasks}</td>
                      <td>{row.pending_tasks ?? 0}</td>
                      <td>{row.in_progress_tasks ?? 0}</td>
                      <td>{row.completed_tasks ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header-bar">
              <h2>Overdue Action Queue</h2>
            </div>
            {(analytics.overdue_queue || []).length === 0 ? (
              <div className="empty-state">No overdue open tasks.</div>
            ) : (
              <div className="task-table-wrapper">
                <table className="task-table">
                  <thead>
                    <tr>
                      <th>Task</th>
                      <th>Owner</th>
                      <th>Priority</th>
                      <th>Due Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.overdue_queue.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.title}</strong>
                        </td>
                        <td>{item.owner_name}</td>
                        <td>
                          <span className={`badge priority-${item.priority}`}>{item.priority}</span>
                        </td>
                        <td>{item.due_date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="card" aria-label="Admin audit log">
        <div className="card-header-bar">
          <h2>Admin Audit Log</h2>
        </div>
        {auditLogs.length === 0 ? (
          <div className="empty-state">No administrative actions logged yet.</div>
        ) : (
          <div className="task-table-wrapper">
            <table className="task-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Target</th>
                  <th>Details</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <code>{log.action}</code>
                    </td>
                    <td>{log.admin?.email || `#${log.admin_user_id}`}</td>
                    <td>
                      {log.target_type} #{log.target_id}
                    </td>
                    <td>{JSON.stringify(log.metadata || {})}</td>
                    <td>{log.created_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
