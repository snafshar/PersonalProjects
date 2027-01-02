import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { register, setSession } from './auth.mjs'
import { openDatabase } from './db.mjs'
import { createApp } from './index.mjs'
import { recoverBackup } from './data-backup.mjs'

const password = 'Only test - X234567'
async function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-admin-data-'))
  const db = openDatabase(directory)
  const server = createApp({
    directory,
    mailOptions: { mailer: { configured: false, close() {}, missing: [] } },
  })
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/api/admin/data'
  await register(db, 'Admin', 'staff@example.org', password)
  db.exec(`UPDATE users SET admin=1;
  INSERT INTO users(name,email,salt,passwordHash) VALUES('Buyer','buyer@example.org',X'00',X'01');
  INSERT INTO orders(userId,fileName,source,direction,plan,notes,words,price) VALUES(2,'brief.txt',X'61','en-fa','standard','private',1,0.05);`)
  function token(id) {
    let cookie = ''
    if (id)
      setSession(
        db,
        { headers: {}, socket: {} },
        { setHeader: (_, value) => (cookie = value.split(';')[0]) },
        id,
      )
    return cookie
  }
  const cookies = ['', token(1), token(2)]
  async function call(path = '', body, status = 200, actor = 1) {
    const res = await fetch(path.startsWith('/api/') ? new URL(path, url) : url + path, {
      method: body ? 'POST' : 'GET',
      headers: { cookie: cookies[actor], 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    assert.match(res.headers.get('cache-control'), /no-store/)
    const type = res.headers.get('content-type')
    const result = type.includes('application/json')
      ? await res.json()
      : Buffer.from(await res.arrayBuffer())
    assert.equal(res.status, status, path + ' ' + JSON.stringify(result.error))
    if (Buffer.isBuffer(result)) assert.match(res.headers.get('content-disposition'), /attachment/)
    return result
  }
  async function action(name, id, operation, extra = {}, status) {
    const { rows } = await call('/' + name + '/list', {})
    const { version } = rows.find((r) => r.row.id === id)
    return call(
      '/' + name + '/' + operation,
      { password, confirm: operation + ' ' + id, id, version, ...extra },
      status,
    )
  }
  return { db, call, action, directory }
}

test('management lists and exports have fixed projections, formula escaping and administrator-only access', async (t) => {
  const { db, call, action } = await setup(t)
  await call('', undefined, 401, 0)
  await call('', undefined, 403, 2)
  await call('/users/list', {}, 403, 2)
  await call('/users/export', { password }, 403, 2)
  await call('/__proto__/list', {}, 404)
  db.exec("UPDATE users SET name=' =danger()' WHERE id=2")
  const { counts } = await call()
  assert.equal(counts.users, 2)
  assert.equal(counts.orders, 1)
  assert.equal(counts.sessions, 2)
  for (const name of Object.keys(counts)) {
    const result = await call('/' + name + '/list', {})
    assert.equal(result.total, counts[name])
    if (['orders', 'priceOffers', 'proposals', 'paymentEvents'].includes(name))
      assert.ok(result.columns.includes('baseCurrency'))
    if (name === 'orders') assert.ok(result.columns.includes('pricingSnapshot'))
    assert.doesNotMatch(
      result.columns.join(' '),
      /tokenHash|salt|passwordHash|paymentUrl|messageKey|fingerprint|digest|emailHash/,
    )
  }
  assert.equal((await call('/users/list', { q: 'BuYeR' })).total, 1)
  assert.equal((await call('/users/list', { q: '%' })).total, 0)
  await call('/users/export', { password: 'incorrect' }, 403)
  const csv = await call('/users/export', { password, q: 'buyer' })
  assert.match(csv.toString(), /"' =danger\(\)"/)
  assert.doesNotMatch(csv.toString(), /staff@example.org|passwordHash|tokenHash/)
  await action('sessions', 1, 'revoke', {}, 409)
  await action('sessions', 2, 'revoke')
  await call('', undefined, 401, 2)
  await action('audit', 1, 'delete', {}, 404)
  await action('users', 1, 'delete', {}, 409)
  assert.equal(db.prepare('SELECT admin FROM users WHERE id=1').get().admin, 1)
})

test('staff creation, stale changes, dependent accounts, ticket closure and destructive action safeguards', async (t) => {
  const { db, call, action } = await setup(t)
  const customer = {
    name: 'New client',
    email: 'client@example.org',
    newPassword: 'Customer password 123',
    password,
    language: 'fa',
    admin: true,
  }
  const { id } = await call('/users/add', customer)
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(id)
  assert.equal(user.admin, 0)
  assert.equal(user.mailLanguage, 'fa')
  assert.equal(user.consentVersion, null)
  await call('/users/add', customer, 409)
  await action('users', id, 'delete', {}, 409)
  db.exec('UPDATE users SET suspended=1 WHERE admin=0')
  await action('users', 2, 'delete', {}, 409)
  await action('users', id, 'delete')
  const { id: later } = await call('/users/add', customer)
  assert.ok(later > id)
  const ticket = {
    subject: 'Questions',
    message: 'Please check your document.',
    userId: later,
    password,
  }
  await call('/tickets/add', { ...ticket, orderId: 1 }, 400)
  const { id: thread } = await call('/tickets/add', ticket)
  assert.equal(db.prepare('SELECT role FROM messages').get().role, 'support')
  await action('tickets', thread, 'delete', {}, 409)
  db.exec("UPDATE tickets SET status='closed'")
  await action('tickets', thread, 'delete', { confirm: 'delete 20' }, 400)
  await action('tickets', thread, 'delete')
  assert.equal((await call('/messages/list', {})).total, 0)
  const { id: contact } = await call('/inquiries/add', {
    ...ticket,
    name: 'Test',
    email: 'a@example.org',
  })
  const { version } = (await call('/inquiries/list', {})).rows[0]
  await action('inquiries', contact, 'edit', { subject: 'Updated', status: 'resolved' })
  await action('inquiries', contact, 'delete', { version }, 409)
  await action('inquiries', contact, 'delete')
  assert.equal(db.prepare('PRAGMA foreign_key_check').get(), undefined)
})

test('purge erases files on closed orders but retains the receipt and consent record', async (t) => {
  const { call, db, action } = await setup(t)
  await action('orders', 1, 'purge', {}, 409)
  db.exec(
    `UPDATE orders SET status='completed',delivery=X'FF',deliveryName='final.txt',certificatePdf=X'00',paymentStatus='paid',paymentMinor=5,paymentRate='1',consentVersion=1`,
  )
  await action('orders', 1, 'delete', {}, 409)
  await action('orders', 1, 'purge')
  const record = db.prepare('SELECT * FROM orders').get()
  assert.ok(record.purgedAt)
  for (const key of ['source', 'delivery', 'certificatePdf', 'deliveryName'])
    assert.equal(record[key], null)
  assert.equal(record.consentVersion, 1)
  assert.equal(record.paymentMinor, 5)
  assert.equal(record.notes, '')
  const { rows } = await call('/audit/list', {})
  assert.equal(rows[0].row.action, 'Data purge')
})

test('protected backup restores to a fresh path with mail paused and previous sessions removed', async (t) => {
  const { call, db, directory } = await setup(t)
  const body = {
    password,
    passphrase: 'Archive phrase distinct from account password.',
    confirm: 'BACKUP',
  }
  await call('/backup', { ...body, passphrase: 'short' }, 400)
  await call('/backup', body, 403, 2)
  db.exec('UPDATE mailSettings SET enabled=1')
  db.prepare(
    'INSERT INTO passwordResets(userId,codeHash,expires,attempts,requested,windowStart,sends) VALUES(2,zeroblob(32),?,0,?,?,1)',
  ).run(Date.now() + 600000, Date.now(), Date.now())
  const bytes = await call('/backup', body)
  assert.ok(bytes.length > 100)
  assert.ok(!bytes.toString().includes('buyer@example.org'))
  const archive = join(directory, 'test.nava'),
    output = join(directory, 'copy.sqlite')
  writeFileSync(archive, bytes)
  await assert.rejects(recoverBackup(archive, output, 'wrong'))
  await recoverBackup(archive, output, body.passphrase)
  await assert.rejects(recoverBackup(archive, output, body.passphrase), { code: 'EEXIST' })
  assert.equal(statSync(output).mode & 0o777, 0o600)
  const snapshot = new DatabaseSync(output, { readOnly: true })
  try {
    assert.equal(snapshot.prepare('SELECT COUNT(*) n FROM users').get().n, 2)
    assert.equal(snapshot.prepare('SELECT COUNT(*) n FROM sessions').get().n, 0)
    assert.equal(snapshot.prepare('SELECT COUNT(*) n FROM passwordResets').get().n, 0)
    assert.equal(db.prepare('SELECT COUNT(*) n FROM passwordResets').get().n, 1)
    assert.equal(snapshot.prepare('SELECT enabled FROM mailSettings').get().enabled, 0)
    assert.equal(snapshot.prepare('SELECT length(source) bytes FROM orders').get().bytes, 1)
  } finally {
    snapshot.close()
  }
})

test('staff offers do not create an order or imply consent until the correct customer accepts the current terms', async (t) => {
  const { db, call } = await setup(t)
  db.exec('UPDATE mailSettings SET enabled=1')
  const offer = {
    userId: 2,
    password,
    scope: 'Specialized terminology',
    direction: 'fr-ja',
    baseCurrency: 'EUR',
    paymentCurrency: 'IRR',
    quoteCertificate: true,
    quoteHours: 36,
    quotePrice: '218.37',
    deadline: new Date(Date.now() + 72 * 3600000).toISOString(),
    timeZone: 'Europe/Paris',
  }
  await call('/proposals/add', { ...offer, baseCurrency: 'USD' }, 400)
  await call('/proposals/add', { ...offer, paymentCurrency: 'JPY' }, 400)
  await call('/proposals/add', { ...offer, direction: 'fr-fr' }, 400)
  await call('/proposals/add', { ...offer, quotePrice: '0.001' }, 400)
  const { id } = await call('/proposals/add', offer)
  const p = db.prepare('SELECT * FROM proposals WHERE id=?').get(id)
  assert.equal(p.baseCurrency, 'EUR')
  assert.equal(p.paymentCurrency, 'IRR')
  assert.equal(p.staffOrigin, 1)
  assert.equal(p.status, 'quoted')
  assert.equal(p.consentAt, null)
  assert.equal(p.consentVersion, null)
  assert.equal(p.quoteCents, 21837)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1)
  assert.equal(db.prepare("SELECT COUNT(*) n FROM mailQueue WHERE kind='proposal.quoted'").get().n, 2)
  const accept = { revision: 1, acceptedRules: true, consentVersion: 1 }
  await call('/api/proposals/' + id + '/accept', accept, 404, 1)
  await call('/api/proposals/' + id + '/accept', { ...accept, acceptedRules: false }, 400, 2)
  await call('/api/proposals/' + id + '/accept', { ...accept, baseCurrency: 'USD' }, 409, 2)
  await call('/api/proposals/' + id + '/accept', { ...accept, paymentCurrency: 'EUR' }, 409, 2)
  const { order } = await call('/api/proposals/' + id + '/accept', accept, 200, 2)
  assert.equal(order.price, 218.37)
  assert.equal(order.baseCurrency, 'EUR')
  assert.equal(order.paymentCurrency, 'IRR')
  assert.equal(order.paymentMethod, 'iran')
  assert.equal(order.direction, 'fr-ja')
  assert.equal(order.consentVersion, 1)
  assert.ok(order.consentAt)
  await call('/api/proposals/' + id + '/accept', accept, 409, 2)
})

test('legacy dollar quotes retain their agreed unit when paid in euros', async (t) => {
  const { db, call } = await setup(t)
  db.exec(`INSERT INTO proposals (userId, staffOrigin, createdAt, direction, requestType, organization, scope, deadline, timeZone, certificate, notes, words, status, quoteCents, quoteHours, quoteCertificate, quoteNotes, paymentCurrency, baseCurrency, priorPaymentCurrency)
    VALUES(2,1,'2026-01-01T10:00:00.000Z','fr-ja','other','','Legacy order','2028-01-01T10:00:00.000Z','UTC',0,'',0,'quoted',6789,36,0,'','EUR','USD','CAD')`)
  const accept = {
    revision: 1,
    acceptedRules: true,
    consentVersion: 1,
    baseCurrency: 'USD',
    paymentCurrency: 'EUR',
  }
  await call('/api/proposals/1/accept', { ...accept, paymentCurrency: 'CAD' }, 409, 2)
  await call('/api/proposals/1/accept', { ...accept, baseCurrency: 'EUR' }, 409, 2)
  const { order } = await call('/api/proposals/1/accept', accept, 200, 2)
  assert.equal(order.price, 67.89)
  assert.equal(order.baseCurrency, 'USD')
  assert.equal(order.paymentCurrency, 'EUR')
  assert.equal(order.paymentMinor, null)
  assert.equal(order.paymentRate, null)
  assert.equal(order.paymentUrl, null)
  assert.equal(order.paymentMethod, 'international')
})
