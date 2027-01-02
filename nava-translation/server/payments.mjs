import { siteCodes, localeTag, isRtl, localized } from '../shared/locale.js'
import { paymentCopy } from './payment-copy.mjs'
import { answerOffer, sendOffer, latestOffer, hasOpenOffer } from './offers.mjs'
import { queueNotice } from './mail-queue.mjs'
import { convertBase, paymentRoute, ratesForOrder, orderBaseCents } from '../shared/currency.js'
import { createHash } from 'node:crypto'
import { audit, orderFields, siteSettings, write } from './db.mjs'
import { currentUser } from './auth.mjs'
import { HttpError, readJson, field } from './http.mjs'
import { requestLink, resolveLinkRequests } from './tickets.mjs'

const fingerprint = (href) => createHash('sha256').update(href).digest('hex')

// Runs in the migration transaction. Preserve historical balances, links and
// timestamps. No invented provider confirmations for pre-existing orders.
export function setupPayments(db) {
  const columns = db
    .prepare('PRAGMA table_info(orders)')
    .all()
    .map((row) => row.name)
  const additions = {
    paymentCurrency: "TEXT NOT NULL DEFAULT 'USD'",
    paymentMethod: "TEXT NOT NULL DEFAULT 'international'",
    paymentMinor: 'INTEGER',
    paymentRate: 'TEXT',
    acceptedAt: 'TEXT',
    pausedAt: 'TEXT',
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
  if (!columns.includes('paymentMinor')) {
    const lock = db.prepare("UPDATE orders SET paymentMinor=?,paymentRate='1' WHERE id=?")
    for (const order of db
      .prepare("SELECT id,price FROM orders WHERE paymentUrl IS NOT NULL OR paymentStatus!='unpaid'")
      .all())
      lock.run(amount(order), order.id)
  }
  if (
    !db
      .prepare('PRAGMA table_info(proposals)')
      .all()
      .some((c) => c.name === 'paymentCurrency')
  )
    db.exec("ALTER TABLE proposals ADD COLUMN paymentCurrency TEXT NOT NULL DEFAULT 'USD'")
  if (
    !db
      .prepare('PRAGMA table_info(paymentEvents)')
      .all()
      .some((c) => c.name === 'currency')
  )
    db.exec(`
      ALTER TABLE paymentEvents ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD';
      ALTER TABLE paymentEvents ADD COLUMN method TEXT NOT NULL DEFAULT 'international';
      ALTER TABLE paymentEvents ADD COLUMN amountMinor INTEGER;
      ALTER TABLE paymentEvents ADD COLUMN rate TEXT;
      UPDATE paymentEvents SET amountMinor=amountCents,rate='1';
    `)
  if (
    !db
      .prepare('PRAGMA table_info(paymentEvents)')
      .all()
      .some((c) => c.name === 'baseCurrency')
  )
    db.exec(
      "ALTER TABLE paymentEvents ADD COLUMN baseCurrency TEXT NOT NULL DEFAULT 'USD' CHECK(baseCurrency IN ('USD','EUR'))",
    )
  // Prevent a used or replaced link being reassigned, without retaining its secret.
  if (!columns.includes('revision') || !columns.includes('paymentMinor')) {
    const remember = db.prepare('INSERT OR IGNORE INTO paymentLinks(digest,orderId) VALUES (?,?)')
    for (const row of db
      .prepare('SELECT id,paymentUrl FROM orders WHERE paymentUrl IS NOT NULL')
      .iterate()) {
      const link = URL.parse(row.paymentUrl)
      if (link) remember.run(fingerprint(link.href), row.id)
    }
  }
}

export function requestedCurrency(code = 'EUR') {
  if (code !== 'EUR' && code !== 'IRR')
    throw new HttpError(400, 'Use EUR outside Iran or IRR for orders from Iran.')
  return code
}

export function currencySettings(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map) || map.EUR !== '1')
    throw new HttpError(400, 'Keep EUR at 1.')
  for (const [code, rate] of Object.entries(map)) {
    requestedCurrency(code)
    if (rate === null) continue
    try {
      convertBase(100, code, rate)
    } catch {
      throw new HttpError(400, 'Check the rate for ' + code + '.')
    }
  }
  return map
}

function lockTerms(db, order, input) {
  const code = order.paymentCurrency
  if (code !== 'EUR' && code !== 'IRR')
    throw new HttpError(409, 'Remove the old link and refresh before assigning a euro link.')
  const rates = ratesForOrder(siteSettings(db), order)
  if (!Object.hasOwn(rates, code)) throw new HttpError(409, 'This payment currency is disabled.')
  const rate = order.paymentMinor !== null ? order.paymentRate : rates[code]
  let minor = order.paymentMinor ?? input.paymentMinor
  if (rate !== null) {
    try {
      minor = convertBase(amount(order), code, rate, order.baseCurrency)
    } catch {
      throw new HttpError(409, 'The converted amount is outside payment limits. Use a local quote.')
    }
  }
  if (!Number.isSafeInteger(minor) || minor <= 0) throw new HttpError(400, 'Enter a valid local total.')
  const atPar =
    code === order.baseCurrency &&
    ['paymentCurrency', 'paymentMethod', 'paymentRate', 'paymentMinor', 'providerConfirmed'].every(
      (k) => input[k] === undefined,
    )
  if (
    !atPar &&
    (input.paymentCurrency !== code ||
      input.paymentMethod !== paymentRoute(code) ||
      input.paymentRate !== rate ||
      input.paymentMinor !== minor ||
      ((code !== order.baseCurrency || input.providerConfirmed !== undefined) &&
        input.providerConfirmed !== true))
  )
    throw new HttpError(409, 'Confirm the current currency, method and exact amount with the provider.')
  order.paymentMinor = minor
  order.paymentRate = rate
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
  try {
    return orderBaseCents(order.price, order.baseCurrency)
  } catch {
    throw new HttpError(409, 'Check this order total with support.')
  }
}

function verifiedReference(db, order, input, refund) {
  const code = order.paymentCurrency
  const legacy =
    code === order.baseCurrency &&
    input.verifiedCurrency === undefined &&
    input.verifiedMethod === undefined &&
    input.verifiedMinor === undefined
  if (
    input.verified !== true ||
    !order.paymentMinor ||
    (input.verifiedCents !== undefined &&
      (code !== order.baseCurrency || input.verifiedCents !== order.paymentMinor)) ||
    (legacy
      ? input.verifiedCents !== order.paymentMinor
      : input.verifiedCurrency !== code ||
        input.verifiedMethod !== order.paymentMethod ||
        input.verifiedMinor !== order.paymentMinor)
  )
    throw new HttpError(400, 'Verify the exact order total in ' + code + ' with the provider.')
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
    'INSERT INTO paymentEvents(orderId,actorId,createdAt,amountCents,kind,currency,method,amountMinor,rate,baseCurrency) VALUES (?,?,?,?,?,?,?,?,?,?)',
  ).run(
    order.id,
    actor,
    time,
    amount(order),
    kind,
    order.paymentCurrency,
    order.paymentMethod,
    order.paymentMinor,
    order.paymentRate,
    order.baseCurrency,
  )
  if (kind !== 'requested')
    queueNotice(db, (['cancelled', 'reopened'].includes(kind) ? 'order.' : 'payment.') + kind, {
      ...order,
      revision: order.revision + (kind === 'reported' ? 0 : 1),
    })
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
  return { ...order, offerStatus: order.offerStatus ?? undefined, paymentUrl: null, paymentHost }
}

function checkout(db, order, revision, report = false) {
  currentRevision(order, revision)
  if (
    !canPay(order) ||
    !order.paymentUrl ||
    !order.paymentMinor ||
    order.paymentMethod !== paymentRoute(order.paymentCurrency) ||
    (!report && !Object.hasOwn(ratesForOrder(siteSettings(db), order), order.paymentCurrency))
  )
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
  if (prior.purgedAt && input.paymentStatus !== 'refunded')
    throw new HttpError(409, 'This order was archived. Its files have been deleted.')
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
  if (input.offer !== undefined) {
    if (Object.keys(input).some((k) => !['offer', 'revision'].includes(k)))
      throw new HttpError(400, 'Save the revised estimate separately.')
    return sendOffer(db, actor, prior, input)
  }
  if (
    (next.status === 'completed') !==
    Boolean(prior.deliveryName || (prior.purgedAt && prior.status === 'completed'))
  )
    throw new HttpError(409, 'Complete an order by uploading the translation.')
  const now = new Date().toISOString()
  if (input.acceptOrder === true) {
    if (
      !actor ||
      prior.status !== 'submitted' ||
      prior.pausedAt ||
      prior.acceptedAt ||
      Object.keys(input).some((k) => !['revision', 'acceptOrder'].includes(k))
    )
      throw new HttpError(409, 'Only an unaccepted submitted order can be accepted.')
    const order = db
      .prepare('UPDATE orders SET acceptedAt=?, revision=revision+1 WHERE id=? RETURNING ' + orderFields)
      .get(now, id)
    audit(db, actor, 'Order accepted', 'Order #' + id)
    queueNotice(db, 'order.accepted', order)
    return { order }
  }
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
      if (!prior.deliveryName && prior.status !== 'completed') next.status = 'cancelled'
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
    const url = provider(next.paymentUrl)
    if (
      next.paymentCurrency === 'IRR' &&
      /(^|\.)(paypal\.(com|me|com\.[a-z]{2}|[a-z]{2,3})|paypalobjects\.com|py\.pl)$/i.test(url.hostname)
    )
      throw new HttpError(400, 'Use a compatible domestic provider for orders from Iran.')
    const digest = ensureDedicated(db, url, prior.id)
    if (db.prepare('SELECT 1 FROM paymentLinks WHERE digest=?').get(digest))
      throw new HttpError(409, 'Create a fresh link. This one has already been used.')
    if (hasOpenOffer(db, id))
      throw new HttpError(409, 'The customer must accept the revised price first.')
    lockTerms(db, next, input)
    db.prepare('INSERT INTO paymentLinks(digest,orderId) VALUES(?,?)').run(digest, prior.id)
    event(db, actor, next, prior.paymentUrl ? 'replaced' : 'assigned', now)
    resolveLinkRequests(db, prior.id, actor, 'assigned')
  } else if (changedLink && !cancelling) event(db, actor, prior, 'removed', now)
  if (cancelling || reopening) {
    next.paymentUrl = null
    event(db, actor, prior, cancelling ? 'cancelled' : 'reopened', now)
    if (cancelling)
      db.prepare("UPDATE priceOffers SET status='cancelled' WHERE orderId=? AND status='pending'").run(
        id,
      )
    if (cancelling) resolveLinkRequests(db, prior.id, actor, 'cancelled')
  }
  if (!next.paymentUrl && next.paymentStatus === 'unpaid') {
    next.paymentMinor = next.paymentRate = null
    if (next.paymentCurrency !== 'IRR' && next.paymentCurrency !== 'EUR') {
      next.paymentCurrency = 'EUR'
      next.paymentMethod = 'international'
    }
  }
  if (reopening) next.acceptedAt = null
  if (next.status !== 'submitted') next.pausedAt = null
  else if (prior.status === 'in_progress') next.pausedAt = now
  if (prior.status !== next.status && ['in_progress', 'submitted'].includes(next.status) && !reopening)
    queueNotice(db, next.status === 'in_progress' ? 'order.started' : 'order.paused', {
      ...next,
      revision: prior.revision + 1,
    })
  if (prior.status !== next.status) audit(db, actor, 'Order ' + next.status, 'Order #' + prior.id)
  if (!settlement && !reject && !changedLink && prior.status === next.status) return { order: prior }
  const order = db
    .prepare(
      `UPDATE orders SET status=?, paymentStatus=?, paymentUrl=?, paymentReportedAt=?,
    paymentReport=?,paymentReference=?,paidAt=?,refundReference=?,refundedAt=?,paymentNote=?,paymentMinor=?,paymentRate=?,paymentCurrency=?,paymentMethod=?,acceptedAt=?,pausedAt=?,revision=revision+1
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
      next.paymentMinor,
      next.paymentRate,
      next.paymentCurrency,
      next.paymentMethod,
      next.acceptedAt,
      next.pausedAt,
      prior.id,
    )
  return { order }
}

function details(db, order, admin) {
  const events = db
    .prepare(
      'SELECT kind,createdAt,amountCents,currency,method,amountMinor,rate,baseCurrency FROM paymentEvents WHERE orderId=? ORDER BY id DESC',
    )
    .all(order.id)
  const ticket = db
    .prepare(
      `SELECT id FROM tickets WHERE orderId=? AND userId=? AND category='payment_link' AND status!='closed' LIMIT 1`,
    )
    .get(order.id, order.userId)
  const offer = latestOffer(db, order.id)
  return {
    offer,
    rulesVersion: siteSettings(db).rulesVersion,
    currencies: ratesForOrder(siteSettings(db), order),
    order: admin ? order : customerOrder({ ...order, offerStatus: offer?.status }),
    events,
    ticketId: ticket?.id ?? null,
  }
}

// A stale browser tab must never forward the customer to a different provider
// page. Return a local recovery page in the new tab, without any account data.
function checkoutChanged(res, id, lang) {
  res.writeHead(409, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  const copy = paymentCopy(lang)
  if (copy) {
    return res.end(`<!doctype html><html lang="${localeTag(lang)}" dir="${isRtl(lang) ? 'rtl' : 'ltr'}"><meta charset="utf-8">
   <meta name="viewport" content="width=device-width, initial-scale=1">
   <title>${copy.title} · Nava</title>
   <main style="max-width:32rem;margin:10vh auto;padding:1rem;color:#12224a;font:1rem/1.6 system-ui">
   <img src="/nava.svg" alt="Nava" width="48">
   <h1>${copy.title}</h1><p>${copy.explanation}</p>
   <a href="${localized('/', lang)}#account/payment/${id}">${copy.review}</a></main></html>`)
  }
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Payment link unavailable · Nava</title>
  <style>body{background:#fcf8ef;color:#12224a;font:1rem/1.6 system-ui,sans-serif}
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
    path.slice(prefix.length).match(/^([1-9]\d*)\/(payment|currency|report|offer|pay\/([1-9]\d*))$/)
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
        return checkoutChanged(res, id, new URL(req.url, 'http://localhost').searchParams.get('lang'))
      throw error
    }
    res.writeHead(302, {
      Location: link.href,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    })
    return res.end()
  }
  if (!admin && req.method === 'POST' && ['report', 'currency', 'offer'].includes(action)) {
    const input = await readJson(req)
    return write(db, () => {
      if (currentUser(db, req)?.id !== user.id) throw new HttpError(401, 'Please sign in again.')
      const prior = read()
      if (action === 'offer') {
        currentRevision(prior, input.revision)
        return details(db, answerOffer(db, user.id, prior, input), false)
      }
      if (action === 'currency') {
        currentRevision(prior, input.revision)
        if (!canPay(prior) || prior.paymentUrl)
          throw new HttpError(409, 'This order already has payment terms.')
        if (!input.currency || !siteCodes.includes(input.language))
          throw new HttpError(400, 'Choose a currency and language.')
        const code = requestedCurrency(input.currency)
        if (code !== prior.paymentCurrency)
          throw new HttpError(409, 'The order region is locked. Contact support if it is incorrect.')
        if (hasOpenOffer(db, prior.id)) throw new HttpError(409, 'Accept the revised estimate first.')
        const result = requestLink(db, prior, input.language, false)
        if (result.created) event(db, user.id, prior, 'requested', new Date().toISOString())
        return details(db, prior, false)
      }
      checkout(db, prior, input.revision, true)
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
