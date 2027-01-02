import { siteCodes } from '../shared/locale.js'
import { paymentCopy } from './payment-copy.mjs'
import { createHash } from 'node:crypto'
import { currentUser } from './auth.mjs'
import { audit, write } from './db.mjs'
import { field, HttpError, readJson } from './http.mjs'
import { queueNotice } from './mail-queue.mjs'

// Called inside the database upgrade transaction, after setting up orders.
export function setupTickets(db) {
  const columns = new Set(
    db
      .prepare('PRAGMA table_info(tickets)')
      .all()
      .map((row) => row.name),
  )
  const additions = {
    orderId: 'INTEGER REFERENCES orders(id)',
    category:
      "TEXT NOT NULL DEFAULT 'general' CHECK(category IN ('general','order','payment','payment_link'))",
    priority: "TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','urgent'))",
    interfaceLocale: 'TEXT',
    language: "TEXT NOT NULL DEFAULT 'en' CHECK(language IN ('en','fa'))",
    revision: 'INTEGER NOT NULL DEFAULT 1',
    updatedAt: 'TEXT',
    customerUnread: 'INTEGER NOT NULL DEFAULT 0',
    adminUnread: 'INTEGER NOT NULL DEFAULT 1',
  }
  for (const [name, type] of Object.entries(additions)) {
    if (!columns.has(name)) db.exec(`ALTER TABLE tickets ADD COLUMN ${name} ${type}`)
  }
  if (!columns.has('updatedAt')) {
    db.exec(`UPDATE tickets SET updatedAt=COALESCE(
      (SELECT createdAt FROM messages WHERE ticketId=tickets.id ORDER BY id DESC LIMIT 1),createdAt),
      customerUnread=(status='answered'),adminUnread=(status='open')`)
    // Match only the old built-in templates, never a free-form ticket
    // mentioning another customer’s order. Preserve every message and status.
    const candidates = db
      .prepare(
        `SELECT t.id,t.userId,t.subject,m.body
        FROM tickets t JOIN messages m ON m.ticketId=t.id
        WHERE t.status='open' AND m.role='customer'
         AND (t.subject LIKE 'Payment link for order #%' OR t.subject LIKE 'لینک پرداخت سفارش %')
         AND (SELECT count(*) FROM messages WHERE ticketId=t.id)=1 ORDER BY t.id DESC`,
      )
      .all()
    const seen = new Set()
    for (const row of candidates) {
      const id = row.subject.match(/([1-9]\d*)$/)?.[1]
      if (!id || seen.has(id)) continue
      const en =
        row.subject === 'Payment link for order #' + id &&
        row.body === 'Please send the payment link for order #' + id
      const fa =
        row.subject === 'لینک پرداخت سفارش ' + id &&
        row.body === 'لطفاً لینک پرداخت سفارش زیر را ارسال کنید. شماره سفارش ' + id
      if (!(en || fa)) continue
      const result = db
        .prepare(
          `UPDATE tickets SET orderId=?,category='payment_link',language=?
        WHERE id=? AND EXISTS (SELECT 1 FROM orders WHERE id=? AND userId=?
          AND status!='cancelled' AND paymentStatus='unpaid' AND paymentUrl IS NULL)`,
        )
        .run(id, en ? 'en' : 'fa', row.id, id, row.userId)
      if (result.changes) seen.add(id)
    }
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS active_payment_request ON tickets(orderId)
      WHERE category='payment_link' AND status!='closed';
    CREATE INDEX IF NOT EXISTS customer_unread ON tickets(userId,customerUnread);
    CREATE INDEX IF NOT EXISTS staff_unread ON tickets(adminUnread);
    CREATE TABLE IF NOT EXISTS ticketRequests (
      actorId INTEGER NOT NULL REFERENCES users(id),
      requestId TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      ticketId INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      PRIMARY KEY(actorId,requestId)
    ) STRICT;
  `)
}

// Use one snapshot for the messages and revision, even while the operator
// console is writing to the same database. Staff share one inbox.
export function listTickets(db, userId, ticketId) {
  const staff = userId === undefined
  const filter = []
  const values = []
  if (!staff) {
    filter.push('t.userId=?')
    values.push(userId)
  }
  if (ticketId !== undefined) {
    filter.push('t.id=?')
    values.push(ticketId)
  }
  const rows = db
    .prepare(
      `SELECT t.id,t.userId,t.orderId,t.category,t.priority,t.subject,
    t.status,t.createdAt,COALESCE(t.updatedAt,t.createdAt) AS updatedAt,t.revision,
    t.${staff ? 'adminUnread' : 'customerUnread'} AS unread,
    m.id AS messageId,m.createdAt AS sentAt,m.role,m.body
    FROM tickets t LEFT JOIN messages m ON m.ticketId=t.id
    ${filter.length ? 'WHERE ' + filter.join(' AND ') : ''}
    ORDER BY updatedAt DESC,t.id DESC,m.id`,
    )
    .iterate(...values)
  const tickets = []
  for (const { messageId, sentAt, role, body, ...row } of rows) {
    if (tickets.at(-1)?.id !== row.id)
      tickets.push({ ...row, unread: Boolean(row.unread), messages: [] })
    if (messageId != null) tickets.at(-1).messages.push({ id: messageId, createdAt: sentAt, role, body })
  }
  return tickets
}

export function ticketThread(db, id, userId) {
  return listTickets(db, userId, id)[0]
}

function find(db, id, userId) {
  const row = db.prepare('SELECT * FROM tickets WHERE id=?').get(id)
  if (!row || (userId !== undefined && row.userId !== userId))
    throw new HttpError(404, 'Ticket not found.')
  return row
}

function create(db, actor, input) {
  const { category = 'general', priority = 'normal', orderId = null, language = 'en' } = input
  if (
    !['general', 'order', 'payment', 'payment_link'].includes(category) ||
    !['normal', 'urgent'].includes(priority) ||
    !siteCodes.includes(language)
  )
    throw new HttpError(400, 'Check the topic, priority and language.')
  if (orderId == null && ['order', 'payment_link'].includes(category))
    throw new HttpError(400, 'Choose an order.')
  let order
  if (orderId != null) {
    if (!Number.isSafeInteger(orderId) || orderId < 1) throw new HttpError(400, 'Choose a valid order.')
    order = db
      .prepare(
        'SELECT status,paymentStatus,paymentUrl,paymentReportedAt,paymentCurrency FROM orders WHERE id=? AND userId=?',
      )
      .get(orderId, actor)
    if (!order) throw new HttpError(404, 'Order not found.')
  }

  let { subject, body } = input
  if (category === 'payment_link') {
    if (
      order.status === 'cancelled' ||
      order.paymentStatus !== 'unpaid' ||
      order.paymentUrl ||
      order.paymentReportedAt
    )
      throw new HttpError(409, 'This order no longer needs a payment link. Refresh payment details.')
    const prior = db
      .prepare(
        "SELECT id FROM tickets WHERE orderId=? AND userId=? AND category='payment_link' AND status!='closed'",
      )
      .get(orderId, actor)
    if (prior) return { id: prior.id, created: false }
    const copy = paymentCopy(language)
    if (copy) {
      subject = copy.subject + ' ' + orderId
      body =
        copy.request + (order.paymentCurrency ? ' ' + copy.currency + ' · ' + order.paymentCurrency : '')
    } else {
      subject = (language === 'fa' ? 'لینک پرداخت سفارش شماره ' : 'Payment link for order #') + orderId
      body =
        language === 'fa'
          ? `لطفاً لینک پرداخت سفارش شماره ${orderId} را در حساب من قرار دهید.`
          : `Please add the payment link for order #${orderId} to my account.`
      if (order.paymentCurrency)
        body +=
          ' ' +
          (language === 'fa' ? 'ارز درخواستی' : 'Requested currency') +
          ' · ' +
          order.paymentCurrency
    }
  }
  subject = field(subject, 'a subject', 160)
  body = field(body, 'a message', 4000)
  const now = new Date().toISOString()
  const id = db
    .prepare(
      `INSERT INTO tickets (userId,subject,orderId,category,priority,language,interfaceLocale,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      actor,
      subject,
      orderId,
      category,
      priority,
      language === 'fa' ? 'fa' : 'en',
      paymentCopy(language) ? language : null,
      now,
      now,
    ).lastInsertRowid
  db.prepare("INSERT INTO messages (ticketId,role,body,createdAt) VALUES (?,'customer',?,?)").run(
    id,
    body,
    now,
  )
  audit(db, actor, 'Ticket created', 'Ticket #' + id)
  queueNotice(db, category === 'payment_link' ? 'ticket.link_request' : 'ticket.opened', find(db, id))
  return { id, created: true }
}

// The currency preference and its support request change atomically.
export function requestLink(db, order, language, changed) {
  const result = create(db, order.userId, { orderId: order.id, category: 'payment_link', language })
  if (!result.created && changed) {
    change(db, find(db, result.id, order.userId), order.userId, 'customer', {
      status: 'open',
      body:
        (language === 'fa' ? 'تغییر ارز درخواستی به' : 'Please change my payment currency to') +
        ' ' +
        order.paymentCurrency,
    })
  }
  return result
}

// Internal writes share the revision and unread rules with replies over HTTP.
function change(
  db,
  ticket,
  actor,
  role,
  { body = '', status, priority = ticket.priority, notify = true },
) {
  if (!['normal', 'urgent'].includes(priority) || !['open', 'answered', 'closed'].includes(status))
    throw new HttpError(400, 'Check the ticket status and priority.')
  if (!body && status === ticket.status && priority === ticket.priority) return
  if (
    status === 'answered' &&
    !body &&
    db.prepare('SELECT role FROM messages WHERE ticketId=? ORDER BY id DESC LIMIT 1').get(ticket.id)
      ?.role !== 'support'
  )
    throw new HttpError(409, 'Send a reply before marking this ticket answered.')
  const now = new Date().toISOString()
  if (body)
    db.prepare('INSERT INTO messages (ticketId,role,body,createdAt) VALUES (?,?,?,?)').run(
      ticket.id,
      role,
      body,
      now,
    )
  // Follow-ups after a link request is closed are ordinary payment questions.
  // Never resolve those messages when the link is assigned or replaced.
  const category =
    ticket.category === 'payment_link' && ticket.status === 'closed' && status !== 'closed'
      ? 'payment'
      : ticket.category
  db.prepare(
    `UPDATE tickets SET status=?,priority=?,category=?,updatedAt=?,revision=revision+1,customerUnread=?,adminUnread=? WHERE id=?`,
  ).run(
    status,
    priority,
    category,
    now,
    Number(role === 'support'),
    Number(role === 'customer'),
    ticket.id,
  )
  if (notify) {
    const kind =
      status === 'closed'
        ? 'closed'
        : ticket.status === 'closed'
          ? 'reopened'
          : body
            ? role + '_reply'
            : 'updated'
    queueNotice(db, 'ticket.' + kind, { ...ticket, revision: ticket.revision + 1 })
  }
  audit(
    db,
    actor,
    (body ? 'Ticket reply' : 'Ticket update') + ' (' + status + ', ' + priority + ')',
    'Ticket #' + ticket.id,
  )
}

export function postMessage(db, { ticketId, userId, subject, role, body }) {
  return write(db, () => {
    if (subject) ticketId = create(db, userId, { subject, body }).id
    else {
      const row = find(db, ticketId, role === 'customer' ? userId : undefined)
      change(db, row, userId ?? null, role, {
        body: field(body, 'a message', 4000),
        status: role === 'customer' ? 'open' : 'answered',
      })
    }
    return ticketThread(db, ticketId, userId)
  })
}

export function closeTicket(db, id) {
  return write(db, () => {
    change(db, find(db, id), null, 'support', { status: 'closed' })
    return ticketThread(db, id)
  })
}

// Called in the same transaction as the payment change. Never copy a provider
// URL into a ticket, since a saved link can expire or be replaced later.
export function resolveLinkRequests(db, orderId, actor, reason) {
  const row = db
    .prepare("SELECT * FROM tickets WHERE orderId=? AND category='payment_link' AND status!='closed'")
    .get(orderId)
  if (!row) return
  const replies = {
    assigned: [
      'Your payment link is ready. Open Payment details for this order to review the amount and pay.',
      'لینک پرداخت آماده است. برای بررسی مبلغ و پرداخت، جزئیات پرداخت این سفارش را باز کنید.',
    ],
    cancelled: [
      'This order was cancelled. No payment is due. If you have already paid, reply here for help.',
      'این سفارش لغو شد و نیازی به پرداخت نیست. اگر پرداخت کرده‌اید، در همین تیکت پاسخ دهید.',
    ],
    paid: [
      'Payment has been confirmed for this order. No further payment is needed.',
      'پرداخت این سفارش تأیید شد. نیازی به پرداخت مجدد نیست.',
    ],
  }
  change(db, row, actor, 'support', {
    notify: false,
    body: paymentCopy(row.interfaceLocale)?.[reason] || replies[reason][row.language === 'fa' ? 1 : 0],
    status: 'closed',
  })
}

function apply(db, res, userId, admin, id, action, input) {
  if (!id) {
    const result = create(db, userId, input)
    if (result.created) res.statusCode = 201
    return result.id
  }
  const ticket = find(db, id, admin ? undefined : userId)
  const body = admin
    ? field(input.body, 'a reply', 4000, false)
    : action === 'messages'
      ? field(input.body, 'a message', 4000)
      : ''
  if (input.revision !== ticket.revision)
    throw new HttpError(409, 'This ticket has changed. Refresh and review the conversation.')
  if (action === 'read') {
    db.prepare(`UPDATE tickets SET ${admin ? 'adminUnread' : 'customerUnread'}=0 WHERE id=?`).run(id)
  } else if (admin) {
    const status = input.status ?? (body ? 'answered' : ticket.status)
    if (!body && input.status == null && input.priority == null)
      throw new HttpError(400, 'Enter a reply or select a status.')
    change(db, ticket, userId, 'support', { body, status, priority: input.priority })
  } else {
    change(db, ticket, userId, 'customer', { body, status: action === 'close' ? 'closed' : 'open' })
    if (body) res.statusCode = 201
  }
  return ticket.id
}

export async function ticketApi(db, req, res, path, user, admin = false) {
  if (!user || (admin && !user.admin)) throw new HttpError(403, 'Permission denied.')
  const base = admin ? '/api/admin/tickets' : '/api/tickets'
  const owner = admin ? undefined : user.id
  if (req.method === 'GET') {
    if (path === base) return { tickets: listTickets(db, owner) }
    if (path === base + '/unread') {
      return admin
        ? db.prepare('SELECT count(*) AS unread FROM tickets WHERE adminUnread=1').get()
        : db
            .prepare('SELECT count(*) AS unread FROM tickets WHERE userId=? AND customerUnread=1')
            .get(user.id)
    }
  }
  const match = path.slice(base.length).match(/^\/([1-9]\d*)(?:\/(read|close|messages))?$/)
  const id = match?.[1]
  const action = match?.[2]
  if (req.method === 'GET' && id && !action) {
    const ticket = ticketThread(db, id, owner)
    if (!ticket) throw new HttpError(404, 'Ticket not found.')
    return { ticket }
  }
  const valid = id
    ? action === 'read' || (admin ? !action : ['close', 'messages'].includes(action))
    : !admin && path === base
  if (req.method !== 'POST' || !valid) throw new HttpError(404, 'API endpoint not found.')
  const input = await readJson(req)
  const key = action === 'read' ? undefined : input.requestId
  if (key !== undefined && (typeof key !== 'string' || !/^[a-zA-Z0-9._:-]{1,100}$/.test(key)))
    throw new HttpError(400, 'Invalid request ID.')
  return write(db, () => {
    const actor = currentUser(db, req)
    if (actor?.id !== user.id || (admin && !actor.admin))
      throw new HttpError(403, 'Permission has changed. Sign in again.')
    // After a dropped response, a retry may use the latest revision. Identify
    // the action separately from the version used to check its first write.
    let fingerprint
    if (key) {
      fingerprint = createHash('sha256')
        .update(
          path +
            '\n' +
            JSON.stringify(
              input,
              Object.keys(input)
                .filter((name) => name !== 'revision')
                .sort(),
            ),
        )
        .digest('hex')
      const previous = db
        .prepare('SELECT * FROM ticketRequests WHERE actorId=? AND requestId=?')
        .get(actor.id, key)
      if (previous) {
        if (previous.fingerprint !== fingerprint)
          throw new HttpError(409, 'This request ID was already used.')
        return { ticket: ticketThread(db, previous.ticketId, owner) }
      }
    }
    const ticketId = apply(db, res, actor.id, admin, id, action, input)
    if (key)
      db.prepare(
        'INSERT INTO ticketRequests (actorId,requestId,fingerprint,ticketId) VALUES (?,?,?,?)',
      ).run(actor.id, key, fingerprint, ticketId)
    return { ticket: ticketThread(db, ticketId, owner) }
  })
}
