import { siteCodes } from '../shared/locale.js'
import { dataApi } from './data-admin.mjs'
import { parsePair } from '../shared/languages.js'
import { ticketApi } from './tickets.mjs'
import { paymentRoute } from '../shared/currency.js'
import { queueNotice, createMailService } from './mail-queue.mjs'
import { requestedCurrency, paymentApi, customerOrder } from './payments.mjs'
import { HttpError, field, readJson } from './http.mjs'
export { HttpError, field, readJson } from './http.mjs'
import { priceDetails, estimateFor, fixedPlans, allPlans } from '../shared/rates.js'
import { proposalApi } from './proposals.mjs'
import { blogAdmin, setupBlog } from './blog.mjs'
import { contactAdmin, setupContact, submitContact } from './contact.mjs'
import { analyze } from './analyze.mjs'
import { authenticate, currentUser, register, setSession, mailPreference } from './auth.mjs'
import { maxFileSize, orderFields, orderListFields, write, audit, userFields } from './db.mjs'

import { getSettings, adminApi } from './admin.mjs'
import { createCaptcha } from './captcha.mjs'
const KiB = 1024
const encodedLimit = Math.ceil(maxFileSize / 3) * 4

export const uploadLimit = encodedLimit + 48 * KiB
export function requireConsent(input, settings) {
  if (input.acceptedRules !== true)
    throw new HttpError(400, 'Accept the website rules and disclaimer to continue.')
  if (input.consentVersion !== settings.rulesVersion)
    throw new HttpError(409, 'The rules have changed. Please review them again.')
}

export async function analyzeUpload({ fileName, base64, direction }) {
  const name = field(fileName, 'the file name', 255)
  if (/[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name)) {
    throw new HttpError(400, 'Choose a different file name.')
  }
  if (typeof base64 !== 'string' || !base64) throw new HttpError(400, 'Choose a document.')
  if (base64.length > encodedLimit) throw new HttpError(413, 'Choose a file up to 10 MB.')
  const source = Buffer.from(base64, 'base64')
  if (source.length > maxFileSize) throw new HttpError(413, 'Choose a file up to 10 MB.')
  if (source.toString('base64') !== base64) throw new HttpError(400, 'Invalid document encoding.')
  let words
  try {
    words = await analyze(name, source, direction)
  } catch (error) {
    if (error.status === 400 || error.status === 503) throw new HttpError(error.status, error.message)
    throw error
  }
  return { name, source, words }
}

function validatedPair(input, settings) {
  try {
    return parsePair(input, settings)
  } catch (e) {
    if (e instanceof RangeError) throw new HttpError(400, e.message)
    throw e
  }
}

async function documentInput(req, db, submit = false) {
  const input = await readJson(req, uploadLimit)
  const { direction, plan = 'standard' } = input
  validatedPair(input, getSettings(db))
  if (input.baseCurrency !== undefined && input.baseCurrency !== 'EUR')
    throw new HttpError(409, 'Review the current euro estimate before continuing.')
  if (input.paymentCurrency !== undefined) requestedCurrency(input.paymentCurrency)
  if (!(submit ? fixedPlans : allPlans).includes(plan))
    throw new HttpError(400, 'Choose a language direction and a translation plan.')
  if (submit) requireConsent(input, getSettings(db))
  const notes = field(input.notes, 'the notes', 4000, false)
  return { ...(await analyzeUpload(input)), input, direction, plan, notes }
}

export function sendFile(res, result, type = 'application/octet-stream') {
  if (!result?.bytes) throw new HttpError(404, 'Document not found.')
  const encoded = encodeURIComponent(result.name).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16),
  )
  res.setHeader('Content-Type', type)
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encoded}`)
  res.end(result.bytes)
}

export function downloadOrder(db, res, user, id, part, admin = false) {
  const select = {
    file: 'fileName AS name, source AS bytes',
    delivery: 'deliveryName AS name, delivery AS bytes',
    certificate: "certificateId || '.pdf' AS name, certificatePdf AS bytes",
  }[part]
  const row = db
    .prepare(`SELECT ${select} FROM orders WHERE id=? AND (userId=? OR ?=1)`)
    .get(id, user.id, Number(admin))
  if (admin && row?.bytes)
    audit(
      db,
      user.id,
      { file: 'Source', delivery: 'Translation', certificate: 'Certificate' }[part] + ' downloaded',
      'Order #' + id,
    )
  return sendFile(res, row, part === 'certificate' ? 'application/pdf' : undefined)
}

// Limit untrusted work before buffering uploads or starting memory-intensive scrypt jobs.
function createLimiter() {
  const clients = new Map()
  const pending = { uploads: 0, accounts: 0, writes: 0 }
  let reset = 0
  return async function limit(req, group, callback) {
    const now = Date.now()
    if (now >= reset) {
      clients.clear()
      reset = now + 60_000
    }
    const key = group + req.socket.remoteAddress
    const requests = (clients.get(key) || 0) + 1
    clients.set(key, requests)
    if (requests > (group === 'accounts' ? 20 : 60) || pending[group] >= (group === 'writes' ? 32 : 4)) {
      throw new HttpError(429, 'Too many requests. Please try again in a minute.')
    }
    pending[group]++
    try {
      return await callback()
    } finally {
      pending[group]--
    }
  }
}

export function createApi(db, captcha = createCaptcha(), mail = createMailService(db)) {
  setupBlog(db)
  setupContact(db)
  const limit = createLimiter()
  return async function api(req, res, path) {
    const key = req.method + ' ' + path
    if (req.method !== 'GET') {
      // Requiring JSON blocks form-based cross-site writes. No CORS permissions are granted.
      const site = req.headers['sec-fetch-site']
      if (site && site !== 'same-origin' && site !== 'none')
        throw new HttpError(403, 'Cross-site request denied.')
      const contentType = req.headers['content-type']?.split(';')[0].trim().toLowerCase()
      if (
        contentType !== 'application/json' &&
        !(key === 'POST /api/signout' && site === 'same-origin')
      ) {
        throw new HttpError(415, 'Use application/json.')
      }
    }

    if (key === 'GET /api/settings') return { settings: getSettings(db) }
    if (key === 'GET /api/captcha') return limit(req, 'writes', () => captcha.issue())

    if (key === 'POST /api/recovery/request' || key === 'POST /api/recovery/reset') {
      return limit(req, 'accounts', async () => {
        const input = await readJson(req, 4 * KiB)
        if (key === 'POST /api/recovery/reset') return mail.recovery.reset(input)
        if (!captcha.verify(input.captchaId, input.captchaAnswer))
          throw new HttpError(400, 'The security code is incorrect or expired.')
        res.statusCode = 202
        return mail.recovery.request(input)
      })
    }

    if (key === 'POST /api/contact')
      return limit(req, 'writes', async () => {
        const result = await submitContact(db, req, captcha)
        res.statusCode = 201
        return result
      })
    if (key === 'POST /api/signin' || key === 'POST /api/signup') {
      return limit(req, 'accounts', async () => {
        const input = await readJson(req)
        if (!captcha.verify(input.captchaId, input.captchaAnswer))
          throw new HttpError(400, 'The security code is incorrect or expired.')
        const email = field(input.email, 'your email address', 254).toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          throw new HttpError(400, 'Enter a valid email address.')
        const password = input.password
        if (
          typeof password !== 'string' ||
          password.trim().length < 8 ||
          password.length > 128 ||
          !password.isWellFormed()
        ) {
          throw new HttpError(400, 'Use a password with 8 to 128 characters.')
        }
        let user
        if (key === 'POST /api/signup') {
          const name = field(input.name, 'your name', 100)
          const validate = () => {
            const settings = getSettings(db)
            if (!settings.signupOpen) throw new HttpError(403, 'Registration is paused.')
            requireConsent(input, settings)
          }
          validate()
          const language = input.mailLanguage ?? 'en'
          if (!siteCodes.includes(language)) throw new HttpError(400, 'Choose an email language.')
          user = await register(db, name, email, password, input.consentVersion, validate, language)
          if (!user)
            throw new HttpError(409, 'An account already exists for this email. Please sign in.')
          res.statusCode = 201
        } else {
          user = await authenticate(db, email, password)
          if (!user) throw new HttpError(401, 'Incorrect email or password.')
        }
        setSession(db, req, res, user.id)
        return { user }
      })
    }
    if (key === 'POST /api/signout') {
      setSession(db, req, res, null)
      return { user: null }
    }

    if (key === 'POST /api/estimate') {
      return limit(req, 'uploads', async () => {
        const { words, plan, direction, input } = await documentInput(req, db)
        const settings = getSettings(db)
        validatedPair(input, settings)
        return {
          words,
          settingsRevision: settings.revision,
          baseCurrency: 'EUR',
          ...estimateFor(settings, plan, words, direction),
        }
      })
    }

    const user = currentUser(db, req)
    if (key === 'GET /api/me') return { user }
    if (!user) throw new HttpError(401, 'Please sign in to continue.')

    if (path.startsWith('/api/admin/')) {
      if (!user.admin) throw new HttpError(403, 'Administrator access required.')
      const action = () => {
        if (/^\/api\/admin\/data(?:\/|$)/.test(path)) return dataApi(db, req, res, path, user)
        if (path === '/api/admin/mail' || path.startsWith('/api/admin/mail/'))
          return mail.api(req, path, user)
        if (/^\/api\/admin\/tickets(?:\/|$)/.test(path)) return ticketApi(db, req, res, path, user, true)
        if (/^\/api\/admin\/orders\/\d+\/payment$/.test(path))
          return paymentApi(db, req, res, path, user, true)
        if (path.startsWith('/api/admin/proposals')) return proposalApi(db, req, res, path, user, true)
        if (path.startsWith('/api/admin/blog')) return blogAdmin(db, req, path, user)
        if (path.startsWith('/api/admin/inbox')) return contactAdmin(db, req, path, user)
        return adminApi(db, req, res, path, user)
      }
      return req.method === 'GET'
        ? action()
        : limit(req, path.endsWith('/delivery') ? 'uploads' : 'writes', action)
    }

    if (key === 'PATCH /api/me') {
      return limit(req, 'writes', async () => {
        const input = await readJson(req)
        const name = field(input.name ?? user.name, 'your name', 100)
        const phone = field(input.phone ?? user.phone, 'your phone number', 40, false)
        return write(db, () => {
          const active = currentUser(db, req)
          if (active?.id !== user.id) throw new HttpError(401, 'Please sign in again.')
          const language = input.mailLanguage ?? active.mailLanguage
          const alerts = input.emailAlerts ?? Boolean(active.emailAlerts)
          if (!siteCodes.includes(language) || typeof alerts !== 'boolean')
            throw new HttpError(400, 'Check email preferences.')
          const updated = db
            .prepare(
              `UPDATE users SET name=?,phone=?,mailLanguage=?,preferredLocale=?,emailAlerts=? WHERE id=? RETURNING ${userFields}`,
            )
            .get(name, phone, ...mailPreference(language), Number(alerts), user.id)
          if (!alerts)
            db.prepare(
              "UPDATE mailQueue SET status='skipped' WHERE recipientId=? AND status='queued' AND kind!='test'",
            ).run(user.id)
          return { user: updated }
        })
      })
    }

    if (path.startsWith('/api/proposals')) {
      const run = () => proposalApi(db, req, res, path, user)
      return req.method === 'GET'
        ? run()
        : limit(req, path === '/api/proposals' ? 'uploads' : 'writes', run)
    }

    if (key === 'POST /api/orders') {
      return limit(req, 'uploads', async () => {
        const { name, source, direction, plan, notes, words, input } = await documentInput(req, db, true)
        return write(db, () => {
          if (currentUser(db, req)?.id !== user.id)
            throw new HttpError(401, 'Please sign in to continue.')
          const settings = getSettings(db)
          if (!settings.ordersOpen) throw new HttpError(403, 'New orders are paused.')
          requireConsent(input, settings)
          const { sourceName, targetName } = validatedPair(input, settings)
          const { price, hours, certificate } = estimateFor(settings, plan, words, direction)
          const rates = priceDetails(settings, plan, direction, words)
          if (
            input.quoteCents !== rates.cents ||
            input.quoteHours !== hours ||
            input.certificate !== certificate
          )
            throw new HttpError(
              409,
              'Plan details changed. Review your price, timing and certificate before submitting.',
            )
          const currency = requestedCurrency(input.paymentCurrency)
          const order = db
            .prepare(
              `INSERT INTO orders (userId,fileName,source,direction,plan,notes,words,price,consentVersion,consentAt,estimatedHours,certificate,paymentCurrency,paymentMethod,sourceName,targetName,baseCurrency,pricingSnapshot)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'EUR',?) RETURNING ${orderFields}`,
            )
            .get(
              user.id,
              name,
              source,
              direction,
              plan,
              notes,
              words,
              price,
              settings.rulesVersion,
              new Date().toISOString(),
              hours,
              Number(certificate),
              currency,
              paymentRoute(currency),
              sourceName,
              targetName,
              JSON.stringify({ ...rates, planCents: settings.cents[plan] }),
            )
          queueNotice(db, 'order.received', order)
          res.statusCode = 201
          return { order: customerOrder(order) }
        })
      })
    }
    if (key === 'GET /api/orders') {
      return {
        orders: db
          .prepare(`SELECT ${orderListFields} FROM orders WHERE userId = ? ORDER BY id DESC`)
          .all(user.id)
          .map(customerOrder),
      }
    }
    const file = path.match(/^\/api\/orders\/(\d+)\/(file|delivery|certificate)$/)
    if (req.method === 'GET' && file) return downloadOrder(db, res, user, file[1], file[2])

    if (/^\/api\/tickets(?:\/|$)/.test(path)) {
      const handle = () => ticketApi(db, req, res, path, user)
      return req.method === 'GET' ? handle() : limit(req, 'writes', handle)
    }
    if (/^\/api\/orders\/\d+\/(?:payment|report|currency|offer|pay\/\d+)$/.test(path)) {
      const handle = () => paymentApi(db, req, res, path, user)
      return req.method === 'GET' ? handle() : limit(req, 'writes', handle)
    }
    throw new HttpError(404, 'API endpoint not found.')
  }
}
