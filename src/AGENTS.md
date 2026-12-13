# Frontend

- `App.tsx` configures TanStack Query. Keep queries and mutations scoped by GitHub user ID and repository ID, with issue or comment identity where applicable. Repository changes and sign-out must preserve account isolation across cached queries, preferences, and drafts.
- Reuse cached list data on navigation. Load all open issues and paginate closed groups separately on demand. Keep manual list refresh, fresh detail and comments when an issue opens, and scoped cache updates after confirmed writes. Leave polling, focus refresh, and reconnect refresh disabled for these queries.
- Search on explicit submission across open and closed issues in the selected repository. Preserve query and cursor isolation for status filters. The server handles GitHub Search independently of the pages currently in the list.
- Keep English and Traditional Chinese strings in [`locales/`](locales/). Preserve localized labels, keyboard access, focus behavior, and the app's shared theme tokens in [`index.css`](index.css).
- Read [feature UI guidance](components/AGENTS.md) for editor, loading, and error behavior. Read the [shared component policy](components/ui/AGENTS.md) when selecting or adapting primitives.
