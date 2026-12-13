import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, KeyRound, Plus } from 'lucide-react'
import clientIdScreenshot from '@/assets/github-setup/client-id.webp?url&no-inline'
import createAppScreenshot from '@/assets/github-setup/create-app.webp?url&no-inline'
import deviceFlowScreenshot from '@/assets/github-setup/device-flow.webp?url&no-inline'
import disableWebhookScreenshot from '@/assets/github-setup/disable-webhook.webp?url&no-inline'
import installAppScreenshot from '@/assets/github-setup/install-app.webp?url&no-inline'
import registerAppScreenshot from '@/assets/github-setup/register-app.webp?url&no-inline'
import repositoryPermissionsScreenshot from '@/assets/github-setup/repository-permissions.webp?url&no-inline'
import selectRepositoriesScreenshot from '@/assets/github-setup/select-repositories.webp?url&no-inline'
import { GuideScreenshot } from '@/components/guide-screenshot'
import { Button } from '@/components/ui/button'
import { FeedbackAlert } from '@/components/ui/feedback-alert'
import { Input } from '@/components/ui/input'

const endpoint = '/api/auth/desktop-config'
const appSettingsUrl = 'https://github.com/settings/apps'

const guideSteps = {
  register: {
    title: 'Fill in the GitHub App details',
    description: 'Enter an App name and a homepage URL for your project.',
    screenshot: registerAppScreenshot,
  },
  device: {
    title: 'Enable Device Flow',
    description:
      'Under Identifying and authorizing users, check Enable Device Flow so you can sign in with a one-time code on GitHub.',
    screenshot: deviceFlowScreenshot,
  },
  webhook: {
    title: 'Disable the webhook',
    description: 'Under Webhook, uncheck Active to skip the Webhook URL.',
    screenshot: disableWebhookScreenshot,
  },
  permissions: {
    title: 'Set repository permissions',
    description:
      'Under Permissions, expand Repository permissions. Set Contents and Issues to Read and write.',
    screenshot: repositoryPermissionsScreenshot,
  },
  create: {
    title: 'Create the GitHub App',
    description:
      'Scroll to the bottom of the form and click Create GitHub App.',
    screenshot: createAppScreenshot,
  },
  install: {
    title: 'Install the GitHub App',
    description:
      'In the GitHub App settings sidebar, select Install App. Then click Install next to your account.',
    screenshot: installAppScreenshot,
  },
  repositories: {
    title: 'Select repositories',
    description:
      'Choose Only select repositories, pick the repositories to use with Issuel, and confirm the installation.',
    screenshot: selectRepositoriesScreenshot,
  },
}

const setupPaths = {
  new: [
    'register',
    'device',
    'webhook',
    'permissions',
    'create',
    'install',
    'repositories',
    'client-id',
  ],
  existing: ['device', 'client-id'],
} as const

export function DesktopGitHubSetup({
  onSaved,
  onCancel,
}: {
  onSaved: () => void
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  const [clientId, setClientId] = useState('')
  const [appSlug, setAppSlug] = useState('')
  const [loading, setLoading] = useState(Boolean(onCancel))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const editing = Boolean(onCancel)
  const [navigation, setNavigation] = useState<{
    path: keyof typeof setupPaths | null
    index: number
  }>({ path: null, index: -1 })
  const steps = navigation.path ? setupPaths[navigation.path] : []
  const step = editing ? 'client-id' : steps[navigation.index]
  const guide = step && step !== 'client-id' ? guideSteps[step] : null
  const canGoBack = navigation.index >= 0
  const canGoForward = navigation.index < steps.length - 1
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    panel.current?.focus()
  }, [step])

  const handleSideButton = useEffectEvent((event: MouseEvent) => {
    if (event.button !== 3 && event.button !== 4) return
    event.preventDefault()
    if (
      saving ||
      document.querySelector(
        '[data-slot="dialog-popup"][data-open], [data-slot="select-content"][data-state="open"]',
      )
    )
      return

    // Mouse 5 reports button 4 in the DOM and Mouse 4 reports button 3.
    moveStep(event.button === 4 ? -1 : 1)
  })

  useEffect(() => {
    if (editing) return
    const onMouseUp = (event: MouseEvent) => handleSideButton(event)
    window.addEventListener('mouseup', onMouseUp, true)
    return () => window.removeEventListener('mouseup', onMouseUp, true)
  }, [editing])

  useEffect(() => {
    if (!editing) return
    const controller = new AbortController()
    void fetch(endpoint, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load settings')
        const settings: { clientId: string; appSlug: string } =
          await response.json()
        if (controller.signal.aborted) return
        setClientId(settings.clientId)
        setAppSlug(settings.appSlug)
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError('Could not load GitHub App settings.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [editing])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: clientId.trim(),
          appSlug: appSlug.trim(),
        }),
        signal: AbortSignal.timeout(5000),
      })
      if (response.ok) {
        onSaved()
        return
      }
      const result: { error?: string } = await response.json()
      if (result.error === 'invalid_github_client_id')
        setError('Enter the Client ID from your GitHub App settings.')
      else if (result.error === 'invalid_github_app_slug')
        setError(
          'Use lowercase letters, numbers, and hyphens for the App slug.',
        )
      else setError('Could not save GitHub App settings. Try again.')
    } catch {
      setError('Could not save GitHub App settings. Try again.')
    } finally {
      setSaving(false)
    }
  }

  function moveStep(direction: -1 | 1) {
    if (direction === -1 ? !canGoBack : !canGoForward) return
    setError(null)
    setNavigation({ ...navigation, index: navigation.index + direction })
  }

  function goBack() {
    if (onCancel) {
      onCancel()
      return
    }
    moveStep(-1)
  }

  return (
    <div ref={panel} tabIndex={-1} className="mt-5 focus:outline-none">
      {step && !editing && (
        <p className="mb-2 text-xs tabular-nums text-muted-foreground">
          {t('Step {{current}} of {{total}}', {
            current: navigation.index + 1,
            total: steps.length,
          })}
        </p>
      )}
      {!step ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-2 p-4 text-left whitespace-normal"
            aria-labelledby="new-github-app-title"
            aria-describedby="new-github-app-description"
            onClick={() => setNavigation({ path: 'new', index: 0 })}
          >
            <Plus aria-hidden="true" className="size-5" />
            <span id="new-github-app-title" className="text-base font-semibold">
              {t('First time setting up')}
            </span>
            <span
              id="new-github-app-description"
              className="font-normal text-muted-foreground"
            >
              {t('Create a GitHub App and install it on your repositories.')}
            </span>
          </Button>
          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-2 p-4 text-left whitespace-normal"
            aria-labelledby="existing-github-app-title"
            aria-describedby="existing-github-app-description"
            onClick={() => setNavigation({ path: 'existing', index: 0 })}
          >
            <KeyRound aria-hidden="true" className="size-5" />
            <span
              id="existing-github-app-title"
              className="text-base font-semibold"
            >
              {t('Use an existing GitHub App')}
            </span>
            <span
              id="existing-github-app-description"
              className="font-normal text-muted-foreground"
            >
              {t('Use its Client ID to connect GitHub on this device.')}
            </span>
          </Button>
        </div>
      ) : guide ? (
        <section>
          <h2 className="text-lg font-semibold">{t(guide.title)}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t(
              step === 'device' && navigation.path === 'existing'
                ? 'In your App’s General settings, check Enable Device Flow and save if it is off.'
                : guide.description,
            )}
          </p>
          {(step === 'register' ||
            (step === 'device' && navigation.path === 'existing')) && (
            <a
              href={
                step === 'register' ? `${appSettingsUrl}/new` : appSettingsUrl
              }
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block text-sm font-medium text-foreground underline underline-offset-4"
            >
              {t(
                step === 'register'
                  ? 'Open the GitHub App registration form'
                  : 'Open GitHub App settings',
              )}
            </a>
          )}
          <GuideScreenshot
            key={step}
            src={guide.screenshot}
            title={t(guide.title)}
          />
        </section>
      ) : (
        <form
          id="desktop-github-setup-form"
          className="space-y-5"
          onSubmit={(event) => void save(event)}
        >
          {!editing && (
            <h2 className="text-lg font-semibold">
              {t('Enter the GitHub App Client ID')}
            </h2>
          )}
          <div>
            <p className="text-sm leading-6 text-muted-foreground">
              <a
                href={appSettingsUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-foreground underline underline-offset-4"
              >
                {t('Open GitHub App settings')}
              </a>{' '}
              {t('and copy the public Client ID from General → About.')}
            </p>
            <GuideScreenshot
              src={clientIdScreenshot}
              title="General → About → Client ID"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="github-client-id" className="text-sm font-medium">
              {t('GitHub App Client ID')}
            </label>
            <Input
              id="github-client-id"
              value={clientId}
              placeholder="Iv23…"
              autoComplete="off"
              spellCheck={false}
              maxLength={128}
              required
              disabled={loading || saving}
              onChange={(event) => setClientId(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="github-app-slug" className="text-sm font-medium">
              {t('GitHub App slug (optional)')}
            </label>
            <Input
              id="github-app-slug"
              value={appSlug}
              placeholder="my-github-app"
              aria-describedby="github-app-slug-hint"
              spellCheck={false}
              maxLength={100}
              disabled={loading || saving}
              onChange={(event) => setAppSlug(event.target.value)}
            />
            <p
              id="github-app-slug-hint"
              className="text-xs text-muted-foreground"
            >
              {t('The part after github.com/apps/ in your App URL.')}
            </p>
          </div>
          {error && (
            <FeedbackAlert
              title={t('GitHub App setup')}
              description={t(error)}
            />
          )}
        </form>
      )}
      {(step || canGoForward) && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={saving || (!editing && !canGoBack)}
            onClick={goBack}
          >
            {!editing && <ArrowLeft aria-hidden="true" />}
            {t(editing ? 'Cancel' : 'Back')}
          </Button>
          {step === 'client-id' ? (
            <Button
              type="submit"
              form="desktop-github-setup-form"
              disabled={loading || saving || !clientId.trim()}
            >
              {t(saving ? 'Saving…' : 'Save and continue')}
            </Button>
          ) : (
            <Button onClick={() => moveStep(1)}>
              {t('Next')}
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
