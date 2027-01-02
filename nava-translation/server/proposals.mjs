import { parsePair } from '../shared/languages.js'
import { paymentRoute } from '../shared/currency.js'
import { queueNotice } from './mail-queue.mjs'
import { requestedCurrency, customerOrder } from './payments.mjs'
import { currentUser } from './auth.mjs'
import { audit, orderFields, write } from './db.mjs'
import { getSettings } from './admin.mjs'
import {
  field,
  HttpError,
  readJson,
  requireConsent,
  analyzeUpload,
  uploadLimit,
  sendFile,
} from './api.mjs'
import { estimateFor } from '../shared/rates.js'

// Explicit projection for customer reads. Never include a BLOB or staff identity.
const columns = `id,userId,staffOrigin,createdAt,direction,sourceName,targetName,requestType,organization,scope,deadline,timeZone,
 budgetCents,budgetRials,certificate,notes,fileName,words,referencePrice,referenceHours,consentVersion,consentAt,
 status,revision,baseCurrency,paymentCurrency,quoteCents,quoteHours,quoteCertificate,quoteNotes,reviewedAt,acceptedAt,
 (SELECT id FROM orders WHERE proposalId=proposals.id) AS orderId`
const cost = (value) => Number.isInteger(value) && value >= 1 && value <= 100000000
const readOne = (db, id) => db.prepare('SELECT ' + columns + ' FROM proposals WHERE id=?').get(id)

function checkedPair(input, settings, status = 400) {
  try {
    return parsePair(input, settings)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    throw new HttpError(status, error.message)
  }
}

function details(input) {
  if (!['urgent', 'organization', 'other'].includes(input.requestType))
    throw new HttpError(400, 'Choose a request type and language direction.')
  const timeZone = field(input.timeZone, 'a time zone', 90)
  try {
    if (!/^[A-Za-z][A-Za-z0-9_+./-]*$/.test(timeZone)) throw new RangeError()
    new Intl.DateTimeFormat('en', { timeZone })
  } catch {
    throw new HttpError(400, 'Choose a valid time zone.')
  }
  const deadline = field(input.deadline, 'a deadline', 40)
  const timestamp = Date.parse(deadline)
  const latest = new Date()
  latest.setUTCFullYear(latest.getUTCFullYear() + 5)
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString() !== deadline ||
    timestamp <= Date.now() ||
    timestamp > latest.getTime()
  )
    throw new HttpError(400, 'Choose a deadline within the next five years.')
  if (
    input.budgetRials != null &&
    (input.paymentCurrency !== 'IRR' ||
      !Number.isSafeInteger(input.budgetRials) ||
      input.budgetRials < 1)
  )
    throw new HttpError(400, 'Enter a positive budget in whole rials for domestic checkout.')
  if (input.budgetCents != null && (input.paymentCurrency === 'IRR' || !cost(input.budgetCents)))
    throw new HttpError(400, 'Enter a valid proposed budget.')
  if (typeof input.certificate !== 'boolean')
    throw new HttpError(400, 'Select your certificate preference.')
  return [
    input.requestType,
    field(input.organization, 'your organization', 160, false),
    field(input.scope, 'your project scope', 3000),
    deadline,
    timeZone,
    input.budgetCents ?? null,
    input.budgetRials ?? null,
    Number(input.certificate),
    field(input.notes, 'special instructions', 4000, false),
  ]
}

function checkActor(db, req, user, admin = false) {
  const actor = currentUser(db, req)
  if (actor?.id !== user.id || (admin && !actor.admin))
    throw new HttpError(403, 'Permission has changed. Sign in again.')
}

async function create(db, req, res, user) {
  const input = await readJson(req, uploadLimit)
  const current = getSettings(db)
  requireConsent(input, current)
  if (input.baseCurrency !== undefined && input.baseCurrency !== 'EUR')
    throw new HttpError(400, 'New proposals use EUR for base quotes.')
  const paymentCurrency = requestedCurrency(input.paymentCurrency)
  checkedPair(input, current)
  const values = details(input)
  const doc = input.fileName != null || input.base64 != null ? await analyzeUpload(input) : null
  return write(db, () => {
    checkActor(db, req, user)
    const settings = getSettings(db)
    requireConsent(input, settings)
    const pair = checkedPair(input, settings, 409)
    if (!settings.ordersOpen) throw new HttpError(403, 'New orders are paused.')
    if (input.certificate && !settings.certificates.custom)
      throw new HttpError(409, 'Certificate availability has changed. Please review your request.')
    const reference = doc && estimateFor(settings, 'standard', doc.words, pair.direction)
    const now = new Date().toISOString()
    const result = db
      .prepare(
        `INSERT INTO proposals
    (userId,createdAt,direction,sourceName,targetName,requestType,organization,scope,deadline,timeZone,budgetCents,budgetRials,
    certificate,notes,fileName,source,words,referencePrice,referenceHours,consentVersion,consentAt,paymentCurrency,baseCurrency)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'EUR')`,
      )
      .run(
        user.id,
        now,
        pair.direction,
        pair.sourceName,
        pair.targetName,
        ...values,
        doc?.name ?? null,
        doc?.source ?? null,
        doc?.words ?? 0,
        reference?.price ?? null,
        reference?.hours ?? null,
        settings.rulesVersion,
        now,
        paymentCurrency,
      )
    audit(db, user.id, 'Custom proposal received', 'Proposal #' + result.lastInsertRowid)
    res.statusCode = 201
    const proposal = readOne(db, result.lastInsertRowid)
    queueNotice(db, 'proposal.received', proposal)
    return { proposal }
  })
}

function review(db, user, p, input) {
  const quote = input.action === 'quote'
  if (!quote && input.action !== 'decline') throw new HttpError(400, 'Select quote or decline.')
  if (quote) {
    checkedPair(p, getSettings(db), 409)
    if (
      !cost(input.quoteCents) ||
      !Number.isInteger(input.quoteHours) ||
      input.quoteHours < 1 ||
      input.quoteHours > 43800
    )
      throw new HttpError(400, 'Enter a positive price in ' + p.baseCurrency + ' and estimated hours.')
    if (typeof input.quoteCertificate !== 'boolean')
      throw new HttpError(400, 'Specify whether the quote includes a certificate.')
    if (
      input.quoteCertificate &&
      !p.certificate &&
      !p.quoteCertificate &&
      !getSettings(db).certificates.custom
    )
      throw new HttpError(409, 'Certificates are unavailable for new Custom requests.')
  }
  const notes = field(input.quoteNotes, 'quote details', 4000, false)
  db.prepare(
    `UPDATE proposals SET status=?,revision=revision+1,quoteCents=?,quoteHours=?,
    quoteCertificate=?,quoteNotes=?,reviewerId=?,reviewedAt=? WHERE id=?`,
  ).run(
    quote ? 'quoted' : 'declined',
    quote ? input.quoteCents : null,
    quote ? input.quoteHours : null,
    quote ? Number(input.quoteCertificate) : null,
    notes,
    user.id,
    new Date().toISOString(),
    p.id,
  )
  audit(db, user.id, quote ? 'Custom quote sent' : 'Custom request declined', 'Proposal #' + p.id)
  const proposal = readOne(db, p.id)
  queueNotice(
    db,
    !quote ? 'proposal.declined' : p.status === 'quoted' ? 'proposal.revised' : 'proposal.quoted',
    proposal,
  )
  return { proposal }
}

function accept(db, user, p, input) {
  const settings = getSettings(db)
  requireConsent(input, settings)
  if (!settings.ordersOpen) throw new HttpError(403, 'New orders are paused.')
  checkedPair(p, settings, 409)
  if (p.status !== 'quoted') throw new HttpError(409, 'There is no open quote for this proposal.')
  const now = new Date().toISOString()
  // Copy the exact quote the customer saw. The requested budget, requested
  // deadline and any payment or price fields in this POST have no authority.
  const order = db
    .prepare(
      `INSERT INTO orders
    (userId,fileName,source,direction,sourceName,targetName,plan,notes,words,price,consentVersion,consentAt,estimatedHours,certificate,proposalId,paymentCurrency,paymentMethod,baseCurrency)
    SELECT userId,COALESCE(fileName, 'Custom #' || id),source,direction,sourceName,targetName,'custom',?,words,
      quoteCents/100.0,?,?,quoteHours,quoteCertificate,id,paymentCurrency,?,baseCurrency
    FROM proposals WHERE id=? RETURNING ${orderFields}`,
    )
    .get(
      [p.scope, p.notes, p.quoteNotes].filter(Boolean).join('\n\n'),
      settings.rulesVersion,
      now,
      paymentRoute(p.paymentCurrency),
      p.id,
    )
  db.prepare(
    "UPDATE proposals SET source=NULL,status='accepted',revision=revision+1,acceptedAt=? WHERE id=?",
  ).run(now, p.id)
  audit(db, user.id, 'Quote accepted', 'Proposal #' + p.id + ' → Order #' + order.id)
  queueNotice(db, 'proposal.accepted', { ...p, revision: p.revision + 1 })
  queueNotice(db, 'order.received', order)
  return { order: customerOrder(order) }
}

export async function proposalApi(db, req, res, path, user, admin = false) {
  if (!user || (admin && !user.admin)) throw new HttpError(403, 'Permission denied.')
  const base = admin ? '/api/admin/proposals' : '/api/proposals'
  if (path === base) {
    if (req.method === 'GET') {
      const query =
        'SELECT ' + columns + ' FROM proposals ' + (admin ? '' : 'WHERE userId=? ') + 'ORDER BY id DESC'
      return { proposals: db.prepare(query).all(...(admin ? [] : [user.id])) }
    }
    if (req.method === 'POST' && !admin) return create(db, req, res, user)
  }
  const match = path.slice(base.length).match(/^\/([1-9]\d*)(?:\/(file|accept))?$/)
  if (!match) throw new HttpError(404, 'Request not found.')
  const [, id, action] = match
  if (req.method === 'GET' && action === 'file') {
    const row = db
      .prepare(
        `SELECT p.fileName AS name,COALESCE(p.source,o.source) AS bytes
      FROM proposals p LEFT JOIN orders o ON o.proposalId=p.id
      WHERE p.id=? AND p.fileName IS NOT NULL AND o.purgedAt IS NULL AND (p.userId=? OR ?=1)`,
      )
      .get(id, user.id, Number(admin))
    if (admin && row?.bytes) audit(db, user.id, 'Proposal file downloaded', 'Proposal #' + id)
    return sendFile(res, row)
  }
  if (!(
    (admin && !action && req.method === 'PATCH') ||
    (!admin && action === 'accept' && req.method === 'POST')
  ))
    throw new HttpError(404, 'Request not found.')
  const input = await readJson(req)
  return write(db, () => {
    checkActor(db, req, user, admin)
    const p = readOne(db, id)
    if (!p || (!admin && p.userId !== user.id)) throw new HttpError(404, 'Proposal not found.')
    if (p.revision !== input.revision || !['pending', 'quoted'].includes(p.status))
      throw new HttpError(409, 'This proposal has changed. Refresh and review it again.')
    if (
      (input.baseCurrency !== undefined && input.baseCurrency !== p.baseCurrency) ||
      (input.paymentCurrency !== undefined && input.paymentCurrency !== p.paymentCurrency)
    )
      throw new HttpError(409, 'Review the current quote and payment currencies.')
    return admin ? review(db, user, p, input) : accept(db, user, p, input)
  })
}
