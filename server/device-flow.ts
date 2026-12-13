import {
  AuthError,
  oauthPost,
  readTokens,
  responseObject,
  validSeconds,
  type Tokens,
} from './github-auth.ts'

const verificationUrl = 'https://github.com/login/device'

/** Keep the provider device code and any issued tokens in the main process. */
export function createDeviceFlow(clientId: string) {
  type Attempt = {
    controller: AbortController
    ready: Promise<DeviceCode>
    code?: DeviceCode
    polling: boolean
    tokens?: Tokens
  }
  type DeviceCode = {
    deviceCode: string
    userCode: string
    expiresAt: number
    interval: number
    nextPoll: number
    networkDelay: number
  }
  let active: Attempt | undefined

  function cancel() {
    const cancelled = Boolean(active)
    active?.controller.abort()
    active = undefined
    return cancelled
  }

  async function requestCode(signal: AbortSignal): Promise<DeviceCode> {
    const started = performance.now()
    const response = await oauthPost(
      'device',
      { client_id: clientId, scope: 'offline_access' },
      signal,
    ).catch(() => {
      throw new AuthError('github_unavailable')
    })
    const data = await responseObject(response)
    if (data.error === 'device_flow_disabled')
      throw new AuthError('device_flow_disabled')
    if (
      !response.ok ||
      typeof data.device_code !== 'string' ||
      !/^[A-Za-z0-9]{40}$/.test(data.device_code) ||
      typeof data.user_code !== 'string' ||
      !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(data.user_code) ||
      data.verification_uri !== verificationUrl ||
      !validSeconds(data.expires_in, 3600) ||
      !validSeconds(data.interval, data.expires_in)
    )
      throw new AuthError('github_authorization_failed')
    const interval = data.interval * 1000
    return {
      deviceCode: data.device_code,
      userCode: data.user_code,
      expiresAt: started + data.expires_in * 1000,
      interval,
      nextPoll: performance.now() + interval,
      networkDelay: 0,
    }
  }

  async function start() {
    if (active?.code && active.code.expiresAt <= performance.now()) cancel()
    if (!active) {
      const controller = new AbortController()
      active = {
        controller,
        ready: requestCode(controller.signal),
        polling: false,
      }
    }
    const attempt = active
    try {
      const code = await attempt.ready
      if (active !== attempt) throw new AuthError('device_cancelled')
      attempt.code = code
      return {
        userCode: code.userCode,
        verificationUrl,
        expiresInMs: Math.ceil(code.expiresAt - performance.now()),
        retryAfterMs: Math.max(
          250,
          Math.ceil(code.nextPoll - performance.now()),
        ),
      }
    } catch (error) {
      if (active === attempt) cancel()
      throw error
    }
  }

  async function poll<T>(
    authorize: (tokens: Tokens, signal: AbortSignal) => Promise<T>,
  ) {
    const attempt = active
    const code = attempt?.code
    if (!attempt || !code) return { status: 'expired' } as const
    const now = performance.now()
    if (code.expiresAt <= now) {
      cancel()
      return { status: 'expired' } as const
    }
    const pending = (network = false) => ({
      status: network ? ('network' as const) : ('pending' as const),
      retryAfterMs: Math.max(
        250,
        Math.ceil(Math.min(code.nextPoll, code.expiresAt) - performance.now()),
      ),
    })
    if (attempt.polling || code.nextPoll > now) return pending()
    attempt.polling = true
    code.nextPoll = now + code.interval
    const signal = attempt.controller.signal
    try {
      if (!attempt.tokens) {
        const startedAt = Date.now()
        const response = await oauthPost(
          'token',
          {
            client_id: clientId,
            device_code: code.deviceCode,
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          },
          signal,
        )
        if (response.status === 429 || response.status >= 500) {
          const retryAfter = response.headers.get('Retry-After')
          if (retryAfter) {
            const delay = /^\d+$/.test(retryAfter)
              ? Number(retryAfter) * 1000
              : Date.parse(retryAfter) - Date.now()
            if (Number.isFinite(delay) && delay > 0)
              code.nextPoll = Math.max(code.nextPoll, performance.now() + delay)
          }
          throw new AuthError('github_unavailable')
        }
        const data = await responseObject(response)
        signal.throwIfAborted()
        code.networkDelay = 0
        if (data.error === 'authorization_pending') return pending()
        if (data.error === 'slow_down') {
          code.interval = Math.max(
            code.interval + 5000,
            validSeconds(data.interval) ? data.interval * 1000 : 0,
          )
          code.nextPoll = performance.now() + code.interval
          return pending()
        }
        if (!response.ok || data.error) {
          cancel()
          if (data.error === 'access_denied')
            return { status: 'denied' } as const
          if (['expired_token', 'token_expired'].includes(String(data.error)))
            return { status: 'expired' } as const
          return { status: 'failed' } as const
        }
        attempt.tokens = readTokens(data, startedAt)
      }
      const user = await authorize(attempt.tokens, signal)
      if (active === attempt) cancel()
      return { status: 'connected', user } as const
    } catch (error) {
      if (signal.aborted) return { status: 'cancelled' } as const
      if (
        error instanceof AuthError &&
        error.message !== 'github_unavailable'
      ) {
        cancel()
        return {
          status:
            error.message === 'expiring_tokens_required'
              ? ('expiring_tokens_required' as const)
              : ('failed' as const),
        }
      }
      code.networkDelay = Math.min(
        60_000,
        Math.max(5000, code.networkDelay * 2),
      )
      code.nextPoll = Math.max(
        code.nextPoll,
        performance.now() + Math.max(code.interval, code.networkDelay),
      )
      return pending(true)
    } finally {
      attempt.polling = false
    }
  }

  return { start, poll, cancel }
}
