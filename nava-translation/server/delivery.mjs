import { queueNotice } from './mail-queue.mjs'
import { HttpError } from './http.mjs'
import { randomBytes } from 'node:crypto'
import { certificatePdf } from './certificate.mjs'
import { audit, orderFields } from './db.mjs'

// Called within a write transaction by the control panel and operator CLI.
// Each replacement has a fresh reference. Earlier downloads stay bound to
// their original file through the PDF's document digest.
export function completeOrder(db, actor, id, name, delivery) {
  const prior = db
    .prepare(
      'SELECT id,direction,sourceName,targetName,purgedAt,certificate,status,paymentStatus FROM orders WHERE id=?',
    )
    .get(id)
  if (prior?.purgedAt)
    throw new HttpError(409, 'Delivery files were permanently removed for this closed order.')
  if (!prior || prior.status === 'cancelled') throw new Error('Reopen this order before delivery.')
  if (prior.paymentStatus !== 'paid') throw new HttpError(409, 'Confirm the payment before delivery.')
  let pdf = null,
    certificateId = null,
    certificateAt = null
  if (prior.certificate) {
    certificateAt = new Date().toISOString()
    certificateId =
      'NAVA-' + certificateAt.slice(0, 4) + '-' + randomBytes(10).toString('hex').toUpperCase()
    pdf = certificatePdf({ ...prior, delivery, certificateId, certificateAt })
  }
  const order = db
    .prepare(
      `UPDATE orders SET status='completed',pausedAt=NULL,revision=revision+1,deliveryName=?,delivery=?,certificateId=?,certificateAt=?,certificatePdf=?
    WHERE id=? RETURNING ${orderFields}`,
    )
    .get(name, delivery, certificateId, certificateAt, pdf, id)
  audit(db, actor, 'Translation delivered', 'Order #' + id)
  if (pdf) audit(db, actor, 'Certificate issued', 'Order #' + id + ' · ' + certificateId)
  queueNotice(db, prior.status === 'completed' ? 'order.replaced' : 'order.delivered', order)
  return order
}
