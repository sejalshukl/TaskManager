#!/usr/bin/env sh
set -eu

if [ -n "${DB_HOST:-}" ] && [ -n "${DB_PORT:-}" ]; then
  echo "Waiting for database at ${DB_HOST}:${DB_PORT}..."
  until nc -z "$DB_HOST" "$DB_PORT"; do
    sleep 2
  done
fi

if [ ! -f .env ]; then
  cp .env.example .env
fi

if [ -z "${APP_KEY:-}" ] && ! grep -q '^APP_KEY=base64:' .env; then
  php artisan key:generate --force
fi

if [ -z "${JWT_SECRET:-}" ] && ! grep -q '^JWT_SECRET=.\+' .env; then
  php artisan jwt:secret --force
fi

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  php artisan migrate --force
fi

if [ "${SEED_ON_BOOT:-false}" = "true" ]; then
  php artisan db:seed --force
fi

exec "$@"
