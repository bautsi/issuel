import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogSurface, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { FeedbackAlert } from '@/components/ui/feedback-alert'
import { LabelColorPicker } from '@/components/ui/color-picker'
import { IssueReadError } from '@/lib/issues'
import { feedbackMessage, notify } from '@/lib/notify'
import { useCreateLabel } from '@/lib/use-create-label'
import type { RepositoryLabel } from '@/lib/use-create-label'

const inputClass = 'mt-1.5'
const defaultColor = '#6e7681'

function isBeforeRetryDeadline(retryAt: number) {
  return Date.now() < retryAt
}

function labelColorHex(input: string) {
  const hex = input.trim().replace(/^#/, '')
  return /^[a-f0-9]{6}$/i.test(hex) ? hex : null
}

/** Create a repository label explicitly and return the confirmed option to the caller. */
export function CreateLabelDialog({
  userId,
  repositoryId,
  initialName,
  assignToIssue = false,
  isProtectedName,
  onCreated,
  onReload,
  onClose,
}: {
  userId: string
  repositoryId: number
  initialName: string
  assignToIssue?: boolean
  isProtectedName?: (name: string) => boolean
  onCreated: (label: RepositoryLabel) => void | Promise<void>
  onReload: () => Promise<RepositoryLabel[]>
  onClose: (existingName?: string) => void
}) {
  const { t } = useTranslation()
  const nameErrorId = useId()
  const colorInputId = useId()
  const dialog = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  const [operation, setOperation] = useState<
    'create' | 'assign' | 'reload' | null
  >(null)
  const [waitedUntil, setWaitedUntil] = useState(0)
  const [name, setName] = useState(initialName)
  const [color, setColor] = useState({
    input: defaultColor,
    value: defaultColor,
  })
  const [description, setDescription] = useState('')
  const [feedback, setFeedback] = useState<{
    message: string
    error: boolean
    retryAt?: number
  }>()
  const create = useCreateLabel(userId, repositoryId)
  const trimmedName = name.trim()
  const hex = labelColorHex(color.input)
  const error = create.error instanceof IssueReadError ? create.error : null
  const sameName =
    create.variables?.name.toLowerCase() === trimmedName.toLowerCase()
  const nameError =
    !trimmedName ||
    /\p{Cc}/u.test(name) ||
    (sameName && error?.message === 'Enter a valid label name.')
      ? 'Enter a valid label name.'
      : isProtectedName?.(trimmedName)
        ? 'Status labels can only be changed through Status.'
        : ''
  const colorError =
    !hex ||
    (create.variables?.color === hex &&
      error?.message === 'Enter a six-digit HEX color.')
      ? 'Enter a six-digit HEX color.'
      : ''
  const retryAt = Math.max(
    error?.status === 429 ? error.retryAt : 0,
    feedback?.retryAt ?? 0,
  )
  const working = operation !== null
  const rateLimited = retryAt > waitedUntil
  const accessBlocked = !!error && [401, 403, 404].includes(error.status)
  const blocked = accessBlocked || rateLimited
  const needsReload = !!error && (error.status === 409 || error.status >= 500)

  useEffect(() => {
    if (!retryAt) return
    const timer = window.setTimeout(
      () => setWaitedUntil(retryAt),
      Math.min(Math.max(0, retryAt - Date.now()), 2_147_483_647),
    )
    return () => window.clearTimeout(timer)
  }, [retryAt])

  function close(existingName?: string) {
    onClose(existingName)
  }

  async function submit() {
    if (
      busy.current ||
      nameError ||
      !hex ||
      colorError ||
      blocked ||
      isBeforeRetryDeadline(retryAt) ||
      (needsReload && sameName)
    )
      return
    busy.current = true
    setOperation('create')
    setFeedback(undefined)
    try {
      const label = await create
        .mutateAsync({
          name: trimmedName,
          color: hex,
          description: description.trim() || undefined,
        })
        .catch((failure: unknown) => {
          if (
            dialog.current?.isConnected &&
            !(
              failure instanceof IssueReadError &&
              ([401, 403, 404, 409].includes(failure.status) ||
                failure.message === 'Enter a valid label name.' ||
                failure.message === 'Enter a six-digit HEX color.')
            )
          )
            notify.error('Could not create label', failure)
          return null
        })
      if (!label || !dialog.current?.isConnected) return
      if (assignToIssue) setOperation('assign')
      await onCreated(label)
      if (!assignToIssue && dialog.current?.isConnected)
        notify.success('Label created')
      if (dialog.current?.isConnected) close()
    } finally {
      busy.current = false
      setOperation(null)
    }
  }

  async function reload() {
    if (busy.current || !create.variables || isBeforeRetryDeadline(retryAt))
      return
    const attemptedName = create.variables.name.toLowerCase()
    busy.current = true
    setOperation('reload')
    setFeedback(undefined)
    try {
      const labels = await onReload()
      if (!dialog.current?.isConnected) return
      const existing = labels.find(
        (label) => label.name.toLowerCase() === attemptedName,
      )
      if (existing) {
        close(existing.name)
      } else {
        create.reset()
        setFeedback({
          message: 'The label was not found. You can try creating it again.',
          error: false,
        })
      }
    } catch (error) {
      setFeedback({
        message: feedbackMessage(error, 'Could not reload repository labels.'),
        error: true,
        retryAt:
          error instanceof IssueReadError && error.status === 429
            ? error.retryAt
            : undefined,
      })
    } finally {
      busy.current = false
      setOperation(null)
    }
  }

  return (
    <DialogSurface
      open
      ref={dialog}
      className="max-w-md p-5 sm:p-6"
      onDismiss={() => {
        if (!busy.current) close()
      }}
    >
      <form
        aria-busy={working}
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <DialogTitle className="mb-4 text-lg font-semibold">
          {t('Create label')}
        </DialogTitle>
        <fieldset disabled={working} className="space-y-4">
          <label className="block text-xs font-medium">
            {t('Name')}
            <Input
              required
              aria-invalid={!!nameError}
              aria-describedby={nameError ? nameErrorId : undefined}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
            {nameError && (
              <span id={nameErrorId} className="mt-1 block text-destructive">
                {t(nameError)}
              </span>
            )}
          </label>
          <div className="text-xs font-medium">
            <label htmlFor={colorInputId}>{t('Color (HEX)')}</label>
            <LabelColorPicker
              container={dialog}
              disabled={working}
              value={color.value}
              onChange={(hex, value) => setColor({ input: hex, value })}
            >
              <Input
                id={colorInputId}
                required
                aria-invalid={!!colorError}
                aria-describedby={
                  colorError ? `${colorInputId}-error` : undefined
                }
                value={color.input}
                onChange={(event) => {
                  const input = event.target.value
                  const nextHex = labelColorHex(input)
                  setColor((current) => ({
                    input,
                    value: nextHex ? `#${nextHex}` : current.value,
                  }))
                }}
                className="h-auto min-w-0 flex-1 rounded-none border-0 bg-transparent px-1.5 font-mono uppercase focus-visible:ring-0"
              />
            </LabelColorPicker>
            {colorError && (
              <span
                id={`${colorInputId}-error`}
                className="mt-1 block text-destructive"
              >
                {t(colorError)}
              </span>
            )}
          </div>
          <label className="block text-xs font-medium">
            {t('Description (optional)')}
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className={inputClass}
            />
          </label>
        </fieldset>
        {error && (accessBlocked || error.status === 409) && (
          <FeedbackAlert
            className="mt-4"
            title={t('Could not create label')}
            description={feedbackMessage(error)}
          />
        )}
        {needsReload && sameName && error?.status !== 409 && (
          <FeedbackAlert
            className="mt-4"
            variant="warning"
            title={t('Label list needs to be reloaded')}
          />
        )}
        {rateLimited && (
          <p role="status" className="mt-4 text-xs text-muted-foreground">
            {t('Retry after {{date}}', {
              date: new Date(retryAt).toLocaleString(),
            })}
          </p>
        )}
        {feedback?.error ? (
          <FeedbackAlert className="mt-4" title={feedback.message} />
        ) : (
          feedback && (
            <p role="status" className="mt-4 text-xs">
              {t(feedback.message)}
            </p>
          )
        )}
        <div className="dialog-footer mt-5">
          {needsReload && (
            <Button
              type="button"
              variant="outline"
              disabled={working || rateLimited}
              onClick={() => void reload()}
            >
              {t(operation === 'reload' ? 'Loading…' : 'Reload labels')}
            </Button>
          )}
          <DialogClose render={<Button variant="outline" />} disabled={working}>
            {t('Cancel')}
          </DialogClose>
          <Button
            type="submit"
            disabled={
              working ||
              !!nameError ||
              !!colorError ||
              blocked ||
              (needsReload && sameName)
            }
          >
            {t(
              operation === 'create'
                ? 'Creating…'
                : operation === 'assign'
                  ? 'Assigning label…'
                  : assignToIssue
                    ? 'Create and assign'
                    : 'Create',
            )}
          </Button>
        </div>
      </form>
    </DialogSurface>
  )
}
