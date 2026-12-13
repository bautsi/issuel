# Developing Issuel

## Architecture

```mermaid
flowchart TD
    Desktop["Windows desktop"] -->|Local loopback| API["Hono API"]
    Web["Self-hosted web app"] -->|Same origin| API
    API --> GitHub["GitHub Issues and repository settings"]
    API --> SQLite["SQLite authentication and sessions"]
```

Electron Main runs the API locally on Windows. Self-hosted deployments run the same API as a Node.js service. Both use the React and Tiptap interface and store issue data on GitHub. See the [repository map](../AGENTS.md#repository-map) for source directories and entry points.

## Desktop development

### Build and test an installer

The Windows x64 installer bundles the Electron runtime, React app and Hono service. Running an installed copy requires Windows and access to GitHub. For development and packaging, use Windows x64, Node.js 24 LTS and the pnpm version in `package.json`.

```powershell
pnpm install --frozen-lockfile
pnpm --dir desktop install --frozen-lockfile
pnpm dev:desktop
pnpm build:desktop
pnpm package:desktop
```

`dev:desktop` builds and launches Issuel. Rerun it after editing source. `build:desktop` builds the SPA and type-checks and compiles Electron Main and Hono. `package:desktop` checks the embedded Node SQLite driver and builds an unsigned, per-user NSIS installer under `dist/installer`.

The desktop toolchain has its own manifest and lockfile to keep web and Docker installations independent. Its lockfile includes a backport of the [electron-builder Windows NSIS compiler fix](https://github.com/electron-userland/electron-builder/pull/10676). Run the frozen desktop install after pulling changes to the toolchain.

For a CI build, open **Actions → Windows desktop → Run workflow** and select the revision to test. Download **Issuel-windows-x64-…** under **Artifacts** after a successful run and extract the `.exe` from the ZIP. Artifacts are kept for 14 days.

## Local development

Install Node.js 24 or later and the pnpm version declared in `package.json`. Docker is optional for development. GitHub Actions runs the container build and smoke checks.

From the project root, run `pnpm install --frozen-lockfile`. Create a private `.env` for the API using the required settings in the table. Use `http://localhost:5173/api/auth/callback` and `SESSION_COOKIE_SECURE=false`, register the matching local callback, and run `pnpm dev`. Open `http://localhost:5173`. Vite serves the frontend and proxies `/api` to Hono (port 3000 by default).

| Command             | Purpose                                                      |
| ------------------- | ------------------------------------------------------------ |
| `pnpm dev`          | Run Vite and the API with source watching.                   |
| `pnpm dev:web`      | Run Vite only.                                               |
| `pnpm dev:api`      | Run the API only, using the local `.env`.                    |
| `pnpm lint`         | Run ESLint.                                                  |
| `pnpm typecheck`    | Check client and server TypeScript.                          |
| `pnpm build`        | Build the client and compile the server.                     |
| `pnpm start`        | Serve the build using settings from the process environment. |
| `pnpm check`        | Run lint, type checks and build.                             |
| `pnpm format:check` | Check formatting without writing changes.                    |

If changing the API port, set `PORT` in the shell before starting `pnpm dev` (`$env:PORT = '3001'` in PowerShell or `PORT=3001 pnpm dev` in a POSIX shell). The frontend and its OAuth callback still use port 5173. Restart development after changing runtime settings.

### UI registries

`components.json` configures shadcn/ui and the optional `@reui` Radix Vega registry. The project config includes the [shadcn MCP server](https://ui.shadcn.com/docs/mcp). Follow the [component selection policy](../src/components/ui/AGENTS.md) and inspect new items before adding them.

Issuel's shared form controls, menus, tooltips, badges and alerts include local adaptations of ReUI. See [Third-party notices](../THIRD_PARTY_NOTICES.md#ui-source-review) for the source revision and license.

```sh
pnpm dlx shadcn@latest view @reui/c-alert-1
pnpm dlx shadcn@latest add @reui/c-alert-1 --dry-run
```
