import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, write } from './db.mjs'
import { setSession } from './auth.mjs'
import { createApp } from './index.mjs'
import { createMailService, queueNotice } from './mail-queue.mjs'

const groups = { order: true, payment: true, ticket: true, proposal: true }
const enable = { revision: 1, enabled: true, groups }
const order = {
  fileName: 'confidential.txt',
  base64: Buffer.from('private source').toString('base64'),
  direction: 'en-fa',
  plan: 'professional',
  quoteCents: 16,
  quoteHours: 36,
  certificate: true,
  acceptedRules: true,
  consentVersion: 1,
}

async function setup(t, configured = true) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-mail-'))
  const db = openDatabase(directory)
  const messages = []
  const mailer = {
    configured,
    sender: 'sender@example.org',
    missing: configured ? [] : ['SMTP_HOST'],
    send: async (m) => messages.push(m),
    close() {},
  }
  const mailOptions = { mailer, origin: 'https://nava.example.org', pollMs: 3600000 }
  const worker = createMailService(db, mailOptions)
  const server = createApp({ directory, mailOptions })
  t.after(async () => {
    await worker.stop()
    await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { force: true, recursive: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  function client(name, admin) {
    const id = db
      .prepare("INSERT INTO users(name,email,admin,salt,passwordHash) VALUES(?,?,?,X'01',X'01')")
      .run(name, name + '@example.org', +admin).lastInsertRowid
    let cookie
    setSession(
      db,
      { headers: {}, socket: {} },
      { setHeader: (_, value) => (cookie = value.split(';')[0]) },
      id,
    )
    return async (path, body, status = 200, method = body === undefined ? 'GET' : 'POST') => {
      const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
        method,
        body: JSON.stringify(body),
        headers: { cookie, 'Content-Type': 'application/json' },
      })
      const result = await res.json()
      assert.equal(res.status, status, JSON.stringify(result).slice(0, 200))
      return result
    }
  }
  const buyer = client('buyer', false),
    staff = client('staff', true)
  return {
    buyer,
    staff,
    db,
    worker,
    mailer,
    messages,
    patch: (body, status) => staff('admin/mail', body, status, 'PATCH'),
  }
}

test('mail is private, opt-in at installation, admin only and fails closed without SMTP', async (t) => {
  const { buyer, staff, patch, db } = await setup(t, false)
  await buyer('admin/mail', undefined, 403)
  await buyer('admin/mail/test', { language: 'en' }, 403)
  const info = await staff('admin/mail')
  assert.equal(info.configured, false)
  assert.equal(info.enabled, false)
  assert.deepEqual(info.groups, groups)
  assert.deepEqual(info.missing, ['SMTP_HOST'])
  await patch(enable, 409)
  await staff('admin/mail/test', { language: 'fa' }, 409)
  const preview = await staff('admin/mail/preview/payment.assigned/customer/fa')
  assert.match(preview.html, /dir="rtl"/)
  assert.match(preview.html, /nava\.example\.org\/fa#account\/payment\/123/)
  await staff('admin/mail/preview/test/customer/en', undefined, 404)
  await buyer('orders', order, 201)
  assert.equal(db.prepare('SELECT count(*) n FROM mailQueue').get().n, 0)
})

test('order through delivery, confirmation, ticket and refund generate distinct bilingual mail for both roles', async (t) => {
  const { buyer, staff, worker, patch, messages, db } = await setup(t)
  await patch(enable)
  await patch(enable, 409)
  await buyer('me', { mailLanguage: 'fa' }, 200, 'PATCH')
  await buyer('me', { mailLanguage: 'x' }, 400, 'PATCH')
  await buyer('orders', order, 201)
  const update = (revision, body, status) =>
    staff('admin/orders/1', { revision, ...body }, status, 'PATCH')
  await update(1, { acceptOrder: true })
  await update(2, { acceptOrder: true }, 409)
  await update(2, { paymentUrl: 'https://pay.example.org/secret' })
  await Promise.all([worker.flush(), worker.flush()])
  assert.equal(messages.length, 6)
  assert.match(messages[0].html, /dir="rtl"/)
  assert.equal(messages[1].to, 'staff@example.org')
  assert.match(messages[1].html, /#account\/admin/)
  await buyer('orders/1/report', { revision: 3, reference: 'transaction-123' })
  await update(4, {
    paymentStatus: 'paid',
    verified: true,
    verifiedCents: 16,
    paymentReference: 'transaction-123',
  })
  await update(5, { status: 'in_progress' })
  const paused = await update(6, { status: 'submitted' })
  assert.ok(paused.order.pausedAt)
  const resumed = await update(7, { status: 'in_progress' })
  assert.equal(resumed.order.pausedAt, null)
  await staff('admin/orders/1/delivery', {
    revision: 8,
    fileName: 'translation.txt',
    base64: order.base64,
  })
  await update(9, {
    paymentStatus: 'refunded',
    verified: true,
    verifiedCents: 16,
    refundReference: 'refund-123',
  })
  const ticket = { subject: 'private question', body: 'customer notes', requestId: 'single' }
  await buyer('tickets', ticket, 201)
  await buyer('tickets', ticket)
  await staff('admin/tickets/1', { revision: 1, body: 'private reply' })
  await worker.flush()
  const log = await staff('admin/mail')
  const kinds = [
    'order.received',
    'order.accepted',
    'payment.assigned',
    'payment.reported',
    'payment.paid',
    'order.started',
    'order.paused',
    'order.started',
    'order.delivered',
    'payment.refunded',
    'ticket.opened',
    'ticket.support_reply',
  ]
  for (const role of ['customer', 'admin'])
    assert.deepEqual(
      log.rows
        .filter((r) => r.role === role)
        .map((r) => r.kind)
        .reverse(),
      kinds,
    )
  assert.equal(log.counts.sent, kinds.length * 2)
  assert.equal(new Set(messages.map((m) => m.messageId)).size, messages.length)
  assert.doesNotMatch(
    JSON.stringify(messages),
    /pay\.example|transaction-123|confidential|translation\.txt|private question|customer notes|private reply/,
  )
  assert.doesNotMatch(
    JSON.stringify([log, db.prepare('SELECT * FROM mailQueue').all()]),
    /buyer@example|staff@example|transaction-123|pay\.example/,
  )
})

test('queue survives failures and leases, deduplicates and rechecks accounts, preferences and current links', async (t) => {
  const { buyer, staff, db, worker, mailer, messages, patch } = await setup(t)
  const send = mailer.send
  await staff('admin/mail/test', { language: 'fa', to: 'elsewhere@example.org' })
  await staff('admin/mail/test', { language: 'en' }, 429)
  let id
  mailer.send = async (m) => {
    id = m.messageId
    throw Error('unsafe diagnostics')
  }
  await worker.flush()
  await worker.flush()
  const log = await staff('admin/mail')
  assert.equal(log.rows[0].attempts, 1)
  assert.doesNotMatch(JSON.stringify(log), /unsafe diagnostics/)
  db.exec("UPDATE mailQueue SET status='sending',due=0")
  mailer.send = async () => {
    throw Object.assign(Error('unsafe diagnostics'), { permanent: true })
  }
  await worker.flush()
  assert.equal((await staff('admin/mail')).counts.failed, 1)
  mailer.send = send
  await staff('admin/mail/1/retry', {})
  await staff('admin/mail/1/retry', {}, 409)
  await worker.flush()
  assert.equal(messages[0].messageId, id)
  assert.equal(messages[0].to, 'staff@example.org')
  await patch(enable)
  await buyer('orders', order, 201)
  const item = db.prepare('SELECT * FROM orders').get()
  write(db, () => queueNotice(db, 'order.received', item))
  assert.equal((await staff('admin/mail')).counts.queued, 2)
  assert.throws(() =>
    write(db, () => {
      queueNotice(db, 'order.accepted', item)
      throw Error('rollback')
    }),
  )
  assert.equal((await staff('admin/mail')).counts.queued, 2)
  await staff(
    'admin/orders/1',
    { revision: 1, paymentUrl: 'https://pay.example.org/secret' },
    200,
    'PATCH',
  )
  await staff('admin/orders/1', { revision: 2, paymentUrl: null }, 200, 'PATCH')
  await worker.flush()
  assert.equal((await staff('admin/mail')).counts.skipped, 2)
  await buyer('tickets', { subject: 'help', body: 'support' }, 201)
  await buyer('me', { emailAlerts: false }, 200, 'PATCH')
  db.exec('UPDATE users SET admin=0 WHERE id=2')
  await worker.flush()
  assert.equal(messages.length, 5)
  db.exec('UPDATE users SET admin=1 WHERE id=2')
  await buyer('tickets', { subject: 'new', body: 'support' }, 201)
  assert.equal((await staff('admin/mail')).counts.queued, 1)
  await patch({ revision: 2, enabled: true, groups: { ...groups, ticket: false } })
  await buyer('tickets', { subject: 'newer', body: 'support' }, 201)
  assert.equal((await staff('admin/mail')).counts.queued, 0)
  await worker.flush()
  assert.equal(messages.length, 5)
})

test('Custom proposals notify both roles and superseded offers stay out of the inbox', async (t) => {
  const { buyer, staff, worker, messages, patch } = await setup(t)
  await patch(enable)
  const consent = { acceptedRules: true, consentVersion: 1 }
  const request = {
    ...consent,
    requestType: 'organization',
    scope: 'confidential client project',
    direction: 'en-fa',
    deadline: new Date(Date.now() + 86400000).toISOString(),
    timeZone: 'Europe/Paris',
    certificate: false,
    paymentCurrency: 'EUR',
  }
  const offer = { action: 'quote', quoteHours: 8, quoteCertificate: false, quoteCents: 1800 }
  await buyer('proposals', request, 201)
  await staff('admin/proposals/1', { ...offer, revision: 1 }, 200, 'PATCH')
  await staff('admin/proposals/1', { ...offer, revision: 2, quoteHours: 9 }, 200, 'PATCH')
  await worker.flush()
  assert.equal(messages.length, 4)
  assert.equal((await staff('admin/mail')).counts.skipped, 2)
  const { order } = await buyer('proposals/1/accept', { ...consent, revision: 3 })
  assert.equal(order.paymentCurrency, 'EUR')
  await buyer('proposals', request, 201)
  await staff('admin/proposals/2', { action: 'decline', revision: 1 }, 200, 'PATCH')
  await worker.flush()
  const log = await staff('admin/mail')
  assert.equal(log.counts.sent, 12)
  const sent = log.rows.filter((row) => row.status === 'sent' && row.role === 'customer')
  assert.deepEqual(sent.map((row) => row.kind).reverse(), [
    'proposal.received',
    'proposal.revised',
    'proposal.accepted',
    'order.received',
    'proposal.received',
    'proposal.declined',
  ])
  assert.doesNotMatch(JSON.stringify(messages), /confidential client project/)
})

test('revised translation terms require current owner consent before exact payment and suppress superseded mail', async (t) => {
  const { buyer, staff, worker, patch, messages, db } = await setup(t)
  await patch(enable)
  await buyer(
    'orders',
    { ...order, direction: 'fr-ja', quoteCents: 19, notes: 'No AI, private instruction' },
    201,
  )
  const update = (revision, body, status = 200) =>
    staff('admin/orders/1', { revision, ...body }, status, 'PATCH')
  const offer = { cents: 1234, hours: 48, reason: 'Restricted AI, additional review' }
  const link = { paymentUrl: 'https://pay.example.org/revised' }
  await update(1, { offer: { ...offer, cents: 1.55 } }, 400)
  await update(1, { offer })
  await update(2, link, 409)
  assert.equal((await buyer('orders')).orders[0].offerStatus, 'pending')
  const answer = { revision: 2, offerId: 1, answer: 'accept', acceptedRules: true, consentVersion: 1 }
  await staff('orders/1/offer', answer, 404)
  await buyer('orders/1/offer', { ...answer, acceptedRules: false }, 409)
  await buyer('orders/1/offer', { ...answer, consentVersion: 0 }, 409)
  const declined = await buyer('orders/1/offer', { ...answer, answer: 'decline' })
  assert.equal(declined.order.price, 0.19)
  assert.equal((await buyer('orders')).orders[0].offerStatus, 'declined')
  await update(3, link, 409)
  await update(3, { offer: { ...offer, hours: 60 } })
  await update(4, { offer })
  await buyer('orders/1/offer', { ...answer, revision: 5, offerId: 2 }, 409)
  await buyer('orders/1/offer', { ...answer, revision: 4, offerId: 3 }, 409)
  await worker.flush()
  const count = (kind, status) =>
    db.prepare('SELECT count(*) n FROM mailQueue WHERE kind=? AND status=?').get(kind, status).n
  assert.equal(count('payment.quote', 'skipped'), 4)
  assert.equal(count('payment.quote', 'sent'), 2)
  assert.equal(count('payment.quote_declined', 'sent'), 2)
  const accepted = await buyer('orders/1/offer', { ...answer, revision: 5, offerId: 3 })
  assert.equal(accepted.offer.baseCents, 19)
  assert.equal(accepted.offer.consentVersion, 1)
  assert.equal(accepted.order.price, 12.34)
  assert.equal(accepted.order.estimatedHours, 48)
  await buyer('orders/1/offer', { ...answer, revision: 6, offerId: 3 }, 409)
  await update(6, link)
  await update(7, { offer }, 409)
  const pay = {
    paymentStatus: 'paid',
    verified: true,
    paymentReference: 'ref-1234',
    verifiedCents: 1234,
  }
  await update(7, { ...pay, verifiedCents: 16 }, 400)
  await update(7, pay)
  const receipt = await buyer('orders/1/payment')
  assert.equal(receipt.order.paymentMinor, 1234)
  assert.equal(receipt.events[0].amountMinor, 1234)
  assert.equal(receipt.events[0].kind, 'paid')
  await worker.flush()
  assert.equal(count('payment.quote_accepted', 'sent'), 2)
  assert.doesNotMatch(JSON.stringify(messages), /private instruction|Restricted AI|pay.example.org/)
})

test('Email locale is independent for each account and can revert to the original en/fa column', async (t) => {
  const { buyer, staff, patch, worker, messages, db } = await setup(t)
  await patch(enable)
  for (const mailLanguage of ['fr', 'it', 'es', 'ar', 'ru', 'zh', 'ja', 'hi', 'de', 'fa', 'en', 'ja']) {
    const { user } = await buyer('me', { mailLanguage }, 200, 'PATCH')
    assert.equal(user.mailLanguage, mailLanguage)
    const row = db.prepare('SELECT mailLanguage,preferredLocale FROM users WHERE id=1').get()
    assert.equal(row.mailLanguage, mailLanguage === 'fa' ? 'fa' : 'en')
    assert.equal(row.preferredLocale, ['en', 'fa'].includes(mailLanguage) ? null : mailLanguage)
  }
  await buyer('me', { mailLanguage: ['ja'] }, 400, 'PATCH')
  await staff('me', { mailLanguage: 'ar' }, 200, 'PATCH')
  await staff('admin/mail/preview/test/admin/zz', undefined, 404)
  const preview = await staff('admin/mail/preview/payment.paid/customer/zh')
  assert.match(preview.html, /zh-Hans/)
  await buyer('orders', order, 201)
  await worker.flush()
  assert.equal(messages.length, 2)
  assert.match(messages[0].html, /lang="ja" dir="ltr"/)
  assert.match(messages[1].html, /lang="ar" dir="rtl"/)
  assert.match(messages[1].html, /\/ar#account\/admin/)
})
