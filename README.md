# TaskManager — Full-Stack PHP / MySQL / React Practical Assessment

A full-stack Task Management platform built incrementally across all 7 roadmap phases, adhering to PSR-12 / Laravel Pint coding standards, clean React component architecture, relational MySQL indexing, Docker containerization, a standalone Express + PostgreSQL microservice, AWS deployment/CI-CD infrastructure, and Gemini AI task prioritization.

---

## Task & Bonus Completion Status

| Task | Scope | Status | Notes |
| --- | --- | --- | --- |
| **Task 1 — Full-Stack CRUD App (Core)** | Laravel 12 REST API + MySQL + React 19 dashboard | **Completed & Tested** | `title`, `description`, `status` (`pending` / `in_progress` / `completed`), `priority` (`low` / `medium` / `high`), `due_date`, `user_id`; search, status/priority/date filters, sorting, and pagination. |
| **Task 2 — Auth & RBAC (Core + Bonus)** | Registration, login, JWT auth, `admin` & `user` roles, React protected routes, logout & expiry, **Bonus: refresh tokens + admin audit logs** | **Completed & Tested** | Stateless HS256 JWT with token blacklisting (`logout`), expiry (`JWT_TTL`), `POST /api/auth/refresh`, owner-scoped task access (`403`), and `admin_audit_logs`. |
| **Task 3 — DB Design & Optimization (Core)** | Normalized `roles` / `users` / `tasks` PKs & FKs, composite indexes, 3 optimized SQL queries, EXPLAIN analysis | **Completed & Tested** | DDL in [docs/schema.mysql.sql](docs/schema.mysql.sql); `php artisan tasks:explain-queries` + captured plans in [docs/DATABASE_OPTIMIZATION.md](docs/DATABASE_OPTIMIZATION.md). |
| **Task 4 — Docker (Bonus)** | Backend & Frontend Dockerfiles, MySQL 8.4, phpMyAdmin, Docker Compose | **Built (Not run locally)** | Single-command [docker-compose.yml](docker-compose.yml) (`mysql`, `phpmyadmin`, `backend`, `frontend`); Docker CLI is not installed on this workstation so live `docker compose up` was not run here. |
| **Task 5 — Node.js / PostgreSQL (Bonus)** | Separate Express 4 microservice reimplementing `GET /api/tasks` & `POST /api/tasks` on PostgreSQL | **Completed & Tested** | Shares HS256 JWT secret with Laravel; integration tests verified with mocked `pg.Pool` (no local `psql`/Postgres daemon installed). Differences documented in [docs/EXPRESS_VS_LARAVEL.md](docs/EXPRESS_VS_LARAVEL.md). |
| **Task 6 — AWS Deployment & CI/CD (Bonus)** | Terraform (VPC, ECS Fargate, ECR, RDS MySQL, S3 + CloudFront, SSM), deploy scripts, GitHub Actions CI/CD | **Prepared (Not deployed live)** | Infrastructure, ECS task definition, and CI/CD workflow in [infra/aws](infra/aws) & [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml); live AWS deployment requires AWS credentials. |
| **Task 7 — AI Feature: Gemini API (Bonus)** | Gemini priority suggestion (`low`/`medium`/`high`), structured JSON parsing, preview & apply in UI | **Completed & Tested** | Prompts, schema, and parsing documented in [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md); tested via `Http::fake()`, requires `GEMINI_API_KEY` for live calls. |

---

## Setup & Run Instructions

### Option A — Docker Compose (Recommended when Docker is available)

Starts MySQL 8.4, phpMyAdmin (`:8080`), Laravel API (`:8000`), and Nginx + React SPA (`:3000`) with automatic migrations and seeding:

```bash
docker compose up --build -d
```

To also launch the Phase 5 PostgreSQL + Express microservice (`:4000`):

```bash
docker compose --profile node up --build -d
```

See [docs/DOCKER_SETUP.md](docs/DOCKER_SETUP.md) for custom `.env.docker` configuration and teardown commands.

### Option B — Local Development (Laragon / PHP 8.3 + MySQL 8.4 + Node 22)

1. **Start MySQL** (`localhost:3306`) and create database `task_manager`.
2. **Backend (Laravel 12)**:
   ```bash
   cd backend/task-manager-api
   composer install
   php artisan migrate --seed
   php artisan serve --port=8000
   ```
   Optional Gemini API key in `backend/task-manager-api/.env`:
   ```env
   GEMINI_API_KEY=your-google-ai-studio-key
   GEMINI_MODEL=gemini-2.5-flash
   ```
3. **Frontend (React 19 + Vite)**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`. Vite proxies `/api/*` to `http://127.0.0.1:8000`.
4. **Seeded Accounts** (password: `password`):
   - **Admin**: `admin@taskmanager.local`
   - **User**: `user@taskmanager.local`
5. **Express + PostgreSQL Service (Optional)**:
   ```bash
   cd services/express-tasks
   cp .env.example .env
   npm install
   npm run migrate
   npm start
   ```

---

## Coding Standards & Verification Commands

- **PHP Code Style (PSR-12 / Laravel Pint)**: `cd backend/task-manager-api && php vendor/laravel/pint/builds/pint --test`
- **Laravel PHPUnit Suite**: `cd backend/task-manager-api && php artisan test`
- **SQL EXPLAIN Analysis**: `cd backend/task-manager-api && php artisan tasks:explain-queries --user=2`
- **React Lint & Build (`oxlint` + `vite`)**: `cd frontend && npm run lint && npm run build`
- **Express Service Tests (`node --test`)**: `cd services/express-tasks && npm test`

---

## Key Design Decisions (Interview Walkthrough Notes)

1. **Authentication & Authorization**: `AuthController` issues HS256 JWTs (`php-open-source-saver/jwt-auth`) embedding `sub`, `role`, and `email` claims. Public registration hard-assigns `role = user` to prevent privilege escalation. Every task endpoint verifies `Task::isAccessibleBy($user)` (owners access their own rows; `admin` can view/manage all rows and review `admin_audit_logs`).
2. **Database Design & Query Tuning**: `roles (1) -> (*) users (1) -> (*) tasks` enforced with foreign keys (`users.role_id -> roles.id`, `tasks.user_id -> users.id`). Composite indexes `(user_id, status, created_at)` and `(status, due_date)` eliminate filesorts on dashboard queries and power covering index scans in `TaskAnalyticsService`.
3. **Polyglot Service Interoperability**: `services/express-tasks` verifies the exact same HS256 JWT signed by Laravel, using PostgreSQL parameterized queries (`$1, $2`), `ILIKE`, and `COUNT(*) OVER()` single-query pagination.
4. **AI Reliability**: `GeminiPriorityService` enforces `responseMimeType: application/json` + `responseSchema`, strips markdown fences defensively, validates against `Task::PRIORITIES`, and separates preview (`apply: false`) from mutation (`apply: true` or `/apply`).

---

## Time Spent

- **Phase 1–3 (Core CRUD, JWT Auth/RBAC + Audit Logs, DB Optimization & EXPLAIN)**: _Fill in your actual elapsed hours before submission_
- **Phase 4–7 (Docker Compose, Express/PostgreSQL, AWS/CI-CD, Gemini AI)**: _Fill in your actual elapsed hours before submission_
