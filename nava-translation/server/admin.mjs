import { newInquiryCount } from './contact.mjs'
import { chatUrl } from '../shared/chats.js'
import { currentUser } from './auth.mjs'
import { audit, maxFileSize, orderFields, ticketThread, userFields, write } from './db.mjs'
import { completeOrder } from './delivery.mjs'
import { fixedPlans, allPlans } from '../shared/rates.js'
import { field, HttpError, readJson, downloadOrder } from './api.mjs'

const accountColumns = userFields + ', suspended'
const orderStatuses = ['submitted', 'in_progress', 'completed', 'cancelled']
const paymentStatuses = ['unpaid', 'paid', 'refunded']
const ticketStatuses = ['open', 'answered', 'closed']

function requireRow(row) {
  if (!row) throw new HttpError(404, 'Record not found.')
  return row
}

function choice(value, options) {
  if (!options.includes(value)) throw new HttpError(400, 'Invalid status.')
  return value
}

function flag(value) {
  if (![true, false, 1, 0].includes(value)) throw new HttpError(400, 'Invalid account option.')
  return Number(value)
}

function https(value) {
  const text = field(value, 'a valid HTTPS link', 2048)
  const url = URL.parse(text)
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    !url.hostname.includes('.') ||
    url.hostname.endsWith('.local') ||
    /^\d+(?:\.\d+){3}$/.test(url.hostname) ||
    /[\s\\]/u.test(text)
  )
    throw new HttpError(400, 'Enter a public HTTPS link without credentials.')
  return url
}

function social(key, value) {
  if (value === '') return ''
  if (key !== 'instagram') {
    const link = chatUrl(key, value)
    if (!link)
      throw new HttpError(400, 'Enter a WhatsApp number or Telegram username for a direct chat.')
    return link
  }
  const url = https(value)
  if (
    !['instagram.com', 'www.instagram.com'].includes(url.hostname) ||
    url.port ||
    !/^\/[A-Za-z0-9._]{1,30}\/?$/.test(url.pathname)
  )
    throw new HttpError(400, 'Check the Instagram profile link.')
  return url.origin + url.pathname
}

export function getSettings(db) {
  const settings = JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get().data)
  for (const key of ['telegram', 'whatsapp']) settings[key] = chatUrl(key, settings[key])
  return settings
}

function saveSettings(db, actor, input) {
  const saved = getSettings(db)
  const settings = { ...saved }
  if (input.revision !== undefined && input.revision !== saved.revision) {
    throw new HttpError(409, 'Settings have changed. Refresh before editing.')
  }
  if (input.contactEmail !== undefined) {
    const value = field(input.contactEmail, 'a contact email', 254, false)
    if (value && !/^[a-zA-Z0-9_.+%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value))
      throw new HttpError(400, 'Check your public contact email.')
    settings.contactEmail = value
  }
  if (input.siteUrl !== undefined) {
    const url = input.siteUrl ? https(input.siteUrl) : null
    if (
      url &&
      (url.pathname !== '/' ||
        url.port ||
        url.search ||
        url.hash ||
        (url.hostname.endsWith('.chatgpt.site') && url.hostname.includes('--preview')))
    )
      throw new HttpError(400, 'Use the root HTTPS address of the public website.')
    settings.siteUrl = url?.origin || ''
  }
  for (const lang of ['En', 'Fa']) {
    for (const [key, n] of [
      ['siteTitle', 100],
      ['siteDescription', 250],
    ]) {
      const k = key + lang
      if (input[k] !== undefined) settings[k] = field(input[k], k, n, false)
    }
  }
  if (input.searchVerification !== undefined) {
    const token = field(input.searchVerification, 'a verification token', 160, false)
    if (token && !/^[A-Za-z0-9_-]+$/.test(token))
      throw new HttpError(400, 'Use the Search Console verification token only.')
    settings.searchVerification = token
  }
  if (input.brand !== undefined) settings.brand = field(input.brand, 'the brand name', 60)
  if (input.accent !== undefined) {
    if (typeof input.accent !== 'string' || !/^#[a-f0-9]{6}$/i.test(input.accent)) {
      throw new HttpError(400, 'Enter a hex color such as #315eea.')
    }
    settings.accent = input.accent
  }
  if (input.rulesVersion !== undefined && input.rulesVersion !== saved.rulesVersion) {
    throw new HttpError(409, 'The rules have changed. Refresh before editing.')
  }
  if (input.cents !== undefined) {
    const rates = input.cents
    if (!rates || typeof rates !== 'object' || Array.isArray(rates))
      throw new HttpError(400, 'Enter plan rates.')
    for (const [plan, price] of Object.entries(rates)) {
      if (!fixedPlans.includes(plan) || !Number.isInteger(price) || price < 1 || price > 100000) {
        throw new HttpError(400, 'Use whole cents from 1 to 100000 per word.')
      }
    }
    settings.cents = { ...saved.cents, ...rates }
  }
  for (const group of ['turnaround', 'certificates']) {
    const patch = input[group]
    if (patch === undefined) continue
    if (!patch || typeof patch !== 'object' || Array.isArray(patch))
      throw new HttpError(400, 'Check plan settings.')
    settings[group] = { ...saved[group] }
    for (const [plan, value] of Object.entries(patch)) {
      if (group === 'certificates') {
        if (!allPlans.includes(plan) || typeof value !== 'boolean')
          throw new HttpError(400, 'Check certificate eligibility.')
        settings[group][plan] = value
      } else {
        if (
          !fixedPlans.includes(plan) ||
          !value ||
          typeof value !== 'object' ||
          Array.isArray(value) ||
          Object.keys(value).some((key) => !['minimumHours', 'wordsPerDay'].includes(key))
        )
          throw new HttpError(400, 'Check turnaround settings.')
        const next = { ...saved[group][plan], ...value }
        if (
          !Number.isInteger(next.minimumHours) ||
          next.minimumHours < 1 ||
          next.minimumHours > 8760 ||
          !Number.isInteger(next.wordsPerDay) ||
          next.wordsPerDay < 1 ||
          next.wordsPerDay > 1000000
        )
          throw new HttpError(400, 'Enter a minimum of 1–8,760 hours and 1–1,000,000 words per day.')
        settings[group][plan] = next
      }
    }
  }
  for (const key of ['ordersOpen', 'signupOpen', 'showPrices']) {
    if (input[key] !== undefined) settings[key] = Boolean(flag(input[key]))
  }
  for (const key of ['telegram', 'instagram', 'whatsapp']) {
    if (input[key] !== undefined) settings[key] = social(key, input[key])
  }
  for (const [name, limit] of [
    ['banner', 500],
    ['rules', 50000],
    ['about', 20000],
    ['tagline', 200],
  ]) {
    for (const language of ['En', 'Fa']) {
      const key = name + language
      if (input[key] !== undefined) settings[key] = field(input[key], key, limit, name !== 'banner')
    }
  }
  for (const key of ['stepsEn', 'stepsFa', 'faqEn', 'faqFa']) {
    const rows = input[key]
    if (rows === undefined) continue
    const steps = key.startsWith('steps')
    if (!Array.isArray(rows) || (steps ? rows.length !== 3 : rows.length < 1 || rows.length > 12)) {
      throw new HttpError(400, steps ? 'Include exactly three steps.' : 'Include 1 to 12 questions.')
    }
    settings[key] = rows.map((pair) => {
      if (!Array.isArray(pair) || pair.length !== 2)
        throw new HttpError(400, 'Each entry needs a title and text.')
      return [field(pair[0], 'a title', 140), field(pair[1], 'the body text', 1500)]
    })
  }
  if (settings.rulesEn !== saved.rulesEn || settings.rulesFa !== saved.rulesFa) {
    settings.rulesVersion++
    db.prepare('INSERT INTO rulesHistory (version,rulesEn,rulesFa) VALUES (?,?,?)').run(
      settings.rulesVersion,
      settings.rulesEn,
      settings.rulesFa,
    )
  }
  const changed = Object.keys(saved).filter(
    (k) => JSON.stringify(saved[k]) !== JSON.stringify(settings[k]),
  )
  if (changed.length) {
    settings.revision++
    db.prepare('UPDATE settings SET data = ? WHERE id = 1').run(JSON.stringify(settings))
    audit(db, actor, 'Settings updated', changed.join(', '))
  }
  return { settings }
}

function updateUser(db, actor, id, input) {
  const before = requireRow(db.prepare(`SELECT ${accountColumns} FROM users WHERE id = ?`).get(id))
  const name = input.name === undefined ? before.name : field(input.name, 'name', 100)
  const phone = input.phone === undefined ? before.phone : field(input.phone, 'phone number', 40, false)
  const email =
    input.email === undefined ? before.email : field(input.email, 'email address', 254).toLowerCase()
  const admin = input.admin === undefined ? before.admin : flag(input.admin)
  const suspended = input.suspended === undefined ? before.suspended : flag(input.suspended)
  const revoke = input.revokeSessions === undefined ? false : flag(input.revokeSessions)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.')
  if (before.id === actor && (suspended || !admin || revoke))
    throw new HttpError(409, 'You cannot remove your own access.')
  if (admin && !before.admin && suspended)
    throw new HttpError(409, 'Cannot promote a suspended account.')
  if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(email, id))
    throw new HttpError(409, 'Email already in use.')
  const user = db
    .prepare(
      `UPDATE users SET name=?, phone=?, email=?, admin=?, suspended=? WHERE id=? RETURNING ${accountColumns}`,
    )
    .get(name, phone, email, admin, suspended, id)
  const changed = ['name', 'phone', 'email', 'admin', 'suspended'].filter((k) => user[k] !== before[k])
  if (
    revoke ||
    changed.includes('admin') ||
    changed.includes('suspended') ||
    changed.includes('email')
  ) {
    db.prepare('DELETE FROM sessions WHERE userId = ?').run(id)
    changed.push('sessions revoked')
  }
  if (changed.length)
    audit(
      db,
      actor,
      'Updated ' +
        changed.map((k) => (['admin', 'suspended'].includes(k) ? k + '=' + user[k] : k)).join(', '),
      'User #' + id,
    )
  return { user }
}

function updateOrder(db, actor, id, input) {
  const prior = requireRow(db.prepare(`SELECT ${orderFields} FROM orders WHERE id = ?`).get(id))
  const status = input.status === undefined ? prior.status : choice(input.status, orderStatuses)
  if ((status === 'completed') !== Boolean(prior.deliveryName)) {
    throw new HttpError(409, 'An order is completed by uploading a translation.')
  }
  const paymentStatus =
    input.paymentStatus === undefined
      ? prior.paymentStatus
      : choice(input.paymentStatus, paymentStatuses)
  let paymentUrl = prior.paymentUrl
  if (input.paymentUrl !== undefined)
    paymentUrl = [null, ''].includes(input.paymentUrl) ? null : https(input.paymentUrl).href
  const order = db
    .prepare(
      `UPDATE orders SET status=?, paymentStatus=?, paymentUrl=? WHERE id=? RETURNING ${orderFields}`,
    )
    .get(status, paymentStatus, paymentUrl, id)
  const changed = []
  if (status !== prior.status) changed.push('Order ' + status)
  if (paymentStatus !== prior.paymentStatus) changed.push('Payment ' + paymentStatus)
  if (paymentUrl !== prior.paymentUrl) changed.push('Payment link ' + (paymentUrl ? 'set' : 'removed'))
  if (changed.length) audit(db, actor, changed.join(', '), 'Order #' + id)
  return { order }
}

function deliver(db, actor, id, input) {
  const file = field(input.fileName, 'the file name', 255)
  if (
    !/\.(pdf|docx|txt)$/i.test(file) ||
    /[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(file)
  ) {
    throw new HttpError(400, 'Choose a PDF, DOCX or TXT document with a valid name.')
  }
  if (typeof input.base64 !== 'string' || !input.base64) throw new HttpError(400, 'Choose a document.')
  const source = Buffer.from(input.base64, 'base64')
  if (source.length > maxFileSize) throw new HttpError(413, 'Choose a file up to 10 MB.')
  if (source.toString('base64') !== input.base64) throw new HttpError(400, 'Invalid document encoding.')
  const prior = requireRow(db.prepare('SELECT status FROM orders WHERE id=?').get(id))
  if (prior.status === 'cancelled') throw new HttpError(409, 'Reopen this order before delivery.')
  return { order: completeOrder(db, actor, id, file, source) }
}

function updateTicket(db, actor, id, input) {
  requireRow(db.prepare('SELECT 1 FROM tickets WHERE id=?').get(id))
  const body = field(input.body, 'a reply', 4000, false)
  const status = choice(input.status ?? (body ? 'answered' : null), ticketStatuses)
  if (body) db.prepare("INSERT INTO messages (ticketId,role,body) VALUES (?,'support',?)").run(id, body)
  db.prepare('UPDATE tickets SET status=? WHERE id=?').run(status, id)
  audit(db, actor, body ? 'Ticket reply (' + status + ')' : 'Ticket ' + status, 'Ticket #' + id)
  return { ticket: ticketThread(db, id) }
}

function overview(db) {
  const tickets = db
    .prepare('SELECT id,userId,subject,createdAt,status FROM tickets ORDER BY id DESC')
    .all()
  const byId = new Map(
    tickets.map((ticket) => {
      ticket.messages = []
      return [ticket.id, ticket]
    }),
  )
  for (const { ticketId, ...msg } of db
    .prepare('SELECT ticketId,body,role,createdAt FROM messages ORDER BY id')
    .iterate()) {
    byId.get(ticketId).messages.push(msg)
  }
  return {
    unread: newInquiryCount(db),
    users: db.prepare(`SELECT ${accountColumns} FROM users ORDER BY id DESC`).all(),
    orders: db.prepare(`SELECT ${orderFields} FROM orders ORDER BY id DESC`).all(),
    tickets,
    audit: db
      .prepare('SELECT id,actorId,action,target,createdAt FROM audit ORDER BY id DESC LIMIT 500')
      .all(),
    rulesHistory: db.prepare('SELECT version,createdAt FROM rulesHistory ORDER BY version DESC').all(),
  }
}

export async function adminApi(db, req, res, path, user) {
  if (!user?.admin) throw new HttpError(403, 'Administrator access required.')
  if (req.method === 'GET') {
    if (path === '/api/admin/overview') return overview(db)
    const file = path.match(/^\/api\/admin\/orders\/(\d+)\/(file|delivery|certificate)$/)
    if (file) return downloadOrder(db, res, user, file[1], file[2], true)
    const version = path.match(/^\/api\/admin\/rules\/(\d+)$/)
    if (version)
      return {
        rules: requireRow(db.prepare('SELECT * FROM rulesHistory WHERE version=?').get(version[1])),
      }
  }
  const settings = req.method === 'PATCH' && path === '/api/admin/settings'
  const edit = req.method === 'PATCH' && path.match(/^\/api\/admin\/(users|orders)\/(\d+)$/)
  const ticket = req.method === 'POST' && path.match(/^\/api\/admin\/tickets\/(\d+)$/)
  const delivery = req.method === 'POST' && path.match(/^\/api\/admin\/orders\/(\d+)\/delivery$/)
  if (!settings && !edit && !ticket && !delivery) throw new HttpError(404, 'API endpoint not found.')
  const input = await readJson(
    req,
    delivery ? Math.ceil(maxFileSize / 3) * 4 + 4096 : settings ? 768 * 1024 : undefined,
  )
  return write(db, () => {
    // A long upload may have outlasted the session or a permissions change.
    const actor = currentUser(db, req)
    if (!actor?.admin || actor.id !== user.id) throw new HttpError(403, 'Administrator access required.')
    if (settings) return saveSettings(db, actor.id, input)
    if (ticket) return updateTicket(db, actor.id, ticket[1], input)
    if (delivery) return deliver(db, actor.id, delivery[1], input)
    return edit[1] === 'users'
      ? updateUser(db, actor.id, edit[2], input)
      : updateOrder(db, actor.id, edit[2], input)
  })
}
