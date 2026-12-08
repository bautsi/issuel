# Issuel

Issuel is a lightweight, self-hosted client for managing GitHub Issues. Each workspace corresponds to a GitHub repository. GitHub remains the source of truth, and Issuel has no separate issue database.

The first release is planned as a local-first Electron desktop app for Windows x64. Desktop packaging is pending in [ISL-28](https://linear.app/bautsi/issue/ISL-28/package-a-local-first-windows-desktop-distribution-with-electron). Web and Docker self-hosting are supported today from source.

## Features

- Sign in with a GitHub App and switch between public or private repositories available to your account and the App installation.
- Browse grouped issue lists, filter and search across open and closed issues, and refresh on demand.
- Create issues, edit titles and descriptions, change statuses, manage labels and assignees, and create, edit, or delete your own comments.
- Edit Markdown in rich text or source mode. Description edits require an explicit **Save**.
- Map open statuses to repository labels and save the mapping in GitHub.
- Recover unsent new-issue and new-comment drafts in the same browser. Choose English or Traditional Chinese for the interface.

## Architecture

React, TypeScript and Vite provide the browser app. TanStack Query manages the in-memory data cache, shadcn/ui-style components supply UI primitives, and Tiptap provides Markdown editing. A single Hono/Node.js service serves the production build and the same-origin `/api` routes. It calls GitHub on the signed-in user's behalf. SQLite holds OAuth state and encrypted session tokens.

## Self-hosting

Use a host with Docker Engine, Docker Compose v2, outbound access to GitHub, and an HTTPS public origin. The source build also needs access to the base image and dependency registry. A reverse proxy can terminate TLS and forward the browser app and `/api` to the same Issuel service. Set up the [GitHub App](#github-app-setup) for the final HTTPS origin before signing in.

### A. Build from source

1. Obtain a checkout of this repository and work from its root on the deployment host.
2. Provide the four required [runtime settings](#environment-variables) through the host environment or a private Compose environment file. Use a stable encryption key. Compose automatically reads a project `.env` file for interpolation. If the file lives elsewhere, use `docker compose --env-file /absolute/path/to/issuel-runtime.env` in every Compose command. Restrict access to the file. Configure the [private upstream and HTTPS proxy](#https-and-reverse-proxy) before starting the service.
3. Start the service and check it from the host.

   ```sh
   docker compose up --build -d --wait
   docker compose ps
   curl --fail http://127.0.0.1:3000/api/health
   ```

   Use your configured `PORT` in the health check. The endpoint returns `{"status":"ok"}` when the process is serving requests. It does not check GitHub login or access.

4. Open your HTTPS URL, select **Connect GitHub**, and choose an installed repository.

### HTTPS and reverse proxy

Set `GITHUB_OAUTH_CALLBACK_URL` to the full public callback, for example `https://issues.example.com/api/auth/callback`. Register that same URL in GitHub. Serve the app at the origin root and route both the frontend and `/api` to Issuel. The browser's Origin header on writes must reach the API unchanged and match the callback's scheme, host and port. Keep the Secure cookie setting. Keep OAuth callback query strings and request headers out of proxy logs.

The supplied Compose file publishes the application port on the host's interfaces. For a reverse proxy on the same host, change the Compose port mapping to `'127.0.0.1:3000:3000'` for the default port. If the proxy reaches Issuel over a private container network, remove the host port mapping and forward to the service on that network. Expose only the HTTPS endpoint to users. Check its health at `https://issues.example.com/api/health`. [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)

### B. Pull a published image

The first GHCR image has yet to be published. After the release has been published and its pull verified, the versioned image is the recommended deployment path. The expected first reference is `ghcr.io/bautsi/issuel:0.1.0` for `linux/amd64`.

After publication, save the repository's `compose.yaml` by itself on the host and replace the service's `build: .` line with `image: ghcr.io/bautsi/issuel:0.1.0`. Keep the same environment and volume settings. Apply the [same HTTPS and port configuration](#https-and-reverse-proxy). Once the selected tag is available, pull it and check HTTPS and health as above.

```sh
docker compose pull issuel
docker compose up -d --wait
```

## GitHub App setup

Register a [GitHub App](https://github.com/settings/apps/new) from the owning account's developer settings. Set the following options for the environment you will use.

| Setting                                                | HTTPS deployment example                       | Local development                         |
| ------------------------------------------------------ | ---------------------------------------------- | ----------------------------------------- |
| Homepage URL                                           | `https://issues.example.com`                   | `http://localhost:5173`                   |
| Callback URL                                           | `https://issues.example.com/api/auth/callback` | `http://localhost:5173/api/auth/callback` |
| Expire user authorization tokens                       | Enabled                                        | Enabled                                   |
| Request user authorization (OAuth) during installation | Disabled                                       | Disabled                                  |
| Device flow, webhook delivery                          | Disabled                                       | Disabled                                  |
| Post-installation setup URL                            | Empty                                          | Empty                                     |

Issuel starts user authorization from **Connect GitHub** using a browser-bound OAuth flow with PKCE. Expiring user tokens are required because Issuel uses the refresh token to maintain the session. Consider separate App registrations for local development and deployment so their credentials and installations are isolated. [GitHub App registration](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app) · [GitHub App user authorization](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)

| Repository permission | Level            | Used for                                                                                                                                                 |
| --------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Issues                | Read and write   | List and search issues, read details and available assignees, and manage issues, issue labels and comments.                                              |
| Contents              | Read and write   | Read branch/configuration data and create or update `.github/issuel-client.yml` on the default branch. Contents read alone supports configuration reads. |
| Metadata              | Read (automatic) | Repository metadata and default branch discovery.                                                                                                        |

Leave account and organization permissions unset. The application needs the App's **Client ID** and a generated **Client secret**. Copy these to the server's runtime settings. A private key, webhook secret, installation token, and Administration or Workflows permissions are unnecessary for this setup. [Issue assignees](https://docs.github.com/en/rest/issues/assignees) · [Repository contents](https://docs.github.com/en/rest/repos/contents) · [Branches](https://docs.github.com/en/rest/branches/branches) · [User and installation access](https://docs.github.com/en/rest/apps/installations)

Install the App on the account that owns the repositories and choose **Only select repositories**. Choose **Only on this account** for a private App when its owners can host all required installations. Enable installation on other accounts only when needed and complete any organization approval. Approve updated permissions for existing installations too. A repository is available only when both the installation and the signed-in user can access it. Issuel also requires the user's push permission for writes. Default-branch rules still apply to configuration saves. Use **Refresh repositories** after changing installation access.

## Environment variables

For production, inject these settings at runtime. For local development the API loads `.env`. Shell variables are appropriate for settings shared by the API and Vite. The Compose file forwards the GitHub App settings, encryption key and port. The Docker image supplies the production defaults for `NODE_ENV` and the database path. Secure cookies default to enabled.

| Variable                    | Requirement             | Default                                                                      | Example or purpose                                                                                                                       |
| --------------------------- | ----------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `GITHUB_APP_CLIENT_ID`      | Required                | None                                                                         | `YOUR_GITHUB_APP_CLIENT_ID` from the App settings.                                                                                       |
| `GITHUB_APP_CLIENT_SECRET`  | Required                | None                                                                         | `YOUR_GITHUB_APP_CLIENT_SECRET`, server-side only.                                                                                       |
| `GITHUB_OAUTH_CALLBACK_URL` | Required                | None                                                                         | `https://issues.example.com/api/auth/callback`. The path must be `/api/auth/callback` with no query, fragment or credentials.            |
| `SESSION_ENCRYPTION_KEY`    | Required                | None                                                                         | `YOUR_64_HEX_CHARACTER_KEY`. Generate 32 random bytes and encode them as 64 hexadecimal characters.                                      |
| `GITHUB_APP_SLUG`           | Optional                | Unset                                                                        | `your-app-slug` from `github.com/apps/your-app-slug`. Enables an App installation link when applicable.                                  |
| `PORT`                      | Optional                | 3000                                                                         | API listen port. Compose uses it for both sides of the port mapping. Vite reads it from the shell for its proxy.                         |
| `SQLITE_DATABASE_PATH`      | Optional                | `./data/auth.sqlite` outside the image; `/app/data/auth.sqlite` in the image | Persistent file path. For a custom image configuration, keep the path in a mounted, writable directory. In-memory SQLite is unsupported. |
| `SESSION_COOKIE_SECURE`     | Optional                | true                                                                         | Keep true for HTTPS. Set false only for loopback HTTP development outside production.                                                    |
| `NODE_ENV`                  | Optional outside Docker | Unset outside the image; production in the image                             | Set production for a native deployment. For local HTTP development leave it unset or set development.                                    |

Generate a unique key on a trusted machine that has Node.js. Keep the output private, store it in a secret manager or other protected storage, and reuse the exact key when upgrading or recreating containers.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep credentials out of Git, image layers, frontend variables such as `VITE_` settings and shared logs. The volume preserves the SQLite file. The host's runtime configuration must independently preserve the key. Changing it makes existing encrypted tokens unreadable and requires users to establish new sessions.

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

`components.json` configures shadcn/ui and the optional `@reui` Radix Vega registry. The project config includes the [shadcn MCP server](https://ui.shadcn.com/docs/mcp). Follow the [component selection policy](AGENTS.md#ui-component-selection-policy) and inspect new items before adding them.

Issuel's shared form controls, menus, tooltips, badges and alerts include local adaptations of ReUI. See [Third-party notices](THIRD_PARTY_NOTICES.md#ui-source-review) for the source revision and license.

```sh
pnpm dlx shadcn@latest view @reui/c-alert-1
pnpm dlx shadcn@latest add @reui/c-alert-1 --dry-run
```

## Repository status mapping

In a workspace, open **Settings → Status mapping**. Use **Initialize & Save** when the config is absent, or **Save Changes** to update it. Select existing repository labels for custom mappings. An example mapping in `.github/issuel-client.yml` is shown below.

```yaml
statusLabels:
  backlog: null
  todo: 'status:todo'
  inProgress: 'status:in-progress'
  inReview: 'status:in-review'
```

Todo, In Progress and In Review each require a distinct label. Backlog can be omitted, null, or a distinct label. Open issues without a mapped label appear in Backlog without any write. When the config is absent, the built-in mapping also recognizes `status:backlog`. Ordinary labels are preserved and multiple mapped status labels surface as a conflict. Done, Canceled and Duplicate use GitHub's native closed reasons. Duplicate requires an original issue in the same repository.

Saving the config checks the default branch and file SHA. If the remote changes, use **Reload remote config** to review the latest baseline alongside your draft. Config saves do not create labels or relabel issues. Create labels from supported label selectors as needed. The config reader supports a small subset of YAML (block mappings, scalars and comments) up to 64 KB. Unsupported syntax or inaccessible files produce an error.

## Updating Issuel

Keep the same Compose project, volume and runtime settings. Back up the database directory and encryption key first. For a source deployment, update the checkout to the desired revision and run `docker compose up --build -d`. For an image deployment, once images are available, change the version in `compose.yaml`, run `docker compose pull issuel` and then `docker compose up -d`. Check service health and open the existing browser session.

## Data persistence and backup

GitHub stores issues, comments, labels, assignees and repository configuration. Server SQLite stores authentication sessions and short-lived OAuth flow state. Browser IndexedDB stores unsent new-issue and new-comment drafts on that browser and origin. In-progress edits to existing descriptions and comments live in the current page.

The `issuel-data` named volume is mounted at `/app/data`. It survives container restarts, recreation, and image upgrades when the same Compose project and volume are used. **`docker compose down -v` can remove this volume and all server sessions.**

For a consistent backup, stop the service and copy the entire `/app/data` directory from the stopped container to a new, protected backup directory. Keep any SQLite WAL files present in the copy. Start the service again after the copy succeeds.

```sh
backup_dir=/path/to/private/backups/issuel-YYYY-MM-DD
mkdir -m 700 "$backup_dir"
docker compose stop issuel
docker compose cp issuel:/app/data/. "$backup_dir/"
docker compose start issuel
```

Use a fresh destination outside the repository. Check that the copy succeeded before restarting the service. Store the encryption key securely and separately. For an online backup use SQLite's supported backup mechanism. To restore, stop the service and restore the complete copy into an empty mounted directory so no SQLite sidecar files from another instance mix with the backup. Ensure the container's `node` user can read and write the files and start with the same key. Validate the restore with a test instance. Cookies must still exist for the public origin, and expired sessions or rotated/revoked GitHub tokens may require a new login. [SQLite Online Backup API](https://www.sqlite.org/backup.html) · [Compose copy](https://docs.docker.com/reference/cli/docker/compose/cp/)

## Security considerations

- Restrict installation scope to the repositories users need. Use HTTPS and keep both the browser app and API on the same origin.
- Issuel keeps GitHub access and refresh tokens server-side, encrypted with AES-256-GCM. Production session cookies are host-only, Secure, HttpOnly and SameSite=Lax. API writes check the configured browser origin.
- Restrict access to runtime configuration, volumes and diagnostic logs. Application request logs omit headers, bodies and OAuth query strings, but include paths that can identify resources. Third-party images in issue Markdown can cause the browser to contact their hosts.
- If a write outcome is uncertain, check GitHub before retrying. Logging out removes the local session. Revoke the App authorization in GitHub when GitHub-side revocation is needed.

## Known limitations

- Refresh issue lists manually to see external changes. Closed groups load and paginate separately. GitHub Search may lag behind writes and caps each query at 1,000 results.
- Some GitHub Markdown extensions and HTML remain source-only for editing. The rich-text editor falls back to source when it cannot preserve the content. Rendering follows its own safe Markdown rules.
- Description conflict detection checks GitHub before writing. A concurrent external write can still occur between the check and the write.
- Use a single service instance. Drafts in IndexedDB are specific to a browser profile and origin. Page-only edits can be lost on reload or a workspace crash.
- Container startup and persistence have passed CI smoke checks. Live HTTPS OAuth and the first GHCR release are pending. See the [MVP acceptance and release checklist](docs/mvp-release-checklist.md).

## License

Issuel is licensed under the [MIT License](LICENSE). See [Third-party notices](THIRD_PARTY_NOTICES.md) for included code and the [release checklist](docs/mvp-release-checklist.md#open-source-licensing) for pending distribution checks. Production web builds also include `THIRD_PARTY_DEPENDENCY_LICENSES.md` alongside the project license and notices.
