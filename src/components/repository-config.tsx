import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useMatch } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FeedbackAlert } from '@/components/ui/feedback-alert'
import { WorkspaceSkeleton } from '@/components/workspace-skeleton'
import { RepositorySettings } from '@/components/repository-settings'
import {
  RepositoryConfigContext,
  useRepositoryConfigQuery,
} from '@/lib/use-repository-config'
import { hasIssueStatus } from '@/lib/issues'
import { feedbackMessage } from '@/lib/notify'
import { useQueryErrorNotification } from '@/lib/use-query-error-notification'

/** Keep the workspace skeleton while config loads and retain settings for mapping repair. */
export function RepositoryConfigProvider({
  userId,
  repository,
  children,
  onSessionExpired,
}: {
  userId: string
  repository: {
    id: number
    permissions: Record<string, boolean>
    installations: { permissions: Record<string, string> }[]
  } | null
  children: ReactNode
  onSessionExpired: () => void
}) {
  const { t } = useTranslation()
  const workspaceMatch = useMatch('/workspace/:owner/:repo')
  const config = useRepositoryConfigQuery(userId, repository?.id ?? null)
  useQueryErrorNotification(
    'Could not refresh repository config',
    config.error,
    config.errorUpdatedAt,
    !!config.data,
  )
  useEffect(() => {
    if (!config.data && hasIssueStatus(config.error, 401)) onSessionExpired()
  }, [config.data, config.error, onSessionExpired])
  if (!repository) return children
  const canCreateIssue =
    !!repository.permissions.push &&
    repository.installations.some(
      (installation) => installation.permissions.issues === 'write',
    )
  return (
    <RepositoryConfigContext value={config}>
      {/* Read failures never fall back to product defaults */}
      {config.error && (!config.data || hasIssueStatus(config.error, 401)) && (
        <FeedbackAlert
          className="mb-4"
          title={t('Repository config unavailable')}
          description={feedbackMessage(
            config.error,
            'Unable to load repository config. Check your connection and retry.',
          )}
        >
          <Button
            variant="outline"
            disabled={config.isFetching}
            onClick={() => void config.refetch()}
          >
            {t('Reload remote config')}
          </Button>
        </FeedbackAlert>
      )}
      {!config.data && !config.error && (
        <WorkspaceSkeleton
          userId={userId}
          repositoryId={repository.id}
          canWrite={canCreateIssue}
        />
      )}

      {/* Invalid label choices can be repaired without rendering misleading issue statuses */}
      {config.data &&
        (!workspaceMatch || config.data.validationErrors.length > 0) && (
          <div className="mb-3 flex justify-end">
            <RepositorySettings
              canCreateLabel={canCreateIssue}
              canWrite={
                !!repository.permissions.push &&
                repository.installations.some(
                  (installation) =>
                    installation.permissions.contents === 'write',
                )
              }
            />
          </div>
        )}
      {config.data && config.data.validationErrors.length === 0 && children}
      {config.data && config.data.validationErrors.length > 0 && (
        <FeedbackAlert
          title={t('Status mapping needs attention')}
          description={t(
            'Status mapping is invalid. Select distinct existing labels for all required statuses.',
          )}
        />
      )}
    </RepositoryConfigContext>
  )
}
