# Issuel

Issuel is a lightweight, local-first GitHub Issues client. Windows x64 Electron is the primary distribution. Web and Docker self-hosting remain supported from the same codebase.

## Repository map

| Path                                 | Ownership and local guidance                                                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [`src/`](src/)                       | React, Vite, client state, and localization. [Frontend instructions](src/AGENTS.md)                                                       |
| [`src/components/`](src/components/) | Feature UI and the editor. [Feature UI instructions](src/components/AGENTS.md) and [shared component policy](src/components/ui/AGENTS.md) |
| [`server/`](server/)                 | Shared Hono API, GitHub integration, Web OAuth, and the desktop loopback listener. [API instructions](server/AGENTS.md)                   |
| [`desktop/`](desktop/)               | Electron Main, protected key storage, and packaging. [Desktop instructions](desktop/AGENTS.md)                                            |
| [`.github/`](.github/)               | CI, smoke tests, and release workflows. [Workflow instructions](.github/AGENTS.md)                                                        |
| [`docs/`](docs/)                     | User, deployment, and development guides. The [README](README.md) is the Windows download entry point.                                    |

Read the closest `AGENTS.md` for each changed area. For changes spanning UI, API, desktop, or release workflows, read each applicable guide. Add a deeper guide when a directory has a distinct contract that would clutter its parent instructions.

## Product decisions

- A workspace is one GitHub repository. Keep data and writes isolated by signed-in GitHub account and repository. GitHub owns issues, comments, labels, assignees, and repository status mapping. SQLite stores authentication and session state. Client-side draft recovery is local to the profile.
- Use a shared React frontend and Hono API for both runtime modes. Desktop uses GitHub App Device Flow. Self-hosted Web uses GitHub App OAuth with a callback. Review both when changing shared routes or authentication.
- Keep issue navigation cache-first, with manual list refresh and a fresh issue detail read on open. Existing descriptions and comments use explicit **Save**. Repository status mapping changes apply on explicit save and leave existing issues and labels intact.
- Issuel is MIT-licensed and uses original Issuel branding. Track third-party source provenance and preserve applicable notices in the source and distributed package. See [third-party notices](THIRD_PARTY_NOTICES.md).

## Development checks

- Use Node.js 24 LTS and the pnpm version in `package.json`. Install from the root lockfile with `pnpm install --frozen-lockfile`.
- Run `pnpm check` for lint, typecheck, and the production web build. Use `pnpm dev` for the web app.
- Prefer the existing stack and the smallest change that solves the task. Use the existing smoke scripts and focused manual checks for the behavior being changed. Use disposable repositories for live write validation.
- Keep real credentials, local databases, debug captures, and generated build output out of Git and distributed artifacts. Use placeholder values in documentation and fixtures.
- Use repository docs for current behavior, setup, and engineering decisions. Track plans, task notes, and release progress in the issue tracker.
