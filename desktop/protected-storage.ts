import { randomBytes, randomUUID } from 'node:crypto'
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { safeStorage } from 'electron'

export async function loadEncryptionKey(
  directory: string,
  signal: AbortSignal,
) {
  if (
    process.platform !== 'win32' ||
    !(await safeStorage.isAsyncEncryptionAvailable())
  )
    throw new Error('Protected storage unavailable')

  const path = join(directory, 'session-key.bin')
  const exists = existsSync(path)
  if (
    !exists &&
    ['auth.sqlite', 'auth.sqlite-wal', 'auth.sqlite-shm'].some((name) =>
      existsSync(join(directory, name)),
    )
  )
    throw new Error('Existing database has no encryption key')

  const { result, shouldReEncrypt } = exists
    ? await safeStorage.decryptStringAsync(readFileSync(path))
    : { result: randomBytes(32).toString('hex'), shouldReEncrypt: true }
  if (!/^[0-9a-f]{64}$/.test(result)) throw new Error('Invalid encryption key')
  signal.throwIfAborted()

  if (shouldReEncrypt) {
    const encrypted = await safeStorage.encryptStringAsync(result)
    signal.throwIfAborted()
    const temporary = `${path}.${randomUUID()}.tmp`
    try {
      writeFileSync(temporary, encrypted, { flag: 'wx', flush: true })
      renameSync(temporary, path)
    } finally {
      rmSync(temporary, { force: true })
    }
  }
  return Buffer.from(result, 'hex')
}
