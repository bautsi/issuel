import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowLeft, ChevronDown, X } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import { CreateLabelDialog } from '@/components/create-label-dialog'
import { RepositorySettingsLink } from '@/components/repository-settings'
import { Badge, BadgeDot } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  DialogClose,
  DialogDescription,
  DialogSurface,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { FeedbackAlert } from '@/components/ui/feedback-alert'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { StatusIcon } from '@/components/workspace'
import { IssueMarkdown } from '@/components/issue-markdown'
import { MarkdownEditor } from '@/components/markdown-editor'
import { getIssueStatus, hasIssueStatus, IssueReadError } from '@/lib/issues'
import { feedbackMessage, notify } from '@/lib/notify'
import {
  useRepositoryConfig,
  useRepositoryStatuses,
} from '@/lib/use-repository-config'
import { useIssueDetail } from '@/lib/use-issue-detail'
import type { CommentsPage } from '@/lib/use-issue-detail'
import {
  invalidDuplicateTargetMessage,
  missingStatusLabelMessage,
  useIssueComment,
  useIssueWrite,
} from '@/lib/use-issue-write'
import { useUnsavedChanges } from '@/lib/use-unsaved-changes'
import { useIssueDescription } from '@/lib/use-issue-description'
import { useLocalDraft } from '@/lib/use-local-draft'
import { useCommentChange } from '@/lib/use-comment-change'
import { sameMarkdownContent } from '@/lib/markdown-safety'
import type { IssueStatus } from '@/lib/issues'
import type { RepositoryLabel } from '@/lib/use-create-label'

/** Keep protected edits and comments while preserving search navigation back to the issue list. */
export function IssueDetail({
  userId,
  repository,
  number,
  onSessionExpired,
  scrollContainerRef,
}: {
  userId: string
  repository: {
    id: number | null
    full_name: string
    owner: string
    name: string
    permissions: Record<string, boolean>
    installations: { permissions: Record<string, string> }[]
  }
  number: number
  onSessionExpired: () => void
  scrollContainerRef: RefObject<HTMLDivElement | null>
}) {
  const { t, i18n } = useTranslation()
  const { data: config } = useRepositoryConfig()
  const defaultStatuses = useRepositoryStatuses()
  const location = useLocation()
  const [selector, setSelector] = useState<'labels' | 'assignees' | null>(null)
  const mounted = useRef(false)
  const [metadataDrafts, setMetadataDrafts] = useState({
    labels: new Map<string, boolean>(),
    assignees: new Map<string, boolean>(),
  })
  const [savingMetadata, setSavingMetadata] = useState(false)
  const metadataSubmitting = useRef(false)
  const [search, setSearch] = useState('')
  const [labelToCreate, setLabelToCreate] = useState<string | null>(null)
  const commentDraft = useLocalDraft(userId, repository.id, number)
  const draftComment = commentDraft.value.body
  const [editingComment, setEditingComment] = useState<{
    id: number
    baseline: string
    body: string
    safe: boolean
    original: CommentsPage['comments'][number]
  } | null>(null)
  const [deletingComment, setDeletingComment] = useState<number | null>(null)
  const cancelDeleteComment = useRef<HTMLButtonElement>(null)
  const deleteCommentTrigger = useRef<HTMLButtonElement | null>(null)
  const [confirmDescription, setConfirmDescription] = useState(false)
  const [confirmForceSave, setConfirmForceSave] = useState(false)
  const { detail, comments, options } = useIssueDetail(
    userId,
    repository.id,
    number,
    selector,
  )
  const write = useIssueWrite(userId, repository.id, number)
  const assignCreatedLabel = useIssueWrite(userId, repository.id, number)
  const commentWrite = useIssueComment(userId, repository.id, number)
  const commentChange = useCommentChange(userId, repository.id, number)
  const [editingTitle, setEditingTitle] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [targetStatus, setTargetStatus] = useState<IssueStatus | ''>('')
  const [duplicateNumber, setDuplicateNumber] = useState('')
  const invalidDuplicateNumber =
    !/^[1-9]\d*$/.test(duplicateNumber) ||
    !Number.isSafeInteger(Number(duplicateNumber)) ||
    Number(duplicateNumber) === number
  const duplicateTargetRejected =
    write.error?.message === invalidDuplicateTargetMessage &&
    write.variables &&
    'duplicateNumber' in write.variables &&
    write.variables.duplicateNumber === Number(duplicateNumber)
  const duplicateError =
    (!!duplicateNumber && invalidDuplicateNumber) || duplicateTargetRejected
  const editingChangedTitle = editingTitle && draftTitle !== detail.data?.title
  const cancelingTitle = useRef(false)
  const canWrite =
    repository.permissions.push &&
    repository.installations.some(
      (installation) => installation.permissions.issues === 'write',
    ) &&
    !(write.error instanceof IssueReadError && write.error.status === 403)
  const description = useIssueDescription(
    userId,
    repository.id,
    number,
    canWrite,
  )
  const requestFailure = description.failure
  const hasMappingError = write.error?.message === missingStatusLabelMessage
  const sessionExpired = [
    detail.error,
    comments.error,
    options.error,
    write.error,
    commentWrite.error,
    commentChange.error,
    description.draft?.error,
  ].some((error) => hasIssueStatus(error, 401))
  useUnsavedChanges(
    description.dirty ||
      commentDraft.pending ||
      (!!commentDraft.error && !!draftComment) ||
      (!!editingComment && editingComment.body !== editingComment.baseline),
  )
  const workspacePath = `/workspace/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}`
  useLayoutEffect(() => {
    mounted.current = true
    scrollContainerRef.current?.scrollTo(0, 0)
    return () => {
      mounted.current = false
    }
  }, [scrollContainerRef])
  useEffect(() => {
    if (
      !description.dirty &&
      !draftComment &&
      !editingComment &&
      !editingChangedTitle &&
      !duplicateNumber &&
      !metadataDrafts.labels.size &&
      !metadataDrafts.assignees.size &&
      sessionExpired
    )
      onSessionExpired()
  }, [
    draftComment,
    editingComment,
    editingChangedTitle,
    duplicateNumber,
    metadataDrafts,
    description.dirty,
    sessionExpired,
    onSessionExpired,
  ])

  /** Show precise local dates while keeping the original GitHub timestamps in markup. */
  function date(value: string) {
    return new Date(value).toLocaleString(i18n.resolvedLanguage)
  }

  const issue = detail.data
  const mapped = issue ? getIssueStatus(issue, config.mapping) : null
  const isMappedLabel = (name: string) =>
    defaultStatuses.some(
      (status) =>
        status.state === 'open' &&
        status.label?.toLowerCase() === name.toLowerCase(),
    )
  const proposedName = search.trim()
  const matchingLabels = options.data?.labels.filter(
    (label) =>
      !isMappedLabel(label.name) &&
      label.name.toLowerCase().includes(proposedName.toLowerCase()),
  )
  const canOfferLabelCreate =
    options.isSuccess &&
    !options.isFetching &&
    !!proposedName &&
    !isMappedLabel(proposedName) &&
    !options.data.labels.some(
      (label) => label.name.toLowerCase() === proposedName.toLowerCase(),
    )
  const metadataChanges = {
    labels: [...metadataDrafts.labels].filter(
      ([name, selected]) =>
        selected !==
        !!mapped?.labels.some(
          (label) => label.name.toLowerCase() === name.toLowerCase(),
        ),
    ),
    assignees: [...metadataDrafts.assignees].filter(
      ([login, selected]) =>
        selected !==
        !!issue?.assignees.some(
          (user) => user.login.toLowerCase() === login.toLowerCase(),
        ),
    ),
  }
  // Keep current assignees removable even when GitHub no longer offers them for assignment.
  const assigneeOptions = [
    ...(options.data?.assignees ?? []),
    ...(issue?.assignees ?? []).filter(
      (user) =>
        !options.data?.assignees.some((option) => option.id === user.id),
    ),
  ]
  const statusName =
    mapped?.status === 'conflict'
      ? 'Mapping conflict'
      : defaultStatuses.find((status) => status.id === mapped?.status)?.title
  const activity = [
    ...new Map(
      (comments.data?.pages ?? [])
        .flatMap((page) => page.comments)
        .map((comment) => [comment.id, comment]),
    ).values(),
  ].sort((a, b) => b.id - a.id)
  // Keep a failed edit visible even when a manual refresh discovers remote deletion.
  if (
    editingComment &&
    !activity.some((comment) => comment.id === editingComment.id)
  ) {
    activity.push(editingComment.original)
    activity.sort((a, b) => b.id - a.id)
  }

  /** Start from the accepted title without changing the remote issue until submission. */
  function editTitle() {
    if (!issue || !canWrite || write.isPending || metadataSubmitting.current)
      return
    cancelingTitle.current = false
    setDraftTitle(issue.title)
    setEditingTitle(true)
    write.reset()
  }

  /** Cancel explicitly before blur can submit the discarded draft. */
  function cancelTitle() {
    cancelingTitle.current = true
    setEditingTitle(false)
    if (!(write.error instanceof IssueReadError && write.error.status === 403))
      write.reset()
  }

  /** Share Enter, Save and external blur through the same immediate mutation lock. */
  async function saveTitle() {
    if (
      !issue ||
      cancelingTitle.current ||
      !editingTitle ||
      !draftTitle.trim() ||
      !canWrite ||
      write.isPending ||
      metadataSubmitting.current
    )
      return
    if (draftTitle.trim() === issue.title) {
      setEditingTitle(false)
      return
    }
    try {
      const saved = await write.submit({ title: draftTitle })
      if (saved) setEditingTitle(false)
    } catch (error) {
      if (mounted.current && !hasIssueStatus(error, 401, 403))
        notify.error('Could not save title', error)
    }
  }

  /** Save a selected status immediately, requiring a valid target before confirming Duplicate. */
  async function saveStatus(status: IssueStatus) {
    if (
      !canWrite ||
      editingTitle ||
      write.isPending ||
      metadataSubmitting.current
    )
      return
    if (status === 'duplicate' && invalidDuplicateNumber) return
    try {
      const saved = await write.submit(
        status === 'duplicate'
          ? { status, duplicateNumber: Number(duplicateNumber) }
          : { status },
      )
      if (saved) {
        setTargetStatus('')
        setDuplicateNumber('')
      }
    } catch (error) {
      if (
        mounted.current &&
        !(
          error instanceof IssueReadError &&
          ([401, 403].includes(error.status) ||
            error.message === missingStatusLabelMessage ||
            (status === 'duplicate' &&
              error.message === invalidDuplicateTargetMessage))
        )
      )
        notify.error('Could not update status', error)
    }
  }

  /** Retain local selections across dismissal and use saving state to lock draft changes during writes. */
  function changeMetadata(
    kind: 'labels' | 'assignees',
    value: string,
    selected: boolean,
  ) {
    if (
      !canWrite ||
      savingMetadata ||
      write.isPending ||
      commentWrite.isPending
    )
      return
    setMetadataDrafts((drafts) => ({
      ...drafts,
      [kind]: new Map(drafts[kind]).set(value, selected),
    }))
  }

  /** Discard only this card's unsubmitted choices; accepted GitHub changes remain authoritative. */
  function cancelMetadata(kind: 'labels' | 'assignees') {
    if (metadataSubmitting.current) return
    setMetadataDrafts((drafts) => ({
      ...drafts,
      [kind]: new Map<string, boolean>(),
    }))
    if (!(write.error instanceof IssueReadError && write.error.status === 403))
      write.reset()
    setSelector(null)
  }

  /** Confirm changed items sequentially, freeing assignee slots first and retaining drafts on failure. */
  async function saveMetadata(kind: 'labels' | 'assignees') {
    if (
      !issue ||
      !canWrite ||
      metadataSubmitting.current ||
      write.isPending ||
      commentWrite.isPending ||
      editingTitle ||
      detail.isFetching
    )
      return
    const changes = metadataChanges[kind].sort(
      ([, left], [, right]) => Number(left) - Number(right),
    )
    if (!changes.length) return
    metadataSubmitting.current = true
    setSavingMetadata(true)
    try {
      let accepted = issue
      for (const [value, selected] of changes) {
        const present =
          kind === 'labels'
            ? getIssueStatus(accepted, config.mapping).labels.some(
                (label) => label.name.toLowerCase() === value.toLowerCase(),
              )
            : accepted.assignees.some(
                (user) => user.login.toLowerCase() === value.toLowerCase(),
              )
        if (present === selected) continue
        const saved = await write.submit(
          kind === 'labels'
            ? { label: value, remove: !selected }
            : { assignee: value, remove: !selected },
        )
        if (!saved) return
        accepted = saved
      }
      setMetadataDrafts((drafts) => ({
        ...drafts,
        [kind]: new Map<string, boolean>(),
      }))
      setSelector(null)
    } catch (error) {
      if (mounted.current && !hasIssueStatus(error, 401, 403))
        notify.error(
          kind === 'labels'
            ? 'Could not update labels'
            : 'Could not update assignees',
          error,
        )
    } finally {
      metadataSubmitting.current = false
      setSavingMetadata(false)
    }
  }

  /** Assign only the new label, leaving the other unsaved dropdown choices in place. */
  async function addCreatedLabel(label: RepositoryLabel) {
    setSearch(label.name)
    try {
      const accepted = await assignCreatedLabel.submit({
        label: label.name,
        remove: false,
      })
      if (!mounted.current) return
      if (accepted) notify.success('Label created and assigned')
      else
        notify.warning('Label created, but assignment could not be confirmed.')
    } catch (error) {
      if (mounted.current)
        notify.warning(
          'Label created, but assignment could not be confirmed.',
          error,
        )
    }
  }

  /** Clear only confirmed comments and preserve the complete Markdown draft on failed or uncertain outcomes. */
  async function saveComment() {
    if (
      !canWrite ||
      !commentDraft.ready ||
      commentDraft.clearing ||
      commentWrite.isPending ||
      write.isPending ||
      metadataSubmitting.current ||
      !draftComment.trim()
    )
      return
    try {
      if (await commentWrite.submit(draftComment)) {
        if (mounted.current) notify.success('Comment posted to GitHub.')
        await commentDraft.clear(commentDraft.value)
      }
    } catch (error) {
      if (mounted.current && !hasIssueStatus(error, 401))
        notify.error('Could not post comment', error)
    }
  }

  /** Preserve edits and the original raw baseline until an explicit, confirmed save. */
  async function saveCommentEdit() {
    if (
      !editingComment ||
      !editingComment.safe ||
      !editingComment.body.trim() ||
      editingComment.body === editingComment.baseline ||
      !canWrite ||
      commentChange.isPending
    )
      return
    try {
      const result = await commentChange.submit(editingComment)
      if (result) {
        setEditingComment(null)
        if (mounted.current) notify.success('Comment saved')
      }
    } catch (error) {
      if (mounted.current && !hasIssueStatus(error, 401, 409))
        notify.error('Could not save comment', error)
    }
  }

  /** Delete only after the user confirms; leave the dialog and comment intact on failure. */
  async function confirmCommentDelete() {
    if (deletingComment === null || !canWrite || commentChange.isPending) return
    try {
      const result = await commentChange.submit({
        id: deletingComment,
        remove: true,
      })
      if (result) {
        setDeletingComment(null)
        if (mounted.current) notify.success('Comment deleted')
      }
    } catch (error) {
      if (mounted.current && !hasIssueStatus(error, 401))
        notify.error('Could not delete comment', error)
    }
  }

  return (
    <div className="max-w-6xl">
      {/* Issue navigation stays available during loading and failures */}
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b pb-3 text-xs text-muted-foreground">
        <Link
          to={`${workspacePath}${location.search}`}
          state={{ userId, repositoryId: repository.id }}
          className="inline-flex min-h-7 items-center gap-1.5 rounded-md hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {t('Back to issues')}
        </Link>
        <span className="min-w-0 truncate">
          {repository.full_name}
          {!issue && ` / #${number}`}
        </span>
      </header>

      {/* Initial load and protected-read errors */}
      {detail.isPending && (
        <div role="status" aria-busy="true" className="space-y-6">
          <p className="text-xs text-muted-foreground">{t('Loading issue…')}</p>
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}
      {detail.isError && !issue && (
        <FeedbackAlert
          className="max-w-xl"
          title={t('Issue unavailable')}
          description={feedbackMessage(
            detail.error,
            'Issue content could not be loaded. Please retry shortly.',
          )}
        >
          {detail.error instanceof IssueReadError &&
            detail.error.retryAt > detail.errorUpdatedAt && (
              <p className="mt-2 text-xs text-muted-foreground">
                {t('Retry after {{date}}', {
                  date: date(new Date(detail.error.retryAt).toISOString()),
                })}
              </p>
            )}
          <Button
            variant="outline"
            disabled={detail.isFetching}
            onClick={() => void detail.refetch()}
          >
            {t(detail.isFetching ? 'Loading…' : 'Retry')}
          </Button>
        </FeedbackAlert>
      )}

      {/* Main reading column and separate issue properties */}
      {issue && (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_13rem] xl:gap-8 xl:grid-cols-[minmax(0,1fr)_15rem]">
          <article className="min-w-0">
            {/* Issue identity, mapped status and freshness */}
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-mono">#{issue.number}</span>
              {mapped && <StatusIcon status={mapped.status} />}
              <span>{t(statusName ?? 'Mapping conflict')}</span>
            </div>

            {/* One persistent field keeps text layout identical before and during editing */}
            <h1 className="sr-only">{issue.title}</h1>
            <form
              aria-label={t('Edit title')}
              aria-busy={write.isPending}
              className="flex items-start gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void saveTitle()
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  void saveTitle()
              }}
            >
              <Textarea
                aria-label={t('Title')}
                aria-invalid={editingTitle && !draftTitle.trim()}
                aria-describedby={
                  editingTitle && !draftTitle.trim()
                    ? 'issue-title-error'
                    : undefined
                }
                rows={1}
                required
                value={editingTitle ? draftTitle : issue.title}
                readOnly={!editingTitle || !canWrite}
                disabled={write.isPending || savingMetadata}
                onFocus={() => {
                  if (!editingTitle && !detail.isFetching) editTitle()
                }}
                onClick={() => {
                  if (!editingTitle && !detail.isFetching) editTitle()
                }}
                onChange={(event) =>
                  setDraftTitle(event.target.value.replace(/[\r\n]+/g, ' '))
                }
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    if (editingTitle) void saveTitle()
                    else if (!detail.isFetching) editTitle()
                  }
                  if (event.key === 'Escape' && editingTitle) {
                    event.preventDefault()
                    cancelTitle()
                  }
                }}
                className={`block min-h-[calc(1.375em_+_0.5rem)] min-w-0 flex-1 resize-none overflow-hidden rounded-sm border-0 bg-transparent px-0 py-1 text-xl leading-snug font-semibold tracking-tight outline-none focus-visible:ring-0 [field-sizing:content] sm:text-2xl ${editingTitle ? 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring' : canWrite ? 'cursor-pointer hover:bg-muted/30' : ''}`}
              />

              {/* Reserve action width in both modes so showing controls cannot rewrap the title */}
              <div
                aria-hidden={!editingTitle}
                className={`flex shrink-0 gap-1 pt-1 ${editingTitle ? '' : 'invisible'}`}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="size-8 p-0"
                  aria-label={t(write.isPending ? 'Saving…' : 'Save')}
                  title={t('Save')}
                  disabled={
                    !editingTitle ||
                    !draftTitle.trim() ||
                    write.isPending ||
                    !canWrite
                  }
                >
                  <svg
                    aria-hidden="true"
                    className="size-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="size-8 p-0"
                  aria-label={t('Cancel')}
                  title={t('Cancel')}
                  disabled={!editingTitle || write.isPending}
                  onClick={cancelTitle}
                >
                  <svg
                    aria-hidden="true"
                    className="size-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="m6 6 12 12M6 18 18 6" />
                  </svg>
                </Button>
              </div>
            </form>
            {editingTitle && !draftTitle.trim() && (
              <p
                id="issue-title-error"
                className="mt-2 text-xs text-destructive"
              >
                {t('Enter an issue title.')}
              </p>
            )}

            {hasMappingError && write.error && (
              <FeedbackAlert
                className="mt-3"
                title={t('Status mapping needs attention')}
                description={
                  <Trans
                    i18nKey={write.error.message}
                    components={{ settingsLink: <RepositorySettingsLink /> }}
                  />
                }
              />
            )}
            {(savingMetadata || write.isPending) && (
              <p role="status" className="mt-3 text-xs text-muted-foreground">
                {t('Saving…')}
              </p>
            )}
            {sessionExpired && (
              <FeedbackAlert
                className="mt-3"
                title={t('GitHub session expired')}
                description={t(
                  'Copy any unsaved edits before reconnecting to GitHub.',
                )}
              />
            )}
            {!canWrite && (
              <FeedbackAlert
                variant="warning"
                className="mt-3"
                title={t('Issue editing unavailable')}
                description={t(
                  'Writing requires repository push access and App Issues write permission. Check access in GitHub.',
                )}
              />
            )}
            {detail.isError && !requestFailure && !sessionExpired && (
              <FeedbackAlert
                className="mt-3"
                title={t('Could not refresh GitHub')}
                description={feedbackMessage(detail.error)}
              >
                <Button
                  size="sm"
                  variant="outline"
                  disabled={detail.isFetching}
                  onClick={() => void detail.refetch()}
                >
                  {t('Retry')}
                </Button>
              </FeedbackAlert>
            )}
            <p role="status" className="mt-3 text-[11px] text-muted-foreground">
              {t(
                detail.isFetching || !detail.isFetchedAfterMount
                  ? 'Checking latest GitHub content… Cached content may be shown.'
                  : 'Last successful GitHub check: {{date}}',
                { date: date(new Date(detail.dataUpdatedAt).toISOString()) },
              )}
            </p>
            {mapped?.status === 'conflict' && (
              <p className="mt-3 text-xs text-warning">
                {t(
                  'Status mapping needs attention. GitHub state and reason are shown in properties.',
                )}
              </p>
            )}

            {/* Description edits remain local until Save; refetches never replace the original baseline. */}
            <section aria-label={t('Description')} className="mt-6 min-w-0">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">{t('Description')}</h2>
                {canWrite && description.draft === null && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={
                      detail.isFetching ||
                      !detail.isFetchedAfterMount ||
                      detail.isError
                    }
                    onClick={() => description.open(issue)}
                  >
                    {t('Edit description')}
                  </Button>
                )}
              </div>

              {requestFailure && (
                <FeedbackAlert
                  className="mb-3"
                  title={t('Could not refresh GitHub')}
                  description={t(
                    'Editing was canceled, but the latest GitHub description could not be loaded. The last loaded version is shown. Retry to refresh it.',
                  )}
                >
                  {requestFailure.retryAt > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {t('Retry after {{date}}', {
                        date: date(
                          new Date(requestFailure.retryAt).toISOString(),
                        ),
                      })}
                    </p>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={description.canceling}
                    onClick={() => void description.refreshRemote()}
                  >
                    {t('Retry')}
                  </Button>
                </FeedbackAlert>
              )}

              {description.draft !== null ? (
                <div className="space-y-3">
                  {/* The existing editor keeps both representations local until Save. */}
                  <MarkdownEditor
                    value={description.draft.localDraft}
                    onChange={description.change}
                    onSafetyChange={description.safety}
                    label={t('Description')}
                    fullName={issue.full_name}
                    defaultBranch={issue.default_branch}
                    githubUrl={issue.html_url}
                    disabled={description.draft.saving}
                    readOnly={!canWrite}
                  />

                  {/* Failure and conversion warnings retain an editable, copyable local source. */}
                  {(description.draft.error || !description.draft.safe) && (
                    <FeedbackAlert
                      variant="warning"
                      title={t(
                        !description.draft.safe
                          ? 'Unsafe Conversion'
                          : description.draft.latestRemote !== null ||
                              hasIssueStatus(description.draft.error, 409)
                            ? 'Conflict'
                            : 'Unsaved changes',
                      )}
                      description={
                        description.draft.latestRemote !== null
                          ? t(
                              'The remote description changed. Save is blocked to protect both versions.',
                            )
                          : !hasIssueStatus(description.draft.error, 401)
                            ? feedbackMessage(description.draft.error)
                            : undefined
                      }
                    >
                      {!description.draft.safe && (
                        <p className="text-xs">
                          {t(
                            'Unsafe conversion blocked Save. Edit the preserved Markdown source before saving.',
                          )}
                        </p>
                      )}
                      <Collapsible className="text-xs">
                        <CollapsibleTrigger>
                          {t('Local Markdown (select to copy)')}
                        </CollapsibleTrigger>
                        <CollapsiblePanel>
                          <Textarea
                            readOnly
                            aria-label={t('Local Markdown (select to copy)')}
                            rows={6}
                            value={description.draft.localDraft}
                            className="mt-2 py-2 font-mono"
                          />
                        </CollapsiblePanel>
                      </Collapsible>
                      {description.draft.latestRemote !== null && (
                        <Collapsible className="text-xs">
                          <CollapsibleTrigger>
                            {t('Latest remote Markdown')}
                          </CollapsibleTrigger>
                          <CollapsiblePanel>
                            <Textarea
                              readOnly
                              aria-label={t('Latest remote Markdown')}
                              rows={8}
                              value={description.draft.latestRemote}
                              className="mt-2 py-2 font-mono"
                            />
                          </CollapsiblePanel>
                        </Collapsible>
                      )}
                    </FeedbackAlert>
                  )}

                  {/* Save writes explicitly; Cancel confirms dirty drafts in a modal. */}
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={description.draft.saving}
                      onClick={() => {
                        if (description.dirty) {
                          setConfirmForceSave(false)
                          setConfirmDescription(true)
                        } else void description.close()
                      }}
                    >
                      {t(description.canceling ? 'Loading…' : 'Cancel')}
                    </Button>

                    <Button
                      type="button"
                      className="h-7 text-xs"
                      disabled={
                        !canWrite ||
                        description.draft.saving ||
                        !description.draft.safe ||
                        description.draft.latestRemote !== null ||
                        description.draft.localDraft ===
                          description.draft.baseline
                      }
                      onClick={() => void description.save()}
                    >
                      {t(description.draft.saving ? 'Saving…' : 'Save')}
                    </Button>

                    {description.draft.latestRemote !== null && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={
                          !canWrite ||
                          description.draft.saving ||
                          !description.draft.safe ||
                          description.draft.localDraft ===
                            description.draft.latestRemote
                        }
                        onClick={() => {
                          setConfirmForceSave(true)
                          setConfirmDescription(true)
                        }}
                      >
                        {t('Force Save')}
                      </Button>
                    )}
                  </div>

                  {/* Escape and Keep editing both preserve this draft. */}
                  <DialogSurface
                    alert
                    open={confirmDescription}
                    onDismiss={() => setConfirmDescription(false)}
                    className="max-w-md p-5 sm:p-6"
                  >
                    <DialogTitle
                      render={<h3 />}
                      className="text-lg font-semibold"
                    >
                      {t(
                        confirmForceSave
                          ? 'Force save description?'
                          : 'Discard local description changes?',
                      )}
                    </DialogTitle>
                    <DialogDescription className="mt-3 text-sm text-muted-foreground">
                      {t(
                        confirmForceSave
                          ? 'This replaces the displayed remote description with your local draft. If the next check finds another remote change, saving will stop.'
                          : 'Unsaved description changes will be lost.',
                      )}
                    </DialogDescription>
                    <div className="dialog-footer mt-5">
                      <DialogClose render={<Button variant="outline" />}>
                        {t('Keep editing')}
                      </DialogClose>
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => {
                          setConfirmDescription(false)
                          if (confirmForceSave) void description.save(true)
                          else void description.close()
                        }}
                      >
                        {t(confirmForceSave ? 'Force Save' : 'Discard changes')}
                      </Button>
                    </div>
                  </DialogSurface>
                </div>
              ) : issue.body?.trim() ? (
                <IssueMarkdown
                  body={issue.body}
                  fullName={issue.full_name}
                  defaultBranch={issue.default_branch}
                  githubUrl={issue.html_url}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t('No description provided.')}
                </p>
              )}
            </section>

            {/* Comments have their own loading, error, empty and pagination states */}
            <section
              aria-labelledby="activity-heading"
              className="mt-8 border-t pt-5"
            >
              <h2 id="activity-heading" className="text-sm font-semibold">
                {t('Activity')}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('GitHub comments · {{count}} total', {
                  count: issue.comments,
                })}
              </p>

              {/* Markdown composer submits once and retains failed drafts */}
              {canWrite && (
                <form
                  className="mt-4 space-y-3"
                  aria-busy={commentWrite.isPending}
                  onSubmit={(event) => {
                    event.preventDefault()
                    void saveComment()
                  }}
                >
                  <p className="text-xs font-medium">{t('Add a comment')}</p>

                  {/* Both modes preserve the same Markdown draft until explicit submission. */}
                  {commentDraft.ready && (
                    <MarkdownEditor
                      value={draftComment}
                      onChange={(body) =>
                        commentDraft.change({ ...commentDraft.value, body })
                      }
                      label={t('Add a comment')}
                      fullName={issue.full_name}
                      defaultBranch={issue.default_branch}
                      githubUrl={issue.html_url}
                      disabled={commentDraft.clearing || commentWrite.isPending}
                    />
                  )}
                  {!commentDraft.ready && (
                    <p role="status" className="text-xs text-muted-foreground">
                      {t('Recovering local draft…')}
                    </p>
                  )}
                  {commentDraft.error && (
                    <FeedbackAlert
                      variant="warning"
                      title={t('Local draft needs attention')}
                      description={t(commentDraft.error)}
                    />
                  )}

                  {/* Submission uses the same Markdown from either tab */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-muted-foreground">
                      {t('Markdown and GFM supported.')}
                    </span>

                    {/* Keep composer actions together at the trailing edge. */}
                    <div className="ml-auto flex flex-wrap justify-end gap-2">
                      {!!draftComment && (
                        <Button
                          type="button"
                          variant="outline"
                          className="h-8 text-xs"
                          disabled={
                            !commentDraft.ready ||
                            commentDraft.clearing ||
                            commentWrite.isPending
                          }
                          onClick={() => void commentDraft.clear()}
                        >
                          {t('Discard draft')}
                        </Button>
                      )}
                      <Button
                        type="submit"
                        className="h-8 text-xs"
                        disabled={
                          commentWrite.isPending ||
                          !commentDraft.ready ||
                          commentDraft.clearing ||
                          write.isPending ||
                          savingMetadata ||
                          editingTitle ||
                          !draftComment.trim() ||
                          !comments.data?.pages.length
                        }
                      >
                        {t(
                          commentWrite.isPending
                            ? 'Submitting…'
                            : 'Submit comment',
                        )}
                      </Button>
                    </div>
                  </div>
                  {!comments.data?.pages.length && (
                    <p className="text-xs text-muted-foreground">
                      {t('Load comments before submitting.')}
                    </p>
                  )}
                </form>
              )}

              {comments.isPending && (
                <p role="status" className="mt-6 text-sm text-muted-foreground">
                  {t('Loading comments…')}
                </p>
              )}
              {comments.isRefetching && !comments.isFetchingNextPage && (
                <p role="status" className="mt-4 text-xs text-muted-foreground">
                  {t('Checking latest comments… Cached comments may be shown.')}
                </p>
              )}
              {comments.isError && !hasIssueStatus(comments.error, 401) && (
                <FeedbackAlert
                  title={t('Comments could not be loaded')}
                  className="mt-5"
                  description={feedbackMessage(comments.error)}
                >
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t(
                      'Comments could not be fully loaded. Previously loaded comments may be outdated.',
                    )}
                  </p>
                  {comments.error instanceof IssueReadError &&
                    comments.error.retryAt > comments.errorUpdatedAt && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {t('Retry after {{date}}', {
                          date: date(
                            new Date(comments.error.retryAt).toISOString(),
                          ),
                        })}
                      </p>
                    )}
                  <Button
                    variant="outline"
                    className="mt-3 h-8 text-xs"
                    disabled={comments.isFetching}
                    onClick={() =>
                      void (comments.isFetchNextPageError
                        ? comments.fetchNextPage({ cancelRefetch: false })
                        : comments.refetch())
                    }
                  >
                    {t('Retry comments')}
                  </Button>
                </FeedbackAlert>
              )}
              {comments.isSuccess && activity.length === 0 && (
                <p className="mt-6 text-sm text-muted-foreground">
                  {t('No comments yet.')}
                </p>
              )}
              <ol
                className={
                  activity.length ? 'mt-4 divide-y border-y' : undefined
                }
              >
                {activity.map((comment) => (
                  <li
                    key={comment.id}
                    className="relative min-w-0 py-3"
                    id={`issuecomment-${comment.id}`}
                  >
                    {/* Comment author and timestamps */}
                    <div
                      className={`mb-3 flex min-h-7 flex-wrap items-center gap-2 text-xs text-muted-foreground ${canWrite && String(comment.author?.id) === userId && editingComment?.id !== comment.id ? 'pr-20' : ''}`}
                    >
                      {comment.author ? (
                        <a
                          href={`https://github.com/${encodeURIComponent(comment.author.login)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 font-medium text-foreground"
                        >
                          <Avatar className="size-6">
                            <AvatarImage
                              src={`https://avatars.githubusercontent.com/u/${comment.author.id}?s=48`}
                              alt=""
                              loading="lazy"
                              referrerPolicy="no-referrer"
                            />
                            <AvatarFallback aria-hidden="true">
                              {comment.author.login.slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          {comment.author.login}
                        </a>
                      ) : (
                        <span>{t('Deleted user')}</span>
                      )}
                      <a
                        href={comment.html_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-foreground"
                      >
                        <time dateTime={comment.created_at}>
                          {date(comment.created_at)}
                        </time>{' '}
                        ↗
                      </a>
                      {comment.updated_at !== comment.created_at && (
                        <span title={date(comment.updated_at)}>
                          {t('Edited {{date}}', {
                            date: date(comment.updated_at),
                          })}
                        </span>
                      )}
                    </div>

                    {/* Only the session author's comments expose explicit write actions. */}
                    {canWrite &&
                      String(comment.author?.id) === userId &&
                      editingComment?.id !== comment.id && (
                        <div className="absolute top-3 right-0 flex gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            className="size-7 border-0 bg-transparent p-1 text-muted-foreground shadow-none hover:text-foreground"
                            aria-label={t('Edit comment')}
                            title={t('Edit comment')}
                            disabled={
                              !!editingComment || commentChange.isPending
                            }
                            onClick={() => {
                              commentChange.reset()
                              setEditingComment({
                                id: comment.id,
                                baseline: comment.body ?? '',
                                body: comment.body ?? '',
                                safe: true,
                                original: comment,
                              })
                            }}
                          >
                            <svg
                              aria-hidden="true"
                              className="size-4"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m16 3 5 5M4 15 16 3a3.5 3.5 0 0 1 5 5L9 20l-6 1 1-6Z" />
                            </svg>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className="size-7 border-0 bg-transparent p-1 text-muted-foreground shadow-none hover:text-destructive"
                            aria-label={t('Delete comment')}
                            title={t('Delete comment')}
                            disabled={
                              !!editingComment || commentChange.isPending
                            }
                            onClick={(event) => {
                              deleteCommentTrigger.current = event.currentTarget
                              commentChange.reset()
                              setDeletingComment(comment.id)
                            }}
                          >
                            <svg
                              aria-hidden="true"
                              className="size-4"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M3 6h18M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7M14 10v7" />
                            </svg>
                          </Button>
                        </div>
                      )}

                    {/* Comment editing retains raw Markdown and never writes on mode changes. */}
                    {editingComment?.id === comment.id ? (
                      <form
                        className="space-y-3"
                        aria-busy={commentChange.isPending}
                        onSubmit={(event) => {
                          event.preventDefault()
                          void saveCommentEdit()
                        }}
                      >
                        <MarkdownEditor
                          value={editingComment.body}
                          label={t('Edit comment')}
                          fullName={issue.full_name}
                          defaultBranch={issue.default_branch}
                          githubUrl={comment.html_url}
                          disabled={commentChange.isPending}
                          onChange={(body, mode) =>
                            setEditingComment((current) =>
                              current
                                ? {
                                    ...current,
                                    body:
                                      mode === 'rich' &&
                                      sameMarkdownContent(
                                        current.baseline,
                                        body,
                                      )
                                        ? current.baseline
                                        : body,
                                  }
                                : current,
                            )
                          }
                          onSafetyChange={(safe) =>
                            setEditingComment((current) =>
                              current ? { ...current, safe } : current,
                            )
                          }
                        />

                        {/* Explicit save/cancel and retained failure feedback */}
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            disabled={commentChange.isPending}
                            onClick={() => {
                              setEditingComment(null)
                              commentChange.reset()
                              void comments.refetch()
                            }}
                          >
                            {t('Cancel')}
                          </Button>
                          <Button
                            type="submit"
                            disabled={
                              commentChange.isPending ||
                              !canWrite ||
                              !editingComment.safe ||
                              !editingComment.body.trim() ||
                              editingComment.body === editingComment.baseline
                            }
                          >
                            {t(commentChange.isPending ? 'Saving…' : 'Save')}
                          </Button>
                        </div>
                        {!editingComment.safe && (
                          <FeedbackAlert
                            variant="warning"
                            title={t('Unsafe Conversion')}
                            description={t(
                              'Unsafe conversion blocked Save. Edit the preserved Markdown source before saving.',
                            )}
                          />
                        )}
                        {hasIssueStatus(commentChange.error, 409) && (
                          <FeedbackAlert
                            variant="warning"
                            title={t('Conflict')}
                            description={feedbackMessage(commentChange.error)}
                          />
                        )}
                      </form>
                    ) : comment.body?.trim() ? (
                      <IssueMarkdown
                        body={comment.body}
                        fullName={issue.full_name}
                        defaultBranch={issue.default_branch}
                        githubUrl={comment.html_url}
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {t('Empty comment')}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
              {comments.hasNextPage && !comments.isError && (
                <Button
                  variant="outline"
                  className="mt-8 w-full text-xs"
                  disabled={comments.isFetching}
                  onClick={() =>
                    void comments.fetchNextPage({ cancelRefetch: false })
                  }
                >
                  {t(
                    comments.isFetchingNextPage
                      ? 'Loading comments…'
                      : 'Load more comments',
                  )}
                </Button>
              )}
              {activity.length > 0 && (
                <p className="mt-5 text-xs text-muted-foreground">
                  {t(
                    comments.hasNextPage || comments.isError
                      ? '{{count}} comments loaded · Incomplete'
                      : '{{count}} comments loaded',
                    { count: activity.length },
                  )}
                </p>
              )}
            </section>
          </article>

          {/* Issue properties retain separate status and ordinary metadata controls */}
          <aside
            aria-label={t('Properties')}
            className="min-w-0 border-t pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4 xl:pl-6"
          >
            <h2 className="mb-4 text-sm font-semibold">{t('Properties')}</h2>
            <dl className="space-y-4 text-xs">
              {/* The current status directly opens its available transitions */}
              <div>
                <dt className="mb-2 text-muted-foreground">{t('Status')}</dt>
                <dd>
                  {canWrite ? (
                    <Select
                      value={mapped?.status ?? ''}
                      disabled={
                        write.isPending ||
                        savingMetadata ||
                        editingTitle ||
                        detail.isFetching
                      }
                      onValueChange={(value) => {
                        write.reset()
                        setDuplicateNumber('')
                        if (value === 'duplicate') setTargetStatus('duplicate')
                        else {
                          setTargetStatus('')
                          void saveStatus(value as IssueStatus)
                        }
                      }}
                    >
                      <SelectTrigger
                        aria-label={t(
                          issue.state === 'closed'
                            ? 'Reopen as'
                            : 'Change status',
                        )}
                        className="h-8 w-full text-xs"
                      >
                        <SelectValue>
                          <span className="flex items-center gap-2">
                            {mapped && <StatusIcon status={mapped.status} />}
                            {t(
                              write.isPending
                                ? 'Saving…'
                                : (statusName ?? 'Mapping conflict'),
                            )}
                          </span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {defaultStatuses
                          .filter(
                            (status) =>
                              issue.state === 'open' || status.state === 'open',
                          )
                          .map((status) => (
                            <SelectItem
                              key={status.id}
                              value={status.id}
                              className="text-xs"
                              disabled={
                                status.id === mapped?.status ||
                                (mapped?.status === 'conflict' &&
                                  status.state === 'open')
                              }
                            >
                              <span className="flex items-center gap-2">
                                <StatusIcon status={status.id} />
                                {t(status.title)}
                              </span>
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="flex items-center gap-2">
                      {mapped && <StatusIcon status={mapped.status} />}
                      {t(statusName ?? 'Mapping conflict')}
                    </span>
                  )}

                  {/* Duplicate references use an Issue Number here and an Issue ID at GitHub */}
                  {canWrite && targetStatus === 'duplicate' && (
                    <form
                      className="mt-3 space-y-3"
                      onSubmit={(event) => {
                        event.preventDefault()
                        void saveStatus('duplicate')
                      }}
                    >
                      <label className="block">
                        {t('Original issue number')}
                        <Input
                          autoFocus
                          required
                          inputMode="numeric"
                          pattern="[1-9][0-9]*"
                          aria-invalid={!!duplicateError}
                          aria-describedby={
                            duplicateError
                              ? 'duplicate-target-error'
                              : undefined
                          }
                          value={duplicateNumber}
                          disabled={write.isPending}
                          onChange={(event) =>
                            setDuplicateNumber(event.target.value)
                          }
                          className="mt-2 w-full"
                        />
                      </label>
                      {duplicateError && (
                        <p
                          id="duplicate-target-error"
                          className="text-destructive"
                        >
                          {t(invalidDuplicateTargetMessage)}
                        </p>
                      )}
                      <div className="flex gap-2">
                        <Button
                          type="submit"
                          className="h-8 flex-1 text-xs"
                          disabled={
                            write.isPending ||
                            editingTitle ||
                            detail.isFetching ||
                            invalidDuplicateNumber
                          }
                        >
                          {t(write.isPending ? 'Saving…' : 'Save')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-8 text-xs"
                          disabled={write.isPending}
                          onClick={() => {
                            setTargetStatus('')
                            setDuplicateNumber('')
                          }}
                        >
                          {t('Cancel')}
                        </Button>
                      </div>
                    </form>
                  )}
                  {canWrite && issue.state === 'closed' && (
                    <p className="mt-2 leading-5 text-muted-foreground">
                      {t(
                        'Reopen this issue before choosing another closed reason.',
                      )}
                    </p>
                  )}
                </dd>
              </div>

              <div>
                <dt className="mb-2 text-muted-foreground">
                  {t('GitHub state')}
                </dt>
                <dd>{issue.state}</dd>
              </div>
              <div>
                <dt className="mb-2 text-muted-foreground">
                  {t('State reason')}
                </dt>
                <dd>{issue.state_reason ?? '—'}</dd>
              </div>
              {/* Searchable multi-selection for repository users and ordinary labels */}
              {(['assignees', 'labels'] as const).map((kind) => (
                <div key={kind} className="relative">
                  <dt className="mb-2 text-muted-foreground">
                    {t(kind === 'labels' ? 'Labels' : 'Assignees')}
                  </dt>
                  <dd>
                    <Popover
                      open={selector === kind}
                      onOpenChange={(open, details) => {
                        const target = details.event.target
                        if (
                          metadataSubmitting.current ||
                          labelToCreate !== null ||
                          (target instanceof Element &&
                            target.closest('[data-notifications]'))
                        ) {
                          details.cancel()
                          return
                        }
                        if (open) setSearch('')
                        setSelector((current) =>
                          open ? kind : current === kind ? null : current,
                        )
                      }}
                    >
                      <PopoverTrigger
                        render={<Button variant="ghost" />}
                        aria-label={t(
                          kind === 'labels'
                            ? 'Manage labels'
                            : 'Manage assignees',
                        )}
                        disabled={
                          !canWrite ||
                          editingTitle ||
                          savingMetadata ||
                          write.isPending ||
                          commentWrite.isPending
                        }
                        className={`h-auto min-h-8 w-full justify-start gap-1.5 whitespace-normal px-2 py-1 text-left enabled:hover:border-border enabled:hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-accent disabled:opacity-60 ${
                          (
                            kind === 'labels'
                              ? mapped?.labels.length
                              : issue.assignees.length
                          )
                            ? 'border-transparent'
                            : 'border-border'
                        }`}
                      >
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                          {kind === 'labels' ? (
                            mapped?.labels.length ? (
                              mapped.labels.map((label) => (
                                <Badge
                                  key={label.id ?? label.name}
                                  className="max-w-full whitespace-normal py-0.5"
                                >
                                  <BadgeDot
                                    className="text-muted-foreground"
                                    style={
                                      label.color
                                        ? { color: `#${label.color}` }
                                        : undefined
                                    }
                                  />
                                  <span className="min-w-0 break-all">
                                    {label.name}
                                  </span>
                                </Badge>
                              ))
                            ) : (
                              <span className="px-1">{t('No labels')}</span>
                            )
                          ) : issue.assignees.length ? (
                            issue.assignees.map((user) => (
                              <span
                                key={user.id}
                                className="flex items-center gap-2 break-all"
                              >
                                <Avatar className="size-5">
                                  <AvatarImage
                                    src={`https://avatars.githubusercontent.com/u/${user.id}?s=48`}
                                    alt=""
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                  />
                                  <AvatarFallback aria-hidden="true">
                                    {user.login.slice(0, 1).toUpperCase()}
                                  </AvatarFallback>
                                </Avatar>
                                {user.login}
                              </span>
                            ))
                          ) : (
                            <span className="px-1">{t('Unassigned')}</span>
                          )}
                        </span>
                        {canWrite && (
                          <ChevronDown
                            aria-hidden="true"
                            className="size-3.5 shrink-0 text-muted-foreground"
                          />
                        )}
                      </PopoverTrigger>
                      {/* Choices stay local until explicitly saved. */}
                      <PopoverContent
                        aria-label={t(
                          kind === 'labels'
                            ? 'Manage labels'
                            : 'Manage assignees',
                        )}
                        className="w-72 max-w-[calc(100vw-2rem)] p-2"
                      >
                        <fieldset
                          aria-label={t(
                            kind === 'labels'
                              ? 'Manage labels'
                              : 'Manage assignees',
                          )}
                          disabled={
                            savingMetadata ||
                            write.isPending ||
                            commentWrite.isPending
                          }
                          aria-busy={savingMetadata}
                        >
                          <div className="mb-1.5 flex items-center gap-1.5">
                            <Input
                              aria-label={t(
                                kind === 'labels'
                                  ? 'Search labels'
                                  : 'Search assignees',
                              )}
                              value={search}
                              onChange={(event) =>
                                setSearch(event.target.value)
                              }
                              placeholder={t(
                                kind === 'labels'
                                  ? 'Search labels'
                                  : 'Search assignees',
                              )}
                              className="min-w-0 flex-1 text-xs"
                            />
                            <PopoverClose
                              render={<Button variant="ghost" size="icon" />}
                              aria-label={t('Close selector')}
                            >
                              <X aria-hidden="true" />
                            </PopoverClose>
                          </div>
                          {options.error &&
                            !hasIssueStatus(options.error, 401) && (
                              <FeedbackAlert
                                title={t('Could not load issue options')}
                                className="my-2"
                                description={feedbackMessage(options.error)}
                              >
                                <Button
                                  variant="outline"
                                  className="h-7 text-xs"
                                  disabled={options.isFetching}
                                  onClick={() => void options.refetch()}
                                >
                                  {t('Retry')}
                                </Button>
                              </FeedbackAlert>
                            )}
                          <div className="max-h-56 overflow-y-auto">
                            {kind === 'labels'
                              ? matchingLabels?.map((label) => (
                                  <label
                                    key={label.id}
                                    className="menu-option cursor-pointer text-xs hover:bg-accent focus-within:bg-accent"
                                  >
                                    <Checkbox
                                      aria-label={label.name}
                                      checked={
                                        metadataDrafts.labels.get(label.name) ??
                                        !!mapped?.labels.some(
                                          (item) =>
                                            item.id === label.id ||
                                            item.name.toLowerCase() ===
                                              label.name.toLowerCase(),
                                        )
                                      }
                                      disabled={
                                        !canWrite ||
                                        editingTitle ||
                                        write.isPending ||
                                        commentWrite.isPending ||
                                        detail.isFetching ||
                                        !!options.error
                                      }
                                      onCheckedChange={(checked) =>
                                        changeMetadata(
                                          'labels',
                                          label.name,
                                          checked,
                                        )
                                      }
                                    />
                                    <span
                                      className="size-2 shrink-0 rounded-full"
                                      style={{
                                        backgroundColor: `#${label.color}`,
                                      }}
                                    />
                                    <span className="break-all">
                                      {label.name}
                                    </span>
                                  </label>
                                ))
                              : assigneeOptions
                                  .filter((user) =>
                                    user.login
                                      .toLowerCase()
                                      .includes(search.toLowerCase()),
                                  )
                                  .map((user) => (
                                    <label
                                      key={user.id}
                                      className="menu-option cursor-pointer text-xs hover:bg-accent focus-within:bg-accent"
                                    >
                                      <Checkbox
                                        aria-label={user.login}
                                        checked={
                                          metadataDrafts.assignees.get(
                                            user.login,
                                          ) ??
                                          issue.assignees.some(
                                            (item) => item.id === user.id,
                                          )
                                        }
                                        disabled={
                                          !canWrite ||
                                          editingTitle ||
                                          write.isPending ||
                                          commentWrite.isPending ||
                                          detail.isFetching ||
                                          !!options.error
                                        }
                                        onCheckedChange={(checked) =>
                                          changeMetadata(
                                            'assignees',
                                            user.login,
                                            checked,
                                          )
                                        }
                                      />
                                      <Avatar className="size-5">
                                        <AvatarImage
                                          src={`https://avatars.githubusercontent.com/u/${user.id}?s=48`}
                                          alt=""
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                        />
                                        <AvatarFallback aria-hidden="true">
                                          {user.login.slice(0, 1).toUpperCase()}
                                        </AvatarFallback>
                                      </Avatar>
                                      <span className="break-all">
                                        {user.login}
                                      </span>
                                    </label>
                                  ))}
                            {options.isSuccess &&
                              !options.isFetching &&
                              !(kind === 'labels'
                                ? matchingLabels?.length || canOfferLabelCreate
                                : assigneeOptions.some((user) =>
                                    user.login
                                      .toLowerCase()
                                      .includes(search.toLowerCase()),
                                  )) && (
                                <p className="py-3 text-muted-foreground">
                                  {t(
                                    kind === 'labels'
                                      ? 'No matching repository labels.'
                                      : 'No matching assignable users.',
                                  )}
                                </p>
                              )}

                            {kind === 'labels' && canOfferLabelCreate && (
                              <Button
                                type="button"
                                variant="outline"
                                disabled={
                                  !canWrite || editingTitle || detail.isFetching
                                }
                                className="h-auto w-full justify-start whitespace-normal break-all px-2 py-2 text-left"
                                onClick={() => setLabelToCreate(proposedName)}
                              >
                                {t('Create "{{name}}"', { name: proposedName })}
                              </Button>
                            )}

                            {/* Loading stays below the available options without blocking selection */}
                            {options.isFetching && (
                              <div role="status">
                                <div className="flex items-center gap-2 p-2">
                                  <Skeleton className="size-3.5 shrink-0 rounded-sm" />
                                  <Skeleton
                                    className={
                                      kind === 'labels'
                                        ? 'size-2 shrink-0 rounded-full'
                                        : 'size-5 shrink-0 rounded-full'
                                    }
                                  />
                                  <Skeleton className="h-3 w-24" />
                                </div>
                                <span className="sr-only">{t('Loading…')}</span>
                              </div>
                            )}
                          </div>

                          {/* Only Save writes changes; Cancel explicitly discards the current card's draft */}
                          <div className="dialog-footer mt-2 pt-2">
                            <Button
                              type="button"
                              variant="outline"
                              className="h-8 text-xs"
                              onClick={() => cancelMetadata(kind)}
                            >
                              {t('Cancel')}
                            </Button>
                            <Button
                              type="button"
                              className="h-8 text-xs"
                              disabled={
                                !canWrite ||
                                editingTitle ||
                                detail.isFetching ||
                                metadataChanges[kind].length === 0
                              }
                              onClick={() => void saveMetadata(kind)}
                            >
                              {t(savingMetadata ? 'Saving…' : 'Save')}
                            </Button>
                          </div>
                          {/* Cover the entire card during saving while retaining its opaque background */}
                          {savingMetadata && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 z-10 cursor-wait rounded-lg bg-background/60"
                            />
                          )}
                        </fieldset>
                      </PopoverContent>
                      {kind === 'labels' && labelToCreate !== null && (
                        <CreateLabelDialog
                          userId={userId}
                          repositoryId={config.repositoryId}
                          initialName={labelToCreate}
                          assignToIssue
                          isProtectedName={isMappedLabel}
                          onCreated={addCreatedLabel}
                          onReload={async () =>
                            (await options.refetch({ throwOnError: true })).data
                              ?.labels ?? []
                          }
                          onClose={(existingName) => {
                            if (existingName) setSearch(existingName)
                            setLabelToCreate(null)
                          }}
                        />
                      )}
                    </Popover>
                  </dd>
                </div>
              ))}

              {/* Author identity is available on hover or focus without adding another text row */}
              <div>
                <dt className="mb-2 text-muted-foreground">{t('Author')}</dt>
                <dd>
                  {issue.author ? (
                    <TooltipProvider delayDuration={300}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <a
                            href={`https://github.com/${encodeURIComponent(issue.author.login)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={issue.author.login}
                            className="inline-flex rounded-full focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            <Avatar className="size-6">
                              <AvatarImage
                                src={`https://avatars.githubusercontent.com/u/${issue.author.id}?s=64`}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                              />
                              <AvatarFallback aria-hidden="true">
                                {issue.author.login.slice(0, 1).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          </a>
                        </TooltipTrigger>
                        <TooltipContent side="bottom">
                          {issue.author.login}
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ) : (
                    t('Deleted user')
                  )}
                </dd>
              </div>
              <div>
                <dt className="mb-2 text-muted-foreground">{t('Created')}</dt>
                <dd>
                  <time dateTime={issue.created_at}>
                    {date(issue.created_at)}
                  </time>
                </dd>
              </div>
              <div>
                <dt className="mb-2 text-muted-foreground">{t('Updated')}</dt>
                <dd>
                  <time dateTime={issue.updated_at}>
                    {date(issue.updated_at)}
                  </time>
                </dd>
              </div>
              {issue.closed_at && (
                <div>
                  <dt className="mb-2 text-muted-foreground">{t('Closed')}</dt>
                  <dd>
                    <time dateTime={issue.closed_at}>
                      {date(issue.closed_at)}
                    </time>
                  </dd>
                </div>
              )}
            </dl>
            <a
              href={issue.html_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-7 inline-block text-xs text-muted-foreground hover:text-foreground"
            >
              {t('Open in GitHub')} ↗
            </a>
          </aside>
        </div>
      )}

      {/* Confirm a permanent GitHub deletion before issuing any DELETE request. */}
      <DialogSurface
        alert
        open={deletingComment !== null}
        initialFocus={cancelDeleteComment}
        finalFocus={deleteCommentTrigger}
        onDismiss={() => {
          if (commentChange.isPending) return
          setDeletingComment(null)
          commentChange.reset()
        }}
        className="max-w-md p-5 sm:p-6"
      >
        <DialogTitle className="font-semibold">
          {t('Delete comment')}
        </DialogTitle>
        <DialogDescription className="mt-3 text-sm text-muted-foreground">
          {t(
            'Permanently delete this comment from GitHub? This cannot be undone.',
          )}
        </DialogDescription>
        {/* Pending prevents duplicate confirmation; failures retain both the comment and dialog. */}
        <div className="dialog-footer mt-5">
          {commentChange.error && (
            <Button
              type="button"
              variant="outline"
              disabled={commentChange.isPending || comments.isFetching}
              onClick={() => {
                void comments.refetch()
                void detail.refetch()
              }}
            >
              {t('Refresh comments')}
            </Button>
          )}
          <DialogClose
            render={<Button ref={cancelDeleteComment} variant="outline" />}
            disabled={commentChange.isPending}
          >
            {t('Cancel')}
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            disabled={!canWrite || commentChange.isPending}
            onClick={() => void confirmCommentDelete()}
          >
            {t(commentChange.isPending ? 'Deleting…' : 'Delete comment')}
          </Button>
        </div>
      </DialogSurface>
    </div>
  )
}
