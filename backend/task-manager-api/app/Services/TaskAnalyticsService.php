<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class TaskAnalyticsService
{
    /**
     * Query 1: Fetch a user's active tasks using the composite (user_id, status, created_at) index
     * with narrow column projection instead of SELECT *.
     *
     * @return list<object>
     */
    public function userActiveTasks(int $userId, string $status = 'pending', int $limit = 10): array
    {
        [$sql, $bindings] = $this->userActiveTasksSql($userId, $status, $limit);

        return DB::select($sql, $bindings);
    }

    /**
     * Query 2: Single-pass conditional aggregation across roles -> users -> tasks,
     * eliminating N+1 queries and repeated status subqueries.
     *
     * @return list<object>
     */
    public function roleWorkloadSummary(): array
    {
        [$sql, $bindings] = $this->roleWorkloadSummarySql();

        return DB::select($sql, $bindings);
    }

    /**
     * Query 3: Sargable overdue task queue leveraging the (status, due_date) composite index
     * joined to users and roles.
     *
     * @return list<object>
     */
    public function overdueActionQueue(?string $asOfDate = null, int $limit = 20): array
    {
        $cutoffDate = $asOfDate ?? now()->toDateString();
        [$sql, $bindings] = $this->overdueActionQueueSql($cutoffDate, $limit);

        return DB::select($sql, $bindings);
    }

    /**
     * Execute database-native EXPLAIN plans for all three optimized queries.
     *
     * @return array<string, array{sql: string, bindings: list<mixed>, driver: string, plan: list<object>}>
     */
    public function explainQueries(int $sampleUserId = 1, ?string $asOfDate = null): array
    {
        $driver = DB::connection()->getDriverName();
        $explainPrefix = $driver === 'sqlite' ? 'EXPLAIN QUERY PLAN ' : 'EXPLAIN ';
        $cutoffDate = $asOfDate ?? now()->toDateString();

        $queries = [
            'user_active_tasks' => $this->userActiveTasksSql($sampleUserId, 'pending', 10),
            'role_workload_summary' => $this->roleWorkloadSummarySql(),
            'overdue_action_queue' => $this->overdueActionQueueSql($cutoffDate, 20),
        ];

        $results = [];
        foreach ($queries as $name => [$sql, $bindings]) {
            $results[$name] = [
                'sql' => $sql,
                'bindings' => $bindings,
                'driver' => $driver,
                'plan' => DB::select($explainPrefix.$sql, $bindings),
            ];
        }

        return $results;
    }

    /**
     * @return array{0: string, 1: list<mixed>}
     */
    private function userActiveTasksSql(int $userId, string $status, int $limit): array
    {
        $sql = <<<'SQL'
SELECT t.id, t.title, t.status, t.priority, t.due_date, t.created_at
FROM tasks AS t
WHERE t.user_id = ?
  AND t.status = ?
ORDER BY t.created_at DESC
LIMIT ?
SQL;

        return [$sql, [$userId, $status, $limit]];
    }

    /**
     * @return array{0: string, 1: list<mixed>}
     */
    private function roleWorkloadSummarySql(): array
    {
        $sql = <<<'SQL'
SELECT
    r.id AS role_id,
    r.slug AS role_slug,
    r.name AS role_name,
    COUNT(DISTINCT u.id) AS user_count,
    COUNT(t.id) AS total_tasks,
    SUM(CASE WHEN t.status = 'pending' THEN 1 ELSE 0 END) AS pending_tasks,
    SUM(CASE WHEN t.status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_tasks,
    SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks
FROM roles AS r
LEFT JOIN users AS u ON u.role_id = r.id
LEFT JOIN tasks AS t ON t.user_id = u.id
GROUP BY r.id, r.slug, r.name
ORDER BY r.id ASC
SQL;

        return [$sql, []];
    }

    /**
     * @return array{0: string, 1: list<mixed>}
     */
    private function overdueActionQueueSql(string $cutoffDate, int $limit): array
    {
        $sql = <<<'SQL'
SELECT
    t.id,
    t.title,
    t.status,
    t.priority,
    t.due_date,
    u.id AS owner_id,
    u.name AS owner_name,
    r.slug AS owner_role
FROM tasks AS t
INNER JOIN users AS u ON u.id = t.user_id
INNER JOIN roles AS r ON r.id = u.role_id
WHERE t.status IN ('pending', 'in_progress')
  AND t.due_date IS NOT NULL
  AND t.due_date < ?
ORDER BY t.due_date ASC, t.priority DESC
LIMIT ?
SQL;

        return [$sql, [$cutoffDate, $limit]];
    }
}
