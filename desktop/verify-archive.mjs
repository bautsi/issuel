import { createRequire } from 'node:module'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const builderRequire = createRequire(require.resolve('electron-builder'))
const packagerRequire = createRequire(builderRequire.resolve('app-builder-lib'))
const { listPackage } = packagerRequire('@electron/asar')
const archive = join(process.argv[2], 'resources', 'app.asar')
const paths = new Set(
  listPackage(archive).map((path) =>
    path.replaceAll('\\', '/').replace(/^\//, ''),
  ),
)

for (const path of [
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
  'dist/client/THIRD_PARTY_DEPENDENCY_LICENSES.md',
  'dist/client/index.html',
  'dist/desktop/main.js',
  'dist/server/desktop-backend.js',
  'node_modules/hono/LICENSE',
  'node_modules/@hono/node-server/LICENSE',
])
  assert(paths.has(path), `Missing packaged file ${path}`)

for (const path of paths) {
  assert(
    !/(^|\/)(?:\.env(?:\.|$)|data(?:\/|$)|auth\.sqlite|session-key\.bin|github-app\.json)/i.test(
      path,
    ),
    `Unexpected path in ASAR: ${path}`,
  )
}

console.log('Verified ASAR assets, backend and runtime package notices.')
