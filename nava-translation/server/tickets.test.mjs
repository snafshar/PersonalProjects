import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { openDatabase, write } from './db.mjs'
import { setSession } from './auth.mjs'
import { createApp } from './index.mjs'
import { resolveLinkRequests, setupTickets, ticketApi, ticketThread } from './tickets.mjs'

async function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-tickets-'))
  const db = openDatabase(directory)
  const server = createApp({ directory })
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port + '/api/'
  function session(name) {
    let cookie = ''
    if (name) {
      const actor = db
        .prepare("INSERT INTO users(name,email,salt,passwordHash,admin) VALUES (?,?,X'01',X'02',?)")
        .run(name, name + '@example.org', Number(name === 'staff'))
      setSession(
        db,
        { headers: {}, socket: {} },
        {
          setHeader: (_, value) => {
            cookie = value.split(';')[0]
          },
        },
        actor.lastInsertRowid,
      )
    }
    const request = async (path, body, status = 200) => {
      const response = await fetch(origin + path, {
        method: body ? 'POST' : 'GET',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await response.json()
      assert.equal(response.status, status, path + ' ' + (data.error || ''))
      assert.equal(response.headers.get('cache-control'), 'no-store')
      return data
    }
    request.cookie = cookie
    return request
  }
  const customer = session('owner')
  const other = session('other')
  const staff = session('staff')
  db.exec(`INSERT INTO orders(userId,fileName,source,direction,plan,notes,words,price)
    VALUES(1,'source.txt',X'41','en-fa','standard','',1,0.05)`)
  return { db, customer, other, staff, guest: session() }
}

const inquiry = {
  subject: 'Delivery date',
  body: 'Please confirm our deadline.',
  orderId: 1,
  category: 'order',
  priority: 'urgent',
  requestId: 'create.1',
}

test('private order-linked tickets, staff visibility, validation and retry protection', async (t) => {
  const { customer, other, staff, guest, db } = await fixture(t)
  await guest('tickets', inquiry, 401)
  await other('tickets', inquiry, 404)
  await other('admin/tickets', undefined, 403)
  for (const invalid of [
    { subject: ' ' },
    { body: ' ' },
    { priority: 'immediate' },
    { category: 'staff' },
    { orderId: null },
    { orderId: 1.2 },
    { requestId: 'abc invalid' },
  ])
    await customer('tickets', { ...inquiry, ...invalid }, 400)
  const { ticket } = await customer('tickets', { ...inquiry, userId: 2, role: 'support' }, 201)
  assert.equal(ticket.userId, 1)
  assert.equal(ticket.orderId, 1)
  assert.equal(ticket.priority, 'urgent')
  assert.equal(ticket.category, 'order')
  assert.equal(ticket.unread, false)
  assert.equal(ticket.messages[0].role, 'customer')
  assert.equal(ticket.revision, 1)
  assert.equal(
    (await customer('tickets', { ...inquiry, userId: 2, role: 'support' })).ticket.id,
    ticket.id,
  )
  await customer('tickets', { ...inquiry, body: 'different' }, 409)
  assert.deepEqual((await other('tickets')).tickets, [])
  await other('tickets/1', undefined, 404)
  for (const action of ['read', 'close', 'messages'])
    await other('tickets/1/' + action, { revision: 1, body: 'Reply' }, 404)
  const inbox = await staff('admin/overview')
  assert.equal(inbox.tickets.length, 1)
  assert.equal(inbox.tickets[0].unread, true)
  assert.equal((await staff('admin/tickets/unread')).unread, 1)
  await staff('admin/tickets/1/read', { revision: 1 })
  assert.equal((await staff('admin/tickets/unread')).unread, 0)
  assert.equal((await staff('admin/tickets/1')).ticket.revision, 1)
  await staff('admin/tickets/1', { status: 'answered', revision: 1 }, 409)
  await staff('admin/tickets/1', { body: 'Staff reply' }, 409)
  const reply = { body: 'Your delivery is scheduled for Friday.', revision: 1, requestId: 'support-1' }
  const { ticket: answered } = await staff('admin/tickets/1', reply)
  assert.equal(answered.revision, 2)
  assert.equal(answered.status, 'answered')
  assert.equal((await staff('admin/tickets/1', reply)).ticket.messages.length, 2)
  assert.equal((await customer('tickets/unread')).unread, 1)
  assert.equal((await other('tickets/unread')).unread, 0)
  await customer('tickets/1/read', { revision: 1 }, 409)
  assert.equal((await customer('tickets/1')).ticket.unread, true)
  const { ticket: read } = await customer('tickets/1/read', { revision: 2 })
  assert.equal(read.unread, false)
  assert.equal(read.updatedAt, answered.updatedAt)
  const trail = JSON.stringify(db.prepare('SELECT * FROM audit').all())
  assert.equal(trail.includes(reply.body), false)
  assert.equal(trail.includes(inquiry.body), false)
})

test('closure, reopening, stale staff edits, activity ordering and concurrent replies', async (t) => {
  const { customer, staff } = await fixture(t)
  await customer('tickets', inquiry, 201)
  await customer('tickets', { subject: 'Question', body: 'When can I upload?' }, 201)
  assert.equal((await customer('tickets')).tickets[0].id, 2)
  const closed = await customer('tickets/1/close', { revision: 1 })
  assert.equal(closed.ticket.status, 'closed')
  await customer('tickets/1/messages', { body: 'stale', revision: 1 }, 409)
  const followup = { revision: 2, requestId: 'customer:2', body: 'One more question.' }
  const { ticket } = await customer('tickets/1/messages', followup, 201)
  assert.equal(ticket.status, 'open')
  assert.equal(ticket.revision, 3)
  assert.equal((await customer('tickets/1/messages', followup)).ticket.messages.length, 2)
  const retried = await customer('tickets/1/messages', { ...followup, revision: ticket.revision })
  assert.equal(retried.ticket.messages.length, 2)
  assert.equal(retried.ticket.revision, ticket.revision)
  assert.equal((await staff('admin/tickets')).tickets[0].id, 1)
  await staff('admin/tickets/1', { revision: 2, status: 'closed' }, 409)
  await staff('admin/tickets/1', { revision: 3, status: 'closed', body: 'Done.', priority: 'normal' })
  const result = await customer('tickets/1')
  assert.equal(result.ticket.priority, 'normal')
  assert.equal(result.ticket.status, 'closed')
  assert.equal(result.ticket.messages.at(-1).role, 'support')
  const again = await customer('tickets/1/messages', { revision: 4, body: 'More detail please.' }, 201)
  assert.equal(again.ticket.status, 'open')
  const support = await staff('admin/tickets/1', { revision: 5, body: 'Of course.' })
  assert.equal(support.ticket.messages.length, 5)
  await customer('tickets/1/messages', { revision: 5, body: 'Stale customer message.' }, 409)
  assert.equal((await customer('tickets/1')).ticket.messages.length, 5)
})

test('payment link requests deduplicate, resolve atomically in the requested language and never carry a payment URL', async (t) => {
  const { customer, other, db } = await fixture(t)
  const request = { category: 'payment_link', language: 'fa', orderId: 1 }
  await other('tickets', request, 404)
  const { ticket } = await customer('tickets', request, 201)
  assert.equal((await customer('tickets', { ...request, language: 'en' })).ticket.id, ticket.id)
  assert.equal((await customer('tickets')).tickets.length, 1)
  assert.match(ticket.messages[0].body, /لینک پرداخت/)
  assert.throws(
    () =>
      write(db, () => {
        resolveLinkRequests(db, 1, 3, 'assigned')
        throw Error('Simulated rollback')
      }),
    /Simulated rollback/,
  )
  assert.equal((await customer('tickets/1')).ticket.status, 'open')
  write(db, () => {
    db.exec("UPDATE orders SET paymentUrl='https://example.org/secret' WHERE id=1")
    resolveLinkRequests(db, 1, 3, 'assigned')
  })
  const { ticket: resolved } = await customer('tickets/1')
  assert.equal(resolved.status, 'closed')
  assert.equal(resolved.unread, true)
  assert.match(resolved.messages[1].body, /آماده/)
  assert.equal(JSON.stringify(resolved).includes('secret'), false)
  await customer('tickets', request, 409)
  const follow = await customer(
    'tickets/1/messages',
    { body: 'I cannot open the link.', revision: 2 },
    201,
  )
  assert.equal(follow.ticket.category, 'payment')
  write(db, () => resolveLinkRequests(db, 1, 3, 'paid'))
  assert.equal((await customer('tickets/1')).ticket.status, 'open')
  for (const state of [
    "status='cancelled'",
    "status='submitted',paymentStatus='paid'",
    "paymentStatus='refunded'",
    "paymentStatus='unpaid',paymentReportedAt='2026-01-01'",
  ]) {
    db.exec('UPDATE orders SET paymentUrl=NULL,' + state)
    await customer('tickets', request, 409)
  }
})

test('staff permission changes during a reply cannot commit a privileged update', async (t) => {
  const { customer, staff, db } = await fixture(t)
  await customer('tickets', inquiry, 201)
  const req = Readable.from([Buffer.from(JSON.stringify({ body: 'Should not be posted', revision: 1 }))])
  req.method = 'POST'
  req.headers = { cookie: staff.cookie }
  const pending = ticketApi(db, req, {}, '/api/admin/tickets/1', { id: 3, admin: 1 }, true)
  db.exec('UPDATE users SET admin=0 WHERE id=3')
  await assert.rejects(pending, { status: 403 })
  assert.equal(ticketThread(db, 1).messages.length, 1)
})

test('migration preserves historical conversations and keeps their last activity across restarts', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(`CREATE TABLE tickets(id INTEGER PRIMARY KEY,userId INTEGER,createdAt TEXT,subject TEXT,status TEXT);
    CREATE TABLE messages(id INTEGER PRIMARY KEY,ticketId INTEGER,createdAt TEXT,role TEXT,body TEXT);
    INSERT INTO tickets VALUES(7,3,'2025-01-01','Question','answered');
    INSERT INTO messages VALUES(20,7,'2025-01-01','customer','Original question'),(21,7,'2025-01-03','support','Original reply');`)
  setupTickets(db)
  const ticket = ticketThread(db, 7, 3)
  assert.equal(ticket.messages[1].body, 'Original reply')
  assert.equal(ticket.updatedAt, '2025-01-03')
  assert.equal(ticket.unread, true)
  assert.equal(ticket.category, 'general')
  db.exec('UPDATE tickets SET customerUnread=0')
  setupTickets(db)
  assert.deepEqual(ticketThread(db, 7, 3), { ...ticket, unread: false })
})

test('only an exact unanswered legacy payment link request can become the active request', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(`CREATE TABLE orders(id INTEGER PRIMARY KEY,userId INTEGER,status TEXT,paymentStatus TEXT,paymentUrl TEXT);
    INSERT INTO orders VALUES(9,3,'submitted','unpaid',NULL);
    CREATE TABLE tickets(id INTEGER PRIMARY KEY,userId INTEGER,createdAt TEXT,subject TEXT,status TEXT);
    CREATE TABLE messages(id INTEGER PRIMARY KEY,ticketId INTEGER,createdAt TEXT,role TEXT,body TEXT);
    INSERT INTO tickets VALUES(7,3,'2025-01-01','Payment link for order #9','open'),
    (8,3,'2025-01-02','Payment link for order #9','open'),
    (9,3,'2025-01-02','Payment link for order #9','open'),
    (10,4,'2025-01-02','Payment link for order #9','open');
    INSERT INTO messages SELECT id,id,createdAt,'customer','Please send the payment link for order #9' FROM tickets;
    UPDATE messages SET body='Please investigate an issue' WHERE ticketId=9;`)
  setupTickets(db)
  assert.equal(ticketThread(db, 8).category, 'payment_link')
  assert.equal(ticketThread(db, 8).orderId, 9)
  for (const id of [7, 9, 10]) assert.equal(ticketThread(db, id).orderId, null)
})

test('payment requests and automatic closing messages retain the original interface language', async (t) => {
  const { customer, other, db } = await fixture(t)
  await customer('tickets', { category: 'payment_link', language: 'xx', orderId: 1 }, 400)
  for (const [code, script] of [
    ['fr', /paiement/],
    ['ja', /支払/],
    ['ar', /دفع/],
    ['de', /Zahlung/],
    ['hi', /भुगतान/],
  ]) {
    const input = { category: 'payment_link', language: code, orderId: 1 }
    const { ticket } = await customer('tickets', input, 201)
    await other('tickets/' + ticket.id, undefined, 404)
    assert.match(ticket.subject, script)
    assert.match(ticket.messages[0].body, script)
    assert.equal((await customer('tickets', { ...input, language: 'en' })).ticket.id, ticket.id)
    write(db, () => resolveLinkRequests(db, 1, 3, 'assigned'))
    const reply = (await customer('tickets/' + ticket.id)).ticket.messages.at(-1).body
    assert.match(reply, script)
    assert.doesNotMatch(reply, /https?:/)
  }
})
