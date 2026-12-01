import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Button } from '@/components/ui/button'
import { FeedbackAlert } from '@/components/ui/feedback-alert'
import { LanguageSelect } from '@/components/language-select'
import { notificationManager, notify } from '@/lib/notify'

const WorkspaceSelector = lazy(() =>
  import('@/components/workspace-selector').then((module) => ({
    default: module.WorkspaceSelector,
  })),
)

type User = { id: string; login: string; name: string | null }

/** Recover sessions and load the repository workspace only after authentication succeeds. */
export default function App() {
  const { t } = useTranslation()
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
          },
        },
      }),
  )
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionChecked, setSessionChecked] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [failedAvatarId, setFailedAvatarId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [configured, setConfigured] = useState(true)
  const [callbackError] = useState(() =>
    new URL(window.location.href).searchParams.get('auth_error'),
  )

  useEffect(() => {
    const controller = new AbortController()
    const retryDeadline = performance.now() + 70_000
    let retries = 0
    let retryTimer: number | undefined
    const url = new URL(window.location.href)
    if (callbackError) {
      url.searchParams.delete('auth_error')
      window.history.replaceState(
        null,
        '',
        `${url.pathname}${url.search}${url.hash}`,
      )
    }

    /** Retry only an active refresh, respecting Retry-After without treating outages as logout. */
    async function restoreSession() {
      if (controller.signal.aborted) return
      let retrying = false
      try {
        const response = await fetch('/api/auth/session', {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15_000),
          ]),
          cache: 'no-store',
        })
        if (controller.signal.aborted) return
        if (response.status === 401) {
          setSessionChecked(true)
          setError(
            callbackError
              ? 'GitHub authorization was cancelled, expired, or unsuccessful. Please connect again.'
              : null,
          )
          return
        }
        const data = await response.json()
        if (controller.signal.aborted) return
        if (!response.ok) {
          if (data.error === 'auth_not_configured') {
            setConfigured(false)
            setError(
              'GitHub authentication is not configured. Ask the server administrator to check the runtime settings in README.',
            )
            return
          }
          if (response.status === 503 && data.error === 'refresh_in_progress') {
            const retryAfter = response.headers.get('Retry-After')
            const requestedDelay =
              retryAfter === null
                ? 5000
                : /^\d+$/.test(retryAfter)
                  ? Number(retryAfter) * 1000
                  : Date.parse(retryAfter) - Date.now()
            const delay =
              Number.isFinite(requestedDelay) && requestedDelay >= 0
                ? Math.max(1000, requestedDelay)
                : 5000
            if (retries < 14 && performance.now() + delay <= retryDeadline) {
              retries++
              retrying = true
              setError(
                'Your session is being refreshed. Retrying automatically…',
              )
              retryTimer = window.setTimeout(() => void restoreSession(), delay)
            } else {
              setError(
                'Session refresh is taking too long. Try again or connect GitHub again.',
              )
            }
            return
          }
          throw new Error('Session unavailable')
        }
        if (
          !data.user ||
          typeof data.user.id !== 'string' ||
          typeof data.user.login !== 'string'
        ) {
          throw new Error('Invalid session response')
        }
        setUser(data.user)
        setSessionChecked(true)
        setError(
          callbackError
            ? 'GitHub authorization did not complete. Your previous session is still connected.'
            : null,
        )
      } catch {
        if (!controller.signal.aborted)
          setError('Unable to check your session. Please try again shortly.')
      } finally {
        if (!retrying && !controller.signal.aborted) setLoading(false)
      }
    }

    void restoreSession()
    return () => {
      controller.abort()
      window.clearTimeout(retryTimer)
    }
  }, [callbackError])

  /** Clear private cached issues and return to login when a protected read rejects the session. */
  const handleSessionExpired = useCallback(() => {
    queryClient.clear()
    notificationManager.close()
    setUser(null)
    setError(
      'Your GitHub session expired or was revoked. Connect GitHub again to continue.',
    )
  }, [queryClient])

  /** Confirm draft disposal before invalidating the session and clearing private cached content. */
  async function logout() {
    if (
      !window.dispatchEvent(
        new Event('issuel:before-discard', { cancelable: true }),
      )
    )
      return
    setLoggingOut(true)
    setError(null)
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Logout failed')
      queryClient.clear()
      notificationManager.close()
      setUser(null)
    } catch {
      notify.error(
        'Logout failed',
        undefined,
        'Unable to log out. Your session may still be active; please try again.',
      )
    } finally {
      setLoggingOut(false)
    }
  }

  if (loading || !sessionChecked) {
    return (
      <main
        className="flex min-h-svh items-center justify-center bg-background bg-[radial-gradient(ellipse_at_center,var(--card)_0%,var(--background)_65%)] p-6 text-foreground"
        aria-busy={loading}
      >
        {/* Session resolution precedes both login and repository content */}
        <div
          className="max-w-sm text-center"
          role={loading ? 'status' : undefined}
        >
          <h1 className="text-[28px] font-semibold tracking-[-0.06em]">
            Issuel
          </h1>
          {loading ? (
            <>
              <span
                aria-hidden="true"
                className="relative mx-auto mt-5 block h-0.5 w-12 overflow-hidden rounded-full bg-foreground/10"
              >
                <span className="absolute inset-y-0 left-1/3 w-1/3 rounded-full bg-foreground/60 motion-safe:animate-[issuel-loading_1.6s_ease-in-out_infinite]" />
              </span>
              <span className="sr-only">{t('Checking your session')}</span>
              {error && (
                <p className="mt-4 text-sm text-muted-foreground">{t(error)}</p>
              )}
            </>
          ) : (
            <FeedbackAlert
              className="mt-4 text-left"
              title={t('Unable to open Issuel')}
              description={t(
                error ?? 'Your session could not be checked. Please retry.',
              )}
            >
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => window.location.reload()}
                >
                  {t('Try again')}
                </Button>
                <form method="post" action="/api/auth/login">
                  <Button type="submit" disabled={!configured}>
                    {t('Connect GitHub')}
                  </Button>
                </form>
              </div>
            </FeedbackAlert>
          )}
        </div>
      </main>
    )
  }

  if (user) {
    return (
      <div className="min-h-svh bg-background text-foreground">
        {/* Account and session actions */}
        <header className="sticky top-0 z-20 flex min-h-14 flex-wrap items-center gap-3 border-b bg-background px-4 py-2">
          <span className="text-sm font-semibold tracking-tight">Issuel</span>
          <div className="ml-auto flex items-center gap-3">
            {/* Language menu */}
            <LanguageSelect />

            {/* Avatar and account actions */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  aria-label={loggingOut ? t('Logging out…') : `@${user.login}`}
                  aria-busy={loggingOut}
                  title={`@${user.login}`}
                  disabled={loggingOut}
                  className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted p-0 outline-none ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-foreground/25 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:ring-2 data-[state=open]:ring-ring disabled:pointer-events-none disabled:opacity-50"
                >
                  <span
                    aria-hidden="true"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    {user.login.slice(0, 1).toUpperCase()}
                  </span>
                  {failedAvatarId !== user.id && (
                    <img
                      src={`https://avatars.githubusercontent.com/u/${encodeURIComponent(user.id)}?s=64`}
                      alt=""
                      className="absolute inset-0 size-full rounded-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={() => setFailedAvatarId(user.id)}
                    />
                  )}
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  side="bottom"
                  align="end"
                  sideOffset={8}
                  collisionPadding={8}
                  aria-label={`@${user.login}`}
                  className="z-50 min-w-36 rounded-md border bg-card p-1 text-card-foreground shadow-lg outline-none"
                >
                  <DropdownMenu.Item
                    disabled={loggingOut}
                    onSelect={() => void logout()}
                    className="flex cursor-pointer select-none items-center rounded-sm px-3 py-2 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                  >
                    {t(loggingOut ? 'Logging out…' : 'Logout')}
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
          {error && (
            <FeedbackAlert
              className="w-full"
              variant="warning"
              title={t('GitHub authorization incomplete')}
              description={t(error)}
            />
          )}
        </header>

        {/* User-scoped repository routing */}
        {!loggingOut && (
          <QueryClientProvider client={queryClient}>
            <Suspense
              fallback={
                <p role="status" className="p-6 text-sm text-muted-foreground">
                  {t('Loading workspace…')}
                </p>
              }
            >
              <WorkspaceSelector
                key={user.id}
                userId={user.id}
                onSessionExpired={handleSessionExpired}
              />
            </Suspense>
          </QueryClientProvider>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-svh bg-background text-foreground">
      {/* Header */}
      <header className="border-b">
        <div className="mx-auto flex h-20 max-w-5xl items-center gap-3 px-6">
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-lg bg-primary text-lg font-semibold text-primary-foreground"
          >
            i
          </span>
          <span className="text-lg font-semibold tracking-tight">Issuel</span>
          <span className="ml-auto text-xs font-medium text-muted-foreground">
            {t('GITHUB ISSUES CLIENT')}
          </span>
          <LanguageSelect />
        </div>
      </header>

      {/* Introduction */}
      <main className="mx-auto max-w-5xl px-6 py-16 sm:py-24">
        <p className="mb-5 text-xs font-semibold tracking-widest text-muted-foreground">
          {t('A FOCUSED WORKSPACE')}
        </p>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          {t('A little more clarity.')}
          <br />
          {t('A little less issue.')}
        </h1>
        <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground">
          {t(
            'A simpler way to work with GitHub Issues. Connect your GitHub account to get started.',
          )}
        </p>

        {/* GitHub authentication */}
        <section
          aria-labelledby="connection-heading"
          className="mt-12 max-w-xl rounded-xl border bg-card p-6 text-card-foreground shadow-sm sm:p-8"
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="size-2 rounded-full bg-muted-foreground"
            />
            <h2 id="connection-heading" className="font-semibold">
              {t('Connect your workspace')}
            </h2>
          </div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {t('Sign in securely with your GitHub account.')}
          </p>
          <p
            role="status"
            aria-live="polite"
            className="mt-5 min-h-6 text-sm text-muted-foreground"
          >
            {t(
              loading
                ? 'Checking your session…'
                : 'Your GitHub tokens stay on the server.',
            )}
          </p>

          {/* Authentication errors */}
          {error && (
            <FeedbackAlert
              className="mt-3"
              title={t('GitHub connection needs attention')}
              description={t(error)}
            />
          )}

          {/* Authentication actions */}
          <div className="mt-5 flex gap-3">
            <form method="post" action="/api/auth/login">
              <Button type="submit" disabled={loading || !configured}>
                {t('Connect GitHub')}
              </Button>
            </form>
            {error && !loading && (
              <Button
                variant="outline"
                onClick={() => window.location.reload()}
              >
                {t('Try again')}
              </Button>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mx-auto max-w-5xl px-6 pb-8 text-xs text-muted-foreground">
        {t('Issuel · Made for focus.')}
      </footer>
    </div>
  )
}
