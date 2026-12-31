import { currentUser } from './auth.mjs'
import { field, HttpError, readJson } from './api.mjs'
import { audit, write } from './db.mjs'

export function setupContact(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','read','resolved')),
      createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS inquiriesByStatus ON inquiries(status, id)
  `)
}

export async function submitContact(db, req, captcha) {
  const input = await readJson(req)
  if (!captcha.verify(input.captchaId, input.captchaAnswer))
    throw new HttpError(400, 'The security code is incorrect or expired.')

  const name = field(input.name, 'your name', 100)
  const email = field(input.email, 'your email address', 254)
  const subject = field(input.subject, 'a subject', 160)
  const message = field(input.message, 'a message', 4000)
  // The admin reply action opens a single-recipient mailto link.
  const mailbox = /^[a-z0-9._+'-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i
  if (!mailbox.test(email) || email.includes('..') || email.startsWith('.') || email.includes('.@'))
    throw new HttpError(400, 'Enter a valid email address.')
  if (/[\r\n\u2028\u2029]/.test(subject + name))
    throw new HttpError(400, 'Use one line for your name and subject.')

  db.prepare('INSERT INTO inquiries (name, email, subject, message) VALUES (?,?,?,?)').run(
    name,
    email,
    subject,
    message,
  )
  return { received: true }
}

export function newInquiryCount(db) {
  return db.prepare("SELECT count(*) AS total FROM inquiries WHERE status='new'").get().total
}

const pageSize = 50
const columns = 'id, name, email, subject, message, status, createdAt'
export async function contactAdmin(db, req, path, user) {
  if (!user?.admin) throw new HttpError(403, 'Administrator access required.')
  const list = path.match(/^\/api\/admin\/inbox(?:\/before\/([1-9]\d*))?$/)
  if (req.method === 'GET' && list) {
    const messages = db
      .prepare(
        `SELECT ${columns} FROM inquiries
      WHERE id < ? ORDER BY id DESC LIMIT ?`,
      )
      .all(list[1] || Number.MAX_SAFE_INTEGER, pageSize + 1)
    const hasMore = messages.length > pageSize
    if (hasMore) messages.pop()
    return { messages, hasMore, unread: newInquiryCount(db) }
  }
  const route = path.match(/^\/api\/admin\/inbox\/([1-9]\d*)$/)
  if (!route || req.method !== 'PATCH') throw new HttpError(404, 'Inbox endpoint not found.')
  const { status, previous } = await readJson(req)
  if (!['new', 'read', 'resolved'].includes(status)) throw new HttpError(400, 'Select a message status.')

  return write(db, () => {
    const actor = currentUser(db, req)
    if (!actor?.admin || actor.id !== user.id) throw new HttpError(403, 'Administrator access required.')
    const before = db.prepare('SELECT status FROM inquiries WHERE id = ?').get(route[1])
    if (!before) throw new HttpError(404, 'Message not found.')
    if (previous !== undefined && before.status !== previous)
      throw new HttpError(409, 'This message has changed. Refresh your inbox.')
    const message = db
      .prepare(`UPDATE inquiries SET status=? WHERE id=? RETURNING ${columns}`)
      .get(status, route[1])
    if (before.status !== status) audit(db, user.id, 'Contact message ' + status, 'Inquiry #' + route[1])
    return { message, unread: newInquiryCount(db) }
  })
}
