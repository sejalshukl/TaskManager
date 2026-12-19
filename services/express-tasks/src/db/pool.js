import pg from 'pg'

const { Pool } = pg

export function createPoolFromEnv(env = process.env) {
  if (env.DATABASE_URL) {
    return new Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : false,
    })
  }

  return new Pool({
    host: env.PGHOST || '127.0.0.1',
    port: Number(env.PGPORT || 5432),
    database: env.PGDATABASE || 'task_manager',
    user: env.PGUSER || 'postgres',
    password: env.PGPASSWORD || 'postgres',
    ssl: env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : false,
  })
}
