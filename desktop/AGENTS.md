# Windows desktop

- The Windows x64 Electron app uses a per-user NSIS installer. Bundle the React build, Hono API, Electron, and embedded Node/SQLite. The installed app runs with its bundled runtime.
- Desktop onboarding supports creating or reusing a GitHub App with Device Flow. Store the public Client ID and optional App slug in the local profile. Keep GitHub authorization in the system browser and Web OAuth credentials out of the desktop package.
- Keep Hono inside Electron Main, bound to `127.0.0.1:47853`, with the existing Host, Origin, and per-launch request checks. Preserve one app instance, graceful shutdown, sandboxing, no renderer Node integration, and the existing navigation restrictions.
- Preserve the stable origin, Electron profile, and Windows-protected session key so login and IndexedDB drafts can survive restarts and reinstalls. Keep the development profile separate. Switching the configured Client ID invalidates the previous local session.
- On Windows x64, install the toolchain with `pnpm --dir desktop install --frozen-lockfile`. Use `pnpm dev:desktop` for the app and `pnpm package:desktop` to build an installer. [`electron-builder.yml`](../electron-builder.yml) and the desktop lockfile define the packager and bundled toolset. Verify the embedded Node SQLite driver, ASAR contents, and installed license files when changing packaging.
- Current installers are unsigned. Keep the [README](../README.md#windows-desktop) accurate about Windows prompts and policy restrictions. Follow the [workflow guidance](../.github/AGENTS.md) for distribution.
