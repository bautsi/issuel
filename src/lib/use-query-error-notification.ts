import { useEffect, useRef } from 'react'
import { hasIssueStatus } from '@/lib/issues'
import { notify } from '@/lib/notify'

/** Announce newly failed requests only when the view can still show usable data. */
export function useQueryErrorNotification(
  title: string,
  error: Error | null,
  errorUpdatedAt: number,
  hasUsableData: boolean,
) {
  const last = useRef({ error, updatedAt: errorUpdatedAt })
  useEffect(() => {
    if (
      last.current.error === error &&
      last.current.updatedAt === errorUpdatedAt
    )
      return
    last.current = { error, updatedAt: errorUpdatedAt }
    if (hasUsableData && error && !hasIssueStatus(error, 401))
      notify.error(title, error)
  }, [error, errorUpdatedAt, hasUsableData, title])
}
