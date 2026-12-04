import assert from 'node:assert/strict'
import console from 'node:console'
import { readFile } from 'node:fs/promises'
import process from 'node:process'

const origin = `http://127.0.0.1:${process.env.PORT ?? 3000}`

async function request(path, status, type, accept) {
  console.log(`Checking GET ${path}`)
  const response = await globalThis.fetch(origin + path, {
    headers: { Accept: accept },
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(5_000),
  })
  assert.equal(response.status, status, `Unexpected status for ${path}`)
  assert.match(response.headers.get('content-type') ?? '', type)
  return response
}

const htmlType = /^text\/html\b/i
const jsonType = /^application\/json\b/i

const health = await request('/api/health', 200, jsonType, 'application/json')
assert.deepEqual(await health.json(), { status: 'ok' })

const home = await request('/', 200, htmlType, 'text/html')
const html = await home.text()
assert.ok(html.includes('<div id="root"></div>'), 'Missing React root')
const entry = html.match(/<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/)?.[1]
assert.ok(entry, 'No built JavaScript entry in the served HTML')
const asset = await request(
  entry,
  200,
  /^(text|application)\/javascript\b/i,
  '*/*',
)
assert.ok((await asset.arrayBuffer()).byteLength > 0, 'Empty JavaScript asset')

for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  const response = await request(
    `/${file}`,
    200,
    /^(text|application)\//i,
    '*/*',
  )
  assert.equal(await response.text(), await readFile(file, 'utf8'))
}

const dependencyLicenses = await request(
  '/THIRD_PARTY_DEPENDENCY_LICENSES.md',
  200,
  /^(text|application)\//i,
  '*/*',
)
assert.match(await dependencyLicenses.text(), /^## lucide-react - /m)

const nested = await request(
  '/workspace/ci/smoke/issue/1',
  200,
  htmlType,
  'text/html',
)
assert.ok(
  (await nested.text()) === html,
  'Deep link returned a different document',
)

// Ask for HTML to catch an API route accidentally falling through to the SPA.
const session = await request('/api/auth/session', 401, jsonType, 'text/html')
assert.deepEqual(await session.json(), { error: 'unauthorized' })

const missing = await request(
  '/api/__smoke_missing__',
  404,
  jsonType,
  'text/html',
)
assert.deepEqual(await missing.json(), { error: 'Not found' })
