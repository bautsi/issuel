import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  session,
  shell,
  type WebContents,
} from 'electron'
import {
  desktopOrigin,
  desktopRequestHeader,
  startDesktopBackend,
} from '../server/desktop-backend.ts'
import { loadEncryptionKey } from './protected-storage.ts'

const profile = app.isPackaged ? 'Issuel' : 'Issuel Development'
const userData = join(app.getPath('appData'), profile)
const dataDirectory = join(userData, 'auth')
const appPath = app.getAppPath()
const assets = join(appPath, 'dist', 'client')
app.setName('Issuel')
app.setAppUserModelId('com.bautsi.issuel')

let window: BrowserWindow | undefined
let backend: Awaited<ReturnType<typeof startDesktopBackend>> | undefined
let shuttingDown = false

function urlAtOrigin(input: string) {
  const url = URL.parse(input)
  return Boolean(
    url && url.origin === desktopOrigin && !url.username && !url.password,
  )
}

function openExternal(input: string) {
  const url = URL.parse(input)
  if (url?.protocol === 'https:' && !url.username && !url.password && !url.port)
    void shell
      .openExternal(url.href)
      .catch(() => console.warn('[Issuel] Unable to open external link'))
}

function configureWindow(requestKey: string) {
  // The partition and loopback origin are persistent identifiers. Keep both stable across upgrades.
  const profileSession = session.fromPartition('persist:issuel-desktop')
  const hostFilter = { urls: [`${desktopOrigin}/*`] }
  profileSession.webRequest.onBeforeSendHeaders(
    hostFilter,
    (details, callback) => {
      const sameWindow =
        window?.webContents.id === details.webContentsId && Boolean(window)
      const sameOrigin = details.initiatorOrigin === desktopOrigin
      const topLevelLoad =
        details.resourceType === 'mainFrame' &&
        (!details.initiatorOrigin || details.initiatorOrigin === 'null')
      if (
        !sameWindow ||
        !urlAtOrigin(details.url) ||
        !(sameOrigin || topLevelLoad)
      ) {
        callback({ cancel: true })
        return
      }
      const requestHeaders = Object.fromEntries(
        Object.entries(details.requestHeaders).filter(
          ([name]) => name.toLowerCase() !== desktopRequestHeader.toLowerCase(),
        ),
      )
      requestHeaders[desktopRequestHeader] = requestKey
      callback({ requestHeaders })
    },
  )

  function canCopy(
    contents: WebContents | null,
    permission: string,
    origin: string,
  ) {
    return Boolean(
      contents &&
      contents === window?.webContents &&
      permission === 'clipboard-sanitized-write' &&
      urlAtOrigin(origin),
    )
  }
  profileSession.setPermissionCheckHandler(canCopy)
  profileSession.setPermissionRequestHandler(
    (contents, permission, callback, details) => {
      callback(
        details.isMainFrame === true &&
          canCopy(contents, permission, details.requestingUrl),
      )
    },
  )
  profileSession.setDevicePermissionHandler(() => false)
  profileSession.on('will-download', (event) => event.preventDefault())

  const browser = new BrowserWindow({
    title: 'Issuel',
    icon: app.isPackaged ? undefined : join(appPath, 'desktop', 'issuel.ico'),
    width: 1280,
    height: 850,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      session: profileSession,
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      webviewTag: false,
      devTools: !app.isPackaged,
    },
  })
  const contents = browser.webContents
  contents.setWindowOpenHandler(({ url }) => {
    openExternal(url)
    return { action: 'deny' }
  })
  contents.on('will-navigate', (event, url) => {
    if (urlAtOrigin(url)) return
    event.preventDefault()
    openExternal(url)
  })
  contents.on('will-redirect', (event, url) => {
    if (!urlAtOrigin(url)) event.preventDefault()
  })
  contents.on('will-frame-navigate', (event) => {
    if (!event.isMainFrame) event.preventDefault()
  })
  contents.on('will-attach-webview', (event) => event.preventDefault())
  browser.on('closed', () => {
    window = undefined
  })
  return browser
}

class StartupError extends Error {}

function startupError(error: unknown) {
  const chinese = app.getLocale().startsWith('zh')
  const addressInUse =
    error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === 'EADDRINUSE'
  const storage = error instanceof StartupError
  const message = addressInUse
    ? chinese
      ? 'Issuel 使用的本機連接埠 47853 已被占用。請關閉占用該連接埠的程式後再開啟 Issuel。'
      : 'Local port 47853 is already in use. Close the application using that port and reopen Issuel.'
    : storage
      ? chinese
        ? '無法開啟 Windows 保護的登入資料。請使用原本的 Windows 帳戶重試，或依 README 備份登入資料後重新登入。'
        : 'Unable to open Windows-protected sign-in data. Retry with the original Windows account or follow the README to back up the sign-in data before reconnecting.'
      : chinese
        ? 'Issuel 無法啟動本機服務。請重新開啟程式，若問題持續，請重新安裝 Issuel。'
        : 'Issuel could not start its local service. Reopen the app, or reinstall Issuel if the problem persists.'
  dialog.showErrorBox(
    chinese ? '無法開啟 Issuel' : 'Unable to open Issuel',
    message,
  )
  app.quit()
}

async function start() {
  if (!existsSync(join(assets, 'index.html')))
    throw new Error('Missing built assets')
  Menu.setApplicationMenu(null)
  const signal = AbortSignal.timeout(15_000)
  const timedOut = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {
      once: true,
    })
  })
  const encryptionKey = await Promise.race([
    loadEncryptionKey(dataDirectory, signal),
    timedOut,
  ]).catch(() => {
    throw new StartupError()
  })
  backend = await startDesktopBackend(
    assets,
    {
      encryptionKey,
      databasePath: join(dataDirectory, 'auth.sqlite'),
    },
    signal,
  )
  const browser = configureWindow(backend.requestKey)
  window = browser
  const loadSignal = AbortSignal.timeout(15_000)
  await Promise.race([
    browser.loadURL(desktopOrigin),
    new Promise<never>((_, reject) => {
      loadSignal.addEventListener('abort', () => reject(loadSignal.reason), {
        once: true,
      })
    }),
  ])
  browser.show()
}

try {
  mkdirSync(userData, { recursive: true })
  app.setPath('userData', userData)
  if (!app.requestSingleInstanceLock()) {
    app.quit()
  } else {
    app.on('second-instance', () => {
      if (!window) return
      if (window.isMinimized()) window.restore()
      window.focus()
    })
    app.on('window-all-closed', () => app.quit())
    app.on('before-quit', (event) => {
      if (!backend) return
      event.preventDefault()
      if (shuttingDown) return
      shuttingDown = true
      void backend.stop().then(
        () => {
          backend = undefined
          app.quit()
        },
        () => app.exit(1),
      )
    })
    void app
      .whenReady()
      .then(() => {
        // Only the primary instance initializes or changes authentication data.
        mkdirSync(dataDirectory, { recursive: true })
        return start()
      })
      .catch(startupError)
  }
} catch (error) {
  startupError(error)
}
