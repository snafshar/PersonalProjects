import { siteCodes } from '../shared/locale.js'
import { createHmac, randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { pipeline } from 'node:stream/promises'
import { authenticate, currentUser, register } from './auth.mjs'
import { parsePair } from '../shared/languages.js'
import { parseMinor } from '../shared/currency.js'
import { requestedCurrency } from './payments.mjs'
import { audit, write, siteSettings } from './db.mjs'
import { HttpError, field, readJson } from './http.mjs'
import { queueNotice } from './mail-queue.mjs'
import { validMailbox } from './smtp.mjs'
import { makeBackup } from './data-backup.mjs'

// Preserve each table's original fields, indexes and constraints. A deleted
// record ID must never resolve to a future account, mail reminder or ticket.
export function setupData(db) {
  for (const name of ['users', 'tickets', 'messages', 'mailQueue', 'inquiries']) {
    const table = db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name=?").get(name)
    if (!table || /AUTOINCREMENT/i.test(table.sql)) continue
    if (db.prepare('PRAGMA foreign_keys').get().foreign_keys)
      throw Error('Run setupData inside the foreign key migration.')
    const related = db
      .prepare(
        "SELECT sql FROM sqlite_schema WHERE tbl_name=? AND type IN ('trigger','index') AND sql IS NOT NULL",
      )
      .all(name)
    const create = table.sql
      .replace(/^CREATE TABLE [^(]+/i, 'CREATE TABLE data_next ')
      .replace(/\bid\s+INTEGER\s+PRIMARY KEY\b/i, 'id INTEGER PRIMARY KEY AUTOINCREMENT')
    if (!/AUTOINCREMENT/i.test(create)) throw Error('Unexpected table schema for ' + name)
    db.exec(create)
    db.exec(
      `INSERT INTO data_next SELECT * FROM ${name}; DROP TABLE ${name}; ALTER TABLE data_next RENAME TO ${name}`,
    )
    for (const { sql } of related) db.exec(sql)
  }
}

// Only these columns leave the service in record views and exports. The table
// and column names in every statement are constants, never client-supplied SQL.
const tables = new Map(
  Object.entries({
    users:
      'id,name,email,phone,admin,suspended,COALESCE(preferredLocale, mailLanguage) AS mailLanguage,emailAlerts,consentVersion,consentAt',
    orders: `id,userId,fileName,direction,sourceName,targetName,plan,status,createdAt,words,price,baseCurrency,pricingSnapshot,estimatedHours,notes,
   paymentCurrency,priorPaymentCurrency,paymentMinor,paymentMethod,paymentRate,paymentStatus,paymentReference,paidAt,refundedAt,
   refundReference,paymentReportedAt,paymentNote,proposalId,consentAt,consentVersion,certificate,certificateId,
   certificateAt,hasSource,deliveryName,acceptedAt,pausedAt,purgedAt,revision`,
    proposals: `id,userId,staffOrigin,requestType,status,createdAt,organization,scope,direction,sourceName,targetName,
   deadline,timeZone,budgetCents,budgetRials,baseCurrency,paymentCurrency,priorPaymentCurrency,certificate,notes,fileName,words,referencePrice,referenceHours,
   consentVersion,consentAt,quoteCents,quoteHours,quoteCertificate,quoteNotes,reviewerId,reviewedAt,acceptedAt,revision`,
    tickets:
      'id,userId,subject,status,orderId,priority,category,COALESCE(interfaceLocale,language) AS language,createdAt,updatedAt,revision,customerUnread,adminUnread',
    messages: 'id,ticketId,role,body,createdAt',
    inquiries: 'id,subject,status,email,name,message,createdAt',
    blogPosts: 'id,slug,publishedAt,updatedAt,editedAt,revision,draft,live',
    sessions: "rowid AS id,userId,datetime(expiresAt/1000,'unixepoch') AS expiresUtc",
    paymentEvents:
      'id,orderId,kind,actorId,createdAt,currency,amountMinor,rate,method,amountCents,baseCurrency',
    paymentLinks: 'rowid AS id,orderId',
    priceOffers: `id,orderId,createdAt,baseCents,cents,(SELECT baseCurrency FROM orders WHERE orders.id=priceOffers.orderId) AS baseCurrency,
      hours,reason,status,answeredAt,consentVersion`,
    ticketRequests: 'rowid AS id,ticketId,actorId',
    mailQueue:
      'id,kind,status,recipient,recipientId,role,ref,revision,language,certificate,createdAt,sentAt,attempts,error',
    mailSettings: 'id,enabled,categories,revision',
    settings: 'id,data',
    rulesHistory: 'version AS id,createdAt,rulesEn,rulesFa',
    audit: 'id,action,target,actorId,createdAt',
  }),
)
const pageSize = 20
const secret = randomBytes(32)
const missing = () => {
  throw new HttpError(404, 'Record not found.')
}
const conflict = (message) => {
  throw new HttpError(409, message)
}
const bad = (message) => {
  throw new HttpError(400, message)
}
const now = () => new Date().toISOString()

function descriptor(name) {
  const columns = tables.get(name)
  if (!columns) missing()
  return { name, select: 'SELECT ' + columns + ' FROM ' + name }
}
function selectRows(db, table, query) {
  const columns = db
    .prepare(table.select + ' LIMIT 0')
    .columns()
    .map((column) => column.name)
  const search = field(query, 'search text', 120, false)
  const where = search
    ? ' WHERE ' +
      columns.map((key) => 'instr(lower(CAST("' + key + '" AS TEXT)),lower(?1))>0').join(' OR ')
    : ''
  const args = search ? [{ '?1': search }] : []
  return { columns, sql: 'SELECT * FROM (' + table.select + ')' + where, args }
}
function version(db, table, row) {
  const mac = createHmac('sha256', secret).update(table.name + '|' + JSON.stringify(row))
  // SQLite may reuse a revoked session rowid within the same display second.
  // Bind the action to the original session without disclosing its identifier.
  if (table.name === 'sessions') {
    const session = db.prepare('SELECT tokenHash FROM sessions WHERE rowid=?').get(row.id)
    if (session) mac.update(session.tokenHash)
  }
  return mac.digest('hex')
}
function browse(db, table, input) {
  const { sql, args, columns } = selectRows(db, table, input.q)
  const total = db.prepare('SELECT count(*) n FROM (' + sql + ')').get(...args).n
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(pages, Math.max(1, Number.isSafeInteger(input.page) ? input.page : 1))
  const rows = db
    .prepare(sql + ' ORDER BY id DESC LIMIT ' + pageSize + ' OFFSET ' + (page - 1) * pageSize)
    .all(...args)
    .map((row) => ({ row, version: version(db, table, row) }))
  return { rows, columns, total, pages, page }
}

function actor(db, req, user) {
  const active = currentUser(db, req)
  if (!active?.admin || active.id !== user.id || active.email !== user.email)
    throw new HttpError(403, 'Administrator access required.')
  return active
}
const pending = new WeakSet()
const failures = new WeakMap()
async function reauthenticate(db, req, user, password) {
  const failed = failures.get(db) ?? new Map()
  failures.set(db, failed)
  const recent = (failed.get(user.id) || []).filter((ts) => ts > Date.now() - 60000)
  if (recent.length >= 5) throw new HttpError(429, 'Please wait a minute before trying again.')
  if (typeof password !== 'string' || !password || password.length > 128)
    bad('Enter your administrator password.')
  const checked = await authenticate(db, user.email, password)
  if (checked?.id !== user.id || !checked.admin) {
    failed.set(user.id, [...recent, Date.now()])
    throw new HttpError(403, 'Re-enter your administrator password.')
  }
  actor(db, req, user)
  failed.delete(user.id)
}

function file(res, name, type) {
  res.setHeader('Content-Type', type)
  res.setHeader('Content-Disposition', 'attachment; filename="' + name + '"')
  res.setHeader('Cache-Control', 'private, no-store')
}
function csv(value) {
  const text = String(value ?? '')
  // Prevent spreadsheet formula evaluation, including after whitespace.
  return (
    '"' + (/^[\s\u0000-\u001f\ufeff]*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
  )
}
async function exportRows(db, req, res, user, table, input) {
  const { columns, sql, args } = selectRows(db, table, input.q)
  audit(db, user.id, 'Data export requested', table.name)
  // Hold a stable snapshot on an independent read connection. A slow client
  // must not stall normal reads/writes or require the full table in memory.
  const dbFile = db.prepare('PRAGMA database_list').get().file
  const snapshot = new DatabaseSync(dbFile, { readOnly: true })
  try {
    const rows = snapshot.prepare(sql + ' ORDER BY id').iterate(...args)
    async function* bytes() {
      let buffer = '\ufeff' + columns.join(',') + '\r\n'
      for (const row of rows) {
        buffer += columns.map((name) => csv(row[name])).join(',') + '\r\n'
        if (buffer.length >= 64 * 1024) {
          actor(db, req, user)
          yield buffer
          buffer = ''
        }
      }
      actor(db, req, user)
      yield buffer
    }
    file(res, 'nava-' + table.name + '.csv', 'text/csv; charset=utf-8')
    await pipeline(bytes(), res)
  } finally {
    snapshot.close()
  }
}

async function newCustomer(db, req, user, input) {
  const name = field(input.name, 'name', 100)
  const email = field(input.email, 'email address', 254).toLowerCase()
  if (!validMailbox(email)) bad('Enter a single valid customer email address.')
  const password = input.newPassword
  if (
    typeof password !== 'string' ||
    !password.isWellFormed() ||
    password.trim().length < 12 ||
    password.length > 128 ||
    password === input.password
  )
    bad('Use a distinct customer password of 12 to 128 characters.')
  const language = input.language ?? 'en'
  if (!siteCodes.includes(language)) bad('Choose a language.')
  // register calls its validator under BEGIN IMMEDIATE after password hashing.
  // No user consent or administrative privileges are invented for a staff entry.
  const created = await register(
    db,
    name,
    email,
    password,
    null,
    () => {
      actor(db, req, user)
      if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) conflict('Email already in use.')
      audit(db, user.id, 'Customer account created', 'Users')
    },
    language,
  )
  if (!created) conflict('Email already in use.')
  return { id: created.id }
}

function offer(db, actorId, input) {
  const config = siteSettings(db)
  if (!config.ordersOpen) conflict('New orders are paused.')
  const { userId, quoteHours, quoteCertificate } = input
  const paymentCurrency = requestedCurrency(input.paymentCurrency)
  if (
    !Number.isSafeInteger(userId) ||
    !db.prepare('SELECT 1 FROM users WHERE id=? AND suspended=0').get(userId)
  )
    bad('Choose an active customer.')
  const scope = field(input.scope, 'scope and instructions', 3000)
  const timeZone = field(input.timeZone, 'the time zone', 90)
  const deadline = field(input.deadline, 'a target date', 40)
  const date = Date.parse(deadline)
  if (
    !Number.isFinite(date) ||
    date <= Date.now() ||
    new Date(date).toISOString() !== deadline ||
    date > Date.now() + 5 * 366 * 86400000
  )
    bad('Choose a future target date within five years.')
  if (
    !Number.isInteger(quoteHours) ||
    quoteHours < 1 ||
    quoteHours > 43800 ||
    typeof quoteCertificate !== 'boolean' ||
    (input.baseCurrency !== undefined && input.baseCurrency !== 'EUR')
  )
    bad('Check the quote details.')
  if (quoteCertificate && !config.certificates.custom)
    conflict('Certificates are unavailable for this plan.')
  let pair, quoteCents
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    quoteCents = parseMinor(input.quotePrice, 'EUR')
    if (quoteCents > 100000000) throw new RangeError()
  } catch {
    bad('Check the time zone and price. Use EUR 0.01 to 1,000,000.')
  }
  try {
    pair = parsePair(input, config)
  } catch (error) {
    bad(error.message)
  }
  // The customer did not initiate this request. A fresh consent check and
  // customer-owned order creation are exclusively handled by proposalApi.
  const sent = now()
  const row = db
    .prepare(
      `INSERT INTO proposals(userId,staffOrigin,createdAt,direction,sourceName,targetName,requestType,
  organization,scope,deadline,timeZone,certificate,notes,words,status,quoteCents,quoteHours,quoteCertificate,
  quoteNotes,reviewedAt,reviewerId,paymentCurrency,baseCurrency)
 VALUES(?,1,?,?,?,?,'other','',?,?,?,?,'',0,'quoted',?,?,?,'',?,?,?,'EUR')
 RETURNING id,userId,revision`,
    )
    .get(
      userId,
      sent,
      pair.direction,
      pair.sourceName,
      pair.targetName,
      scope,
      deadline,
      timeZone,
      Number(quoteCertificate),
      quoteCents,
      quoteHours,
      Number(quoteCertificate),
      sent,
      actorId,
      paymentCurrency,
    )
  queueNotice(db, 'proposal.quoted', row)
  return row.id
}

function add(db, table, input, user) {
  if (table.name === 'proposals') return offer(db, user.id, input)
  const subject = field(input.subject, 'a subject', 160)
  const message = field(input.message, 'a message', 4000)
  if (table.name === 'inquiries') {
    const name = field(input.name, 'name', 100),
      email = field(input.email, 'email address', 254)
    if (!validMailbox(email) || /[\r\n\u2028\u2029]/.test(name + subject))
      bad('Check the name, address and subject.')
    return db
      .prepare('INSERT INTO inquiries(name,email,subject,message) VALUES (?,?,?,?)')
      .run(name, email, subject, message).lastInsertRowid
  }
  if (table.name !== 'tickets') missing()
  const { userId, orderId = null } = input
  if (!Number.isSafeInteger(userId)) bad('Select an account.')
  const account = db
    .prepare('SELECT mailLanguage,preferredLocale FROM users WHERE id=? AND suspended=0')
    .get(userId)
  if (!account) bad('Select an active account.')
  if (
    orderId != null &&
    (!Number.isSafeInteger(orderId) ||
      !db.prepare('SELECT 1 FROM orders WHERE id=? AND userId=?').get(orderId, userId))
  )
    bad('Choose an order belonging to this customer.')
  const row = db
    .prepare(
      `INSERT INTO tickets(userId,subject,orderId,category,status,updatedAt,language,interfaceLocale,customerUnread,adminUnread)
    VALUES(?,?,?,?,'answered',?,?,?,1,0) RETURNING id,userId,revision`,
    )
    .get(
      userId,
      subject,
      orderId,
      orderId ? 'order' : 'general',
      now(),
      account.mailLanguage,
      account.preferredLocale,
    )
  db.prepare("INSERT INTO messages(ticketId,role,body) VALUES(?,'support',?)").run(row.id, message)
  queueNotice(db, 'ticket.support_reply', row)
  return row.id
}

function stopMail(db, group, id) {
  db.prepare(
    "UPDATE mailQueue SET status='skipped' WHERE status='queued' AND ref=? AND kind LIKE ?",
  ).run(id, group + '.%')
}
function purgeFiles(db, row) {
  if (
    !['cancelled', 'completed'].includes(row.status) ||
    row.purgedAt ||
    row.paymentReportedAt ||
    row.paymentUrl
  )
    conflict('Only closed orders without a payment in review can be cleared.')
  const timestamp = now()
  db.prepare(
    `UPDATE orders SET source=NULL,fileName='[removed]',delivery=NULL,deliveryName=NULL,
   certificatePdf=NULL,notes='',purgedAt=?,revision=revision+1 WHERE id=?`,
  ).run(timestamp, row.id)
  db.prepare("UPDATE priceOffers SET reason='[removed]' WHERE orderId=?").run(row.id)
  if (row.proposalId)
    db.prepare(`UPDATE proposals SET fileName=NULL,source=NULL,revision=revision+1 WHERE id=?`).run(
      row.proposalId,
    )
  db.prepare(
    "UPDATE mailQueue SET status='skipped' WHERE status='queued' AND ref=? AND kind IN ('order.delivered','order.replaced')",
  ).run(row.id)
}
function erase(db, name, row, user) {
  const { id } = row
  switch (name) {
    case 'users':
      if (row.admin || user.id === id) conflict('Administrators cannot be deleted here.')
      if (!row.suspended) conflict('Suspend this customer before deletion.')
      break
    case 'orders':
      if (
        row.status !== 'cancelled' ||
        row.paymentStatus !== 'unpaid' ||
        row.paymentReportedAt ||
        row.proposalId
      )
        conflict('Only cancelled, unpaid standalone orders can be deleted.')
      if (db.prepare('SELECT 1 FROM priceOffers WHERE orderId=?').get(id))
        conflict('Preserve the quote history. Use file removal instead.')
      // A cancellation itself creates an event. Allow deletion when the only
      // markers were administrative and no link or payment ever existed.
      db.prepare(
        "DELETE FROM paymentEvents WHERE orderId=? AND kind IN ('requested','reopened','cancelled')",
      ).run(id)
      stopMail(db, 'order', id)
      stopMail(db, 'payment', id)
      break
    case 'proposals':
      if (row.status !== 'declined') conflict('Decline this proposal before deletion.')
      stopMail(db, 'proposal', id)
      break
    case 'tickets':
      if (row.status !== 'closed') conflict('Close this ticket before deletion.')
      stopMail(db, 'ticket', id)
      break
    case 'messages': {
      const ticket = db.prepare('SELECT status FROM tickets WHERE id=?').get(row.ticketId)
      if (ticket?.status !== 'closed') conflict('Close the ticket before deleting a message.')
      if (db.prepare('SELECT count(*) n FROM messages WHERE ticketId=?').get(row.ticketId).n < 2)
        conflict('Delete the closed ticket to remove its last message.')
      db.prepare('UPDATE tickets SET revision=revision+1,updatedAt=? WHERE id=?').run(
        now(),
        row.ticketId,
      )
      break
    }
    case 'inquiries':
      if (row.status !== 'resolved') conflict('Resolve this inquiry before deletion.')
      break
    case 'blogPosts':
      if (row.live != null) conflict('Unpublish this article before deletion.')
      break
    case 'mailQueue':
      if (!['failed', 'skipped', 'sent'].includes(row.status)) conflict('Cancel a pending email first.')
      break
    default:
      missing()
  }
  // Retain evidence of the original acceptance even if an otherwise eligible
  // account, standalone order or declined proposal is permanently removed.
  if (row.consentVersion != null && row.consentAt)
    audit(
      db,
      user.id,
      'Rules acceptance retained',
      name + ' #' + id + ' · v' + row.consentVersion + ' · ' + row.consentAt,
    )
  // Never cascade from customers into their order, consent or billing records.
  // SQLite enforces the linking constraints inside this transaction.
  db.prepare('DELETE FROM ' + name + ' WHERE id=?').run(id)
}

function change(db, user, table, operation, input) {
  const name = table.name
  if (operation === 'add') {
    const id = add(db, table, input, user)
    audit(db, user.id, 'Staff record added', name + ' #' + id)
    return { id }
  }
  const id = input.id
  if (!Number.isSafeInteger(id) || id < 1) bad('Enter a record ID.')
  const row = db.prepare('SELECT * FROM (' + table.select + ') WHERE id=?').get(id)
  if (!row) missing()
  if (input.version !== version(db, table, row))
    conflict('This record changed. Refresh and review it again.')
  if (input.confirm !== operation + ' ' + id) bad('Confirm the action and record number.')
  if (operation === 'delete') erase(db, name, row, user)
  else if (operation === 'purge' && name === 'orders') purgeFiles(db, row)
  else if (operation === 'revoke' && name === 'sessions') {
    if (row.userId === user.id) conflict('Use Sign out to end your own session.')
    db.prepare('DELETE FROM sessions WHERE rowid=?').run(id)
  } else if (operation === 'cancel' && name === 'mailQueue') {
    if (row.status !== 'queued') conflict('Only queued messages can be cancelled.')
    db.prepare("UPDATE mailQueue SET status='skipped' WHERE id=?").run(id)
  } else if (operation === 'edit' && name === 'inquiries') {
    const subject = field(input.subject, 'a subject', 160)
    const status = input.status
    if (!['new', 'read', 'resolved'].includes(status) || /[\r\n\u2028\u2029]/.test(subject))
      bad('Check subject and status.')
    db.prepare('UPDATE inquiries SET status=?,subject=? WHERE id=?').run(status, subject, id)
  } else missing()
  audit(db, user.id, 'Data ' + operation, name + ' #' + id)
  return { id }
}

export async function dataApi(db, req, res, path, user) {
  actor(db, req, user)
  const base = '/api/admin/data'
  if (path === base && req.method === 'GET') {
    const available = new Set(
      db
        .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
        .all()
        .map((row) => row.name),
    )
    const counts = {}
    for (const name of tables.keys())
      if (available.has(name)) counts[name] = db.prepare('SELECT count(*) n FROM ' + name).get().n
    return { counts }
  }
  if (req.method !== 'POST') missing()
  const parts = path
    .slice(base.length)
    .match(/^\/([a-zA-Z]+)\/(list|export|add|delete|purge|edit|cancel|revoke)$/)
  const backup = path === base + '/backup'
  if (!parts && !backup) missing()
  const table = parts && descriptor(parts[1])
  const operation = parts?.[2]
  const input = await readJson(req)
  actor(db, req, user)
  if (operation === 'list') return browse(db, table, input)
  // Serialize expensive password checks and full snapshots per app instance.
  if (pending.has(db)) throw new HttpError(429, 'Another protected operation is in progress.')
  pending.add(db)
  try {
    await reauthenticate(db, req, user, input.password)
    if (backup) {
      if (
        input.confirm !== 'BACKUP' ||
        typeof input.passphrase !== 'string' ||
        input.passphrase === input.password ||
        input.passphrase.trim().length < 20 ||
        input.passphrase.length > 512 ||
        !input.passphrase.isWellFormed() ||
        /[\r\n]/.test(input.passphrase)
      )
        bad('Confirm BACKUP and use a separate passphrase of at least 20 characters.')
      await makeBackup(db, input.passphrase, async (target) => {
        actor(db, req, user)
        audit(db, user.id, 'Encrypted backup requested', 'Database')
        file(res, 'nava-' + now().slice(0, 10) + '.nava', 'application/octet-stream')
        await pipeline(createReadStream(target), res)
      })
      return
    }
    if (operation === 'export') return await exportRows(db, req, res, user, table, input)
    if (operation === 'add' && table.name === 'users') return await newCustomer(db, req, user, input)
    return write(db, () => {
      actor(db, req, user)
      return change(db, user, table, operation, input)
    })
  } catch (error) {
    if (error.errcode === 787 || error.errcode === 1811)
      conflict('Linked records must be retained. Use suspension or remove eligible files instead.')
    throw error
  } finally {
    pending.delete(db)
  }
}
