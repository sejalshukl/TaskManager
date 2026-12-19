# Phase 3 — Database Optimization & EXPLAIN Analysis

## 1. Normalized Schema & Relationships

Full MySQL 8.4 DDL is available in [schema.mysql.sql](schema.mysql.sql).

```
roles (PK: id, UK: slug)
  └──< users (PK: id, UK: email, FK: role_id -> roles.id ON DELETE RESTRICT)
         └──< tasks (PK: id, FK: user_id -> users.id ON DELETE SET NULL)
```

- **Primary Keys**: `roles.id`, `users.id`, `tasks.id` (auto-incrementing unsigned big integers).
- **Foreign Keys**:
  - `users.role_id -> roles.id` (`ON DELETE RESTRICT`) — preserves referential integrity between users and roles (`admin`, `user`).
  - `tasks.user_id -> users.id` (`ON DELETE SET NULL`) — links every task to its owner (`User::tasks()`, `Task::user()`).
- **Eloquent Relationships**:
  - `Role::users()` (`HasMany`)
  - `User::roleRelation()` (`BelongsTo`), `User::tasks()` (`HasMany`)
  - `Task::user()` (`BelongsTo`)

## 2. Database Indexes

| Table | Index Name | Columns | Purpose |
| --- | --- | --- | --- |
| `roles` | `roles_slug_unique` | `(slug)` | Unique role lookup (`admin`, `user`) |
| `users` | `users_email_unique` | `(email)` | Fast unique email lookup during login |
| `users` | `users_role_id_foreign` | `(role_id)` | Foreign key join index (`roles -> users`) |
| `users` | `users_role_created_idx` | `(role, created_at)` | Role-scoped user listings |
| `tasks` | `tasks_user_status_created_idx` | `(user_id, status, created_at)` | User dashboard filtering by status + pre-sorted `created_at DESC` scan (also acts as a covering index for `COUNT`/`status` aggregations) |
| `tasks` | `tasks_user_priority_due_idx` | `(user_id, priority, due_date)` | User filtering by priority and due date range |
| `tasks` | `tasks_status_due_idx` | `(status, due_date)` | Global overdue open task queue (`status IN (...) AND due_date < ?`) |
| `tasks` | `tasks_completed_at_idx` | `(completed_at)` | Completion timeline queries |

## 3. Three Optimized SQL Queries & Observed EXPLAIN Analysis

All three queries live in [TaskAnalyticsService.php](../backend/task-manager-api/app/Services/TaskAnalyticsService.php) and can be inspected via:

```bash
php artisan tasks:explain-queries --user=2
```

### Query 1 — User Active Tasks (`user_active_tasks`)
**Optimization**: Projects only required columns (avoiding `SELECT *`) and filters + sorts directly along `(user_id, status, created_at)` so no `ORDER BY` sort buffer / temp B-tree is needed.

```sql
SELECT t.id, t.title, t.status, t.priority, t.due_date, t.created_at
FROM tasks AS t
WHERE t.user_id = ?
  AND t.status = ?
ORDER BY t.created_at DESC
LIMIT ?
```

**Observed `EXPLAIN QUERY PLAN` (SQLite 3 via `php artisan tasks:explain-queries`)**:
```text
| id | parent | notused | detail                                                                      |
| 7  | 0      | 0       | SEARCH t USING INDEX tasks_user_status_created_idx (user_id=? AND status=?) |
```

### Query 2 — Role Workload Summary (`role_workload_summary`)
**Optimization**: Single-pass conditional aggregation (`SUM(CASE WHEN ... END)`) across `roles -> users -> tasks`, eliminating N+1 queries and separate per-status `COUNT(*)` scans.

```sql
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
```

**Observed `EXPLAIN QUERY PLAN` (SQLite 3 via `php artisan tasks:explain-queries`)**:
```text
| id  | parent | notused | detail                                                                            |
| 10  | 0      | 0       | SCAN r USING INDEX roles_slug_unique                                              |
| 23  | 0      | 0       | SEARCH u USING AUTOMATIC COVERING INDEX (role_id=?) LEFT-JOIN                     |
| 30  | 0      | 0       | SEARCH t USING COVERING INDEX tasks_user_status_created_idx (user_id=?) LEFT-JOIN |
| 103 | 0      | 0       | USE TEMP B-TREE FOR count(DISTINCT)                                               |
| 106 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY                                                      |
```
Note how `tasks` is resolved via a **covering index scan** (`tasks_user_status_created_idx`) without touching the `tasks` table rows.

### Query 3 — Overdue Action Queue (`overdue_action_queue`)
**Optimization**: Uses a sargable range predicate (`t.due_date IS NOT NULL AND t.due_date < ?`) instead of wrapping `due_date` in functions like `DATE(due_date)`, allowing the optimizer to range-scan `tasks_status_due_idx` (`status, due_date`) before primary-key lookups on `users` and `roles`.

```sql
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
```

**Observed `EXPLAIN QUERY PLAN` (SQLite 3 via `php artisan tasks:explain-queries`)**:
```text
| id | parent | notused | detail                                                                             |
| 9  | 0      | 0       | SEARCH t USING INDEX tasks_status_due_idx (status=? AND due_date>? AND due_date<?) |
| 32 | 0      | 0       | SEARCH u USING INTEGER PRIMARY KEY (rowid=?)                                       |
| 35 | 0      | 0       | SEARCH r USING INTEGER PRIMARY KEY (rowid=?)                                       |
| 55 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY                                                       |
```

## 4. Observed MySQL 8.4 `EXPLAIN` Output (`task_manager`)

Executed directly against Laragon MySQL 8.4.3 (`php artisan migrate --seed` + `php artisan tasks:explain-queries --user=2`):

### Query 1 (`user_active_tasks`)
```text
| id | select_type | table | type | key                           | key_len | ref         | rows | filtered | Extra               |
| 1  | SIMPLE      | t     | ref  | tasks_user_status_created_idx | 139     | const,const | 4    | 100      | Backward index scan |
```
MySQL performs a `Backward index scan` directly on `tasks_user_status_created_idx` to satisfy `ORDER BY t.created_at DESC` with zero filesort.

### Query 2 (`role_workload_summary`)
```text
| id | select_type | table | type | key                           | key_len | ref               | rows | filtered | Extra          |
| 1  | SIMPLE      | r     | ALL  |                               |         |                   | 2    | 100      | Using filesort |
| 1  | SIMPLE      | u     | ref  | users_role_id_foreign         | 9       | task_manager.r.id | 1    | 100      | Using index    |
| 1  | SIMPLE      | t     | ref  | tasks_user_status_created_idx | 9       | task_manager.u.id | 18   | 100      | Using index    |
```
Both `users` (`users_role_id_foreign`) and `tasks` (`tasks_user_status_created_idx`) are resolved with `Using index` (covering index scans) without reading table rows.

### Query 3 (`overdue_action_queue`)
```text
| id | select_type | table | type   | key                  | key_len | ref                    | rows | filtered | Extra                                                             |
| 1  | SIMPLE      | u     | ALL    |                      |         |                        | 1    | 100      | Using where; Using temporary; Using filesort                      |
| 1  | SIMPLE      | r     | eq_ref | PRIMARY              | 8       | task_manager.u.role_id | 1    | 100      |                                                                   |
| 1  | SIMPLE      | t     | range  | tasks_status_due_idx | 134     |                        | 2    | 10       | Using index condition; Using where; Using join buffer (hash join) |
```
`tasks` uses an index `range` scan on `tasks_status_due_idx` with Index Condition Pushdown (`Using index condition`).
