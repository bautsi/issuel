import { useMutation, useQueryClient } from '@tanstack/react-query'
import { IssueReadError } from '@/lib/issues'
import type { readIssueOptions } from '../../server/issue-detail'
import type { createRepositoryLabel } from '../../server/repository-labels'

type RepositoryOptions = Awaited<ReturnType<typeof readIssueOptions>>
export type RepositoryLabel = RepositoryOptions['labels'][number]
type CreatedLabel = Awaited<ReturnType<typeof createRepositoryLabel>>
type CreateLabelInput = {
  name: string
  color: string
  description?: string
}

const unconfirmed =
  'Label creation could not be confirmed. Reload repository labels before trying again.'

async function requestCreateLabel(
  userId: string,
  repositoryId: number,
  input: CreateLabelInput,
): Promise<CreatedLabel> {
  let response: Response
  try {
    response = await fetch(`/api/repositories/${repositoryId}/labels`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Issuel-User': userId,
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(60_000),
      cache: 'no-store',
    })
  } catch {
    throw new IssueReadError(unconfirmed)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const messages: Record<string, string> = {
      invalid_label_name: 'Enter a valid label name.',
      invalid_label_color: 'Enter a six-digit HEX color.',
      label_already_exists:
        'This label already exists. Reload repository labels to select it.',
    }
    const fallback: Record<number, string> = {
      401: 'Your session has expired. Connect GitHub again.',
      403: 'Writing requires repository push access and App Issues write permission. Check access in GitHub.',
      404: 'This repository no longer exists or is not accessible to your account and App.',
      422: 'GitHub rejected the label. Check the name, color and description.',
      429: 'GitHub rate limit reached. Please wait before retrying.',
    }
    throw new IssueReadError(
      messages[data?.error] ?? fallback[response.status] ?? unconfirmed,
      response.status,
      response.status === 429
        ? Number(response.headers.get('Retry-After')) || 60
        : 0,
    )
  }
  if (typeof data?.userId === 'string' && data.userId !== userId)
    throw new IssueReadError(
      'Your GitHub session changed. Connect GitHub again.',
      401,
    )
  const label = data?.label
  if (
    response.status !== 201 ||
    data?.userId !== userId ||
    data.repositoryId !== repositoryId ||
    !Number.isSafeInteger(label?.id) ||
    label.id <= 0 ||
    typeof label.name !== 'string' ||
    !label.name.trim() ||
    typeof label.color !== 'string' ||
    !/^[a-f0-9]{6}$/i.test(label.color) ||
    !(label.description === null || typeof label.description === 'string')
  )
    throw new IssueReadError(unconfirmed, 502)
  return label
}

/** Update the label options shared by issue details, workspace filters and repository settings. */
export function useCreateLabel(userId: string, repositoryId: number) {
  const client = useQueryClient()
  const queryKey = [
    'github',
    userId,
    repositoryId,
    'options',
    'labels',
  ] as const
  return useMutation({
    mutationKey: [...queryKey, 'create'],
    mutationFn: (input: CreateLabelInput) =>
      requestCreateLabel(userId, repositoryId, input),
    networkMode: 'always',
    retry: false,
    onSuccess: async (label) => {
      await client.cancelQueries({ queryKey, exact: true })
      // A late response after logout must not restore cleared repository data.
      if (!client.getQueryData(['github', userId, 'repositories'])) return
      client.setQueryData<RepositoryOptions>(queryKey, (current) => {
        if (!current) return current
        return {
          ...current,
          labels: [
            ...current.labels.filter(
              (item) =>
                item.id !== label.id &&
                item.name.toLowerCase() !== label.name.toLowerCase(),
            ),
            { id: label.id, name: label.name, color: label.color },
          ],
        }
      })
    },
  })
}
