import { githubFetch } from './logging.ts'

const REQUEST_TIMEOUT = 10_000

export type Tokens = {
  access: string
  refresh: string
  accessExpiresAt: number
  refreshExpiresAt: number
}

/** Carry only an allowlisted failure code, never provider bodies or credentials. */
export class AuthError extends Error {
  readonly status: 401 | 503

  constructor(code: string, status: 401 | 503 = 503) {
    super(code)
    this.status = status
  }
}

export async function responseObject(response: Response) {
  const data: unknown = await response.json().catch(() => null)
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AuthError('github_unavailable')
  }
  return data as Record<string, unknown>
}

export async function oauthPost(
  endpoint: 'device' | 'token',
  fields: Record<string, string>,
  cancellation?: AbortSignal,
) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT)
  return githubFetch(
    endpoint === 'device'
      ? 'https://github.com/login/device/code'
      : 'https://github.com/login/oauth/access_token',
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(fields),
      signal: cancellation ? AbortSignal.any([timeout, cancellation]) : timeout,
      redirect: 'error',
    },
  )
}

export function readTokens(
  data: Record<string, unknown>,
  startedAt: number,
): Tokens {
  const { access_token, refresh_token, expires_in, refresh_token_expires_in } =
    data
  if (
    typeof access_token !== 'string' ||
    !access_token ||
    typeof refresh_token !== 'string' ||
    !refresh_token ||
    data.token_type !== 'bearer' ||
    !validSeconds(expires_in) ||
    !validSeconds(refresh_token_expires_in)
  )
    throw new AuthError('expiring_tokens_required')
  return {
    access: access_token,
    refresh: refresh_token,
    accessExpiresAt: startedAt + expires_in * 1000,
    refreshExpiresAt: startedAt + refresh_token_expires_in * 1000,
  }
}

export function validSeconds(
  value: unknown,
  max = 31_536_000,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= max
  )
}
