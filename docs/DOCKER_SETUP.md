# Phase 4 — Docker & Docker Compose Setup

## Architecture

- **mysql** (`mysql:8.4`): Persisted database volume (`mysql_data`), healthchecked via `mysqladmin ping`.
- **phpmyadmin** (`phpmyadmin:5.2-apache`): Web MySQL admin UI on port `8080` wired to `mysql`.
- **backend** (`backend/task-manager-api/Dockerfile`): PHP 8.3 + Apache on port `8000`, installs Composer production dependencies, waits for MySQL, auto-generates `APP_KEY`/`JWT_SECRET` if unset, runs `php artisan migrate --force` and seeds demo users/tasks, and serves `/api/*`.
- **frontend** (`frontend/Dockerfile`): Multi-stage build (`node:22-alpine` -> `nginx:1.27-alpine`) on port `3000`, serving the React SPA with `try_files ... /index.html` and reverse-proxying `/api/` to `backend:8000`.

## Running Locally with Docker Compose

Single command (zero manual setup steps required):

```bash
docker compose up --build -d
```

Optional custom env file (recommended for non-local use):
1. Copy the Docker environment file (and set strong keys for non-local usage):
   ```bash
   cp .env.docker.example .env.docker
   ```
2. Build and start the stack:
   ```bash
   docker compose --env-file .env.docker up --build -d
   ```
3. Verify running containers and health:
   ```bash
   docker compose ps
   curl http://localhost:8000/api/health
   ```
4. Open the React dashboard at `http://localhost:3000` (seeded login: `admin@taskmanager.local` / `password` or `user@taskmanager.local` / `password`), or phpMyAdmin at `http://localhost:8080`.
5. Stop or clean up:
   ```bash
   docker compose down        # Stop containers, keep MySQL volume
   docker compose down -v     # Stop containers and remove MySQL volume
   ```

> **Note**: Docker CLI / Docker Desktop is not currently installed on this Windows workstation, so `docker compose up --build` must be executed on a host with Docker installed.
