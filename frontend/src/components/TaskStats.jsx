export function TaskStats({ counts }) {
  const cards = [
    { label: 'Total Tasks', value: counts?.total ?? 0, tone: 'neutral' },
    { label: 'Pending', value: counts?.pending ?? 0, tone: 'amber' },
    { label: 'In Progress', value: counts?.in_progress ?? 0, tone: 'blue' },
    { label: 'Completed', value: counts?.completed ?? 0, tone: 'green' },
  ]

  return (
    <section className="stats-grid" aria-label="Task statistics">
      {cards.map((card) => (
        <article key={card.label} className={`stat-card stat-${card.tone}`}>
          <span className="stat-label">{card.label}</span>
          <strong className="stat-value">{card.value}</strong>
        </article>
      ))}
    </section>
  )
}
