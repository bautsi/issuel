import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ChevronDownIcon, RefreshCw, Search, Settings2 } from 'lucide-react'
import { NewIssueButton } from '@/components/new-issue-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { defaultStatuses } from '@/lib/issues'
import { readWorkspacePreferences } from '@/lib/workspace-preferences'
import type { WorkspacePreferences } from '@/lib/workspace-preferences'

const titleWidths = [
  'w-2/5',
  'w-1/3',
  'w-1/4',
  'w-1/4',
  'w-2/5',
  'w-1/3',
  'w-2/5',
  'w-1/3',
]

const sortLabels = new Map([
  ['created-desc', 'Newest created'],
  ['created-asc', 'Oldest created'],
  ['title', 'Title A–Z (loaded)'],
])

function DisabledSelect({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className: string
}) {
  return (
    <Select disabled>
      <SelectTrigger aria-label={label} className={className}>
        <SelectValue placeholder={value} />
      </SelectTrigger>
    </Select>
  )
}

function IssueSkeletonRows() {
  return titleWidths.map((width, index) => (
    <div key={index} className="workspace-issue-row">
      <Skeleton className="size-4 shrink-0 rounded-full" />
      <div className="w-9 shrink-0 sm:w-12">
        <Skeleton className="h-2.5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <Skeleton className={`h-3 min-w-8 ${width}`} />
      </div>
      <div className="hidden w-14 shrink-0 justify-end sm:flex">
        <Skeleton className="h-2.5 w-7" />
      </div>
    </div>
  ))
}

/** Match the group chrome without guessing which statuses have issues. */
export function WorkspaceIssueSkeleton({
  expandedGroups,
  grouped = true,
  status = 'all',
  showSummary = true,
}: {
  expandedGroups?: WorkspacePreferences['expandedGroups']
  grouped?: boolean
  status?: string
  showSummary?: boolean
}) {
  const groups = defaultStatuses
    .filter((group) => status === 'all' || group.id === status)
    .map((group) => ({
      id: group.id,
      expanded: expandedGroups?.[group.id] ?? group.defaultExpanded,
    }))
  const rowsGroup =
    groups.find((group) => group.expanded && group.id === 'backlog') ??
    groups.find((group) => group.expanded)

  return (
    <div aria-hidden="true">
      {showSummary && (
        <div className="workspace-count-row">
          <div className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-44 max-w-full" />
          </div>
        </div>
      )}
      {grouped ? (
        groups.map(({ id, expanded }) => (
          <div key={id} className="border-t">
            <div className="flex h-8 items-center gap-1.5 bg-muted px-3 sm:px-4">
              <Skeleton className="size-4 shrink-0 rounded-full bg-input" />
              <Skeleton className="h-2.5 w-16 bg-input" />
              <Skeleton className="h-2 w-3 bg-input" />
              <Skeleton className="ml-auto h-1.5 w-2 bg-input" />
            </div>
            {expanded &&
              (rowsGroup?.id === id ? (
                <IssueSkeletonRows />
              ) : (
                <div className="workspace-empty-group">
                  <div className="flex h-4 items-center">
                    <Skeleton className="h-2.5 w-28" />
                  </div>
                </div>
              ))}
          </div>
        ))
      ) : (
        <IssueSkeletonRows />
      )}
    </div>
  )
}

/** Keep the workspace controls and issue list in place while the repository loads. */
export function WorkspaceSkeleton({
  userId,
  repositoryId,
  canWrite = true,
}: {
  userId?: string
  repositoryId?: number
  canWrite?: boolean
}) {
  const { t } = useTranslation()
  const [searchParameters] = useSearchParams()
  const [expandedGroups] = useState(() =>
    userId !== undefined && repositoryId !== undefined
      ? readWorkspacePreferences(userId, repositoryId).preferences
          .expandedGroups
      : undefined,
  )
  const query = searchParameters.get('q') ?? ''
  const status = searchParameters.get('status') ?? 'all'
  const label = searchParameters.get('label') ?? ''
  const sort = searchParameters.get('sort') ?? 'updated'
  const grouped = searchParameters.get('group') !== 'none'
  const hasSearch = !!query.trim() || status !== 'all' || !!label || !grouped

  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">
        {t('Loading workspace…')}
      </span>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Skeleton className="h-5 w-32 max-w-full" />
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t(hasSearch ? 'Refresh search' : 'Refresh issues')}
            disabled
          >
            <RefreshCw aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('Settings')}
            disabled
          >
            <Settings2 aria-hidden="true" />
          </Button>
          {canWrite && <NewIssueButton disabled />}
        </div>
      </div>
      {!canWrite && <Skeleton className="mt-3 h-4 w-80 max-w-full" />}
      <div className="workspace-search-tools">
        <div className="workspace-search-field">
          <Input
            type="search"
            aria-label={t('Search all repository issues')}
            placeholder={t('Search title, body and comments…')}
            value={query}
            className="min-w-0 flex-1"
            disabled
          />
          <Button
            variant="outline"
            size="icon"
            aria-label={t('Search all repository issues')}
            disabled
          >
            <Search aria-hidden="true" />
          </Button>
        </div>
        {query && (
          <Button variant="outline" className="text-xs" disabled>
            {t('Clear search')}
          </Button>
        )}
        <DisabledSelect
          label={t('Filter by status')}
          value={t(
            defaultStatuses.find(({ id }) => id === status)?.title ??
              'All statuses',
          )}
          className="h-8 w-32 max-w-full text-xs"
        />
        <Button
          variant="outline"
          className="w-32 max-w-full justify-between text-xs"
          aria-label={t('Filter by label')}
          disabled
        >
          <span className="truncate">{label || t('All labels')}</span>
          <ChevronDownIcon
            aria-hidden="true"
            className="size-3.5 text-muted-foreground"
          />
        </Button>
        {(query.trim() || status !== 'all' || label) && (
          <Button variant="outline" className="text-xs" disabled>
            {t('Reset filters')}
          </Button>
        )}
      </div>
      <div className="mt-4 min-w-0 border-y">
        <div className="workspace-list-toolbar">
          <h2 className="text-sm font-semibold">{t('Issues')}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-8 items-center gap-2 px-2 text-xs font-medium text-muted-foreground opacity-60">
              <Switch
                aria-label={t('Group by status')}
                checked={grouped}
                disabled
              />
              {t('Group by status')}
            </label>
            <DisabledSelect
              label={t(
                sort === 'title'
                  ? 'Sort loaded issues'
                  : 'Sort all search results',
              )}
              value={t(sortLabels.get(sort) ?? 'Recently updated')}
              className="h-8 w-44 max-w-full text-xs"
            />
          </div>
        </div>
        <WorkspaceIssueSkeleton
          expandedGroups={expandedGroups}
          grouped={grouped}
          status={status}
          showSummary={!hasSearch}
        />
      </div>
    </div>
  )
}
