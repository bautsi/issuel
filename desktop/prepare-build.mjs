import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const output = new URL('dist/desktop/', root)

const licenseDir = new URL('notices/', output)
const electronExe = fileURLToPath(
  new URL('node_modules/electron/dist/electron.exe', import.meta.url),
)
const runtime = spawnSync(
  electronExe,
  [
    '--input-type=module',
    '-e',
    'import { DatabaseSync } from "node:sqlite"; const db = new DatabaseSync(":memory:"); if (db.prepare("SELECT 1 AS ready").get().ready !== 1) process.exit(2); db.close(); console.log(JSON.stringify(process.versions));',
  ],
  {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    timeout: 15_000,
    windowsHide: true,
  },
)
if (runtime.status !== 0)
  throw new Error('Unable to read the Electron runtime version.')
const versions = JSON.parse(runtime.stdout)
const toolchain = JSON.parse(
  await readFile(new URL('package.json', import.meta.url), 'utf8'),
)
if (
  versions.electron !== toolchain.devDependencies.electron ||
  !/^24\.\d+\.\d+$/.test(versions.node)
)
  throw new Error('Unexpected Electron or embedded Node.js version.')

await mkdir(licenseDir, { recursive: true })
const sources = {
  'LICENSE.node.txt': `https://raw.githubusercontent.com/nodejs/node/v${versions.node}/LICENSE`,
  'LICENSE.electron-builder.txt': `https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@${toolchain.devDependencies['electron-builder']}/LICENSE`,
}
for (const [name, url] of Object.entries(sources)) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok)
    throw new Error(`Unable to obtain ${name}. HTTP ${response.status}.`)
  const license = await response.text()
  if (!license.includes('Permission is hereby granted'))
    throw new Error(`Unexpected ${name}.`)
  await writeFile(new URL(name, licenseDir), license)
}

// Use the same checksum-verified NSIS bundle as the pinned packager.
const require = createRequire(import.meta.url)
const builderRequire = createRequire(require.resolve('electron-builder'))
const { getMakeNsisPath } = builderRequire(
  'app-builder-lib/out/toolsets/windows.js',
)
const compiler = await getMakeNsisPath('1.2.1')
// The native Windows compiler lives inside the bundle's windows subdirectory.
const nsis = compiler.env?.NSISDIR
  ? dirname(compiler.env.NSISDIR)
  : dirname(compiler.path)
const nsisNotices = fileURLToPath(new URL('nsis/', licenseDir))
const notices = (
  await readdir(nsis, { withFileTypes: true, recursive: true })
).filter(
  (entry) =>
    entry.isFile() && /^(?:license|copying|notice)(?:[.-]|$)/i.test(entry.name),
)
if (notices.length === 0)
  throw new Error('No licenses were found in the NSIS toolset.')
for (const entry of notices) {
  const subdirectory = join(nsisNotices, relative(nsis, entry.parentPath))
  await mkdir(subdirectory, { recursive: true })
  await copyFile(
    join(entry.parentPath, entry.name),
    join(subdirectory, entry.name),
  )
}
