const VALID_STATUSES = ['pending', 'in_progress', 'completed']
const VALID_PRIORITIES = ['low', 'medium', 'high']
const SORT_COLUMN_MAP = {
  created_at: 't.created_at',
  due_date: 't.due_date',
  priority: 't.priority',
  status: 't.status',
  title: 't.title',
}

export class TaskRepository {
  constructor(pool) {
    this.pool = pool
  }

  async listTasks({ userId, role, filters }) {
    const isAdmin = role === 'admin'
    const conditions = []
    const params = []

    const pushParam = (value) => {
      params.push(value)
      return `$${params.length}`
    }

    if (!isAdmin) {
      conditions.push(`t.user_id = ${pushParam(userId)}`)
    }

    const search = String(filters.search || '').trim()
    if (search) {
      const searchPlaceholder = pushParam(`%${search}%`)
      conditions.push(`(t.title ILIKE ${searchPlaceholder} OR COALESCE(t.description, '') ILIKE ${searchPlaceholder})`)
    }

    if (VALID_STATUSES.includes(filters.status)) {
      conditions.push(`t.status = ${pushParam(filters.status)}`)
    }

    if (VALID_PRIORITIES.includes(filters.priority)) {
      conditions.push(`t.priority = ${pushParam(filters.priority)}`)
    }

    if (filters.due_from) {
      conditions.push(`t.due_date >= ${pushParam(filters.due_from)}::date`)
    }

    if (filters.due_to) {
      conditions.push(`t.due_date <= ${pushParam(filters.due_to)}::date`)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const page = Math.max(1, Number.parseInt(filters.page, 10) || 1)
    const perPage = Math.max(1, Math.min(Number.parseInt(filters.per_page, 10) || 8, 50))
    const offset = (page - 1) * perPage

    const sortColumn = SORT_COLUMN_MAP[filters.sort_by] || SORT_COLUMN_MAP.created_at
    const sortDir = String(filters.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC'

    const limitPlaceholder = pushParam(perPage)
    const offsetPlaceholder = pushParam(offset)

    const listSql = `
      SELECT
        t.id,
        t.user_id,
        t.title,
        t.description,
        t.status,
        t.priority,
        TO_CHAR(t.due_date, 'YYYY-MM-DD') AS due_date,
        t.completed_at,
        t.created_at,
        t.updated_at,
        u.name AS owner_name,
        u.email AS owner_email,
        COUNT(*) OVER() AS total_count
      FROM tasks AS t
      LEFT JOIN users AS u ON u.id = t.user_id
      ${whereClause}
      ORDER BY ${sortColumn} ${sortDir}, t.id DESC
      LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}
    `

    const summaryParams = isAdmin ? [] : [userId]
    const summaryWhere = isAdmin ? '' : 'WHERE user_id = $1'
    const summarySql = `
      SELECT status, COUNT(*)::int AS aggregate
      FROM tasks
      ${summaryWhere}
      GROUP BY status
    `

    const [listResult, summaryResult] = await Promise.all([
      this.pool.query(listSql, params),
      this.pool.query(summarySql, summaryParams),
    ])

    const total = listResult.rows.length > 0 ? Number(listResult.rows[0].total_count) : 0
    const counts = { total: 0, pending: 0, in_progress: 0, completed: 0 }
    for (const row of summaryResult.rows) {
      if (row.status in counts) {
        counts[row.status] = Number(row.aggregate)
        counts.total += Number(row.aggregate)
      }
    }

    const lastPage = Math.max(1, Math.ceil(total / perPage))
    const data = listResult.rows.map((row) => ({
      id: Number(row.id),
      user_id: row.user_id ? Number(row.user_id) : null,
      owner: row.user_id
        ? { id: Number(row.user_id), name: row.owner_name, email: row.owner_email }
        : null,
      title: row.title,
      description: row.description,
      status: row.status,
      priority: row.priority,
      due_date: row.due_date,
      completed_at: row.completed_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }))

    return {
      data,
      meta: {
        current_page: page,
        last_page: lastPage,
        per_page: perPage,
        total,
        from: data.length > 0 ? offset + 1 : null,
        to: data.length > 0 ? offset + data.length : null,
        counts,
      },
    }
  }

  async createTask({ userId, title, description = null, status = 'pending', priority = 'medium', due_date = null }) {
    const completedAt = status === 'completed' ? new Date().toISOString() : null
    const sql = `
      INSERT INTO tasks (user_id, title, description, status, priority, due_date, completed_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, user_id, title, description, status, priority, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, completed_at, created_at, updated_at
    `
    const result = await this.pool.query(sql, [
      userId,
      title,
      description,
      status,
      priority,
      due_date || null,
      completedAt,
    ])
    const row = result.rows[0]
    return {
      ...row,
      id: Number(row.id),
      user_id: row.user_id ? Number(row.user_id) : null,
    }
  }
}

export { VALID_PRIORITIES, VALID_STATUSES }
