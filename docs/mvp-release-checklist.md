# MVP acceptance and release checklist

## Windows desktop acceptance

### Verified locally

- [x] The maintainer confirmed local installation and GitHub sign-in in [ISL-28](https://linear.app/bautsi/issue/ISL-28/package-a-local-first-windows-desktop-distribution-with-electron). Earlier local checks covered the shared Hono app with simulated GitHub responses, Host and Origin checks, Device Flow polling and refresh, SQLite reopening, and the loopback listener.
- [x] Extracted the earlier local `Issuel-0.1.0-win-x64.exe` (111,484,374 bytes, SHA-256 `22ca71a57c04d1c4f8f2c4195746ce7c54939ecc0f4994f03bcc735fd8f0252f`). The executable, ASAR and all shipped license files in the installer payload matched the existing per-user installation by SHA-256. The ASAR check found the expected application and Hono files and licenses, and passed its prohibited-path checks. This build predates the StdUtils notices added for release.
- [x] The release preparation changes passed lint, typecheck, the web and desktop builds, workflow YAML and PowerShell checks, and local Windows version-gate cases. An offline packager run using the cached runtime and verified upstream notices produced an unpacked app with both StdUtils files and a valid ASAR. The local environment could neither fetch the uncached build inputs nor launch `makensis.exe` from the tool cache, so the final NSIS executable and installation still need the hosted Windows run.

### Pending on the final revision

- [ ] Check CI on the release commit and manually dispatch **Windows desktop**. Record the run URL, installer filename and SHA-256 from the smoke-test log. The job checks frozen installs, lint, typecheck, build, installation, both onboarding paths up to the Client ID form, local API access, single-instance behavior, shutdown and packaged license files.
- [ ] Install the final-revision Actions artifact as a standard user on clean Windows x64 without Node.js, pnpm or Docker. Check startup, the native window and unsigned-installer behavior. Use an App installed on disposable repositories to complete Device Flow, confirm the expected account and repo scope, create or update an issue and save its status mapping. Verify the issue and YAML on GitHub, and verify a repository outside the installation scope is unavailable. Close and reopen Issuel and check login continuity and recovery of unsent issue and comment drafts.
- [ ] Run the applicable [manual issue, editor and recovery checks](#manual-app-checks), including description Save failure and conflict recovery, search, Error Boundary behavior and ordinary action errors. Record which behaviors were observed on the desktop build.
- [ ] Complete the [installer plug-in license review](#open-source-licensing) and [rendered branding review](#branding-and-interface) before public distribution.

### Earlier Web and Docker evidence

- [GitHub Actions run 47159617796](https://github.com/bautsi/issuel/actions/runs/47159617796) on `7e94df7303824bddd694a4d946c48cc35216481b` passed quality, Gitleaks, image build, Compose HTTP checks and SQLite persistence with disposable settings.
- Earlier offline Web auth checks covered anonymous access, invalid Origin and OAuth state, and the Secure session cookie. Live HTTPS authorization and deployment persistence are tracked under [optional distribution](#optional-web-and-docker-distribution).

## Manual app checks

Use a disposable GitHub repository and an App installation limited to the repositories under test. Record the revision, observed results and any sanitized request ID.

### Issue management

- [ ] Switch repositories. Expand open and closed groups and verify they contain the expected issues. Expand a closed group with multiple pages and check that loading more preserves group, order, and existing entries.
- [ ] Create an issue and check it on GitHub. Edit the title inline, complete the edit, then cancel a second edit. Confirm only the completed change appears on GitHub.
- [ ] Move the issue through mapped open statuses, close it as Done, and reopen it into an open status. Check the native Canceled and Duplicate reasons on disposable issues. Select the original issue for Duplicate. Confirm ordinary labels and assignees survive status changes.
- [ ] Add and remove a label and an assignee. Create a comment, paginate existing comments, then edit and delete your own comment. Check the result on GitHub and verify another author's edit/delete controls are unavailable.

### Editor and data safety

- [ ] Open a description containing headings, a nested task list, a table, a link and fenced code. Switch between rich text and source without edits and compare the original source exactly. Edit and save supported Markdown, then compare it on GitHub. Try a GitHub alert, footnote or raw HTML in source mode and check that a rich-text fallback preserves it and rendered HTML remains inert.
- [ ] Change a description and wait. The Network panel should show no description PATCH before **Save**. Press Save once and check that the button reflects the pending request, exactly one snapshot is submitted, and GitHub shows the confirmed Markdown.
- [ ] Block the save request or go offline. Check the notification and that the draft remains editable. Restore connectivity and explicitly retry. For an uncertain response, check GitHub first and verify that a matching remote body can confirm the write.
- [ ] Open an editor and change the description on GitHub before saving locally. Expect a conflict with both versions and the draft retained. Decline **Force Save** once, then confirm it on a disposable issue. If the remote changes again before confirmation, expect a new conflict.
- [ ] Recover an unsent new issue and new comment after reloading the same profile and origin. Confirm drafts are scoped to account, repository and the relevant issue. Confirm successful submission and explicit discard clear the matching draft. For existing descriptions and edited comments, verify the discard warning on applicable navigation and that **Keep editing** preserves input.

### Repository configuration

- [ ] In a repository with no config, confirm an unlabeled open issue displays in Backlog without being modified on GitHub. Select **Initialize & Save** and check `.github/issuel-client.yml` on the default branch. Reload and confirm the saved mapping takes effect.
- [ ] Map a status to an existing label, then create a new label from a supported selector and use it in a mapping. Confirm duplicate selections or invalid label input are rejected. Verify the unmapped labels remain ordinary and changing mappings does not rewrite issues.
- [ ] Start editing the mapping, change the YAML on GitHub, then save locally. Check that the remote SHA or default-branch conflict preserves both sides. Use **Reload remote config**, review the retained draft and save explicitly. Check that unrelated supported YAML and comments are preserved. A protected default branch or missing Contents write permission should produce actionable feedback.

### UX and recovery

- [ ] Search for a distinctive term present in both open and closed issues. Verify typing alone does not submit the search. Change an issue in GitHub, refresh in Issuel and reopen the issue to check for fresh details. Confirm pagination and search remain usable after a failed refresh.
- [ ] Exercise temporary failures for create, save, delete, search and config. Check the top-right notifications, polite or appropriate announcement and keyboard dismissal without focus stealing. Check inline validation for invalid input, persistent conflict guidance, and durable retry UI for an initial load or auth failure. Inspect displayed errors for sensitive values.
- [ ] On a disposable local development checkout, temporarily throw a generic error during render in the editor surface, then in the workspace content and app root in separate runs. Remove each temporary throw before trying recovery. The editor fallback should reopen with its last received Markdown. Workspace content should show **Try again** and leave navigation available. Root failure should offer **Reload page**. Check that IndexedDB drafts remain recoverable and the fallback warns when page-only state may be lost. Ordinary API, auth and network failures should stay in their inline or notification flows. Check production console output with a nonsensitive fixture before public deployment.

## Pre-release security review

| Area                      | Evidence and effect                                                                                                                                                                                                                                                                                                                                                                                            | Release action                                                                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Git and build inputs      | `.gitignore` excludes common environment files, local data and SQLite files. The tracked environment template is exempt by name. `.dockerignore` allowlists build inputs and excludes environment files, local data, common key files and Git metadata. The baseline Gitleaks job passed. No credential-bearing file contents were needed for this review.                                                     | Keep deployment settings outside the build context when possible. Verify Gitleaks on the final revision, including any new paths or file types. |
| Client and token storage  | `vite.config.ts` has no custom server-secret injection. The backend uses AES-256-GCM with a per-value nonce and row/purpose binding. SQLite stores hashed browser identifiers, encrypted access and refresh tokens, and OAuth verifier state. The browser gets an opaque session ID.                                                                                                                           | Preserve the runtime key separately from the volume. Limit access to both.                                                                      |
| CSRF and repository scope | `server/auth.ts` requires the configured origin on unsafe methods, rejects cross-site writes, uses PKCE and consumes browser-bound state once. Per-session repository discovery is cached for up to 30 seconds for reads. Scoped writes require the account header, discover access again and check the required App permission and user push access. GitHub applies its own token and repository permissions. | Verify live read-only access and account/repository isolation. Test repository access updates after a refresh.                                  |
| Error responses and logs  | `server/auth.ts` and `server/repositories.ts` map upstream errors to application codes. `server/logging.ts` omits arbitrary query values, request headers and response bodies. The React boundary emits a scoped message. Runtime request paths may expose repository identifiers. Reverse-proxy access logs can record the full callback query unless configured otherwise.                                   | Configure sanitized proxy logs and verify live login, errors and production browser output using disposable data.                               |
| Public ingress            | `compose.yaml` maps a raw HTTP port on host interfaces. Exposing that port bypasses the intended HTTPS proxy.                                                                                                                                                                                                                                                                                                  | Bind the upstream port to loopback or use a private network as documented in the README. Verify the raw port is unreachable externally.         |
| CI and registry           | `ci.yml` defaults to `contents: read` and scans reachable history with redaction. Only the desktop draft job gets `contents: write`. Only the manually dispatched GHCR workflow's publish job gets `packages: write`. It uses the smoke-tested image from that run.                                                                                                                                            | Review the final tag target and the successful Actions runs for the distribution paths being released.                                          |

## Open-source licensing

- [x] Add the [MIT License](../LICENSE) with copyright 2026 Bautsi. Set `license: MIT` in `package.json` and keep `private: true`.
- [x] Review the production npm tree and the emitted JavaScript. Document the 189 bundled packages' license families, Lucide and Feather notices, Tiptap and ProseMirror, stylesheet inputs and generated runtime helpers in [Third-party notices](../THIRD_PARTY_NOTICES.md).
- [x] Include `LICENSE`, `THIRD_PARTY_NOTICES.md` and `THIRD_PARTY_DEPENDENCY_LICENSES.md` in the production web build. `pnpm lint`, `pnpm typecheck` and `pnpm build` passed locally. The production Hono request handler served all three files in an in-process check. The Dockerfile copies the web build and preserves the server packages' LICENSE files.
- [x] Review the current UI sources. ISL-27 replaced the earlier Spinner with a local CSS component, documented the ReUI MIT Button adaptation at its upstream revision, and uses an Ark UI composition and a project-specific label form with the ReUI-derived dialog. [UI source and license notes](../THIRD_PARTY_NOTICES.md#ui-source-review)
- [x] The local installer payload and installed copy include Issuel MIT, browser and Hono dependency notices, Electron and Chromium licenses, the embedded Node.js license, and the electron-builder and NSIS core notices. The build configuration adds the [StdUtils 1.14 license and clarification](../desktop/notices/stdutils) and the Windows smoke test checks both after installation.
- [ ] Confirm installer-specific redistribution terms for `SpiderBanner.dll` and `WinShell.dll`. The WinShell project page lists Freeware and the SpiderBanner page links an archive. Confirm the actual notices for `nsis7z.dll` 19.00 and provide corresponding source for the shipped installer components where required, including the exact NSIS/NSIS7z and StdUtils versions. [Windows installer notice](../THIRD_PARTY_NOTICES.md#windows-installer)

## Branding and interface

- The tracked tree and asset references contain no identified Linear source dependency, bundled Linear logo or screenshots. The favicon, desktop icon, page title and app shell use Issuel branding. GitHub avatars and user-provided Markdown images are loaded at runtime.
- The source review compared the sidebar, status-grouped list, issue composer and detail layout with Linear's public documentation. A sidebar, status groups and a property panel are common issue-management patterns. The closest visual area to check in a browser is the combination of dark palette, compact status rows, icon shapes and the right-side issue property panel. Issuel's repository-centric sidebar, GitHub closed reasons, and explicit Markdown source controls provide distinct content and behavior.
- ISL-27 visual polish was accepted. The rendered comparison remains pending. During live acceptance, compare the Issuel list, detail and create views with the public examples and review the screenshots and Release notes for branding or affiliation concerns. [Linear issue list](https://linear.app/docs/my-issues) · [Linear issue creation](https://linear.app/docs/creating-issues) · [Linear brand](https://linear.app/brand)

## Publish v0.1.0

1. Merge the release changes to `main`. Confirm the final commit passes CI and use the **Windows desktop** manual run for final-revision acceptance. Complete the desktop checks and confirm `package.json` is `0.1.0`.
2. From an up-to-date `main` at the verified commit, create and push the release tag.

   ```sh
   git tag -a v0.1.0 -m "Issuel v0.1.0"
   git push origin v0.1.0
   ```

3. Wait for the tag's **Windows desktop** run. After the Windows job succeeds, the Release job creates a draft and uploads its `Issuel-0.1.0-win-x64.exe`. Download the draft asset and compare its SHA-256 with the tag run's smoke-test log. Review the notes, then select **Publish release**. If the run fails, inspect the failure before retrying. For an existing draft, verify its asset and hash before publishing it. The job leaves existing releases and assets in place.

## Optional Web and Docker distribution

- [ ] Complete the [source deployment](../README.md#self-hosting) on an existing Docker host with a valid HTTPS origin. Check GitHub Web OAuth, an authenticated issue and YAML write, repository isolation and sanitized proxy logs. Restart and recreate only the service with the same volume and runtime key. Verify the same browser session continues to work.
- [ ] Before GHCR publishing, verify license files in the final image, record exact base and final image digests, match the shipped Debian binaries to source packages, and arrange corresponding source where required. Confirm package visibility and publishing approval. [Docker runtime notice](../THIRD_PARTY_NOTICES.md#docker-runtime)
- [ ] When ready to publish the optional image, explicitly dispatch **Publish Docker image to GHCR** at the existing version tag (`gh workflow run publish-ghcr.yml --ref v0.1.0`). It runs CI and publishes the tested image after the version check. The desktop tag push only starts the desktop workflow.
- [ ] Review the push/pull and digest outcome in the GHCR run. On a clean `linux/amd64` host, pull by tag and digest and compare them. Verify unauthenticated pull if the image will be public. Update the deployment instructions after verification.
