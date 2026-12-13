# Using Issuel on Windows

## Install

1. Download `Issuel-<version>-win-x64.exe` from the [GitHub Releases](https://github.com/bautsi/issuel/releases) assets, or [build the installer](development.md#build-and-test-an-installer).
2. Run the installer and open **Issuel** from the Start menu. Installation is per user and includes the desktop runtime. Running Issuel requires Windows x64 and access to GitHub.
3. Follow the [GitHub App setup](#github-app-device-flow) to connect your account.

The installer is unsigned. Windows can show an unknown-publisher or Microsoft Defender SmartScreen warning. Smart App Control or an organization policy can block installation or launch. Download the installer from the official Releases page or a trusted Actions run and follow your device's policy. [Microsoft Defender SmartScreen](https://learn.microsoft.com/windows/security/operating-system-security/virus-and-threat-protection/microsoft-defender-smartscreen/) · [Smart App Control](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/smart-app-control)

## GitHub App Device Flow

On first launch, Issuel opens **Set up GitHub**. Use your own GitHub App. Choose **First time setting up** to follow the illustrated creation and installation guide, or **Use an existing GitHub App** to check Device Flow and enter its Client ID.

1. In [GitHub App settings](https://github.com/settings/apps), select **Enable Device Flow** and enable expiring user access tokens if the setting is available. When creating an App for Issuel, clear **Active** under **Webhook**. For a desktop-only App, leave **Request user authorization (OAuth) during installation** off. For a shared App, retain the registered HTTPS callback for web deployments.
2. Grant **Issues: Read and write**, **Contents: Read and write** for repository configuration, and automatic **Metadata: Read**. Choose **Install App** in GitHub and select the repositories you want Issuel to use. Access depends on both the installation scope and the signed-in user's permissions.
3. In Issuel, enter the public **Client ID** and optionally the App slug from `github.com/apps/<slug>`. Select **Save and continue**. To switch Apps later, log out and open **GitHub App settings** on the connection screen.
4. Select **Connect GitHub**, copy the short code, then select **Open GitHub in browser**. Enter the code at `https://github.com/login/device`, check the App name, and authorize access. Return to Issuel and choose a repository. If you decline, cancel, or the code expires, start again from Issuel. If GitHub reports Device Flow is disabled, enable it in the App settings and retry.

Desktop Device Flow and token refresh use the public Client ID. Keep App private keys, client secrets and web encryption keys on the server when using [web deployment](self-hosting.md#github-app-setup). [GitHub Device Flow](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) · [Token refresh](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens)

## Features

- Sign in with a GitHub App and switch between public or private repositories available to your account and the App installation.
- Browse grouped issue lists, filter and search across open and closed issues, and refresh on demand.
- Create issues, edit titles and descriptions, change statuses, manage labels and assignees, and create, edit, or delete your own comments.
- Edit Markdown in rich text or source mode. Description edits require an explicit **Save**.
- Map open statuses to repository labels and save the mapping in GitHub.
- Recover unsent new-issue and new-comment drafts in the same browser. Choose English or Traditional Chinese for the interface.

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

## Desktop data and recovery

- Electron Main owns the Hono listener at `http://127.0.0.1:47853`. A dedicated Electron profile preserves the session cookie and draft origin across restarts and reinstalls. A port conflict stops startup and shows an error. Free that port and reopen Issuel. Development uses `%APPDATA%\Issuel Development` and reserves the same port while running.
- The installed profile lives under `%APPDATA%\Issuel`. The SQLite file in `auth` stores the public GitHub App settings alongside the local sessions. The Windows-protected encryption key lives in the same directory. Changing the Client ID clears local sessions and requires a new sign-in. The Electron partition stores the session cookie and IndexedDB drafts. Unsent new-issue and new-comment drafts are account- and repository-scoped. The installed app and a self-hosted browser retain separate draft stores.
- If Windows cannot decrypt the sign-in data, first retry with the same Windows account. If recovery fails, close Issuel, move `%APPDATA%\Issuel\auth` to a private backup location, and reopen Issuel to sign in again. Leave `Partitions` in place to keep the stored drafts. The protected key is tied to the Windows user and may not work on a different machine or profile.
- Local requests require the expected Host and a per-launch value attached by Electron Main to trusted window requests. Writes additionally need the exact Origin, and protected operations enforce the existing session and GitHub authorization. The renderer uses a sandbox and no Node or privileged preload. Remote HTTPS links open in the system browser. OS-level access as the current Windows user is outside this boundary.

## Known limitations

- Refresh issue lists manually to see external changes. Closed groups load and paginate separately. GitHub Search may lag behind writes and caps each query at 1,000 results.
- Some GitHub Markdown extensions and HTML remain source-only for editing. The rich-text editor falls back to source when it cannot preserve the content. Rendering follows its own safe Markdown rules.
- Description conflict detection checks GitHub before writing. A concurrent external write can still occur between the check and the write.
- Drafts in IndexedDB are specific to a browser profile and origin. Page-only edits can be lost on reload or a workspace crash.
