export function Pagination({ meta, onPageChange }) {
  if (!meta || meta.total === 0) {
    return null
  }

  const currentPage = meta.current_page ?? 1
  const lastPage = meta.last_page ?? 1
  const pages = []

  for (let page = 1; page <= lastPage; page += 1) {
    if (page === 1 || page === lastPage || Math.abs(page - currentPage) <= 1) {
      pages.push(page)
    } else if (pages[pages.length - 1] !== '...') {
      pages.push('...')
    }
  }

  return (
    <nav className="pagination-bar" aria-label="Task pagination">
      <span className="pagination-summary">
        Showing {meta.from ?? 0}–{meta.to ?? 0} of {meta.total} tasks
      </span>

      <div className="pagination-controls">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          Previous
        </button>

        {pages.map((item, idx) =>
          item === '...' ? (
            <span key={`ellipsis-${idx}`} className="pagination-ellipsis">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={`btn btn-sm ${item === currentPage ? 'btn-primary' : 'btn-ghost'}`}
              aria-current={item === currentPage ? 'page' : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={currentPage >= lastPage}
          onClick={() => onPageChange(currentPage + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  )
}
