import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { setSession } from './auth.mjs'
import { createCaptcha } from './captcha.mjs'
import { openDatabase } from './db.mjs'
import { setupContact, submitContact, contactAdmin } from './contact.mjs'

const guest = {
  name: 'سارا',
  email: 'mail+translation@example.org',
  subject: 'Translation estimate',
  message: 'ترجمه مقاله چند روز طول می‌کشد؟',
}
const inbox = '/api/admin/inbox'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nava-contact-'))
  const db = openDatabase(dir)
  t.after(() => {
    db.close()
    rmSync(dir, { force: true, recursive: true })
  })
  setupContact(db)
  const actor = { id: 1, admin: 1 }
  db.prepare(
    "INSERT INTO users (name,email,salt,passwordHash,admin) VALUES ('Staff','staff@example.org',x'00',x'00',1)",
  ).run()
  let cookie
  setSession(
    db,
    { headers: {}, socket: {} },
    {
      setHeader: (_, value) => {
        cookie = value.split(';')[0]
      },
    },
    actor.id,
  )
  function request(method, body) {
    const req = Readable.from([Buffer.from(JSON.stringify(body ?? {}))])
    return Object.assign(req, { method, headers: { cookie } })
  }
  const captcha = createCaptcha({ generate: () => '23679' })
  function submit(fields) {
    const body = { ...guest, captchaId: captcha.issue().id, captchaAnswer: '۲۳۶۷۹', ...fields }
    return submitContact(db, request('POST', body), captcha)
  }
  function admin(path = inbox, body, user = actor) {
    return contactAdmin(db, request(body ? 'PATCH' : 'GET', body), path, user)
  }
  return { db, captcha, submit, admin }
}

test('contact requires a fresh challenge and stores only validated message data', async (t) => {
  const { db, captcha, submit, admin } = fixture(t)
  const id = captcha.issue().id
  await assert.rejects(submit({ captchaId: id, captchaAnswer: '00000' }), { status: 400 })
  await assert.rejects(submit({ captchaId: id }), { status: 400 })
  for (const fields of [
    { name: '' },
    { subject: 'hi\nBcc: other@example.org' },
    { email: 'two@example.org,one@example.org' },
    { email: 'x@example.org?cc=test' },
    { message: 'a'.repeat(4001) },
  ])
    await assert.rejects(submit(fields), { status: 400 })
  assert.equal((await admin()).messages.length, 0)
  assert.deepEqual(await submit({ status: 'resolved' }), { received: true })
  setupContact(db)
  const {
    messages: [{ createdAt, ...message }],
  } = await admin()
  assert.ok(Date.parse(createdAt))
  assert.deepEqual(message, { ...guest, id: 1, status: 'new' })
})

test('inbox access, pagination, status changes, stale edits and revocation', async (t) => {
  const { db, submit, admin } = fixture(t)
  await submit()
  await assert.rejects(admin(inbox, undefined, { id: 2, admin: 0 }), { status: 403 })
  assert.equal((await admin()).unread, 1)
  const path = inbox + '/1'
  await assert.rejects(admin(path, { status: 'read' }, null), { status: 403 })
  await assert.rejects(admin(path, { status: 'hidden' }), { status: 400 })
  await assert.rejects(admin(inbox + '/2', { status: 'read' }), { status: 404 })
  assert.equal((await admin(path, { status: 'read' })).message.status, 'read')
  await assert.rejects(admin(path, { status: 'resolved', previous: 'new' }), { status: 409 })
  assert.equal((await admin(path, { status: 'resolved', previous: 'read' })).message.status, 'resolved')
  const rows = db.prepare('SELECT * FROM audit').all()
  assert.equal(rows.length, 2)
  assert.equal(rows[1].target, 'Inquiry #1')
  assert.ok(!JSON.stringify(rows).includes(guest.email))
  const stmt = db.prepare('INSERT INTO inquiries (name,email,subject,message) VALUES (?,?,?,?)')
  for (let i = 0; i < 50; i++) stmt.run(guest.name, guest.email, guest.subject, guest.message)
  const first = await admin()
  assert.equal(first.hasMore, true)
  assert.equal(first.unread, 50)
  const next = await admin(inbox + '/before/' + first.messages.at(-1).id)
  assert.equal(next.messages.length, 1)
  assert.equal(next.messages[0].id, 1)
  assert.equal(next.hasMore, false)
  db.exec('DELETE FROM sessions')
  await assert.rejects(admin(path, { status: 'new' }), { status: 403 })
})
