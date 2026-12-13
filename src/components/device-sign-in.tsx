import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LogIn } from 'lucide-react'
import deviceFlowScreenshot from '@/assets/github-setup/device-flow.webp?url&no-inline'
import { GuideScreenshot } from '@/components/guide-screenshot'
import { Button } from '@/components/ui/button'
import { FeedbackAlert } from '@/components/ui/feedback-alert'

const verificationUrl = 'https://github.com/login/device'
const errors = {
  denied: 'GitHub authorization was declined. Connect again to get a new code.',
  expired: 'This code has expired. Connect again to get a new code.',
  expiring_tokens_required:
    'GitHub did not issue a refreshable token. Ask the GitHub App maintainer to enable token expiration.',
  device_flow_disabled: 'Device Flow is disabled for this GitHub App.',
  github_unavailable:
    'Unable to reach GitHub. Check your connection and try again.',
  copy_failed: 'Unable to copy the code. Select the code and copy it manually.',
  unknown: 'GitHub authorization could not be completed. Please try again.',
}
type DeviceError = keyof typeof errors

function deviceError(value: unknown): DeviceError {
  return typeof value === 'string' && Object.hasOwn(errors, value)
    ? (value as DeviceError)
    : 'unknown'
}

type Code = { userCode: string; retryAfterMs: number; expiresAt: number }

async function request(
  action: 'start' | 'poll' | 'cancel',
  signal?: AbortSignal,
) {
  const timeout = AbortSignal.timeout(action === 'poll' ? 25_000 : 15_000)
  return fetch(`/api/auth/device/${action}`, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
}

export function DeviceSignIn({
  disabled,
  onConfigure,
}: {
  disabled: boolean
  onConfigure?: () => void
}) {
  const { t } = useTranslation()
  const [code, setCode] = useState<Code | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<DeviceError | null>(null)
  const [retrying, setRetrying] = useState(false)

  useEffect(() => {
    if (!code) return
    const { expiresAt, retryAfterMs } = code
    const controller = new AbortController()
    let timer = 0

    function schedule(delay: number) {
      timer = window.setTimeout(
        () => void poll(),
        Math.min(delay, expiresAt - performance.now()),
      )
    }

    async function poll() {
      if (performance.now() >= expiresAt) {
        setCode(null)
        setError('expired')
        return
      }
      try {
        const response = await request('poll', controller.signal)
        const result = await response.json()
        if (controller.signal.aborted) return
        if (response.ok && result.status === 'connected') {
          window.location.reload()
        } else if (
          response.ok &&
          ['pending', 'network'].includes(result.status)
        ) {
          setRetrying(result.status === 'network')
          schedule(result.retryAfterMs)
        } else {
          setCode(null)
          setError(deviceError(result.status))
        }
      } catch {
        if (controller.signal.aborted) return
        setRetrying(true)
        schedule(5000)
      }
    }

    schedule(retryAfterMs)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [code])

  async function start() {
    setBusy(true)
    setError(null)
    setRetrying(false)
    setCopied(false)
    try {
      const response = await request('start')
      const result = await response.json()
      if (
        !response.ok ||
        !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(result.userCode) ||
        result.verificationUrl !== verificationUrl
      ) {
        setError(deviceError(result.error))
        return
      }
      setCode({
        userCode: result.userCode,
        retryAfterMs: result.retryAfterMs,
        expiresAt: performance.now() + result.expiresInMs,
      })
    } catch {
      setError('github_unavailable')
    } finally {
      setBusy(false)
    }
  }

  async function cancel() {
    setBusy(true)
    setCode(null)
    setError(null)
    try {
      const response = await request('cancel')
      // The last poll may have completed while the user pressed Cancel.
      if (response.status === 409) window.location.reload()
      else if (!response.ok) setError('unknown')
    } catch {
      setError('unknown')
    } finally {
      setBusy(false)
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setError('copy_failed')
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <FeedbackAlert
          title={t('GitHub connection needs attention')}
          description={t(errors[error])}
        />
      )}
      {error === 'device_flow_disabled' && (
        <div className="space-y-2">
          <p className="text-sm leading-6 text-muted-foreground">
            {t(
              'In your App’s General settings, check Enable Device Flow and save if it is off.',
            )}{' '}
            {t('After saving, select Connect GitHub again.')}
          </p>
          <a
            href="https://github.com/settings/apps"
            target="_blank"
            rel="noreferrer"
            className="inline-block text-sm font-medium text-foreground underline underline-offset-4"
          >
            {t('Open settings on GitHub')}
          </a>
          <GuideScreenshot
            src={deviceFlowScreenshot}
            title={t('Enable Device Flow')}
          />
        </div>
      )}
      {code ? (
        <>
          <p className="text-sm text-muted-foreground">
            {t(
              'Enter this code in GitHub and verify that the app name matches the Issuel GitHub App before authorizing.',
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="select-all rounded-md border bg-muted px-3 py-2 tracking-widest">
              {code.userCode}
            </code>
            <Button variant="outline" onClick={() => void copy(code.userCode)}>
              {t(copied ? 'Code copied' : 'Copy code')}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() =>
                window.open(verificationUrl, '_blank', 'noopener,noreferrer')
              }
            >
              {t('Open GitHub in browser')}
            </Button>
            <Button variant="outline" onClick={() => void cancel()}>
              {t('Cancel')}
            </Button>
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {t(
              retrying
                ? 'Connection interrupted. Retrying automatically…'
                : 'Waiting for GitHub authorization…',
            )}
          </p>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button disabled={disabled || busy} onClick={() => void start()}>
            <LogIn aria-hidden="true" />
            {t(busy ? 'Connecting to GitHub…' : 'Connect GitHub')}
          </Button>
          {onConfigure && (
            <Button variant="outline" disabled={busy} onClick={onConfigure}>
              {t('GitHub App settings')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
