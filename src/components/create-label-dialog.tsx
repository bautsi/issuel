import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerContent,
  ColorPickerControl,
  ColorPickerEyeDropperTrigger,
  ColorPickerSlider,
  ColorPickerSwatchPreview,
  ColorPickerTrigger,
  ColorPickerView,
} from '@/components/ui/color-picker'
import { IssueReadError } from '@/lib/issues'
import { useCreateLabel } from '@/lib/use-create-label'
import type { RepositoryLabel } from '@/lib/use-create-label'

const inputClass =
  'mt-2 block w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
const defaultColor = '#6e7681'
const canSampleColor =
  typeof window !== 'undefined' &&
  'EyeDropper' in window &&
  typeof window.EyeDropper === 'function'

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
  const heading = useId()
  const colorInputId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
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
  const nameError =
    !trimmedName || /\p{Cc}/u.test(name)
      ? 'Enter a valid label name.'
      : isProtectedName?.(trimmedName)
        ? 'Status labels can only be changed through Status.'
        : ''
  const colorError = hex ? '' : 'Enter a six-digit HEX color.'
  const error = create.error instanceof IssueReadError ? create.error : null
  const retryAt = Math.max(
    error?.status === 429 ? error.retryAt : 0,
    feedback?.retryAt ?? 0,
  )
  const working = operation !== null
  const rateLimited = retryAt > waitedUntil
  const blocked =
    [401, 403, 404].some((status) => status === error?.status) || rateLimited
  const needsReload = !!error && (error.status === 409 || error.status >= 500)
  const sameName =
    create.variables?.name.toLowerCase() === trimmedName.toLowerCase()

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  useEffect(() => {
    if (!retryAt) return
    const timer = window.setTimeout(
      () => setWaitedUntil(retryAt),
      Math.min(Math.max(0, retryAt - Date.now()), 2_147_483_647),
    )
    return () => window.clearTimeout(timer)
  }, [retryAt])

  function close(existingName?: string) {
    dialog.current?.close()
    onClose(existingName)
  }

  async function submit() {
    if (
      busy.current ||
      nameError ||
      !hex ||
      blocked ||
      isBeforeRetryDeadline(retryAt) ||
      (needsReload && sameName)
    )
      return
    busy.current = true
    setOperation('create')
    setFeedback(undefined)
    try {
      const label = await create.mutateAsync({
        name: trimmedName,
        color: hex,
        description: description.trim() || undefined,
      })
      if (!dialog.current?.open) return
      if (assignToIssue) setOperation('assign')
      await onCreated(label)
      if (dialog.current?.open) close()
    } catch {
      // The mutation exposes the creation error. Callers handle their follow-up separately.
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
      if (!dialog.current?.open) return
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
        message:
          error instanceof IssueReadError
            ? error.message
            : 'Could not reload repository labels.',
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
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      className="fixed inset-0 m-auto max-h-[90svh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-xl border bg-card p-6 text-card-foreground shadow-2xl backdrop:bg-black/60"
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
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
        <h2 id={heading} className="mb-4 text-lg font-semibold">
          {t('Create label')}
        </h2>
        <fieldset disabled={working} className="space-y-4">
          <label className="block text-xs font-medium">
            {t('Name')}
            <input
              autoFocus
              required
              aria-invalid={!!nameError}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
            {nameError && (
              <span className="mt-1 block text-destructive">
                {t(nameError)}
              </span>
            )}
          </label>
          <div className="text-xs font-medium">
            <label htmlFor={colorInputId}>{t('Color (HEX)')}</label>
            <ColorPicker
              className="w-full"
              disabled={working}
              format="hsla"
              positioning={{ placement: 'bottom-start', strategy: 'fixed' }}
              value={color.value}
              onValueChange={({ value, valueAsString }) =>
                setColor({
                  input: value.toString('hex').toLowerCase(),
                  value: valueAsString,
                })
              }
            >
              <ColorPickerControl className="mt-2 w-full gap-1 rounded-md border border-input bg-background px-2.5 focus-within:ring-2 focus-within:ring-ring">
                <ColorPickerTrigger
                  aria-label={t('Pick a color')}
                  className="flex size-7 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ColorPickerSwatchPreview
                    aria-hidden="true"
                    className="size-5"
                  />
                </ColorPickerTrigger>
                <input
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
                  className="min-w-0 flex-1 bg-transparent py-2 pr-1 font-mono text-sm uppercase outline-none disabled:opacity-50"
                />
              </ColorPickerControl>
              <ColorPickerContent
                container={dialog}
                aria-label={t('Pick a color')}
                className="max-w-[calc(100vw-2rem)]"
              >
                <ColorPickerArea>
                  <ColorPickerAreaThumb />
                </ColorPickerArea>
                <ColorPickerView format="hsla">
                  <div className="flex items-center gap-2">
                    {canSampleColor && (
                      <ColorPickerEyeDropperTrigger
                        aria-label={t('Sample color')}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <ColorPickerSlider channel="hue" />
                    </div>
                  </div>
                </ColorPickerView>
              </ColorPickerContent>
            </ColorPicker>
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
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className={inputClass}
            />
          </label>
        </fieldset>
        {create.error && (
          <p role="alert" className="mt-4 text-xs text-destructive">
            {t(create.error.message)}
          </p>
        )}
        {feedback && (
          <p
            role={feedback.error ? 'alert' : 'status'}
            className="mt-4 text-xs"
          >
            {t(feedback.message)}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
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
          <Button
            type="button"
            variant="outline"
            disabled={working}
            onClick={() => close()}
          >
            {t('Cancel')}
          </Button>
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
    </dialog>
  )
}
