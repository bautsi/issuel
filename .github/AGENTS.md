# CI and distribution

- Regular CI runs lint, typecheck, build, Gitleaks, and Docker smoke checks. Docker smoke uses disposable settings and a temporary SQLite volume. Treat that coverage separately from live GitHub OAuth and repository writes.
- Manually dispatch **Windows desktop** for a verified Windows x64 Actions artifact. A pushed `vMAJOR.MINOR.PATCH` must match `package.json` and builds the same installer through the same checks. Only the successful tag run can attach its installer to a GitHub Release draft. The maintainer reviews and publishes the draft.
- GHCR publishing is independent and manual. Dispatch **Publish Docker image to GHCR** at an existing version tag to validate and push the tested image. Preserve the separation between Docker publishing and the desktop tag trigger.
- Keep repository access read-only for build jobs. Limit `contents: write` to the GitHub Release job and `packages: write` to the GHCR publishing job.
- Treat pushing release tags, publishing releases or images, and changing repository or package visibility as separate actions that require explicit authorization.
