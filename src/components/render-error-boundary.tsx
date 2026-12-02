import { Component } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { FeedbackAlert } from '@/components/ui/feedback-alert'
import en from '@/locales/en.json'
import zhTW from '@/locales/zh-TW.json'

type Scope = 'app' | 'workspace' | 'editor'

type BoundaryProps = {
  scope: Scope
  children: ReactNode
  resetKey?: string
  recoveryLink?: ReactNode
}

type BoundaryState = { failed: boolean; resetKey?: string }

export class RenderErrorBoundary extends Component<
  BoundaryProps,
  BoundaryState
> {
  state: BoundaryState = { failed: false, resetKey: this.props.resetKey }

  static getDerivedStateFromError(): Pick<BoundaryState, 'failed'> {
    return { failed: true }
  }

  static getDerivedStateFromProps(
    { resetKey }: BoundaryProps,
    state: BoundaryState,
  ): BoundaryState | null {
    // Route changes clear a failure without remounting a healthy workspace.
    return resetKey === state.resetKey ? null : { failed: false, resetKey }
  }

  componentDidCatch() {
    // Thrown values and stacks can contain private Markdown or API data.
    console.error(`[Issuel] React render error (${this.props.scope})`)
  }

  retry = () => this.setState({ failed: false })

  render() {
    const { children, scope, recoveryLink } = this.props
    return this.state.failed ? (
      <RenderErrorFallback
        scope={scope}
        onRetry={scope === 'app' ? undefined : this.retry}
        recoveryLink={recoveryLink}
      />
    ) : (
      children
    )
  }
}

function focusRecoveryButton(button: HTMLElement | null) {
  button?.focus()
}

export function RenderErrorFallback({
  scope,
  onRetry,
  recoveryLink,
}: {
  scope: Scope
  onRetry?: () => void
  recoveryLink?: ReactNode
}) {
  // The root fallback must work even when the router or a provider fails.
  const labels = document.documentElement.lang === 'zh-TW' ? zhTW : en
  const editor = scope === 'editor'
  const alert = (
    <FeedbackAlert
      className="w-full max-w-lg"
      variant="warning"
      title={
        editor
          ? labels['The editor could not be displayed.']
          : labels['Something went wrong']
      }
      description={
        editor ? (
          labels['Trying again reopens the last Markdown received by the form.']
        ) : (
          <>
            <p>
              {
                labels[
                  'An unexpected error occurred while displaying this page.'
                ]
              }
            </p>
            <p className="mt-1">
              {
                labels[
                  'Unsaved changes kept only on this page may have been lost. Drafts already stored in this browser can be reopened.'
                ]
              }
            </p>
          </>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          ref={focusRecoveryButton}
          variant="outline"
          onClick={onRetry ?? (() => window.location.reload())}
        >
          {onRetry ? labels['Try again'] : labels['Reload page']}
        </Button>
        {recoveryLink}
      </div>
    </FeedbackAlert>
  )

  return scope === 'app' ? (
    <main className="grid min-h-svh place-items-center bg-background p-5 text-foreground">
      {alert}
    </main>
  ) : (
    alert
  )
}
