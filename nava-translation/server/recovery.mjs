import { isRtl, localeTag, message as translate, languageCode, localized } from '../shared/locale.js'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { setImmediate } from 'node:timers/promises'
import { audit, write } from './db.mjs'
import { passwordRecord } from './auth.mjs'
import { validMailbox } from './smtp.mjs'
import { HttpError, field } from './http.mjs'

const minute = 60_000
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const digest = (value) => createHash('sha256').update(value).digest()
const invalid = () => new HttpError(400, 'This recovery code is invalid or expired.')
const unavailable = () => new HttpError(503, 'Password recovery is unavailable. Please contact support.')
const accountEmail = (input) => {
  const email = field(input.email, 'your email address', 254).toLowerCase()
  if (!validMailbox(email)) throw new HttpError(400, 'Enter a valid email address.')
  return email
}

export function setupRecovery(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS passwordResets (
      userId INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      codeHash BLOB, expires INTEGER NOT NULL, attempts INTEGER NOT NULL,
      requested INTEGER NOT NULL, windowStart INTEGER NOT NULL, sends INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS resetWindow ON passwordResets(requested);
    CREATE TRIGGER IF NOT EXISTS clearRecovery
    AFTER UPDATE OF email, passwordHash, suspended, admin ON users
    WHEN OLD.email != NEW.email OR OLD.passwordHash != NEW.passwordHash
       OR OLD.admin != NEW.admin OR OLD.suspended != NEW.suspended
    BEGIN DELETE FROM passwordResets WHERE userId = OLD.id; END;
  `)
}

function message(user, origin, sender, code) {
  const language = languageCode(user.mailLanguage)
  const t = (en, fa) => translate(language, en, fa)
  const url = origin + localized('/', language)
  const title = code
    ? t('Your Nava password recovery code', 'کد بازیابی رمز عبور نوا')
    : t('Your Nava password has changed', 'رمز عبور نوا تغییر کرد')
  const body = code
    ? t(
        'Enter this code in the recovery form. It works once and expires in 10 minutes.',
        'این کد را در فرم بازیابی رمز عبور وارد کنید. کد فقط یک بار و تا ۱۰ دقیقه معتبر است.',
      )
    : t(
        'Your password was reset and all previous sessions were signed out.',
        'رمز عبور شما تغییر کرد و همه نشست‌های قبلی پایان یافتند.',
      )
  const note = code
    ? t(
        'Never share this code, even with support. If you did not request it, ignore this email. Your password has not changed.',
        'کد را با هیچ‌کس در میان نگذارید. اگر این درخواست را نداده‌اید، این ایمیل را نادیده بگیرید. رمز عبور شما تغییر نکرده است.',
      )
    : t(
        'If this was not you, contact support immediately.',
        'اگر این تغییر را انجام نداده‌اید، فوراً با پشتیبانی تماس بگیرید.',
      )
  // Only a vetted origin and server-generated text appear in the message.
  const display = code?.match(/.{4}/g).join(' ')
  return {
    to: user.email,
    subject: title,
    messageId: randomUUID() + '@' + sender.split('@')[1],
    text: [title, body, display, note, url].filter(Boolean).join('\n\n'),
    html: `<!doctype html><html lang="${localeTag(language)}" dir="${isRtl(language) ? 'rtl' : 'ltr'}"><body style="font:16px/1.6 sans-serif;color:#142844"><h2>${title}</h2><p>${body}</p>${display ? `<p dir="ltr" style="font:bold 23px monospace;color:#2156db">${display}</p>` : ''}<p>${note}</p><p dir="ltr">${url}</p></body></html>`,
  }
}

// Send directly through the same TLS mailer, never via the retriable notification
// queue. The plaintext code must not appear in database backups, URLs or logs.
export function createRecovery(
  db,
  { mailer, origin, adminEmails = process.env.RECOVERY_ADMIN_EMAILS || '' },
) {
  const configured = !!(origin && mailer.configured && validMailbox(mailer.sender))
  const admins = new Set(
    adminEmails
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(validMailbox),
  )
  const eligible = (user) => user && (!user.admin || admins.has(user.email))
  const jobs = new Set()
  function dispatch(deliver) {
    const job = setImmediate()
      .then(deliver)
      .catch(() => console.error('Security email could not be sent.'))
      .finally(() => jobs.delete(job))
    jobs.add(job)
  }
  async function send(email) {
    const code = Array.from(randomBytes(16), (n) => alphabet[n & 31]).join('')
    const codeHash = digest(code)
    const recipient = write(db, () => {
      const now = Date.now()
      db.prepare('DELETE FROM passwordResets WHERE requested<=?').run(now - 60 * minute)
      const user = db
        .prepare(
          'SELECT id,email,admin,COALESCE(preferredLocale,mailLanguage) AS mailLanguage FROM users WHERE email=? AND suspended=0',
        )
        .get(email)
      if (!eligible(user)) return null
      const issued = db
        .prepare(
          `INSERT INTO passwordResets(userId,codeHash,expires,attempts,requested,windowStart,sends)
        VALUES(?,?,?,0,?,?,1) ON CONFLICT(userId) DO UPDATE SET codeHash=excluded.codeHash, expires=excluded.expires,
        attempts=0, requested=excluded.requested,
        windowStart=CASE WHEN windowStart<=? THEN excluded.requested ELSE windowStart END,
        sends=CASE WHEN windowStart<=? THEN 1 ELSE sends+1 END
        WHERE requested<=? AND (sends<3 OR windowStart<=?)`,
        )
        .run(
          user.id,
          codeHash,
          now + 10 * minute,
          now,
          now,
          now - 60 * minute,
          now - 60 * minute,
          now - minute,
          now - 60 * minute,
        )
      return issued.changes ? user : null
    })
    if (!recipient) return
    try {
      await mailer.send(message(recipient, origin, mailer.sender, code))
    } catch {
      db.prepare('UPDATE passwordResets SET codeHash=NULL WHERE userId=? AND codeHash=?').run(
        recipient.id,
        codeHash,
      )
      throw Error('Delivery failed.')
    }
  }
  function request(input) {
    if (!configured) throw unavailable()
    const email = accountEmail(input)
    if (jobs.size >= 16) throw unavailable()
    // Respond before looking up the account or communicating with SMTP.
    dispatch(() => send(email))
    return { accepted: true }
  }
  async function reset(input) {
    if (!configured) throw unavailable()
    const email = accountEmail(input)
    const { password, code } = input
    if (
      typeof password !== 'string' ||
      password.trim().length < 12 ||
      password.length > 128 ||
      !password.isWellFormed()
    )
      throw new HttpError(400, 'Use a password with 12 to 128 characters.')
    if (typeof code !== 'string' || code.length > 64) throw invalid()
    const hash = digest(code.replace(/[\s-]/g, '').toUpperCase())
    const lookup = () =>
      db
        .prepare(
          `SELECT u.id,u.admin,u.email,COALESCE(u.preferredLocale,u.mailLanguage) AS mailLanguage,r.codeHash
      FROM users u JOIN passwordResets r ON u.id=r.userId
      WHERE email=? AND suspended=0 AND codeHash IS NOT NULL AND expires>? AND attempts<5`,
        )
        .get(email, Date.now())
    const user = write(db, () => {
      const row = lookup()
      const valid = timingSafeEqual(row?.codeHash || Buffer.alloc(32), hash)
      if (!eligible(row)) return null
      if (valid) return row
      db.prepare('UPDATE passwordResets SET attempts=attempts+1 WHERE userId=?').run(row.id)
      return null
    })
    if (!user) throw invalid()
    const { salt, passwordHash } = await passwordRecord(password)
    // Another request, credential change or expiry during scrypt must win.
    write(db, () => {
      const active = lookup()
      if (!eligible(active) || active.id !== user.id || !timingSafeEqual(active.codeHash, hash))
        throw invalid()
      db.prepare('UPDATE users SET salt=?,passwordHash=? WHERE id=?').run(salt, passwordHash, user.id)
      db.prepare('DELETE FROM sessions WHERE userId=?').run(user.id)
      audit(db, user.id, 'Password reset', 'User #' + user.id)
    })
    dispatch(() => mailer.send(message(user, origin, mailer.sender)))
    return { reset: true }
  }
  return { configured, request, reset, drain: () => Promise.all([...jobs]) }
}
