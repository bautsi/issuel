import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { FeedbackAlert } from '@/components/ui/feedback-alert'
import { LanguageSelect } from '@/components/language-select'
import { DeviceSignIn } from '@/components/device-sign-in'
import { DesktopGitHubSetup } from '@/components/desktop-github-setup'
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
  const [error, setError] = useState<string | null>(null)
  const [configured, setConfigured] = useState(true)
  const [desktop, setDesktop] = useState(false)
  const [editingDesktopApp, setEditingDesktopApp] = useState(false)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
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
        const deviceMode = response.headers.get('X-Issuel-Auth') === 'device'
        setDesktop(deviceMode)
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
            if (deviceMode) setSessionChecked(true)
            else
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
        className="flex min-h-svh items-center justify-center bg-background p-6 text-foreground"
        aria-busy={loading}
      >
        {/* Session resolution precedes both login and repository content */}
        <div
          className="max-w-sm text-center"
          role={loading ? 'status' : undefined}
        >
          <img
            src="/issuel.svg"
            alt=""
            width="40"
            height="40"
            className="mx-auto mb-3"
          />
          <h1 className="text-2xl font-semibold tracking-tight">Issuel</h1>
          {loading ? (
            <>
              <Spinner className="mx-auto mt-5 text-primary" />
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
                {desktop ? (
                  <DeviceSignIn disabled={!configured} />
                ) : (
                  <form method="post" action="/api/auth/login">
                    <Button type="submit" disabled={!configured}>
                      {t('Connect GitHub')}
                    </Button>
                  </form>
                )}
              </div>
            </FeedbackAlert>
          )}
        </div>
      </main>
    )
  }

  if (user) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
        {/* Account and session actions */}
        <header className="relative z-20 flex min-h-(--app-header-height) shrink-0 flex-wrap items-center gap-3 border-b bg-sidebar px-4 py-1.5">
          <span className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight">
            <img src="/issuel.svg" alt="" width="24" height="24" />
            Issuel
          </span>
          <div className="ml-auto flex items-center gap-3">
            {/* Language menu */}
            <LanguageSelect />

            {/* Avatar and account actions */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={loggingOut ? t('Logging out…') : `@${user.login}`}
                  aria-busy={loggingOut}
                  title={`@${user.login}`}
                  disabled={loggingOut}
                  className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted p-0 outline-none ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-foreground/25 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:ring-2 data-[state=open]:ring-ring disabled:pointer-events-none disabled:opacity-50"
                >
                  <Avatar className="size-full">
                    <AvatarImage
                      src={`https://avatars.githubusercontent.com/u/${encodeURIComponent(user.id)}?s=64`}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
                    <AvatarFallback aria-hidden="true">
                      {user.login.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="bottom"
                align="end"
                sideOffset={8}
                collisionPadding={8}
                aria-label={`@${user.login}`}
                className="min-w-36"
              >
                <DropdownMenuItem
                  disabled={loggingOut}
                  onSelect={() => void logout()}
                  className="cursor-pointer"
                >
                  {t(loggingOut ? 'Logging out…' : 'Logout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <div
          ref={scrollContainerRef}
          className="app-scroll min-h-0 flex-1 [container-type:size]"
        >
          {error && (
            <FeedbackAlert
              className="mx-4 mt-3"
              variant="warning"
              title={t('GitHub authorization incomplete')}
              description={t(error)}
            />
          )}

          {/* User-scoped repository routing */}
          {!loggingOut && (
            <QueryClientProvider client={queryClient}>
              <Suspense
                fallback={
                  <p
                    role="status"
                    className="flex items-center gap-2 p-6 text-sm text-muted-foreground"
                  >
                    <Spinner />
                    {t('Loading workspace…')}
                  </p>
                }
              >
                <WorkspaceSelector
                  key={user.id}
                  userId={user.id}
                  onSessionExpired={handleSessionExpired}
                  scrollContainerRef={scrollContainerRef}
                />
              </Suspense>
            </QueryClientProvider>
          )}
        </div>
      </div>
    )
  }

  const showSetup = desktop && (!configured || editingDesktopApp)
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="relative z-20 flex min-h-(--app-header-height) shrink-0 items-center justify-end border-b bg-sidebar px-4">
        <LanguageSelect />
      </header>
      <main className="app-scroll grid min-h-0 flex-1 place-items-center px-5 py-10">
        <section
          aria-labelledby="connection-heading"
          className={showSetup ? 'w-full max-w-xl' : 'w-full max-w-sm'}
        >
          <img
            src="/issuel.svg"
            alt=""
            width="48"
            height="48"
            className="mb-5"
          />
          <h1
            id="connection-heading"
            className="text-3xl font-semibold tracking-tight"
          >
            {showSetup ? t('Set up GitHub') : 'Issuel'}
          </h1>
          {showSetup ? (
            <DesktopGitHubSetup
              onSaved={() => {
                setConfigured(true)
                setEditingDesktopApp(false)
                setError(null)
              }}
              onCancel={
                configured ? () => setEditingDesktopApp(false) : undefined
              }
            />
          ) : (
            <>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {t(
                  'Connect your GitHub account to open your repositories and issues.',
                )}
              </p>
              {error && (
                <FeedbackAlert
                  className="mt-4"
                  title={t('GitHub connection needs attention')}
                  description={t(error)}
                />
              )}
              <div className="mt-6 flex flex-wrap gap-2">
                {desktop ? (
                  <DeviceSignIn
                    disabled={!configured}
                    onConfigure={() => setEditingDesktopApp(true)}
                  />
                ) : (
                  <form method="post" action="/api/auth/login">
                    <Button type="submit" disabled={!configured}>
                      <LogIn aria-hidden="true" />
                      {t('Connect GitHub')}
                    </Button>
                  </form>
                )}
                {error && (
                  <Button
                    variant="outline"
                    onClick={() => window.location.reload()}
                  >
                    {t('Try again')}
                  </Button>
                )}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
