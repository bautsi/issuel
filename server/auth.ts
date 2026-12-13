import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto'
import { chmodSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Context } from 'hono'
import {
  discoverRepositories,
  RepositoryError,
  resolveWorkspace,
} from './repositories.ts'
import { readIssues } from './issues.ts'
import { readIssueSearch } from './issue-search.ts'
import {
  readIssueComments,
  readIssueDetail,
  readIssueOptions,
  readUnusedStatusLabels,
} from './issue-detail.ts'
import {
  changeIssueComment,
  createIssue,
  createIssueComment,
  updateIssue,
} from './issue-writes.ts'
import { defaultStatuses } from './issue-status.ts'
import { githubFetch } from './logging.ts'
import { createDeviceFlow } from './device-flow.ts'
import {
  AuthError,
  oauthPost,
  readTokens,
  responseObject,
  type Tokens,
} from './github-auth.ts'
import { createRepositoryLabel } from './repository-labels.ts'
import {
  readRepositoryConfig,
  saveRepositoryConfig,
} from './repository-config.ts'

const FLOW_TTL = 10 * 60_000
const SESSION_TTL = 30 * 24 * 60 * 60_000
const REFRESH_MARGIN = 60_000
const REQUEST_TIMEOUT = 10_000

type CommonConfig = {
  clientId: string
  encryptionKey: Buffer
  databasePath: string
}

type WebConfig = CommonConfig & {
  mode: 'web'
  clientSecret: string
  callback: URL
  secure: boolean
}

export type DesktopConfig = Omit<CommonConfig, 'clientId'> & {
  mode: 'desktop'
  origin: string
}

type DesktopGitHubApp = { clientId: string; appSlug: string }

type Config = WebConfig | (DesktopConfig & DesktopGitHubApp)

type Session = {
  id_hash: string
  github_user_id: string
  access_token: string
  refresh_token: string
  access_expires_at: number
  refresh_expires_at: number
  expires_at: number
  refresh_started_at: number | null
}

/** Validate process configuration and report invalid variable names without their values. */
export function readConfig(): WebConfig {
  const clientId = process.env.GITHUB_APP_CLIENT_ID
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET
  const callbackUrl = process.env.GITHUB_OAUTH_CALLBACK_URL
  const encryptionKey = process.env.SESSION_ENCRYPTION_KEY
  const secureSetting = process.env.SESSION_COOKIE_SECURE
  if (!clientId?.trim()) throw new Error('GITHUB_APP_CLIENT_ID is required.')
  if (!clientSecret?.trim())
    throw new Error('GITHUB_APP_CLIENT_SECRET is required.')
  if (!callbackUrl?.trim())
    throw new Error('GITHUB_OAUTH_CALLBACK_URL is required.')
  if (!encryptionKey?.trim())
    throw new Error('SESSION_ENCRYPTION_KEY is required.')
  if (!/^[a-fA-F0-9]{64}$/.test(encryptionKey)) {
    throw new Error(
      'SESSION_ENCRYPTION_KEY must contain exactly 64 hexadecimal characters.',
    )
  }
  if (
    secureSetting !== undefined &&
    !['true', 'false'].includes(secureSetting)
  ) {
    throw new Error('SESSION_COOKIE_SECURE must be true or false.')
  }

  let callback: URL
  try {
    callback = new URL(callbackUrl)
  } catch {
    throw new Error(
      'GITHUB_OAUTH_CALLBACK_URL must be a valid HTTP or HTTPS callback URL.',
    )
  }
  if (
    callback.pathname !== '/api/auth/callback' ||
    callback.search ||
    callback.hash ||
    callback.username ||
    callback.password ||
    !['http:', 'https:'].includes(callback.protocol)
  ) {
    throw new Error(
      'GITHUB_OAUTH_CALLBACK_URL must use /api/auth/callback without query, fragment or credentials.',
    )
  }
  const secure = secureSetting !== 'false'
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(callback.hostname)
  if (
    (!secure && (!local || process.env.NODE_ENV === 'production')) ||
    (callback.protocol !== 'https:' &&
      (secure || !local || process.env.NODE_ENV === 'production'))
  ) {
    throw new Error(
      'GITHUB_OAUTH_CALLBACK_URL and SESSION_COOKIE_SECURE require HTTPS and secure cookies outside local development.',
    )
  }
  const databasePath = process.env.SQLITE_DATABASE_PATH ?? './data/auth.sqlite'
  if (!databasePath.trim() || databasePath === ':memory:') {
    throw new Error(
      'SQLITE_DATABASE_PATH must specify a persistent database file.',
    )
  }
  return {
    mode: 'web',
    clientId,
    clientSecret,
    callback,
    secure,
    encryptionKey: Buffer.from(encryptionKey, 'hex'),
    databasePath: resolve(databasePath),
  }
}

/** Hash random bearer identifiers so a database read cannot recover browser cookies. */
function hash(value: string) {
  return createHash('sha256').update(value).digest('base64url')
}

/** Encrypt with a fresh GCM nonce and bind ciphertext to its row and purpose. */
function encrypt(value: string, key: Buffer, purpose: string) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(Buffer.from(purpose))
  const ciphertext = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ])
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString(
    'base64url',
  )
}

/** Authenticate stored ciphertext before returning its plaintext to backend code. */
function decrypt(value: string, key: Buffer, purpose: string) {
  const packed = Buffer.from(value, 'base64url')
  const cipher = createDecipheriv('aes-256-gcm', key, packed.subarray(0, 12))
  cipher.setAAD(Buffer.from(purpose))
  cipher.setAuthTag(packed.subarray(12, 28))
  return Buffer.concat([
    cipher.update(packed.subarray(28)),
    cipher.final(),
  ]).toString('utf8')
}

/** Trace code/token exchanges without exposing their form fields or response bodies. */
async function exchange(
  config: Config,
  fields: Record<string, string>,
): Promise<Tokens> {
  const startedAt = Date.now()
  const response = await oauthPost('token', {
    client_id: config.clientId,
    ...(config.mode === 'web' ? { client_secret: config.clientSecret } : {}),
    ...fields,
  })
  if (response.status === 429 || response.status >= 500)
    throw new AuthError('github_unavailable')
  const data = await responseObject(response)
  if (
    [
      'bad_refresh_token',
      'invalid_grant',
      'expired_token',
      'bad_verification_code',
    ].includes(String(data.error))
  ) {
    throw new AuthError('reauthentication_required', 401)
  }
  if (!response.ok || data.error)
    throw new AuthError('github_authorization_failed')
  return readTokens(data, startedAt)
}

/** Trace identity reads and distinguish revocation from outages while exposing only public fields. */
async function githubUser(accessToken: string, cancellation?: AbortSignal) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT)
  const response = await githubFetch('https://api.github.com/user', {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'X-GitHub-Api-Version': '2026-03-10',
      'User-Agent': 'Issuel',
    },
    signal: cancellation ? AbortSignal.any([timeout, cancellation]) : timeout,
    redirect: 'error',
  })
  if (response.status === 401)
    throw new AuthError('reauthentication_required', 401)
  if (!response.ok) throw new AuthError('github_unavailable')
  const user = await responseObject(response)
  if (
    !Number.isSafeInteger(user.id) ||
    Number(user.id) <= 0 ||
    typeof user.login !== 'string' ||
    !user.login
  ) {
    throw new AuthError('github_unavailable')
  }
  return {
    id: String(user.id),
    login: user.login,
    name: typeof user.name === 'string' ? user.name : null,
  }
}

/** Protect scoped search, sorted issue reads and writes with shared session and origin checks. */
export function createAuth(desktop?: DesktopConfig) {
  const app = new Hono()
  const production = process.env.NODE_ENV === 'production'
  const desktopConfig = desktop && { ...desktop, clientId: '', appSlug: '' }
  let config: Config | null = desktopConfig ?? null
  if (!desktop) {
    try {
      config = readConfig()
    } catch (error) {
      if (production) throw error
      // Direct development starts can still serve the SPA with auth unavailable.
    }
  }
  let device: ReturnType<typeof createDeviceFlow> | undefined
  const origin =
    config?.mode === 'web' ? config.callback.origin : desktop?.origin
  const secure = config?.mode === 'web' ? config.secure : !desktop
  let database: DatabaseSync | undefined
  let closed = false
  const repositoryAccess = new Map<
    string,
    {
      tokenHash: string
      expiresAt: number
      result: ReturnType<typeof discoverRepositories>
    }
  >()

  /** Share complete access snapshots for 30 seconds within one session and token generation. */
  async function repositoriesForSession(
    sessionId: string,
    token: string,
    refresh: boolean,
  ) {
    const now = Date.now()
    for (const [id, entry] of repositoryAccess) {
      if (entry.expiresAt <= now) repositoryAccess.delete(id)
    }
    const tokenHash = hash(token)
    const cached = repositoryAccess.get(sessionId)
    if (
      cached?.tokenHash === tokenHash &&
      (!refresh || cached.expiresAt === Infinity)
    )
      return cached.result
    if (repositoryAccess.size >= 100)
      repositoryAccess.delete(repositoryAccess.keys().next().value!)
    const entry = {
      tokenHash,
      expiresAt: Infinity,
      result: discoverRepositories(
        token,
        config!.clientId,
        desktopConfig?.appSlug,
      ),
    }
    repositoryAccess.set(sessionId, entry)
    try {
      const discovery = await entry.result
      entry.expiresAt = Date.now() + 30_000
      return discovery
    } catch (error) {
      if (repositoryAccess.get(sessionId) === entry)
        repositoryAccess.delete(sessionId)
      throw error
    }
  }

  /** Open the auth database and ensure its schema exists. */
  function db() {
    if (closed) throw new AuthError('authentication_unavailable')
    if (database) return database
    if (!config) throw new AuthError('auth_not_configured')
    mkdirSync(dirname(config.databasePath), { recursive: true, mode: 0o700 })
    const connection = new DatabaseSync(config.databasePath, { timeout: 5000 })
    try {
      if (!desktop) chmodSync(config.databasePath, 0o600)
      connection.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = FULL;
        CREATE TABLE IF NOT EXISTS oauth_flows (
          state_hash TEXT PRIMARY KEY,
          browser_hash TEXT NOT NULL,
          verifier TEXT NOT NULL,
          expires_at INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS sessions (
          id_hash TEXT PRIMARY KEY,
          github_user_id TEXT NOT NULL,
          access_token TEXT NOT NULL,
          refresh_token TEXT NOT NULL,
          access_expires_at INTEGER NOT NULL,
          refresh_expires_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL,
          refresh_started_at INTEGER
        ) STRICT;
        CREATE INDEX IF NOT EXISTS oauth_flows_expiry ON oauth_flows(expires_at);
        CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
      `)
      database = connection
      return database
    } catch (error) {
      connection.close()
      throw error
    }
  }

  if (production || desktop) db()

  if (desktopConfig) {
    db().exec(`
      CREATE TABLE IF NOT EXISTS desktop_github_app (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        client_id TEXT NOT NULL,
        app_slug TEXT NOT NULL
      ) STRICT
    `)
    const saved = db()
      .prepare(
        'SELECT client_id, app_slug FROM desktop_github_app WHERE id = 1',
      )
      .get()
    if (saved) {
      desktopConfig.clientId = String(saved.client_id)
      desktopConfig.appSlug = String(saved.app_slug)
      device = createDeviceFlow(desktopConfig.clientId)
    }
  }

  const sessionCookie = secure ? '__Host-issuel_session' : 'issuel_session'
  const flowCookie = secure ? '__Host-issuel_oauth' : 'issuel_oauth'
  const cookieOptions = {
    httpOnly: true,
    secure,
    sameSite: desktop ? ('Strict' as const) : ('Lax' as const),
    path: '/',
  }

  /** Remove a cookie with the same host, path and transport restrictions used to set it. */
  function clearCookie(c: Context, name: string) {
    deleteCookie(c, name, cookieOptions)
  }

  /** Accept only the exact length and alphabet of generated random identifiers. */
  function cookieId(c: Context, name: string) {
    const value = getCookie(c, name)
    return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null
  }

  /** Delete expired auth material without storing unrelated application data. */
  function cleanup() {
    db()
      .prepare('DELETE FROM oauth_flows WHERE expires_at <= ?')
      .run(Date.now())
    db().prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
  }

  /** Refresh once per session across processes; abandoned rotations require a new login. */
  async function accessToken(session: Session): Promise<string> {
    if (!config) throw new AuthError('auth_not_configured')
    if (session.refresh_started_at !== null) {
      if (session.refresh_started_at <= Date.now() - 60_000) {
        db()
          .prepare(
            'DELETE FROM sessions WHERE id_hash = ? AND refresh_started_at = ?',
          )
          .run(session.id_hash, session.refresh_started_at)
        throw new AuthError('reauthentication_required', 401)
      }
      throw new AuthError('refresh_in_progress')
    }
    if (session.access_expires_at > Date.now() + REFRESH_MARGIN) {
      return decrypt(
        session.access_token,
        config.encryptionKey,
        `${session.id_hash}:access`,
      )
    }
    if (session.refresh_expires_at <= Date.now())
      throw new AuthError('reauthentication_required', 401)
    const startedAt = Date.now()
    const claimed = db()
      .prepare(
        `UPDATE sessions SET refresh_started_at = ?
      WHERE id_hash = ? AND refresh_started_at IS NULL AND access_token = ? AND expires_at > ?`,
      )
      .run(startedAt, session.id_hash, session.access_token, startedAt)
    if (!claimed.changes) throw new AuthError('refresh_in_progress')
    let rotated = false
    try {
      const tokens = await exchange(config, {
        grant_type: 'refresh_token',
        refresh_token: decrypt(
          session.refresh_token,
          config.encryptionKey,
          `${session.id_hash}:refresh`,
        ),
      })
      rotated = true
      const encryptedAccess = encrypt(
        tokens.access,
        config.encryptionKey,
        `${session.id_hash}:access`,
      )
      const saved = db()
        .prepare(
          `UPDATE sessions SET access_token = ?, refresh_token = ?,
        access_expires_at = ?, refresh_expires_at = ?, refresh_started_at = NULL
        WHERE id_hash = ? AND refresh_started_at = ? AND expires_at > ?`,
        )
        .run(
          encryptedAccess,
          encrypt(
            tokens.refresh,
            config.encryptionKey,
            `${session.id_hash}:refresh`,
          ),
          tokens.accessExpiresAt,
          tokens.refreshExpiresAt,
          session.id_hash,
          startedAt,
          Date.now(),
        )
      if (!saved.changes) throw new AuthError('reauthentication_required', 401)
      session.access_token = encryptedAccess
      return tokens.access
    } finally {
      // Preserve the claim if rotation succeeded but persistence failed: never reuse that refresh token.
      if (!rotated)
        db()
          .prepare(
            'UPDATE sessions SET refresh_started_at = NULL WHERE id_hash = ? AND refresh_started_at = ?',
          )
          .run(session.id_hash, startedAt)
    }
  }

  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store')
    c.header('Referrer-Policy', 'no-referrer')
    c.header('X-Content-Type-Options', 'nosniff')
    if (desktop) c.header('X-Issuel-Auth', 'device')
    // Every future unsafe API route inherits this exact configured-origin check.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      if (!config) return c.json({ error: 'auth_not_configured' }, 503)
      if (
        c.req.header('Origin') !== origin ||
        c.req.header('Sec-Fetch-Site') === 'cross-site'
      ) {
        return c.json({ error: 'invalid_origin' }, 403)
      }
    }
    await next()
  })

  if (desktopConfig) {
    app.get('/auth/desktop-config', (c) =>
      c.json({
        clientId: desktopConfig.clientId,
        appSlug: desktopConfig.appSlug,
      }),
    )

    const limitConfigBody = bodyLimit({
      maxSize: 1024,
      onError: (c) => c.json({ error: 'payload_too_large' }, 413),
    })
    app.put('/auth/desktop-config', limitConfigBody, async (c) => {
      const input = await c.req
        .json<Partial<DesktopGitHubApp> | null>()
        .catch(() => null)
      const clientId =
        typeof input?.clientId === 'string' ? input.clientId.trim() : ''
      const appSlug =
        typeof input?.appSlug === 'string' ? input.appSlug.trim() : ''
      if (
        clientId.length > 128 ||
        !/^(Iv1\.[A-Za-z0-9]+|Iv23[A-Za-z0-9]+)$/.test(clientId)
      )
        return c.json({ error: 'invalid_github_client_id' }, 400)
      if (
        (input?.appSlug !== undefined && typeof input.appSlug !== 'string') ||
        (appSlug && (appSlug.length > 100 || !/^[a-z0-9-]+$/.test(appSlug)))
      )
        return c.json({ error: 'invalid_github_app_slug' }, 400)

      const appChanged = desktopConfig.clientId !== clientId
      const connection = db()
      connection.exec('BEGIN IMMEDIATE')
      try {
        connection
          .prepare(
            `
              INSERT INTO desktop_github_app (id, client_id, app_slug) VALUES (1, ?, ?)
              ON CONFLICT (id) DO UPDATE SET client_id = excluded.client_id, app_slug = excluded.app_slug
            `,
          )
          .run(clientId, appSlug)
        // Refresh tokens and sessions belong to the App that issued them.
        if (appChanged) connection.exec('DELETE FROM sessions')
        connection.exec('COMMIT')
      } catch (error) {
        connection.exec('ROLLBACK')
        throw error
      }

      if (appChanged) {
        device?.cancel()
        device = createDeviceFlow(clientId)
        clearCookie(c, sessionCookie)
      }
      desktopConfig.clientId = clientId
      desktopConfig.appSlug = appSlug
      repositoryAccess.clear()
      return c.body(null, 204)
    })
  }

  app.use('/auth/*', async (c, next) => {
    if (!config?.clientId) return c.json({ error: 'auth_not_configured' }, 503)
    await next()
  })

  app.onError((error, c) => {
    if (error instanceof RepositoryError) {
      if (error.retryAfter) c.header('Retry-After', String(error.retryAfter))
      return c.json(
        { error: error.message, retryAfter: error.retryAfter },
        error.status,
      )
    }
    const failure =
      error instanceof AuthError
        ? error
        : new AuthError('authentication_unavailable')
    if (failure.status === 503) c.header('Retry-After', '5')
    return c.json({ error: failure.message }, failure.status)
  })

  /** Replace the current session atomically after either provider flow succeeds. */
  function establishSession(c: Context, tokens: Tokens, userId: string) {
    if (!config) throw new AuthError('auth_not_configured')
    const { encryptionKey } = config
    const id = randomBytes(32).toString('base64url')
    const idHash = hash(id)
    const expiresAt = Math.min(
      Date.now() + SESSION_TTL,
      tokens.refreshExpiresAt,
    )
    const previousId = cookieId(c, sessionCookie)
    db().exec('BEGIN IMMEDIATE')
    try {
      if (previousId)
        db()
          .prepare('DELETE FROM sessions WHERE id_hash = ?')
          .run(hash(previousId))
      db()
        .prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, NULL)')
        .run(
          idHash,
          userId,
          encrypt(tokens.access, encryptionKey, `${idHash}:access`),
          encrypt(tokens.refresh, encryptionKey, `${idHash}:refresh`),
          tokens.accessExpiresAt,
          tokens.refreshExpiresAt,
          expiresAt,
        )
      db().exec('COMMIT')
    } catch (error) {
      db().exec('ROLLBACK')
      throw error
    }
    setCookie(c, sessionCookie, id, {
      ...cookieOptions,
      maxAge: Math.floor((expiresAt - Date.now()) / 1000),
    })
    cleanup()
  }

  app.post('/auth/device/start', async (c) => {
    if (!device) return c.notFound()
    return c.json(await device.start())
  })

  app.post('/auth/device/poll', async (c) => {
    if (!device) return c.notFound()
    return c.json(
      await device.poll(async (tokens, signal) => {
        const user = await githubUser(tokens.access, signal)
        signal.throwIfAborted()
        establishSession(c, tokens, user.id)
        return user
      }),
    )
  })

  app.post('/auth/device/cancel', (c) => {
    if (!device) return c.notFound()
    return c.body(null, device.cancel() ? 204 : 409)
  })

  app.post('/auth/login', (c) => {
    if (config?.mode !== 'web') return c.notFound()
    cleanup()
    const previousBrowser = cookieId(c, flowCookie)
    if (previousBrowser)
      db()
        .prepare('DELETE FROM oauth_flows WHERE browser_hash = ?')
        .run(hash(previousBrowser))
    const state = randomBytes(32).toString('base64url')
    const browser = randomBytes(32).toString('base64url')
    const verifier = randomBytes(32).toString('base64url')
    db()
      .prepare('INSERT INTO oauth_flows VALUES (?, ?, ?, ?)')
      .run(
        hash(state),
        hash(browser),
        encrypt(verifier, config.encryptionKey, `${hash(state)}:pkce`),
        Date.now() + FLOW_TTL,
      )
    setCookie(c, flowCookie, browser, {
      ...cookieOptions,
      maxAge: FLOW_TTL / 1000,
    })
    const authorization = new URL('https://github.com/login/oauth/authorize')
    authorization.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.callback.href,
      state,
      prompt: 'select_account',
      scope: 'offline_access',
      code_challenge: hash(verifier),
      code_challenge_method: 'S256',
    }).toString()
    return c.redirect(authorization.href, 303)
  })

  app.get('/auth/callback', async (c) => {
    if (config?.mode !== 'web') return c.notFound()
    clearCookie(c, flowCookie)
    try {
      const state = c.req.queries('state')
      const browser = cookieId(c, flowCookie)
      if (
        !state ||
        state.length !== 1 ||
        !/^[A-Za-z0-9_-]{43}$/.test(state[0]) ||
        !browser
      ) {
        return c.redirect('/?auth_error=invalid_oauth_flow', 303)
      }
      // DELETE RETURNING consumes the browser-bound flow atomically before any network call.
      const flow = db()
        .prepare(
          `DELETE FROM oauth_flows
        WHERE state_hash = ? AND browser_hash = ? AND expires_at > ? RETURNING verifier`,
        )
        .get(hash(state[0]), hash(browser), Date.now()) as
        { verifier: string } | undefined
      if (!flow) return c.redirect('/?auth_error=invalid_oauth_flow', 303)
      if (c.req.query('error'))
        return c.redirect('/?auth_error=authorization_denied', 303)
      const codes = c.req.queries('code')
      if (!codes || codes.length !== 1 || !codes[0] || codes[0].length > 1024) {
        return c.redirect('/?auth_error=invalid_oauth_flow', 303)
      }
      const tokens = await exchange(config, {
        code: codes[0],
        redirect_uri: config.callback.href,
        code_verifier: decrypt(
          flow.verifier,
          config.encryptionKey,
          `${hash(state[0])}:pkce`,
        ),
      })
      const user = await githubUser(tokens.access)
      establishSession(c, tokens, user.id)
      return c.redirect('/', 303)
    } catch {
      return c.redirect('/?auth_error=authorization_failed', 303)
    }
  })

  app.on(
    ['GET', 'POST', 'PATCH', 'DELETE', 'PUT'],
    [
      '/auth/session',
      '/repositories',
      '/workspaces/:owner/:repo',
      '/repositories/:repositoryId/issues',
      '/repositories/:repositoryId/search',
      '/repositories/:repositoryId/config',
      '/repositories/:repositoryId/issues/:number',
      '/repositories/:repositoryId/issues/:number/comments',
      '/repositories/:repositoryId/issues/:number/comments/:commentId',
      '/repositories/:repositoryId/labels',
      '/repositories/:repositoryId/status-label-usage',
      '/repositories/:repositoryId/assignees',
    ],
    async (c) => {
      const writing = c.req.method !== 'GET'
      if (
        writing &&
        !(
          (c.req.method === 'PUT' &&
            /^\/api\/repositories\/[1-9]\d*\/config$/.test(c.req.path)) ||
          (c.req.method === 'POST' &&
            /^\/api\/repositories\/[1-9]\d*\/(issues|labels)$/.test(
              c.req.path,
            )) ||
          (c.req.method === 'POST' &&
            /^\/api\/repositories\/[1-9]\d*\/issues\/[1-9]\d*\/comments$/.test(
              c.req.path,
            )) ||
          (c.req.method === 'PATCH' &&
            /^\/api\/repositories\/[1-9]\d*\/issues\/[1-9]\d*$/.test(
              c.req.path,
            )) ||
          (['PATCH', 'DELETE'].includes(c.req.method) &&
            /^\/api\/repositories\/[1-9]\d*\/issues\/[1-9]\d*\/comments\/[1-9]\d*$/.test(
              c.req.path,
            ))
        )
      )
        return c.json({ error: 'Not found' }, 404)
      if (!config?.clientId) throw new AuthError('auth_not_configured')
      const id = cookieId(c, sessionCookie)
      if (!id) {
        clearCookie(c, sessionCookie)
        return c.json({ error: 'unauthorized' }, 401)
      }
      cleanup()
      const idHash = hash(id)
      const session = db()
        .prepare('SELECT * FROM sessions WHERE id_hash = ? AND expires_at > ?')
        .get(idHash, Date.now()) as Session | undefined
      if (!session) {
        clearCookie(c, sessionCookie)
        return c.json({ error: 'unauthorized' }, 401)
      }
      if (writing && c.req.header('X-Issuel-User') !== session.github_user_id)
        return c.json({ error: 'session_changed' }, 401)
      try {
        const token = await accessToken(session)
        const owner = c.req.param('owner')
        const repo = c.req.param('repo')
        const repositoryId = c.req.param('repositoryId')
        const issueNumber = c.req.param('number')
        const commentId = c.req.param('commentId')
        if (commentId !== undefined && !writing)
          return c.json({ error: 'Not found' }, 404)
        let result
        let status: 200 | 201 | 404 = 200
        if (repositoryId) {
          const state = c.req.query('state') ?? 'open'
          const page = c.req.query('page') ?? '1'
          const perPage =
            c.req.query('per_page') ?? (state === 'closed' ? '10' : '100')
          const requestedCategory = c.req.query('category')
          const category = defaultStatuses.find(
            (status) =>
              status.id === (requestedCategory ?? 'done') &&
              status.state === 'closed',
          )
          if (
            !/^[1-9]\d*$/.test(repositoryId) ||
            !Number.isSafeInteger(Number(repositoryId)) ||
            (issueNumber !== undefined &&
              (!/^[1-9]\d*$/.test(issueNumber) ||
                !Number.isSafeInteger(Number(issueNumber)))) ||
            (commentId !== undefined &&
              (!/^[1-9]\d*$/.test(commentId) ||
                !Number.isSafeInteger(Number(commentId)))) ||
            (state !== 'open' && state !== 'closed') ||
            !/^[1-9]\d*$/.test(page) ||
            !Number.isSafeInteger(Number(page)) ||
            !/^[1-9]\d*$/.test(perPage) ||
            Number(perPage) > 100 ||
            (state === 'open' ? requestedCategory !== undefined : !category) ||
            (state === 'closed' &&
              (Number(page) - 1) * Number(perPage) >= 1000) ||
            ['state', 'page', 'per_page', 'category'].some(
              (parameter) => (c.req.queries(parameter)?.length ?? 0) > 1,
            )
          )
            return c.json({ error: 'invalid_issue_parameters' }, 400)
          const discovery = await repositoriesForSession(idHash, token, writing)
          const repository = discovery.repositories.find(
            (item) => String(item.id) === repositoryId,
          )
          if (!repository) return c.json({ error: 'workspace_not_found' }, 404)
          if (c.req.path.endsWith('/config')) {
            if (
              !repository.installations.some((installation) =>
                ['read', 'write'].includes(installation.permissions.contents),
              )
            )
              return c.json({ error: 'contents_read_required' }, 403)
            if (
              writing &&
              (!repository.permissions.push ||
                !repository.installations.some(
                  (installation) =>
                    installation.permissions.contents === 'write',
                ))
            )
              return c.json({ error: 'contents_write_required' }, 403)
            if (
              writing &&
              !c.req.header('Content-Type')?.startsWith('application/json')
            )
              return c.json({ error: 'config_mapping_invalid' }, 400)
            const config = writing
              ? await saveRepositoryConfig(
                  token,
                  repository.id,
                  await c.req.json().catch(() => null),
                )
              : await readRepositoryConfig(token, repository.id)
            // Only mapping metadata leaves the server; unrelated YAML stays private.
            return c.json({
              userId: session.github_user_id,
              repositoryId: repository.id,
              mapping: config.mapping,
              sha: config.sha,
              branch: config.branch,
              validationErrors: config.validationErrors,
            })
          }
          if (
            !repository.installations.some((installation) =>
              ['read', 'write'].includes(installation.permissions.issues),
            )
          ) {
            return c.json({ error: 'github_forbidden' }, 403)
          }
          if (writing) {
            if (
              !repository.permissions.push ||
              !repository.installations.some(
                (installation) => installation.permissions.issues === 'write',
              )
            )
              return c.json({ error: 'issues_write_required' }, 403)
            const isLabelCreate = c.req.path.endsWith('/labels')
            if (!c.req.header('Content-Type')?.startsWith('application/json')) {
              return isLabelCreate
                ? c.json({ error: 'invalid_label_write' }, 422)
                : c.json({ error: 'invalid_issue_write' }, 400)
            }
            const input: unknown = await c.req.json().catch(() => null)
            if (isLabelCreate) status = 201
            result = {
              ...(isLabelCreate
                ? {
                    label: await createRepositoryLabel(
                      token,
                      repository,
                      input,
                    ),
                  }
                : commentId !== undefined
                  ? {
                      ...(await changeIssueComment(
                        token,
                        session.github_user_id,
                        repository.id,
                        Number(issueNumber),
                        Number(commentId),
                        input,
                        c.req.method === 'DELETE',
                      )),
                      number: Number(issueNumber),
                    }
                  : c.req.path.endsWith('/comments')
                    ? {
                        comment: await createIssueComment(
                          token,
                          repository.id,
                          Number(issueNumber),
                          input,
                        ),
                        number: Number(issueNumber),
                      }
                    : {
                        issue:
                          issueNumber === undefined
                            ? await createIssue(token, repository.id, input)
                            : await updateIssue(
                                token,
                                repository.id,
                                Number(issueNumber),
                                input,
                              ),
                      }),
              userId: session.github_user_id,
              repositoryId: repository.id,
            }
          } else if (c.req.path.endsWith('/search')) {
            if (
              ['q', 'status', 'label', 'sort', 'page'].some(
                (parameter) => (c.req.queries(parameter)?.length ?? 0) > 1,
              ) ||
              ['state', 'category', 'per_page'].some(
                (parameter) => c.req.query(parameter) !== undefined,
              )
            )
              return c.json({ error: 'invalid_search_parameters' }, 422)
            result = {
              ...(await readIssueSearch(
                token,
                repository.id,
                c.req.query('q') ?? '',
                c.req.query('status') ?? 'all',
                c.req.query('label') ?? '',
                c.req.query('sort') ?? 'updated',
                Number(page),
              )),
              userId: session.github_user_id,
              repositoryId: repository.id,
            }
          } else if (c.req.path.endsWith('/status-label-usage')) {
            result = {
              unusedLabels: await readUnusedStatusLabels(
                token,
                repository,
                c.req.queries('label') ?? [],
              ),
              userId: session.github_user_id,
              repositoryId: repository.id,
            }
          } else if (
            c.req.path.endsWith('/labels') ||
            c.req.path.endsWith('/assignees')
          ) {
            result = {
              ...(await readIssueOptions(
                token,
                repository.id,
                c.req.path.endsWith('/labels') ? 'labels' : 'assignees',
              )),
              userId: session.github_user_id,
              repositoryId: repository.id,
            }
          } else if (issueNumber !== undefined) {
            if (c.req.path.endsWith('/comments')) {
              result = {
                ...(await readIssueComments(
                  token,
                  repository.id,
                  Number(issueNumber),
                  c.req.query('page') === undefined ? undefined : Number(page),
                  Number(perPage),
                )),
                userId: session.github_user_id,
                repositoryId: repository.id,
                number: Number(issueNumber),
              }
            } else {
              result = {
                issue: await readIssueDetail(
                  token,
                  repository.id,
                  Number(issueNumber),
                ),
                userId: session.github_user_id,
                repositoryId: repository.id,
              }
            }
          } else {
            const sort = c.req.query('sort') ?? 'updated'
            if (
              (sort !== 'updated' &&
                sort !== 'created-desc' &&
                sort !== 'created-asc') ||
              (state === 'open' && sort !== 'updated') ||
              (c.req.queries('sort')?.length ?? 0) > 1
            )
              return c.json({ error: 'invalid_issue_parameters' }, 400)
            const issues = await readIssues(
              token,
              repository,
              state,
              Number(page),
              Number(perPage),
              state === 'closed' && category?.state === 'closed'
                ? category.id
                : undefined,
              sort,
            )
            result = {
              ...issues,
              userId: session.github_user_id,
              repositoryId: repository.id,
              state,
            }
          }
        } else if ((owner && repo) || c.req.path.endsWith('/repositories')) {
          const discovery = await repositoriesForSession(
            idHash,
            token,
            c.req.path.endsWith('/repositories'),
          )
          result = { ...discovery, userId: session.github_user_id }
          if (owner && repo) {
            const repository = await resolveWorkspace(
              token,
              discovery.repositories,
              owner,
              repo,
              c.req.query('repositoryId'),
            )
            result = {
              ...result,
              repository,
              error: repository ? null : 'workspace_not_found',
            }
            if (!repository) status = 404
          }
        } else {
          const user = await githubUser(token)
          if (user.id !== session.github_user_id)
            throw new AuthError('reauthentication_required', 401)
          result = { user, expiresAt: session.expires_at }
        }
        // Logout or expiry during an upstream request must not restore a session in the response.
        if (
          !db()
            .prepare(
              'SELECT 1 FROM sessions WHERE id_hash = ? AND expires_at > ?',
            )
            .get(idHash, Date.now())
        ) {
          throw new AuthError('unauthorized', 401)
        }
        return c.json(result, status)
      } catch (error) {
        if (
          error instanceof RepositoryError &&
          [401, 403, 404].includes(error.status)
        )
          repositoryAccess.delete(idHash)
        if (
          (error instanceof AuthError || error instanceof RepositoryError) &&
          error.status === 401
        ) {
          // An older request may receive 401 after another request has rotated its token.
          const removed = db()
            .prepare(
              `DELETE FROM sessions
          WHERE id_hash = ? AND access_token = ? AND refresh_started_at IS NULL`,
            )
            .run(idHash, session.access_token)
          if (
            !removed.changes &&
            db()
              .prepare(
                'SELECT 1 FROM sessions WHERE id_hash = ? AND expires_at > ?',
              )
              .get(idHash, Date.now())
          ) {
            throw new AuthError('refresh_in_progress')
          }
          clearCookie(c, sessionCookie)
        }
        throw error
      }
    },
  )

  app.post('/auth/logout', (c) => {
    device?.cancel()
    const id = cookieId(c, sessionCookie)
    if (id) repositoryAccess.delete(hash(id))
    if (id) db().prepare('DELETE FROM sessions WHERE id_hash = ?').run(hash(id))
    const browser = cookieId(c, flowCookie)
    if (browser)
      db()
        .prepare('DELETE FROM oauth_flows WHERE browser_hash = ?')
        .run(hash(browser))
    clearCookie(c, sessionCookie)
    clearCookie(c, flowCookie)
    return c.body(null, 204)
  })

  return {
    app,
    cancelSignIn: () => device?.cancel(),
    close() {
      closed = true
      device?.cancel()
      repositoryAccess.clear()
      database?.close()
      database = undefined
    },
  }
}
