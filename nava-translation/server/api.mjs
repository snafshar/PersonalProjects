import { analyze } from './analyze.mjs'
import { authenticate, currentUser, register, setSession } from './auth.mjs'
import { maxFileSize, orderFields, postMessage, ticketThread, userFields } from './db.mjs'

import { cents } from '../shared/rates.js'
const KiB = 1024
const encodedLimit = Math.ceil(maxFileSize / 3) * 4

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function field(value, name, limit, required = true) {
  if (value == null && !required) return ''
  if (typeof value !== 'string' || (required && !value.trim())) {
    throw new HttpError(400, `Enter ${name}.`)
  }
  if (value.length > limit || value.includes('\0') || !value.isWellFormed()) {
    throw new HttpError(400, `Check ${name}. Use up to ${limit} characters.`)
  }
  return value.trim()
}

async function readJson(req, limit = 48 * KiB) {
  if (Number(req.headers['content-length']) > limit) throw new HttpError(413, 'The upload is too large.')
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) throw new HttpError(413, 'The upload is too large.')
    chunks.push(chunk)
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (body && typeof body === 'object' && !Array.isArray(body)) return body
  } catch {
    // All malformed requests get the same response, without echoing private data.
  }
  throw new HttpError(400, 'Send a valid JSON object.')
}

async function documentInput(req) {
  const { fileName, base64, direction, plan, notes } = await readJson(req, encodedLimit + 48 * KiB)
  const name = field(fileName, 'the file name', 255)
  if (/[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name)) {
    throw new HttpError(400, 'Choose a different file name.')
  }
  if (
    !['en-fa', 'fa-en'].includes(direction) ||
    typeof plan !== 'string' ||
    !Object.hasOwn(cents, plan)
  ) {
    throw new HttpError(400, 'Choose a language direction and a translation plan.')
  }
  if (typeof base64 !== 'string' || !base64) throw new HttpError(400, 'Choose a document.')
  if (base64.length > encodedLimit) throw new HttpError(413, 'Choose a file up to 10 MB.')
  const source = Buffer.from(base64, 'base64')
  if (source.length > maxFileSize) throw new HttpError(413, 'Choose a file up to 10 MB.')
  if (source.toString('base64') !== base64) throw new HttpError(400, 'Invalid document encoding.')
  const cleanNotes = field(notes, 'the notes', 4000, false)
  let words
  try {
    words = await analyze(name, source)
  } catch (error) {
    if (error.status === 400 || error.status === 503) throw new HttpError(error.status, error.message)
    throw error
  }
  return { name, source, direction, plan, notes: cleanNotes, words, price: (words * cents[plan]) / 100 }
}

function download(db, res, user, orderId, part) {
  const select =
    part === 'file' ? 'fileName AS name, source AS bytes' : 'deliveryName AS name, delivery AS bytes'
  const result = db
    .prepare(`SELECT ${select} FROM orders WHERE id = ? AND userId = ?`)
    .get(orderId, user.id)
  if (!result?.bytes) throw new HttpError(404, 'Document not found.')
  const encoded = encodeURIComponent(result.name).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16),
  )
  res.setHeader('Content-Type', 'application/octet-stream')
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encoded}`)
  res.end(result.bytes)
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

export function createApi(db) {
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

    if (key === 'POST /api/signin' || key === 'POST /api/signup') {
      return limit(req, 'accounts', async () => {
        const input = await readJson(req)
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
          user = await register(db, name, email, password)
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
        const { words, price } = await documentInput(req)
        return { words, price }
      })
    }

    const user = currentUser(db, req)
    if (key === 'GET /api/me') return { user }
    if (!user) throw new HttpError(401, 'Please sign in to continue.')

    if (key === 'PATCH /api/me') {
      return limit(req, 'writes', async () => {
        const input = await readJson(req)
        const name = field(input.name ?? user.name, 'your name', 100)
        const phone = field(input.phone ?? user.phone, 'your phone number', 40, false)
        const updated = db
          .prepare(`UPDATE users SET name = ?, phone = ? WHERE id = ? RETURNING ${userFields}`)
          .get(name, phone, user.id)
        return { user: updated }
      })
    }

    if (key === 'POST /api/orders') {
      return limit(req, 'uploads', async () => {
        const { name, source, direction, plan, notes, words, price } = await documentInput(req)
        const order = db
          .prepare(
            `INSERT INTO orders (userId, fileName, source, direction, plan, notes, words, price)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${orderFields}`,
          )
          .get(user.id, name, source, direction, plan, notes, words, price)
        res.statusCode = 201
        return { order }
      })
    }
    if (key === 'GET /api/orders') {
      return {
        orders: db
          .prepare(`SELECT ${orderFields} FROM orders WHERE userId = ? ORDER BY id DESC`)
          .all(user.id),
      }
    }
    const file = path.match(/^\/api\/orders\/(\d+)\/(file|delivery)$/)
    if (req.method === 'GET' && file) return download(db, res, user, file[1], file[2])

    if (key === 'GET /api/tickets') {
      const owned = db.prepare('SELECT id FROM tickets WHERE userId = ? ORDER BY id DESC').all(user.id)
      return { tickets: owned.map((row) => ticketThread(db, row.id)) }
    }
    const reply = path.match(/^\/api\/tickets\/(\d+)\/messages$/)
    if (req.method === 'POST' && (path === '/api/tickets' || reply)) {
      return limit(req, 'writes', async () => {
        const input = await readJson(req)
        const body = field(input.body, 'a message', 4000)
        const subject = reply ? undefined : field(input.subject, 'a subject', 160)
        const ticketId = reply?.[1]
        if (
          reply &&
          !db.prepare('SELECT id FROM tickets WHERE userId = ? AND id = ?').get(user.id, ticketId)
        ) {
          throw new HttpError(404, 'Ticket not found.')
        }
        const ticket = postMessage(db, { userId: user.id, subject, ticketId, role: 'customer', body })
        res.statusCode = 201
        return { ticket }
      })
    }
    throw new HttpError(404, 'API endpoint not found.')
  }
}
