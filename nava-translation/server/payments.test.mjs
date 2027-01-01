import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from './db.mjs'
import { setSession } from './auth.mjs'
import { createApp } from './index.mjs'

const paymentUrl = 'https://payments.example.org/checkout/1?token=order-one-secret'
const otherUrl = 'https://payments.example.org/checkout/2?token=order-two-secret'
const paid = {
  paymentStatus: 'paid',
  verifiedCents: 2929,
  verified: true,
  paymentReference: 'Receipt-1200',
}
const refund = {
  paymentStatus: 'refunded',
  verifiedCents: 2929,
  verified: true,
  refundReference: 'Refund-1201',
}
const delivered = { fileName: 'result.txt', base64: Buffer.from('Example').toString('base64') }

async function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-payment-'))
  const db = openDatabase(directory)
  const server = createApp({ directory })
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  function user(name) {
    let cookie = ''
    if (name) {
      const id = db
        .prepare("INSERT INTO users (name,email,salt,passwordHash,admin) VALUES (?,?,X'00',X'00',?)")
        .run(name, name + '@example.org', Number(name === 'admin')).lastInsertRowid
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
    }
    return async (path, body, expected = 200, headers = {}) => {
      const method = body === undefined ? 'GET' : /^admin\/orders\/\d+$/.test(path) ? 'PATCH' : 'POST'
      const res = await fetch(base + path, {
        method,
        headers: { cookie, 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
        redirect: 'manual',
      })
      assert.equal(res.headers.get('cache-control'), 'no-store')
      if (res.status === 302) {
        assert.equal(res.status, expected)
        assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
        return res.headers.get('location')
      }
      assert.equal(res.headers.has('location'), false)
      if (res.headers.get('content-type').includes('text/html')) {
        assert.equal(res.status, expected)
        return res.text()
      }
      const result = await res.json()
      assert.equal(res.status, expected, [method, path, result.error].join(' '))
      return result
    }
  }
  const customer = user('customer'),
    other = user('other'),
    admin = user('admin')
  for (const id of [1, 2])
    db.prepare(
      `INSERT INTO orders (userId,fileName,source,direction,plan,notes,words,price,baseCurrency,paymentCurrency) VALUES (?,'brief.txt',X'61','en-fa','standard','',101,29.29,'EUR','EUR')`,
    ).run(id)
  const patch = (revision, input, status = 200, id = 1) =>
    admin('admin/orders/' + id, { revision, ...input }, status)
  return { customer, other, admin, guest: user(), patch, db }
}

test('checkout is owner-only and requires the current assigned public HTTPS link', async (t) => {
  const { customer, other, admin, guest, patch } = await setup(t)
  const info = 'orders/1/payment'
  const redirect = 'orders/1/pay/2'
  await guest(info, undefined, 401)
  await guest(redirect, undefined, 401)
  await customer('admin/' + info, undefined, 403)
  await customer('admin/orders/1', { revision: 1, paymentUrl }, 403)
  await customer('orders/1/pay/1', undefined, 409)
  for (const bad of [
    'http://payments.example.org',
    'https://user:pass@example.org',
    'https://127.0.0.1',
    'https://[::1]',
    'https://example.local',
    'https://localhost',
    'https://example.org\\foo',
    'https://example.org/\nabc',
  ]) {
    await patch(1, { paymentUrl: bad }, 400)
  }
  await patch(1, { ...paid, paymentUrl }, 409)
  await patch(1, paid, 409)
  await patch(1, { status: 'in_progress' }, 409)
  await admin('admin/orders/1/delivery', { revision: 1, ...delivered }, 409)
  await patch(1, { paymentUrl })
  await other(info, undefined, 404)
  await other(redirect, undefined, 404)
  await other('orders/1/report', { revision: 2, reference: 'unknown' }, 404)
  await admin(redirect, undefined, 404)
  assert.equal((await admin('admin/' + info)).order.paymentUrl, paymentUrl)
  const details = await customer(info)
  assert.equal(details.order.paymentUrl, null)
  assert.equal(details.order.paymentCurrency, 'EUR')
  assert.equal(details.order.paymentMinor, 2929)
  assert.equal(details.order.paymentRate, '1')
  assert.equal(details.order.paymentHost, 'payments.example.org')
  assert.ok(!JSON.stringify(await customer('orders')).includes('order-one-secret'))
  assert.equal(await customer(redirect, undefined, 302), paymentUrl)
  assert.equal((await customer(info)).order.paymentStatus, 'unpaid')
  await patch(2, { paymentUrl: otherUrl })
  await customer(redirect, undefined, 409)
  const recovery = await customer(redirect, undefined, 409, {
    'sec-fetch-dest': 'document',
    accept: 'text/html',
  })
  assert.ok(recovery.includes('/#account/payment/1'))
  assert.ok(recovery.includes('/fa#account/payment/1'))
  assert.ok(!recovery.includes('payments.example.org'))
  await patch(2, { paymentUrl: null }, 409)
  assert.equal(await customer('orders/1/pay/3', undefined, 302), otherUrl)
  await patch(3, { paymentUrl: null })
  await customer('orders/1/pay/3', undefined, 409)
  await customer('orders/1/pay/4', undefined, 409)
  await patch(1, { paymentUrl }, 409, 2)
  await patch(1, { paymentUrl: otherUrl }, 409, 2)
  assert.deepEqual(
    (await customer(info)).events.map((e) => e.kind),
    ['removed', 'replaced', 'assigned'],
  )
})

test('payment link requests and cancellation resolve only the relevant customer ticket', async (t) => {
  const { customer, other, patch } = await setup(t)
  const request = { category: 'payment_link', language: 'fa', orderId: 1 }
  const { ticket } = await customer('tickets', request, 201)
  await other('tickets', { ...request, orderId: 2 }, 201)
  assert.equal((await customer('orders/1/payment')).ticketId, ticket.id)
  await patch(1, { paymentUrl })
  const [closed] = (await customer('tickets')).tickets
  assert.equal(closed.status, 'closed')
  assert.equal(closed.unread, true)
  assert.match(closed.messages.at(-1).body, /پرداخت/)
  assert.ok(!JSON.stringify(closed).includes(paymentUrl))
  assert.equal((await customer('orders/1/payment')).ticketId, null)
  assert.equal((await other('tickets')).tickets[0].status, 'open')
  await patch(1, { status: 'cancelled' }, 200, 2)
  assert.equal((await other('tickets')).tickets[0].status, 'closed')
  await patch(2, { status: 'cancelled' })
  await customer('orders/1/pay/2', undefined, 409)
  await customer('orders/1/pay/3', undefined, 409)
  await patch(3, { paymentUrl }, 409)
  assert.equal((await patch(3, { status: 'submitted' })).order.paymentUrl, null)
  await customer('orders/1/pay/4', undefined, 409)
})

test('a report pauses checkout until staff resolve it and cannot alter the recorded balance', async (t) => {
  const { customer, patch, db } = await setup(t)
  const report = 'orders/1/report'
  await customer(report, { revision: 1, reference: 'abc' }, 409)
  await patch(1, { paymentUrl })
  for (const reference of [
    '',
    '\n',
    'https://payments.example.org/',
    '۴۱۱۱ ۱۱۱۱ ۱۱۱۱ ۱۱۱۱',
    'Card 4111-1111-1111-1111',
    'X'.repeat(101),
  ]) {
    await customer(report, { revision: 2, reference }, 400)
  }
  const result = await customer(report, {
    revision: 2,
    reference: 'Report-123',
    paymentStatus: 'paid',
    price: 1,
  })
  assert.equal(result.order.price, 29.29)
  assert.equal(result.order.paymentStatus, 'unpaid')
  assert.equal(result.order.paymentReport, 'Report-123')
  assert.ok(result.order.paymentReportedAt)
  assert.equal(result.order.paymentHost, null)
  await customer(report, { revision: 2, reference: 'another' }, 409)
  await customer(report, { revision: 3, reference: 'another' }, 409)
  await customer('orders/1/pay/3', undefined, 409)
  await patch(3, { paymentUrl: null }, 409)
  await patch(3, { status: 'cancelled' }, 409)
  await patch(3, { rejectReport: true }, 400)
  const note = 'The provider could not locate that reference.'
  const { order } = await patch(3, { rejectReport: true, paymentNote: note })
  assert.equal(order.paymentReportedAt, null)
  assert.equal(order.paymentNote, note)
  assert.equal(await customer('orders/1/pay/4', undefined, 302), paymentUrl)
  const numeric = await customer(report, { revision: 4, reference: '۱۲۳۴۵۶۷۸۹۰۱۲۳۴۵۶' })
  assert.equal(numeric.order.paymentReport, '1234567890123456')
  await patch(5, paid)
  const { order: settled, events } = await customer('orders/1/payment')
  assert.equal(settled.paymentStatus, 'paid')
  assert.equal(settled.paymentReportedAt, null)
  assert.equal(settled.paymentNote, null)
  assert.equal(settled.paymentUrl, null)
  assert.ok(settled.paidAt)
  assert.deepEqual(
    events.map((e) => e.kind),
    ['paid', 'reported', 'rejected', 'reported', 'assigned'],
  )
  assert.ok(events.every((e) => e.amountCents === 2929 && Number.isFinite(Date.parse(e.createdAt))))
  const logs = JSON.stringify([events, db.prepare('SELECT * FROM audit').all()])
  for (const secret of [
    'order-one-secret',
    note,
    'Report-123',
    '1234567890123456',
    paid.paymentReference,
  ])
    assert.ok(!logs.includes(secret))
  await customer('orders/1/pay/6', undefined, 409)
  await customer(report, { revision: 6, reference: 'Report-126' }, 409)
})

test('manual reconciliation enforces exact EUR cents, unique references and one-way transitions', async (t) => {
  const { customer, patch } = await setup(t)
  const link = { paymentUrl }
  await patch(1, link)
  await patch(1, { paymentUrl: otherUrl }, 200, 2)
  await patch(2, refund, 409)
  for (const bad of [
    { verified: false },
    { verified: 1 },
    { verifiedCents: 2928 },
    { verifiedCurrency: 'USD', verifiedMethod: 'international', verifiedMinor: 2929 },
    { verifiedCents: 2930 },
    { verifiedCents: '2929' },
    { paymentReference: '' },
  ]) {
    await patch(2, { ...paid, ...bad }, 400)
  }
  await patch(2, paid)
  await patch(2, paid, 409)
  await patch(2, { ...paid, paymentReference: 'receipt-1200' }, 409, 2)
  await patch(3, { paymentStatus: 'unpaid' }, 409)
  await patch(3, { status: 'cancelled' }, 409)
  await patch(3, { paymentUrl }, 409)
  await patch(3, { ...refund, verifiedCents: 29 }, 400)
  await patch(3, { ...refund, refundReference: paid.paymentReference }, 409)
  const { order } = await patch(3, refund)
  assert.equal(order.status, 'cancelled')
  assert.equal(order.paymentStatus, 'refunded')
  assert.ok(order.refundedAt)
  assert.equal(order.refundReference, refund.refundReference)
  await patch(4, paid, 409)
  await patch(4, { status: 'submitted' }, 409)
  await patch(2, { ...paid, paymentReference: refund.refundReference }, 409, 2)
  await customer('orders/1/pay/4', undefined, 409)
})

test('settlement enables delivery, stale uploads fail and refund preserves completed work', async (t) => {
  const { admin, customer, patch } = await setup(t)
  await patch(1, { paymentUrl })
  await patch(2, { ...paid, status: 'in_progress' })
  await admin('admin/orders/1/delivery', { revision: 2, ...delivered }, 409)
  const { order } = await admin('admin/orders/1/delivery', { revision: 3, ...delivered })
  assert.equal(order.status, 'completed')
  await patch(3, refund, 409)
  const { order: reimbursed } = await patch(4, refund)
  assert.equal(reimbursed.status, 'completed')
  assert.equal(reimbursed.paymentStatus, 'refunded')
  assert.equal((await customer('orders/1/payment')).order.deliveryName, 'result.txt')
  await admin('admin/orders/1/delivery', { revision: 5, ...delivered }, 409)
})
