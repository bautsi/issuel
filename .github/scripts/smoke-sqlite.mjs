import assert from 'node:assert/strict'
import { realpathSync, statSync } from 'node:fs'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'

const phase = process.argv[2]
const databasePath = '/app/data/auth.sqlite'
assert.equal(process.env.SQLITE_DATABASE_PATH, databasePath)
assert.equal(realpathSync(databasePath), databasePath)
const uid = process.getuid()
assert.notEqual(uid, 0, 'SQLite probe must run as the application user')
const file = statSync(databasePath)
assert.ok(file.isFile(), 'Application did not initialize SQLite')
assert.equal(file.uid, uid, 'Application user must own the database')

const db = new DatabaseSync(databasePath, { timeout: 5_000 })
try {
  // Preparing this query verifies both application tables exist before any test writes.
  db.prepare('SELECT id_hash FROM sessions LIMIT 0').all()
  const write = db.prepare(
    'INSERT INTO oauth_flows (state_hash, browser_hash, verifier, expires_at) VALUES (?, ?, ?, ?)',
  )
  const read = db.prepare(
    'SELECT browser_hash, verifier, expires_at FROM oauth_flows WHERE state_hash = ?',
  )
  const state = 'ci-smoke-sentinel'
  const browser = 'ci-smoke-browser'
  const verifier = 'ci-smoke-verifier'
  const expires = 4_102_444_800_000

  if (phase === 'startup') {
    assert.equal(write.run(state, browser, verifier, expires).changes, 1)
  }
  assert.deepEqual(
    { ...read.get(state) },
    { browser_hash: browser, verifier, expires_at: expires },
    `Original SQLite sentinel missing or changed after ${phase}`,
  )

  // Verify writes still work in every phase without changing the original row.
  db.exec('BEGIN IMMEDIATE')
  try {
    const probe = 'ci-smoke-write-probe'
    assert.equal(write.run(probe, browser, verifier, expires).changes, 1)
    assert.ok(read.get(probe), 'SQLite write probe could not be read')
  } finally {
    db.exec('ROLLBACK')
  }
} finally {
  db.close()
}
