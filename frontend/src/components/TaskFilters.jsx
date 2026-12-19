import { TASK_PRIORITIES, TASK_STATUSES } from '../api/tasks'

export function TaskFilters({ filters, onChange, onReset }) {
  const hasActiveFilters = Boolean(
    filters.search || filters.status || filters.priority || filters.due_from || filters.due_to,
  )

  return (
    <section className="filters-panel" aria-label="Filter and sort tasks">
      <div className="filter-field filter-search">
        <label htmlFor="task-search">Search</label>
        <input
          id="task-search"
          type="search"
          placeholder="Search by title or description..."
          value={filters.search}
          onChange={(event) => onChange({ search: event.target.value })}
        />
      </div>

      <div className="filter-field">
        <label htmlFor="task-status-filter">Status</label>
        <select
          id="task-status-filter"
          value={filters.status}
          onChange={(event) => onChange({ status: event.target.value })}
        >
          <option value="">All statuses</option>
          {TASK_STATUSES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-field">
        <label htmlFor="task-priority-filter">Priority</label>
        <select
          id="task-priority-filter"
          value={filters.priority}
          onChange={(event) => onChange({ priority: event.target.value })}
        >
          <option value="">All priorities</option>
          {TASK_PRIORITIES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-field">
        <label htmlFor="task-sort-filter">Sort By</label>
        <select
          id="task-sort-filter"
          value={`${filters.sort_by}:${filters.sort_dir}`}
          onChange={(event) => {
            const [sort_by, sort_dir] = event.target.value.split(':')
            onChange({ sort_by, sort_dir })
          }}
        >
          <option value="created_at:desc">Newest first</option>
          <option value="created_at:asc">Oldest first</option>
          <option value="due_date:asc">Due date (soonest)</option>
          <option value="due_date:desc">Due date (latest)</option>
          <option value="priority:desc">Priority (Z–A)</option>
          <option value="title:asc">Title (A–Z)</option>
        </select>
      </div>

      <div className="filter-field filter-per-page">
        <label htmlFor="task-per-page">Per Page</label>
        <select
          id="task-per-page"
          value={filters.per_page}
          onChange={(event) => onChange({ per_page: Number(event.target.value) })}
        >
          <option value={5}>5</option>
          <option value={8}>8</option>
          <option value={15}>15</option>
          <option value={25}>25</option>
        </select>
      </div>

      {hasActiveFilters && (
        <div className="filter-actions">
          <button type="button" className="btn btn-ghost" onClick={onReset}>
            Clear filters
          </button>
        </div>
      )}
    </section>
  )
}
