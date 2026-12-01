import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Menu } from '@base-ui/react/menu'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CreateLabelDialog } from '@/components/create-label-dialog'
import { Button } from '@/components/ui/button'
import { FeedbackAlert } from '@/components/ui/feedback-alert'
import { feedbackMessage, notify } from '@/lib/notify'
import { useRepositoryConfig } from '@/lib/use-repository-config'
import { useUnsavedChanges } from '@/lib/use-unsaved-changes'
import { requestIssueRead } from '@/lib/use-issue-detail'
import { hasIssueStatus, IssueReadError } from '@/lib/issues'
import {
  defaultStatusMapping,
  getStatuses,
  validateStatusMapping,
} from '../../server/issue-status'
import type { OpenIssueStatus, StatusMapping } from '../../server/issue-status'
import type { readIssueOptions } from '../../server/issue-detail'

const settingsTriggerId = 'repository-settings-trigger'
const mappingOptionClass =
  'relative flex cursor-default items-center rounded-sm py-2 pr-8 pl-2 outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:opacity-50'

/** Open the current repository's settings from inline issue feedback. */
export function RepositorySettingsLink({ children }: { children?: ReactNode }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className="cursor-pointer underline underline-offset-2"
      onClick={() => document.getElementById(settingsTriggerId)?.click()}
    >
      {children}
    </button>
  )
}

/** Edit repository mappings and show advisory usage information for the selected labels. */
export function RepositorySettings({
  canWrite,
  canCreateLabel,
}: {
  canWrite: boolean
  canCreateLabel: boolean
}) {
  const { t } = useTranslation()
  const config = useRepositoryConfig()
  const { userId, repositoryId } = config.data
  const [open, setOpen] = useState(config.data.validationErrors.length > 0)
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null)
  const [draft, setDraft] = useState<{
    mapping: StatusMapping
    sha: string | null
    branch: string
  } | null>(null)
  const [notice, setNotice] = useState('')
  const [picker, setPicker] = useState<OpenIssueStatus | null>(null)
  const [labelSearch, setLabelSearch] = useState('')
  const [labelToCreate, setLabelToCreate] = useState<{
    status: OpenIssueStatus
    name: string
  } | null>(null)
  const requestedLabel = useRef<typeof labelToCreate>(null)
  const busy = useRef(false)
  const initializing = config.data.sha === null
  const mapping = draft?.mapping ?? config.data.mapping
  const dirty = Object.keys(mapping).some(
    (key) =>
      mapping[key as keyof StatusMapping] !==
      config.data.mapping[key as keyof StatusMapping],
  )
  useUnsavedChanges(dirty)
  const labels = useQuery({
    queryKey: ['github', userId, repositoryId, 'options', 'labels'],
    queryFn: async ({
      signal,
    }): Promise<Awaited<ReturnType<typeof readIssueOptions>>> => {
      const data = await requestIssueRead(
        `/api/repositories/${repositoryId}/labels`,
        signal,
      )
      if (data?.userId !== userId)
        throw new IssueReadError(
          'Your GitHub session changed. Connect GitHub again.',
          401,
        )
      if (data.repositoryId !== repositoryId || !Array.isArray(data.labels))
        throw new IssueReadError(
          'The server returned invalid issue content.',
          502,
        )
      return data
    },
    enabled: open,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const { errors, missingDefaultLabels } = labels.data
    ? validateStatusMapping(
        mapping,
        labels.data.labels.map((label) => label.name),
      )
    : { errors: [], missingDefaultLabels: [] }
  const existingLabels = new Set(
    labels.data?.labels.map((label) => label.name.toLowerCase()),
  )
  const proposedName = labelSearch.trim()
  const normalizedSearch = proposedName.toLowerCase()
  const usageLabels = [
    ...new Set(
      [mapping.inProgress, mapping.inReview, mapping.todo].flatMap((label) => {
        const existing = labels.data?.labels.find(
          (item) => item.name.toLowerCase() === label?.toLowerCase(),
        )
        return existing ? [existing.name] : []
      }),
    ),
  ]
  const usage = useQuery({
    queryKey: [
      'github',
      userId,
      repositoryId,
      'status-label-usage',
      usageLabels,
    ],
    queryFn: async ({ signal }): Promise<string[]> => {
      const params = new URLSearchParams()
      for (const label of usageLabels) params.append('label', label)
      const data = await requestIssueRead(
        `/api/repositories/${repositoryId}/status-label-usage?${params}`,
        signal,
      )
      if (
        data?.userId !== userId ||
        data.repositoryId !== repositoryId ||
        !Array.isArray(data.unusedLabels) ||
        !data.unusedLabels.every(
          (label: unknown) =>
            typeof label === 'string' && usageLabels.includes(label),
        )
      )
        throw new IssueReadError(
          'The server returned invalid issue content.',
          502,
        )
      return data.unusedLabels
    },
    enabled: open && !labels.isError && usageLabels.length > 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const unusedLabels = labels.isError
    ? []
    : [...missingDefaultLabels, ...(usage.isError ? [] : (usage.data ?? []))]
  const pending = config.save.isPending || config.isFetching
  const saveError = config.save.error
  const persistentSaveError = hasIssueStatus(saveError, 401, 403, 409, 422)
  const canSave =
    canWrite &&
    !pending &&
    (initializing || dirty) &&
    !!labels.data &&
    !labels.isError &&
    errors.length === 0 &&
    !config.save.error

  useEffect(() => {
    if (open && dialog && !dialog.open) dialog.showModal()
  }, [open, dialog])

  /** Change the local draft while keeping the original SHA for the separate Save action. */
  function chooseLabel(status: OpenIssueStatus, label: string | null) {
    setDraft((current) => ({
      sha: current ? current.sha : config.data.sha,
      branch: current?.branch ?? config.data.branch,
      mapping: {
        ...(current?.mapping ?? config.data.mapping),
        [status]: label,
      },
    }))
    setNotice('')
  }

  /** Keep unsaved choices when dismissing the modal and prevent dismissal during requests. */
  function close() {
    if (busy.current || pending) return
    dialog?.close()
    setOpen(false)
  }

  /** Save once per explicit click and preserve the mapping whenever GitHub rejects or cannot confirm it. */
  async function save() {
    if (busy.current || !canSave) return
    busy.current = true
    setNotice('')
    try {
      await config.save.mutateAsync({
        ...config.data,
        ...(draft ?? { mapping }),
      })
      setDraft(null)
      if (dialog?.isConnected) notify.success('Settings saved')
    } catch (error) {
      if (dialog?.isConnected && !hasIssueStatus(error, 401, 403, 409, 422))
        notify.error('Could not save settings', error)
    } finally {
      busy.current = false
    }
  }

  /** Refresh the SHA and remote mapping while retaining the user's current choices for review. */
  async function reload() {
    if (busy.current || pending) return
    busy.current = true
    setNotice('')
    try {
      const { data: latest } = await config.refetch({ throwOnError: true })
      await labels.refetch({ throwOnError: true })
      if (usageLabels.length) void usage.refetch()
      setDraft(
        dirty && latest
          ? { mapping, sha: latest.sha, branch: latest.branch }
          : null,
      )
      config.save.reset()
      if (dirty)
        setNotice(
          'Remote config reloaded. Review your draft before saving; Cancel restores the remote mapping.',
        )
      else if (dialog?.isConnected) notify.info('Remote config reloaded.')
    } catch {
      /* Query errors remain visible; the draft is retained. */
    } finally {
      busy.current = false
    }
  }

  return (
    <>
      {/* Repository settings entry */}
      <Button
        id={settingsTriggerId}
        type="button"
        variant="outline"
        aria-label={t('Settings')}
        title={t('Settings')}
        aria-haspopup="dialog"
        className="size-8 border-transparent bg-transparent p-0 text-muted-foreground shadow-none"
        onClick={() => setOpen(true)}
      >
        <svg
          aria-hidden="true"
          className="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 3-.6 2.4-2 1.2L4 6l-2 3.5 1.8 1.8v2.4L2 15.5 4 19l2.4-.6 2 1.2L9 22h6l.6-2.4 2-1.2 2.4.6 2-3.5-1.8-1.8v-2.4L22 9.5 20 6l-2.4.6-2-1.2L15 3Z" />
          <circle cx="12" cy="12.5" r="3" />
        </svg>
      </Button>

      {/* Modal settings keep focus and label menus inside the native dialog */}
      <dialog
        ref={setDialog}
        aria-labelledby="repository-settings-heading"
        onCancel={(event) => {
          event.preventDefault()
          close()
        }}
        onClose={(event) => {
          if (!event.currentTarget.open) setOpen(false)
        }}
        className="fixed inset-0 m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-xl border bg-card p-6 text-card-foreground shadow-2xl backdrop:bg-black/60"
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2
            id="repository-settings-heading"
            className="text-lg font-semibold"
          >
            {t('Settings')} · {t('Status mapping')}
          </h2>
          <Button
            type="button"
            variant="outline"
            aria-label={t('Close')}
            title={t('Close')}
            disabled={pending}
            className="size-8 shrink-0 p-0"
            onClick={close}
          >
            <span aria-hidden="true">×</span>
          </Button>
        </div>

        {/* Existing-label mapping and explicit persistence */}
        {open && (
          <div className="space-y-4 text-sm" aria-busy={pending}>
            <p className="text-xs text-muted-foreground">
              {t('Config file')}: .github/issuel-client.yml ·{' '}
              {config.data.branch}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('Saving config does not modify issues or create labels.')}
            </p>
            {initializing && (
              <p role="status">
                {t('No config file. Using default status mapping.')}
              </p>
            )}
            {getStatuses(mapping)
              .filter((status) => status.state === 'open')
              .map((status) => {
                const defaultLabel = defaultStatusMapping[status.id]
                const defaultName = defaultLabel?.toLowerCase()
                const isDefault =
                  defaultLabel !== null &&
                  status.label?.toLowerCase() === defaultName
                const selectedLabel = isDefault ? defaultLabel : status.label
                const searching = picker === status.id && !!normalizedSearch
                const matchesSearch = (name: string) =>
                  !searching || name.toLowerCase().includes(normalizedSearch)
                const labelNames = new Set([
                  defaultLabel,
                  selectedLabel,
                  ...(labels.data?.labels ?? [])
                    .map((label) => label.name)
                    .filter((label) => label.toLowerCase() !== defaultName),
                ])
                const matchingLabels = [...labelNames].filter(
                  (label) => label !== null && matchesSearch(label),
                )
                const choices =
                  !searching && status.id === 'backlog'
                    ? [null, ...matchingLabels]
                    : matchingLabels
                const canCreate =
                  searching &&
                  canCreateLabel &&
                  !existingLabels.has(normalizedSearch)

                return (
                  <div
                    key={status.id}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p>
                        {t(status.title)}{' '}
                        <span className="text-xs text-muted-foreground">
                          (
                          {config.data.mapping[status.id] ?? t('Fallback only')}
                          )
                        </span>
                      </p>
                      {status.id === 'backlog' && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t(
                            'Fallback for open issues with no matching status label.',
                          )}
                        </p>
                      )}
                    </div>
                    <Menu.FilterProvider
                      filter={null}
                      value={picker === status.id ? labelSearch : ''}
                      onValueChange={(value, details) => {
                        if (details.reason !== 'popup-close')
                          setLabelSearch(value)
                      }}
                    >
                      <Menu.Root
                        modal={false}
                        open={picker === status.id}
                        onOpenChange={(isOpen) => {
                          setPicker((current) =>
                            isOpen
                              ? status.id
                              : current === status.id
                                ? null
                                : current,
                          )
                          if (isOpen) setLabelSearch('')
                        }}
                        onOpenChangeComplete={(isOpen) => {
                          const request = requestedLabel.current
                          if (isOpen || request?.status !== status.id) return
                          requestedLabel.current = null
                          setLabelToCreate(request)
                        }}
                        disabled={
                          !canWrite || pending || !labels.data || labels.isError
                        }
                      >
                        <Menu.Trigger
                          aria-label={`${t(status.title)} ${t('Status mapping')}`}
                          className="flex h-9 w-64 max-w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                        >
                          <span className="truncate">
                            {selectedLabel ?? t('Fallback only')}
                          </span>
                          <ChevronDownIcon
                            aria-hidden="true"
                            className="size-3.5 shrink-0 text-muted-foreground"
                          />
                        </Menu.Trigger>
                        <Menu.Portal container={dialog}>
                          <Menu.Positioner
                            align="end"
                            positionMethod="fixed"
                            sideOffset={4}
                            className="z-50"
                          >
                            <Menu.Popup className="flex max-h-[var(--available-height)] w-64 max-w-[85vw] flex-col overflow-hidden rounded-md border bg-card p-1 text-card-foreground shadow-lg outline-none">
                              <Menu.Input
                                aria-label={t('Search labels')}
                                placeholder={t('Search labels')}
                                className="mb-1 h-8 w-full shrink-0 rounded border bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              />
                              <Menu.List className="min-h-0 overflow-y-auto">
                                <Menu.RadioGroup
                                  value={selectedLabel}
                                  onValueChange={(label: string | null) =>
                                    chooseLabel(status.id, label)
                                  }
                                >
                                  {choices.map((label) => (
                                    <Menu.RadioItem
                                      key={label}
                                      value={label}
                                      closeOnClick
                                      disabled={
                                        label !== null &&
                                        label !== defaultLabel &&
                                        !existingLabels.has(label.toLowerCase())
                                      }
                                      className={mappingOptionClass}
                                    >
                                      <span className="break-all">
                                        {label ?? t('Fallback only')}
                                      </span>
                                      <Menu.RadioItemIndicator className="absolute right-2">
                                        <CheckIcon
                                          aria-hidden="true"
                                          className="size-3.5"
                                        />
                                      </Menu.RadioItemIndicator>
                                    </Menu.RadioItem>
                                  ))}
                                </Menu.RadioGroup>
                                {canCreate && (
                                  <Menu.Item
                                    className={`${mappingOptionClass} break-all`}
                                    onClick={() => {
                                      requestedLabel.current = {
                                        status: status.id,
                                        name: proposedName,
                                      }
                                    }}
                                  >
                                    {t('Create "{{name}}"', {
                                      name: proposedName,
                                    })}
                                  </Menu.Item>
                                )}
                              </Menu.List>
                              {searching &&
                                choices.length === 0 &&
                                !canCreate && (
                                  <Menu.Empty className="px-2 py-2 text-muted-foreground">
                                    {t('No labels found.')}
                                  </Menu.Empty>
                                )}
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.Root>
                    </Menu.FilterProvider>
                  </div>
                )
              })}

            {/* Validation and remote save feedback */}
            {dirty && (
              <p role="status" className="text-amber-400">
                {t('Unsaved changes')}
              </p>
            )}
            {labels.isPending && <p role="status">{t('Loading…')}</p>}
            {labels.error && (
              <FeedbackAlert
                title={t('Could not load repository labels')}
                description={feedbackMessage(labels.error)}
              />
            )}
            {unusedLabels.length > 0 && (
              <div role="status" className="space-y-1 text-amber-400">
                <p>{t('Status labels not used by any issue:')}</p>
                <ul className="list-disc ps-5">
                  {unusedLabels.map((label) => (
                    <li key={label}>{label}</li>
                  ))}
                </ul>
                <p>
                  {t(
                    'This is normal for new repositories. If you are migrating, check that these mappings match the labels used on GitHub.',
                  )}
                </p>
              </div>
            )}
            {usage.isError && !labels.isError && (
              <p role="status" className="text-xs text-muted-foreground">
                {t('Could not check which status labels are in use.')}
              </p>
            )}
            {errors.length > 0 && (
              <FeedbackAlert title={t('Status mapping needs attention')}>
                <ul className="list-disc space-y-1 ps-4 text-xs">
                  {errors.map((error, index) => (
                    <li key={index}>
                      {error.startsWith('Mapped label does not exist: ')
                        ? t('Mapped label does not exist: {{label}}', {
                            label: error.slice(
                              'Mapped label does not exist: '.length,
                            ),
                          })
                        : t(error)}
                    </li>
                  ))}
                </ul>
              </FeedbackAlert>
            )}
            {saveError && (
              <FeedbackAlert
                variant="warning"
                title={t(
                  persistentSaveError
                    ? 'Could not save settings'
                    : 'Remote config needs to be reloaded',
                )}
                description={
                  persistentSaveError ? feedbackMessage(saveError) : undefined
                }
              />
            )}
            {notice && <p role="status">{t(notice)}</p>}
            {!canWrite && (
              <p>
                {t(
                  'Saving config requires repository push access and App Contents write permission.',
                )}
              </p>
            )}

            {/* Save, discard and draft-preserving remote reload */}
            <div className="flex flex-wrap gap-2">
              <Button disabled={!canSave} onClick={() => void save()}>
                {t(
                  config.save.isPending
                    ? 'Saving…'
                    : initializing
                      ? 'Initialize & Save'
                      : 'Save Changes',
                )}
              </Button>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setDraft(null)
                  setNotice('')
                  config.save.reset()
                  close()
                }}
              >
                {t('Cancel')}
              </Button>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => void reload()}
              >
                {t('Reload remote config')}
              </Button>
            </div>
          </div>
        )}
      </dialog>

      {/* React dialog events bubble, so Create Label needs its own dialog tree. */}
      {open && labelToCreate && (
        <CreateLabelDialog
          userId={userId}
          repositoryId={repositoryId}
          initialName={labelToCreate.name}
          onCreated={(label) => chooseLabel(labelToCreate.status, label.name)}
          onReload={async () =>
            (await labels.refetch({ throwOnError: true })).data?.labels ?? []
          }
          onClose={(existingName) => {
            if (existingName) {
              setLabelSearch(existingName)
              setPicker(labelToCreate.status)
            }
            setLabelToCreate(null)
          }}
        />
      )}
    </>
  )
}
