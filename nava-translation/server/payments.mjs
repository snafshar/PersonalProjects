import { createHash } from 'node:crypto'
import { audit, orderFields, write } from './db.mjs'
import { currentUser } from './auth.mjs'
import { HttpError, readJson, field } from './http.mjs'
import { resolveLinkRequests } from './tickets.mjs'

const fingerprint = (href) => createHash('sha256').update(href).digest('hex')

// Runs in the migration transaction. Preserve historical balances, links and
// timestamps. No invented provider confirmations for pre-existing orders.
export function setupPayments(db) {
  const columns = db
    .prepare('PRAGMA table_info(orders)')
    .all()
    .map((row) => row.name)
  const additions = {
    revision: 'INTEGER NOT NULL DEFAULT 1',
    paymentReportedAt: 'TEXT',
    paymentReport: 'TEXT',
    paymentReference: 'TEXT',
    paidAt: 'TEXT',
    refundReference: 'TEXT',
    refundedAt: 'TEXT',
    paymentNote: 'TEXT',
  }
  for (const [name, type] of Object.entries(additions)) {
    if (!columns.includes(name)) db.exec('ALTER TABLE orders ADD COLUMN ' + name + ' ' + type)
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS paymentEvents (
      id INTEGER PRIMARY KEY,
      orderId INTEGER NOT NULL REFERENCES orders(id),
      actorId INTEGER REFERENCES users(id),
      createdAt TEXT NOT NULL,
      amountCents INTEGER NOT NULL,
      kind TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS paymentTimeline ON paymentEvents(orderId,id);
    CREATE TABLE IF NOT EXISTS paymentLinks (
      digest TEXT NOT NULL,
      orderId INTEGER NOT NULL REFERENCES orders(id),
      PRIMARY KEY (digest, orderId)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS providerPayments ON orders(paymentReference COLLATE NOCASE);
    CREATE UNIQUE INDEX IF NOT EXISTS providerRefunds ON orders(refundReference COLLATE NOCASE);
  `)
  // Prevent a used or replaced link being reassigned, without retaining its secret.
  if (!columns.includes('revision')) {
    const remember = db.prepare('INSERT OR IGNORE INTO paymentLinks(digest,orderId) VALUES (?,?)')
    for (const row of db
      .prepare('SELECT id,paymentUrl FROM orders WHERE paymentUrl IS NOT NULL')
      .iterate()) {
      const link = URL.parse(row.paymentUrl)
      if (link) remember.run(fingerprint(link.href), row.id)
    }
  }
}

function provider(value) {
  const text = field(value, 'a payment link', 2048)
  const link = URL.parse(text)
  if (
    !link ||
    !/^https:\/\/[^/]/i.test(text) ||
    link.protocol !== 'https:' ||
    link.username ||
    link.password ||
    /[\s\\\p{Cc}\p{Cf}]/u.test(text) ||
    link.href.length > 2048 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(link.hostname) ||
    /\.(?:localhost|local|internal|lan|home|invalid|onion|arpa)$/.test(link.hostname)
  )
    throw new HttpError(400, 'Use a public HTTPS payment link without credentials.')
  return link
}

function ensureDedicated(db, link, id) {
  const digest = fingerprint(link.href)
  if (db.prepare('SELECT 1 FROM paymentLinks WHERE digest=? AND orderId!=?').get(digest, id))
    throw new HttpError(409, 'This payment link belongs to another order. Create a dedicated link.')
  return digest
}

// Allow long numeric provider IDs while filtering likely card numbers, including
// common grouping separators. This is a safeguard, not a way to verify a payment.
function looksLikeCard(ref) {
  const values = ref.replace(/[ -]/g, '').match(/\d+/g) || []
  return values.some((value) => {
    if (value.length < 13 || value.length > 19) return false
    let sum = 0
    for (let i = 0; i < value.length; i++) {
      const n = Number(value[value.length - 1 - i]) * (i % 2 ? 2 : 1)
      sum += n > 9 ? n - 9 : n
    }
    return sum % 10 === 0
  })
}

function reference(value) {
  const ref = field(value, 'a transaction reference', 100).replace(/[۰-۹٠-٩]/g, (n) =>
    String(n.charCodeAt(0) % 16),
  )
  if (/[\p{Cc}\p{Cf}]|:\/\/|www\./iu.test(ref) || looksLikeCard(ref))
    throw new HttpError(400, 'Use the provider transaction ID only. Never enter card details.')
  return ref
}

function amount(order) {
  const cents = Math.round(order.price * 100)
  if (!Number.isSafeInteger(cents) || cents < 1 || cents / 100 !== order.price)
    throw new HttpError(409, 'Check this order total with support.')
  return cents
}

function verifiedReference(db, order, input, refund) {
  if (input.verified !== true || input.verifiedCents !== amount(order))
    throw new HttpError(400, 'Verify the exact order total in USD with the provider.')
  const ref = reference(refund ? input.refundReference : input.paymentReference)
  if (
    db
      .prepare(
        `SELECT 1 FROM orders WHERE paymentReference=? COLLATE NOCASE OR refundReference=? COLLATE NOCASE`,
      )
      .get(ref, ref)
  )
    throw new HttpError(409, 'This transaction reference is already recorded.')
  return ref
}

function event(db, actor, order, kind, time) {
  db.prepare(
    'INSERT INTO paymentEvents(orderId,actorId,createdAt,amountCents,kind) VALUES (?,?,?,?,?)',
  ).run(order.id, actor, time, amount(order), kind)
  audit(db, actor, 'Payment ' + kind, 'Order #' + order.id)
}

function currentRevision(order, revision) {
  if (order.revision !== revision)
    throw new HttpError(409, 'This order changed. Refresh and review the current payment details.')
}

function canPay(order) {
  return order.paymentStatus === 'unpaid' && order.status !== 'cancelled' && !order.paymentReportedAt
}

export function customerOrder(order) {
  let paymentHost = null
  if (order.paymentUrl && canPay(order)) {
    try {
      paymentHost = provider(order.paymentUrl).host
    } catch (error) {
      if (!(error instanceof HttpError)) throw error
    }
  }
  return { ...order, paymentUrl: null, paymentHost }
}

function checkout(db, order, revision) {
  currentRevision(order, revision)
  if (!canPay(order) || !order.paymentUrl)
    throw new HttpError(409, 'Payment is unavailable. Refresh the order before continuing.')
  const link = provider(order.paymentUrl)
  ensureDedicated(db, link, order.id)
  amount(order)
  return link
}

// The control panel and the operator console call this inside a write transaction.
// A customer report never changes the settlement status. Only a separate verified
// payment or full refund can advance it, and every transition is irreversible.
export function updateOrder(db, actor, id, input) {
  const prior = db.prepare('SELECT ' + orderFields + ' FROM orders WHERE id=?').get(id)
  if (!prior) throw new HttpError(404, 'Order not found.')
  const next = { ...prior }
  if (input.status !== undefined) next.status = input.status
  if (input.paymentStatus !== undefined) next.paymentStatus = input.paymentStatus
  if (
    !['submitted', 'in_progress', 'completed', 'cancelled'].includes(next.status) ||
    !['unpaid', 'paid', 'refunded'].includes(next.paymentStatus)
  )
    throw new HttpError(400, 'Invalid status.')
  if (input.paymentUrl !== undefined)
    next.paymentUrl = [null, ''].includes(input.paymentUrl) ? null : provider(input.paymentUrl).href
  currentRevision(prior, input.revision)
  if ((next.status === 'completed') !== Boolean(prior.deliveryName))
    throw new HttpError(409, 'Complete an order by uploading the translation.')
  const now = new Date().toISOString()
  const changedLink = next.paymentUrl !== prior.paymentUrl
  const settlement = next.paymentStatus !== prior.paymentStatus
  const cancelling = next.status === 'cancelled' && prior.status !== 'cancelled'
  const reopening = next.status !== 'cancelled' && prior.status === 'cancelled'
  const reject = input.rejectReport === true
  if (prior.paymentReportedAt && (changedLink || cancelling))
    throw new HttpError(409, 'Resolve the reported payment before changing the link or cancelling.')
  if (changedLink && settlement)
    throw new HttpError(409, 'Save the payment link separately from payment confirmation.')
  if (reject) {
    if (!prior.paymentReportedAt || prior.paymentStatus !== 'unpaid' || settlement)
      throw new HttpError(409, 'There is no pending payment report to reject.')
    next.paymentNote = field(input.paymentNote, 'a reason customers can read', 500)
    next.paymentReportedAt = next.paymentReport = null
    event(db, actor, prior, 'rejected', now)
  }
  if (settlement) {
    if (prior.paymentStatus === 'unpaid' && next.paymentStatus === 'paid') {
      if (!prior.paymentUrl || prior.status === 'cancelled' || cancelling)
        throw new HttpError(409, 'A payment link must first be assigned to an active order.')
      ensureDedicated(db, provider(prior.paymentUrl), prior.id)
      next.paymentReference = verifiedReference(db, prior, input, false)
      next.paidAt = now
      next.paymentNote = next.paymentReportedAt = next.paymentReport = null
      resolveLinkRequests(db, prior.id, actor, 'paid')
    } else if (prior.paymentStatus === 'paid' && next.paymentStatus === 'refunded') {
      next.refundReference = verifiedReference(db, prior, input, true)
      next.refundedAt = now
      if (!prior.deliveryName) next.status = 'cancelled'
    } else throw new HttpError(409, 'Payments and refunds cannot be reversed here.')
    next.paymentUrl = null
    event(db, actor, prior, next.paymentStatus, now)
  }
  if (next.status === 'in_progress' && prior.status !== 'in_progress' && next.paymentStatus !== 'paid')
    throw new HttpError(409, 'Verify payment before starting work.')
  if (next.status === 'cancelled' && next.paymentStatus === 'paid' && cancelling)
    throw new HttpError(409, 'Verify the full refund before cancelling a paid order.')
  if (reopening && prior.paymentStatus !== 'unpaid')
    throw new HttpError(409, 'A settled order cannot be reopened.')
  if (changedLink && next.paymentUrl) {
    if (!canPay(next) || reopening)
      throw new HttpError(409, 'Assign a link only to an active unpaid order.')
    const digest = ensureDedicated(db, provider(next.paymentUrl), prior.id)
    db.prepare('INSERT OR IGNORE INTO paymentLinks(digest,orderId) VALUES(?,?)').run(digest, prior.id)
    event(db, actor, prior, prior.paymentUrl ? 'replaced' : 'assigned', now)
    resolveLinkRequests(db, prior.id, actor, 'assigned')
  } else if (changedLink && !cancelling) event(db, actor, prior, 'removed', now)
  if (cancelling || reopening) {
    next.paymentUrl = null
    event(db, actor, prior, cancelling ? 'cancelled' : 'reopened', now)
    if (cancelling) resolveLinkRequests(db, prior.id, actor, 'cancelled')
  }
  if (prior.status !== next.status) audit(db, actor, 'Order ' + next.status, 'Order #' + prior.id)
  if (!settlement && !reject && !changedLink && prior.status === next.status) return { order: prior }
  const order = db
    .prepare(
      `UPDATE orders SET status=?, paymentStatus=?, paymentUrl=?, paymentReportedAt=?,
    paymentReport=?,paymentReference=?,paidAt=?,refundReference=?,refundedAt=?,paymentNote=?,revision=revision+1
    WHERE id=? RETURNING ${orderFields}`,
    )
    .get(
      next.status,
      next.paymentStatus,
      next.paymentUrl,
      next.paymentReportedAt,
      next.paymentReport,
      next.paymentReference,
      next.paidAt,
      next.refundReference,
      next.refundedAt,
      next.paymentNote,
      prior.id,
    )
  return { order }
}

function details(db, order, admin) {
  const events = db
    .prepare('SELECT kind,createdAt,amountCents FROM paymentEvents WHERE orderId=? ORDER BY id DESC')
    .all(order.id)
  const ticket = db
    .prepare(
      `SELECT id FROM tickets WHERE orderId=? AND userId=? AND category='payment_link' AND status!='closed' LIMIT 1`,
    )
    .get(order.id, order.userId)
  return { order: admin ? order : customerOrder(order), events, ticketId: ticket?.id ?? null }
}

// A stale browser tab must never forward the customer to a different provider
// page. Return a local recovery page in the new tab, without any account data.
function checkoutChanged(res, id) {
  res.writeHead(409, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Payment link unavailable · Nava</title>
  <style>body{background:#f5f8ff;color:#12224a;font:1rem/1.6 system-ui,sans-serif}
  main{margin:8vh auto;max-width:28rem;padding:2rem;background:white;border-radius:1rem}
  h1,h2{font-size:1.35rem;margin:0}a{color:#224fda}section{margin-top:2rem}</style>
  <main><img src="/nava.svg" alt="Nava" width="48">
  <h1>Payment link unavailable</h1>
  <p>Your order has changed. Check its current status before paying. If you have already paid, please contact support.</p>
  <a href="/#account/payment/${id}">Review payment details</a>
  <section lang="fa" dir="rtl"><h2>لینک پرداخت در دسترس نیست</h2>
  <p>وضعیت سفارش تغییر کرده است. پیش از پرداخت آن را بررسی کنید. اگر قبلاً پرداخت کرده‌اید با پشتیبانی تماس بگیرید.</p>
  <a href="/fa#account/payment/${id}">بررسی جزئیات پرداخت</a></section></main></html>`)
}

export async function paymentApi(db, req, res, path, user, admin = false) {
  if (!user || (admin && !user.admin)) throw new HttpError(403, 'Permission denied.')
  const prefix = admin ? '/api/admin/orders/' : '/api/orders/'
  const match =
    path.startsWith(prefix) &&
    path.slice(prefix.length).match(/^([1-9]\d*)\/(payment|report|pay\/([1-9]\d*))$/)
  if (!match) throw new HttpError(404, 'Payment not found.')
  const [, id, action, revision] = match
  const read = () => {
    const order = db
      .prepare('SELECT ' + orderFields + ' FROM orders WHERE id=? AND (userId=? OR ?=1)')
      .get(id, user.id, Number(admin))
    if (!order) throw new HttpError(404, 'Order not found.')
    return order
  }
  if (req.method === 'GET' && action === 'payment') return details(db, read(), admin)
  if (!admin && req.method === 'GET' && revision) {
    let link
    try {
      link = checkout(db, read(), Number(revision))
    } catch (error) {
      if (
        error.status === 409 &&
        req.headers['sec-fetch-dest'] === 'document' &&
        req.headers.accept?.includes('text/html')
      )
        return checkoutChanged(res, id)
      throw error
    }
    res.writeHead(302, {
      Location: link.href,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    })
    return res.end()
  }
  if (!admin && req.method === 'POST' && action === 'report') {
    const input = await readJson(req)
    return write(db, () => {
      if (currentUser(db, req)?.id !== user.id) throw new HttpError(401, 'Please sign in again.')
      const prior = read()
      checkout(db, prior, input.revision)
      const ref = reference(input.reference)
      const now = new Date().toISOString()
      const order = db
        .prepare(
          `UPDATE orders SET paymentReport=?,paymentReportedAt=?,paymentNote=NULL,
        revision=revision+1 WHERE id=? RETURNING ${orderFields}`,
        )
        .get(ref, now, prior.id)
      event(db, user.id, order, 'reported', now)
      return details(db, order, false)
    })
  }
  throw new HttpError(404, 'Payment not found.')
}
