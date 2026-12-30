import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { openDatabase, postMessage } from './db.mjs'
import { register, authenticate, setSession, currentUser } from './auth.mjs'
import { createApp } from './index.mjs'

async function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-admin-'))
  const db = openDatabase(directory)
  const server = createApp({ directory })
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/api/'
  const operator = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [join(import.meta.dirname, 'operator.mjs'), ...args], {
        env: { ...process.env, DATA_DIR: directory },
        stdio: 'pipe',
      }),
    )
  function session(id) {
    let cookie
    setSession(
      db,
      { headers: {}, socket: {} },
      {
        setHeader: (_, value) => {
          cookie = value.split(';')[0]
        },
      },
      id,
    )
    return cookie
  }
  const owner = await register(db, 'Owner', 'owner@example.org', 'example-only', 1)
  assert.equal(owner.admin, 0)
  assert.equal(owner.consentVersion, 1)
  assert.ok(Date.parse(owner.consentAt))
  const old = session(owner.id)
  operator('grant-admin', String(owner.id))
  const admin = session(owner.id)
  const customer = await register(db, 'Reader', 'reader@example.org', 'example-only', 1)
  const client = session(customer.id)
  const request = async (
    path,
    { body, method = body ? 'PATCH' : 'GET', cookie = admin, status = 200, raw = false } = {},
  ) => {
    const response = await fetch(url + path, {
      method,
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = raw ? await response.text() : await response.json()
    assert.equal(response.status, status, method + ' ' + path + ' ' + (data.error || ''))
    return data
  }
  return { db, operator, session, old, client, request }
}

test('administrator grants require a trusted shell or existing administrator and revoke active sessions', async (t) => {
  const { request, old, client, operator, session, db } = await setup(t)
  const path = 'admin/overview'
  await request(path, { cookie: old, status: 401 })
  await request(path, { cookie: client, status: 403 })
  await request('admin/users/2', { cookie: client, body: { admin: true }, status: 403 })
  await request('admin/users/1', { body: { suspended: true }, status: 409 })
  await request('admin/users/1', { body: { admin: false }, status: 409 })
  assert.throws(() => operator('revoke-admin', '1'), /last active administrator/)
  const list = await request(path)
  assert.equal(list.users.length, 2)
  assert.doesNotMatch(JSON.stringify(list), /salt|passwordHash|tokenHash/)
  await request('admin/users/2', { body: { email: 'Owner@example.org' }, status: 409 })
  await request('admin/users/2', { body: { name: 'Updated', suspended: 1 } })
  assert.equal(await authenticate(db, 'reader@example.org', 'example-only'), null)
  assert.equal((await request('me', { cookie: client })).user, null)
  await request('admin/users/2', { body: { suspended: false } })
  const user = await authenticate(db, 'reader@example.org', 'example-only')
  assert.equal(user.name, 'Updated')
  const previous = session(2)
  await request('admin/users/2', { body: { admin: true } })
  await request(path, { cookie: previous, status: 401 })
  const newAdmin = session(2)
  await request(path, { cookie: newAdmin })
  await request('admin/users/2', { body: { revokeSessions: true } })
  await request(path, { cookie: newAdmin, status: 401 })
  assert.equal(operator('revoke-admin', '2').admin, 0)
  assert.equal(operator('users')[1].admin, 0)
})

test('admin site changes validate URLs and pricing, detect stale edits and retain both versions of terms', async (t) => {
  const { request, client } = await setup(t)
  const path = 'admin/settings'
  await request(path, { body: { ordersOpen: false }, cookie: client, status: 403 })
  for (const body of [
    { instagram: 'https://instagram.com.example.org/test' },
    { whatsapp: 'javascript:alert(1)' },
    { telegram: 'https://example.org/a' },
    { accent: 'url(example.org)' },
    { cents: { standard: 0 } },
    { signupOpen: 'false' },
    { rulesFa: '' },
    { stepsEn: [['Missing two', 'Only one']] },
    { faqFa: [['empty', '   ']] },
    { faqEn: Array(13).fill(['test', 'test']) },
    { faqEn: 'Incorrect shape' },
  ])
    await request(path, { body, status: 400 })
  const original = (await request('admin/rules/1')).rules
  const body = {
    whatsapp: 'https://wa.me/12345678901',
    telegram: 'https://t.me/username',
    instagram: 'https://instagram.com/username',
    cents: { professional: 10 },
    rulesEn: 'New rules',
    revision: 1,
    signupOpen: false,
    ordersOpen: false,
    brand: 'Example',
    faqEn: [['New question', 'New answer']],
    showPrices: false,
  }
  const { settings } = await request(path, { body })
  assert.deepEqual((await request('settings', { cookie: client })).settings.faqEn, body.faqEn)
  assert.equal(settings.signupOpen, false)
  assert.equal(settings.ordersOpen, false)
  assert.equal(settings.revision, 2)
  assert.equal(settings.rulesVersion, 2)
  assert.equal(settings.cents.professional, 10)
  assert.equal(settings.cents.standard, 5)
  assert.equal((await request('admin/rules/2')).rules.rulesEn, 'New rules')
  assert.deepEqual((await request('admin/rules/1')).rules, original)
  await request(path, { body, status: 409 })
  await request('admin/rules/2', { cookie: client, status: 403 })
  const next = await request(path, { body: { revision: 2, accent: '#4455FF' } })
  assert.equal(next.settings.rulesVersion, 2)
  assert.equal(next.settings.revision, 3)
})

test('operator order control, custom payment links, private delivery, tickets and audit trail', async (t) => {
  const { db, request, client } = await setup(t)
  db.prepare(
    "INSERT INTO orders (userId,fileName,source,direction,plan,words,price,notes) VALUES (2,'sample.txt',?,'en-fa','standard',1,0.05,'')",
  ).run(Buffer.from('Hello'))
  postMessage(db, { userId: 2, subject: 'Question', role: 'customer', body: 'Hello' })
  const path = 'admin/orders/1'
  await request(path + '/file', { cookie: client, status: 403 })
  assert.equal(await request(path + '/file', { raw: true }), 'Hello')
  await request(path, { body: { paymentUrl: 'http://example.org' }, status: 400 })
  await request(path, { body: { paymentUrl: 'https://some:pass@example.org' }, status: 400 })
  await request(path, { body: { paymentStatus: 'invalid' }, status: 400 })
  await request(path, { body: { status: 'completed' }, status: 409 })
  const paymentUrl = 'https://example.org/pay/1'
  const result = await request(path, { body: { paymentUrl, status: 'in_progress' } })
  assert.equal(result.order.paymentUrl, paymentUrl)
  await request(path, { body: { paymentStatus: 'paid' } })
  const file = { fileName: 'translation.txt', base64: Buffer.from('سلام').toString('base64') }
  await request(path + '/delivery', {
    method: 'POST',
    body: { ...file, fileName: '../bad.txt' },
    status: 400,
  })
  const { order } = await request(path + '/delivery', { method: 'POST', body: file })
  assert.equal(order.status, 'completed')
  assert.equal(order.paymentStatus, 'paid')
  assert.equal(await request('orders/1/delivery', { cookie: client, raw: true }), 'سلام')
  const { ticket } = await request('admin/tickets/1', { method: 'POST', body: { body: 'Reply' } })
  assert.equal(ticket.status, 'answered')
  assert.equal(ticket.messages[1].role, 'support')
  await request('admin/tickets/1', { method: 'POST', body: { status: 'closed' } })
  const overview = await request('admin/overview')
  assert.equal(overview.tickets[0].status, 'closed')
  assert.equal(overview.tickets[0].messages.length, 2)
  assert.equal(overview.orders[0].userId, 2)
  assert.ok(!('source' in overview.orders[0]))
  assert.ok(!('delivery' in overview.orders[0]))
  assert.ok(overview.audit.some((row) => row.actorId === 1 && row.action === 'Translation delivered'))
  assert.ok(!JSON.stringify(overview.audit).includes(paymentUrl))
})

test('existing accounts, sessions and documents survive the upgrade without retroactive consent', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nava-upgrade-'))
  let db = openDatabase(directory)
  t.after(() => {
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const { id } = await register(db, 'Reader', 'reader@example.org', 'example-only')
  let cookie
  setSession(
    db,
    { headers: {}, socket: {} },
    {
      setHeader: (_, value) => {
        cookie = value.split(';')[0]
      },
    },
    id,
  )
  db.prepare(
    "INSERT INTO orders (userId,fileName,source,direction,plan,words,price,notes) VALUES (?,'sample.txt',?,'en-fa','standard',1,0.05,'')",
  ).run(id, Buffer.from('Hello'))
  db.exec(`
    ALTER TABLE users DROP COLUMN consentAt;
    ALTER TABLE users DROP COLUMN consentVersion;
    ALTER TABLE users DROP COLUMN admin;
    ALTER TABLE users DROP COLUMN suspended;
    ALTER TABLE orders DROP COLUMN paymentStatus;
    ALTER TABLE orders DROP COLUMN paymentUrl;
    ALTER TABLE orders DROP COLUMN consentAt;
    ALTER TABLE orders DROP COLUMN consentVersion;
    DROP TABLE settings;
    DROP TABLE rulesHistory;
    DROP TABLE audit;
  `)
  db.close()
  db = openDatabase(directory)
  const account = currentUser(db, { headers: { cookie } })
  assert.equal(account.id, id)
  assert.equal(account.admin, 0)
  assert.equal(account.consentAt, null)
  const order = db.prepare('SELECT * FROM orders WHERE userId=?').get(id)
  assert.equal(order.consentVersion, null)
  assert.equal(order.paymentStatus, 'unpaid')
  assert.equal(Buffer.from(order.source).toString(), 'Hello')
  assert.equal(db.prepare('SELECT count(*) AS total FROM rulesHistory').get().total, 1)
})
