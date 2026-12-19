import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import jwt from 'jsonwebtoken'
import { createApp } from '../src/app.js'

const TEST_JWT_SECRET = 'express-test-jwt-secret-key-at-least-32-chars'

function createMockPool() {
  const calls = []

  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params })

      if (sql.trim() === 'SELECT 1') {
        return { rows: [{ '?column?': 1 }] }
      }

      if (sql.includes('INSERT INTO tasks')) {
        return {
          rows: [
            {
              id: 101,
              user_id: params[0],
              title: params[1],
              description: params[2],
              status: params[3],
              priority: params[4],
              due_date: params[5],
              completed_at: params[6],
              created_at: '2026-12-18T12:00:00.000Z',
              updated_at: '2026-12-18T12:00:00.000Z',
            },
          ],
        }
      }

      if (sql.includes('COUNT(*) OVER()')) {
        return {
          rows: [
            {
              id: 1,
              user_id: 2,
              title: 'Postgres Task',
              description: 'Verify PostgreSQL query parameterization',
              status: 'pending',
              priority: 'high',
              due_date: '2026-12-24',
              completed_at: null,
              created_at: '2026-12-18T10:00:00.000Z',
              updated_at: '2026-12-18T10:00:00.000Z',
              owner_name: 'Standard User',
              owner_email: 'user@taskmanager.local',
              total_count: '1',
            },
          ],
        }
      }

      if (sql.includes('GROUP BY status')) {
        return {
          rows: [
            { status: 'pending', aggregate: 1 },
            { status: 'completed', aggregate: 2 },
          ],
        }
      }

      return { rows: [] }
    },
  }
}

describe('Express + PostgreSQL Task API', () => {
  const pool = createMockPool()
  let server
  let baseUrl

  before(async () => {
    const app = createApp({ pool, jwtSecret: TEST_JWT_SECRET })
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address()
        baseUrl = `http://127.0.0.1:${address.port}`
        resolve()
      })
    })
  })

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('returns health status and runs SELECT 1 on PostgreSQL', async () => {
    const response = await fetch(`${baseUrl}/api/health`)
    const body = await response.json()

    assert.equal(response.status, 200)
    assert.equal(body.status, 'ok')
    assert.equal(body.database, 'postgresql')
  })

  it('rejects unauthenticated and expired JWT requests', async () => {
    const unauth = await fetch(`${baseUrl}/api/tasks`)
    assert.equal(unauth.status, 401)

    const expiredToken = jwt.sign({ sub: 2, role: 'user' }, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: -10,
    })

    const expiredRes = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    })
    assert.equal(expiredRes.status, 401)
  })

  it('lists scoped tasks with PostgreSQL ILIKE filtering and pagination metadata', async () => {
    pool.calls.length = 0
    const userToken = jwt.sign({ sub: 2, role: 'user', email: 'user@taskmanager.local' }, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    })

    const res = await fetch(`${baseUrl}/api/tasks?status=pending&search=Postgres&per_page=5&page=1`, {
      headers: { Authorization: `Bearer ${userToken}` },
    })
    const body = await res.json()

    assert.equal(res.status, 200)
    assert.equal(body.data.length, 1)
    assert.equal(body.meta.total, 1)
    assert.equal(body.meta.counts.pending, 1)
    assert.equal(body.meta.counts.completed, 2)

    const listQuery = pool.calls.find((c) => c.sql.includes('COUNT(*) OVER()'))
    assert.ok(listQuery)
    assert.match(listQuery.sql, /t\.user_id = \$1/)
    assert.match(listQuery.sql, /ILIKE \$2/)
    assert.deepEqual(listQuery.params, [2, '%Postgres%', 'pending', 5, 0])
  })

  it('allows admin tokens to query across all users and creates validated tasks', async () => {
    pool.calls.length = 0
    const adminToken = jwt.sign({ sub: 1, role: 'admin', email: 'admin@taskmanager.local' }, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    })

    const listRes = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(listRes.status, 200)
    const adminListQuery = pool.calls.find((c) => c.sql.includes('COUNT(*) OVER()'))
    assert.ok(adminListQuery)
    assert.doesNotMatch(adminListQuery.sql, /WHERE t\.user_id/)

    const badCreate = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: '', status: 'bogus' }),
    })
    assert.equal(badCreate.status, 422)

    const createRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Deploy Postgres Worker',
        priority: 'high',
        status: 'pending',
        due_date: '2026-12-31',
      }),
    })
    const created = await createRes.json()
    assert.equal(createRes.status, 201)
    assert.equal(created.data.id, 101)
    assert.equal(created.data.title, 'Deploy Postgres Worker')
  })
})
