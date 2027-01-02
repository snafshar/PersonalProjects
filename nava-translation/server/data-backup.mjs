import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { appendFile, chmod, mkdtemp, open, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'

// The full recovery copy includes private files and password verifiers. It must
// never leave the server in plaintext. Table exports use separate projections.
const signature = Buffer.from('NAVA02\0')
const headLength = signature.length + 16 + 12
const tagLength = 16
const derive = promisify(scrypt)
function key(passphrase, header) {
  return derive(passphrase, header.subarray(signature.length, -12), 32, {
    N: 65536,
    r: 8,
    p: 2,
    maxmem: 128 * 1024 * 1024,
  })
}

function check(db) {
  if (
    db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
    db.prepare('PRAGMA foreign_key_check').get()
  )
    throw Error('Database integrity check failed.')
}

// Snapshot while the app runs. Keep cleartext scratch files inside a private
// directory, and clean it whether the download succeeds or disconnects.
export async function makeBackup(db, passphrase, send) {
  const dir = await mkdtemp(join(tmpdir(), 'nava-backup-'))
  const source = join(dir, 'snapshot.sqlite')
  const target = join(dir, 'backup.nava')
  try {
    await backup(db, source)
    await chmod(source, 0o600)
    const snapshot = new DatabaseSync(source, { readOnly: true })
    try {
      check(snapshot)
    } finally {
      snapshot.close()
    }
    const header = Buffer.concat([signature, randomBytes(16), randomBytes(12)])
    const cipher = createCipheriv('aes-256-gcm', await key(passphrase, header), header.subarray(-12))
    cipher.setAAD(header)
    const stream = createWriteStream(target, { flags: 'wx', mode: 0o600 })
    stream.write(header)
    await pipeline(createReadStream(source), cipher, stream)
    await appendFile(target, cipher.getAuthTag())
    await send(target)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

// Recovery is offline into a NEW file. Never open unverified plaintext, and
// remove only the output created by this invocation if any stage fails.
export async function recoverBackup(input, output, passphrase) {
  const archive = await open(input, 'r')
  let created = false
  try {
    const { size } = await archive.stat()
    const header = Buffer.alloc(headLength),
      tag = Buffer.alloc(tagLength)
    if (size <= headLength + tagLength) throw Error('Incomplete file.')
    await archive.read(header, 0, headLength, 0)
    if (!header.subarray(0, signature.length).equals(signature)) throw Error('Unknown file format.')
    await archive.read(tag, 0, tagLength, size - tagLength)
    const decipher = createDecipheriv('aes-256-gcm', await key(passphrase, header), header.subarray(-12))
    decipher.setAAD(header)
    decipher.setAuthTag(tag)
    const result = await open(output, 'wx', 0o600)
    created = true
    await pipeline(
      archive.createReadStream({ start: headLength, end: size - tagLength - 1 }),
      decipher,
      result.createWriteStream(),
    )
    const restored = new DatabaseSync(output)
    try {
      check(restored)
      // No previous session, recovery code or queued send should go live after rollback.
      if (restored.prepare("SELECT 1 FROM sqlite_schema WHERE name='passwordResets'").get())
        restored.exec('DELETE FROM passwordResets')
      restored.exec(`PRAGMA journal_mode=DELETE;
        DELETE FROM sessions;
        UPDATE mailSettings SET enabled=0,revision=revision+1;
        UPDATE mailQueue SET status='skipped' WHERE status IN ('queued','sending');`)
      check(restored)
    } finally {
      restored.close()
    }
  } catch (error) {
    if (created) await rm(output, { force: true })
    throw error
  } finally {
    await archive.close()
  }
}
