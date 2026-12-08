import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Menu, MenuInput, MenuPopup } from '@/components/ui/searchable-menu'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, ChevronDownIcon, Settings2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CreateLabelDialog } from '@/components/create-label-dialog'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogSurface, DialogTitle } from '@/components/ui/dialog'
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
const mappingOptionClass = 'menu-option cursor-default pr-8'

/** Open the current repository's settings from inline issue feedback. */
export function RepositorySettingsLink({ children }: { children?: ReactNode }) {
  return (
    <Button
      variant="ghost"
      aria-haspopup="dialog"
      className="inline h-auto rounded-none p-0 text-inherit underline underline-offset-2 hover:bg-transparent"
      onClick={() => document.getElementById(settingsTriggerId)?.click()}
    >
      {children}
    </Button>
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
  const [dialog, setDialog] = useState<HTMLDivElement | null>(null)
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
        variant="ghost"
        size="icon"
        aria-label={t('Settings')}
        title={t('Settings')}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Settings2 aria-hidden="true" />
      </Button>

      <DialogSurface
        open={open}
        ref={setDialog}
        onDismiss={close}
        className="max-w-2xl p-5 sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <DialogTitle className="text-lg font-semibold">
            {t('Settings')} · {t('Status mapping')}
          </DialogTitle>
          <DialogClose
            render={<Button variant="outline" size="icon" />}
            aria-label={t('Close')}
            title={t('Close')}
            disabled={pending}
          >
            <X aria-hidden="true" />
          </DialogClose>
        </div>

        {/* Existing-label mapping and explicit persistence */}
        {open && (
          <div className="space-y-4 text-sm" aria-busy={pending}>
            <p className="text-xs text-muted-foreground">
              {t('Config file')}: .github/issuel-client.yml ·{' '}
              {config.data.branch}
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
                    className="grid min-h-12 items-center gap-2 border-t py-2 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,16rem)] sm:gap-3"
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
                          className="field-control flex h-8 w-full min-w-0 items-center justify-between gap-2 hover:bg-accent aria-expanded:bg-accent"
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
                            <MenuPopup className="flex max-h-(--available-height) w-64 max-w-[calc(100vw-2rem)] flex-col overflow-hidden">
                              <MenuInput
                                aria-label={t('Search labels')}
                                placeholder={t('Search labels')}
                                className="mb-1 w-full shrink-0 text-xs"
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
                            </MenuPopup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.Root>
                    </Menu.FilterProvider>
                  </div>
                )
              })}

            {/* Validation and remote save feedback */}
            {dirty && (
              <p role="status" className="text-warning">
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
              <div role="status" className="space-y-1 text-warning">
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
            <div className="dialog-footer">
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
      </DialogSurface>
    </>
  )
}
