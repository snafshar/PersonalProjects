import { orderBaseCents } from '../shared/currency.js'
import { orderFields, siteSettings, audit } from './db.mjs'
import { HttpError, field } from './http.mjs'
import { queueNotice } from './mail-queue.mjs'

// A revised estimate cannot change an order until its owner agrees. These
// immutable quote amounts are kept separately from payment-provider amounts.
export function setupOffers(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS priceOffers(
    id INTEGER PRIMARY KEY AUTOINCREMENT,orderId INTEGER NOT NULL REFERENCES orders(id),
    createdAt TEXT NOT NULL,baseCents INTEGER NOT NULL,cents INTEGER NOT NULL CHECK(cents>0),
    hours INTEGER NOT NULL CHECK(hours>0),reason TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending','accepted','declined','superseded','cancelled')),
    answeredAt TEXT,consentVersion INTEGER
  ) STRICT;
  CREATE INDEX IF NOT EXISTS priceHistory ON priceOffers(orderId,id);
  CREATE UNIQUE INDEX IF NOT EXISTS pendingPrice ON priceOffers(orderId) WHERE status='pending';`)
}
function available(order) {
  if (
    order.plan === 'custom' ||
    order.status !== 'submitted' ||
    order.paymentUrl ||
    order.paymentReportedAt ||
    order.paymentStatus !== 'unpaid' ||
    order.purgedAt
  )
    throw new HttpError(409, 'Only an active fixed-plan order without a payment link can be requoted.')
}
export function latestOffer(db, id) {
  return db.prepare('SELECT * FROM priceOffers WHERE orderId=? ORDER BY id DESC LIMIT 1').get(id) ?? null
}
export function hasOpenOffer(db, id) {
  return ['pending', 'declined'].includes(latestOffer(db, id)?.status)
}

export function sendOffer(db, actor, order, input) {
  available(order)
  const { cents, hours, reason, baseCurrency } = input.offer || {}
  if (baseCurrency !== undefined && baseCurrency !== order.baseCurrency)
    throw new HttpError(409, 'Review the order currency.')
  if (
    !actor ||
    !Number.isSafeInteger(cents) ||
    cents < 1 ||
    cents > 100000000 ||
    !Number.isSafeInteger(hours) ||
    hours < 1 ||
    hours > 43800
  )
    throw new HttpError(
      400,
      'Enter a positive price up to ' +
        order.baseCurrency +
        ' 1,000,000 and turnaround up to 43,800 hours.',
    )
  const now = new Date().toISOString()
  db.prepare("UPDATE priceOffers SET status='superseded' WHERE orderId=? AND status='pending'").run(
    order.id,
  )
  db.prepare(
    `INSERT INTO priceOffers(orderId,createdAt,baseCents,cents,hours,reason,status) VALUES (?,?,?,?,?,?,'pending')`,
  ).run(
    order.id,
    now,
    orderBaseCents(order.price, order.baseCurrency),
    cents,
    hours,
    field(reason, 'an explanation', 1200),
  )
  const next = db
    .prepare('UPDATE orders SET revision=revision+1 WHERE id=? RETURNING ' + orderFields)
    .get(order.id)
  queueNotice(db, 'payment.quote', next)
  audit(db, actor, 'Revised price proposed', 'Order #' + order.id)
  return { order: next }
}
export function answerOffer(db, userId, order, input) {
  available(order)
  if (
    (input.baseCurrency !== undefined && input.baseCurrency !== order.baseCurrency) ||
    (input.paymentCurrency !== undefined && input.paymentCurrency !== order.paymentCurrency)
  )
    throw new HttpError(409, 'Review the current order and payment currencies.')
  const offer = latestOffer(db, order.id)
  if (!offer || offer.status !== 'pending' || offer.id !== input.offerId || order.userId !== userId)
    throw new HttpError(409, 'Review the latest quote.')
  const accept = input.answer === 'accept'
  if (!accept && input.answer !== 'decline') throw new HttpError(400, 'Choose an answer.')
  if (accept && (input.acceptedRules !== true || input.consentVersion !== siteSettings(db).rulesVersion))
    throw new HttpError(409, 'Read and accept the current website rules.')
  const status = accept ? 'accepted' : 'declined'
  db.prepare('UPDATE priceOffers SET status=?,answeredAt=?,consentVersion=? WHERE id=?').run(
    status,
    new Date().toISOString(),
    accept ? input.consentVersion : null,
    offer.id,
  )
  const next = db
    .prepare(
      'UPDATE orders SET price=?,estimatedHours=?,revision=revision+1 WHERE id=? RETURNING ' +
        orderFields,
    )
    .get(accept ? offer.cents / 100 : order.price, accept ? offer.hours : order.estimatedHours, order.id)
  queueNotice(db, 'payment.quote_' + status, next)
  audit(db, userId, 'Revised price ' + status, 'Order #' + order.id)
  return next
}
