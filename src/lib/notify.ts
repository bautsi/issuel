import { Toast } from '@base-ui/react/toast'
import i18n from '@/lib/i18n'
import { IssueReadError } from '@/lib/issues'

export const notificationManager = Toast.createToastManager()

/** API errors carry known message keys. Never display an arbitrary exception message. */
export function feedbackMessage(error: unknown, fallback: string): string
export function feedbackMessage(
  error: unknown,
  fallback?: string,
): string | undefined
export function feedbackMessage(error: unknown, fallback?: string) {
  if (error instanceof IssueReadError && i18n.exists(error.message))
    return i18n.t(error.message).replace(/<\/?settingsLink>/g, '')
  return fallback ? i18n.t(fallback) : undefined
}

function show(
  type: 'success' | 'error' | 'warning' | 'info',
  title: string,
  description?: string,
) {
  notificationManager.add({
    id: `${type}:${title}`,
    type,
    title: i18n.t(title),
    description,
    timeout: type === 'error' || type === 'warning' ? 8500 : 4500,
  })
}

export const notify = {
  success: (title: string) => show('success', title),
  error: (title: string, error: unknown, fallback?: string) =>
    show('error', title, feedbackMessage(error, fallback)),
  warning: (title: string, error?: unknown) =>
    show('warning', title, feedbackMessage(error)),
  info: (title: string) => show('info', title),
}
