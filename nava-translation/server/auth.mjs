import { siteCodes } from '../shared/locale.js'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { userFields, write } from './db.mjs'

const deriveKey = promisify(scrypt)
const sessionSeconds = 30 * 24 * 3600
const hashToken = (token) => createHash('sha256').update(token).digest('hex')
const hashPassword = (password, salt) =>
  deriveKey(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })

export async function passwordRecord(password) {
  const salt = randomBytes(16)
  return { salt, passwordHash: await hashPassword(password, salt) }
}

function currentSession(req) {
  const match = req.headers.cookie?.match(/(?:^|;\s*)nava_session=([\da-f]{64})(?:;|$)/)
  return match && hashToken(match[1])
}

export function currentUser(db, req) {
  const session = currentSession(req)
  if (!session) return null
  return (
    db
      .prepare(
        `SELECT ${userFields} FROM users JOIN sessions ON users.id = sessions.userId
    WHERE tokenHash = ? AND expiresAt > ? AND suspended = 0`,
      )
      .get(session, Date.now()) || null
  )
}

export function setSession(db, req, res, userId) {
  const old = currentSession(req)
  if (old) db.prepare('DELETE FROM sessions WHERE tokenHash = ?').run(old)
  const token = userId ? randomBytes(32).toString('hex') : ''
  if (userId) {
    db.prepare('DELETE FROM sessions WHERE expiresAt <= ?').run(Date.now())
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(
      hashToken(token),
      userId,
      Date.now() + sessionSeconds * 1000,
    )
  }
  const secure =
    process.env.SECURE_COOKIES === '1' ||
    req.socket.encrypted ||
    req.headers['x-forwarded-proto'] === 'https'
  res.setHeader(
    'Set-Cookie',
    `nava_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${userId ? sessionSeconds : 0}${secure ? '; Secure' : ''}`,
  )
}

// Never drop or rebuild users just to widen its original en/fa CHECK.
export function mailPreference(language) {
  if (!siteCodes.includes(language)) throw new TypeError('Unsupported email language.')
  return language === 'en' || language === 'fa' ? [language, null] : ['en', language]
}

export async function register(
  db,
  name,
  email,
  password,
  consentVersion = null,
  validate,
  mailLanguage = 'en',
) {
  const { salt, passwordHash } = await passwordRecord(password)
  // The policy may change during password hashing. Validate under the write lock.
  return write(db, () => {
    validate?.()
    return db
      .prepare(
        `INSERT INTO users (name, email, salt, passwordHash, consentVersion, consentAt,mailLanguage,preferredLocale) VALUES (?, ?, ?, ?, ?, ?,?,?)
    ON CONFLICT(email) DO NOTHING RETURNING ${userFields}`,
      )
      .get(
        name,
        email,
        salt,
        passwordHash,
        consentVersion,
        consentVersion == null ? null : new Date().toISOString(),
        ...mailPreference(mailLanguage),
      )
  })
}

export async function authenticate(db, email, password) {
  const account = db
    .prepare('SELECT id, salt, passwordHash FROM users WHERE email = ? AND suspended = 0')
    .get(email)
  // Run scrypt even on an unknown address to avoid an obvious timing difference.
  const key = await hashPassword(password, account?.salt || randomBytes(16))
  if (
    !account ||
    key.length !== account.passwordHash.length ||
    !timingSafeEqual(key, account.passwordHash)
  )
    return null
  // Recheck credentials and permissions in case a reset completed during scrypt.
  return (
    db
      .prepare(
        `SELECT ${userFields} FROM users WHERE id = ? AND email = ? AND suspended = 0 AND passwordHash = ?`,
      )
      .get(account.id, email, account.passwordHash) ?? null
  )
}
