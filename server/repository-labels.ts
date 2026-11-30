import { githubResponse, RepositoryError } from './repositories.ts'

export function projectRepositoryLabel(value: unknown) {
  const label = value as Record<string, unknown> | null
  if (
    !label ||
    !Number.isSafeInteger(label.id) ||
    Number(label.id) <= 0 ||
    typeof label.name !== 'string' ||
    !label.name.trim() ||
    typeof label.color !== 'string' ||
    !/^[a-f0-9]{6}$/i.test(label.color)
  )
    throw new RepositoryError('github_invalid_response', 502)
  return { id: Number(label.id), name: label.name, color: label.color }
}

/** Create only the repository label definition and return GitHub's confirmed fields. */
export async function createRepositoryLabel(
  access: string,
  repository: { owner: string; name: string },
  input: unknown,
) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new RepositoryError('invalid_label_write', 422)
  const { name, color, description } = input as Record<string, unknown>
  if (typeof name !== 'string' || !name.trim() || /\p{Cc}/u.test(name))
    throw new RepositoryError('invalid_label_name', 422)
  if (typeof color !== 'string' || !/^[a-f0-9]{6}$/i.test(color))
    throw new RepositoryError('invalid_label_color', 422)
  if (description !== undefined && typeof description !== 'string')
    throw new RepositoryError('invalid_label_write', 422)

  const path = `/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/labels`
  const trimmedName = name.trim()
  let created: unknown
  try {
    const response = await githubResponse(path, access, {
      method: 'POST',
      body: {
        name: trimmedName,
        color,
        ...(description?.trim() ? { description: description.trim() } : {}),
      },
    })
    created = response.data
  } catch (error) {
    if (!(error instanceof RepositoryError) || error.status !== 422) throw error
    // GitHub also returns 422 for other validation errors. Confirm a duplicate by reading it.
    try {
      const existing = await githubResponse(
        `${path}/${encodeURIComponent(trimmedName)}`,
        access,
      )
      if (
        projectRepositoryLabel(existing.data).name.toLowerCase() !==
        trimmedName.toLowerCase()
      )
        throw error
    } catch {
      throw error
    }
    throw new RepositoryError('label_already_exists', 409)
  }
  const label = projectRepositoryLabel(created)
  const acceptedDescription = (created as Record<string, unknown>).description
  if (acceptedDescription !== null && typeof acceptedDescription !== 'string')
    throw new RepositoryError('github_invalid_response', 502)
  return { ...label, description: acceptedDescription }
}
