import { siteCodes } from '../shared/locale.js'
import { createRecovery } from './recovery.mjs'
import { ratesForOrder } from '../shared/currency.js'
import { randomUUID, createHash } from 'node:crypto'
import { audit, write, siteSettings } from './db.mjs'
import { currentUser } from './auth.mjs'
import { HttpError, readJson } from './http.mjs'
import { mailKinds, renderMail } from './mail-templates.mjs'
import { validMailbox, createMailer } from './smtp.mjs'

const groups = ['order', 'proposal', 'payment', 'ticket']
const fingerprint = (email) => createHash('sha256').update(email).digest('hex')
const masked = (email) => (validMailbox(email) ? email[0] + '***@' + email.split('@')[1] : '***')
const now = () => new Date().toISOString()
const preferences = (db) => {
  const { enabled, categories, revision } = db.prepare('SELECT * FROM mailSettings WHERE id=1').get()
  return { enabled: !!enabled, groups: JSON.parse(categories), revision }
}
const allows = (settings, kind) =>
  kind === 'test' || (settings.enabled && settings.groups[kind.split('.')[0]])

export function setupMail(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS mailSettings(
      id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL DEFAULT 0,
      categories TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1
    ) STRICT;
    INSERT OR IGNORE INTO mailSettings(id,categories) VALUES(1,'{"order":true,"payment":true,"proposal":true,"ticket":true}');
    CREATE TABLE IF NOT EXISTS mailQueue(
      id INTEGER PRIMARY KEY, kind TEXT NOT NULL, ref INTEGER, revision INTEGER,
      certificate INTEGER NOT NULL, role TEXT NOT NULL, language TEXT NOT NULL,
      recipientId INTEGER NOT NULL REFERENCES users(id), recipient TEXT NOT NULL, emailHash TEXT NOT NULL,
      createdAt TEXT NOT NULL, sentAt TEXT, status TEXT NOT NULL DEFAULT 'queued',
      attempts INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL, error TEXT, messageKey TEXT NOT NULL UNIQUE,
      UNIQUE(kind,ref,revision,recipientId)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS mailDue ON mailQueue(status,due);
  `)
}

// Called inside the exact transaction that changed the order, proposal or ticket.
// Keep only identifiers and a masked mailbox. Resolve delivery addresses again
// at send time, including account suspension, role and preference checks.
function enqueue(db, kind, item, user, role, language = user.mailLanguage) {
  db.prepare(
    `INSERT INTO mailQueue(kind,ref,revision,certificate,role,language,recipientId,
    recipient,emailHash,createdAt,due,messageKey) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(kind,ref,revision,recipientId) DO NOTHING`,
  ).run(
    kind,
    item?.id ?? null,
    item?.revision ?? null,
    Number(!!item?.certificateId),
    role,
    language,
    user.id,
    masked(user.email),
    fingerprint(user.email),
    now(),
    Date.now(),
    randomUUID(),
  )
}

export function queueNotice(db, kind, item) {
  if (!allows(preferences(db), kind)) return
  const recipients = db
    .prepare(
      'SELECT id,email,COALESCE(preferredLocale,mailLanguage) AS mailLanguage FROM users WHERE suspended=0 AND emailAlerts=1 AND (id=? OR admin=1)',
    )
    .all(item.userId)
  for (const user of recipients)
    enqueue(db, kind, item, user, user.id === item.userId ? 'customer' : 'admin')
}

function siteOrigin(value) {
  const url = typeof value === 'string' && URL.parse(value)
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.href !== url.origin + '/' ||
    !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname) ||
    /\.(localhost|internal|local|invalid|lan|home|onion|arpa)$/i.test(url.hostname)
  )
    return null
  return url.origin
}

function stillRelevant(db, row) {
  if (row.kind === 'payment.quote') {
    const latest = db
      .prepare("SELECT createdAt FROM priceOffers WHERE orderId=? AND status='pending'")
      .get(row.ref)
    if (
      !latest ||
      latest.createdAt > row.createdAt ||
      db
        .prepare(
          "SELECT 1 FROM mailQueue WHERE id>? AND recipientId=? AND ref=? AND kind='payment.quote'",
        )
        .get(row.id, row.recipientId, row.ref)
    )
      return false
  }
  if (row.kind === 'payment.assigned' || row.kind === 'payment.replaced') {
    const current = db
      .prepare(
        "SELECT paymentCurrency,baseCurrency FROM orders WHERE id=? AND paymentStatus='unpaid' AND paymentUrl IS NOT NULL AND status!='cancelled' AND paymentReportedAt IS NULL",
      )
      .get(row.ref)
    if (!current || !Object.hasOwn(ratesForOrder(siteSettings(db), current), current.paymentCurrency))
      return false
    if (
      db
        .prepare(
          "SELECT 1 FROM mailQueue WHERE id>? AND ref=? AND recipientId=? AND kind IN ('payment.assigned','payment.replaced','payment.removed')",
        )
        .get(row.id, row.ref, row.recipientId)
    )
      return false
  }
  if (['proposal.quoted', 'proposal.revised'].includes(row.kind))
    return !!db
      .prepare("SELECT 1 FROM proposals WHERE id=? AND revision=? AND status='quoted'")
      .get(row.ref, row.revision)
  return true
}
const backoff = [60_000, 300_000, 1800_000, 7200_000]

export function createMailService(
  db,
  { mailer = createMailer(), origin = process.env.MAIL_SITE_URL, pollMs = 5000, adminEmails } = {},
) {
  const recovery = createRecovery(db, { mailer, origin: siteOrigin(origin), adminEmails })
  function config() {
    const site = siteSettings(db)
    const url = siteOrigin(origin || site.siteUrl)
    return {
      sender: mailer.sender,
      origin: url,
      configured: !!(url && mailer.configured),
      missing: [...mailer.missing, ...(url ? [] : ['MAIL_SITE_URL'])],
      brand: site.brand,
    }
  }
  function sample(row, cfg) {
    return renderMail({ ...row, origin: cfg.origin || 'https://example.org', brand: cfg.brand })
  }
  function dashboard(user) {
    const cfg = config()
    const counts = { queued: 0, sending: 0, sent: 0, failed: 0, skipped: 0 }
    for (const { status, n } of db
      .prepare('SELECT status,count(*) n FROM mailQueue GROUP BY status')
      .all())
      counts[status] = n
    const rows = db
      .prepare(
        `SELECT id,kind,role,language,ref,recipientId,recipient,certificate,status,attempts,createdAt,sentAt,error
      FROM mailQueue ORDER BY id DESC LIMIT 100`,
      )
      .all()
    return {
      ...cfg,
      recoveryConfigured: recovery.configured,
      ...preferences(db),
      kinds: mailKinds,
      counts,
      adminCount: db
        .prepare('SELECT count(*) n FROM users WHERE admin=1 AND emailAlerts=1 AND suspended=0')
        .get().n,
      rows: rows.map(({ recipientId, ...row }) => ({
        ...row,
        canRetry: row.kind !== 'test' || recipientId === user.id,
        subject: sample(row, cfg).subject,
      })),
    }
  }
  async function api(req, path, user) {
    if (!user?.admin) throw new HttpError(403, 'Administrator access required.')
    const tail = path.slice('/api/admin/mail'.length)
    if (req.method === 'GET' && !tail) return dashboard(user)
    const match = tail.match(/^\/preview\/([a-z._]+)\/(admin|customer)\/([a-z]{2})$/)
    if (
      req.method === 'GET' &&
      match &&
      siteCodes.includes(match[3]) &&
      mailKinds.includes(match[1]) &&
      (match[1] !== 'test' || match[2] === 'admin')
    )
      return sample(
        { kind: match[1], role: match[2], language: match[3], ref: 123, certificate: true },
        config(),
      )
    const retry = tail.match(/^\/(\d+)\/retry$/)
    if (!((req.method === 'PATCH' && !tail) || (req.method === 'POST' && (tail === '/test' || retry))))
      throw new HttpError(404, 'Email action not found.')
    const body = await readJson(req)
    return write(db, () => {
      const actor = currentUser(db, req)
      if (!actor?.admin || actor.id !== user.id)
        throw new HttpError(403, 'Administrator access required.')
      const pref = preferences(db)
      if (!config().configured && (tail || body.enabled))
        throw new HttpError(409, 'Configure email delivery first.')
      if (!tail) {
        if (pref.revision !== body.revision)
          throw new HttpError(409, 'Email settings changed. Refresh first.')
        if (
          typeof body.enabled !== 'boolean' ||
          groups.some((k) => typeof body.groups?.[k] !== 'boolean') ||
          Object.keys(body.groups).length !== groups.length
        )
          throw new HttpError(400, 'Check email settings.')
        db.prepare('UPDATE mailSettings SET enabled=?,categories=?,revision=revision+1 WHERE id=1').run(
          Number(body.enabled),
          JSON.stringify(body.groups),
        )
        for (const key of groups)
          if (!body.enabled || !body.groups[key])
            db.prepare(
              "UPDATE mailQueue SET status='skipped' WHERE status='queued' AND kind LIKE ?",
            ).run(key + '.%')
        audit(db, user.id, 'Email notifications updated', body.enabled ? 'Enabled' : 'Off')
      } else if (retry) {
        const row = db.prepare("SELECT * FROM mailQueue WHERE id=? AND status='failed'").get(retry[1])
        if (!row || !allows(pref, row.kind) || (row.kind === 'test' && row.recipientId !== user.id))
          throw new HttpError(409, 'This email cannot be retried.')
        db.prepare("UPDATE mailQueue SET status='queued',due=?,error=NULL WHERE id=?").run(
          Date.now(),
          row.id,
        )
        audit(db, user.id, 'Email retry', 'Email #' + row.id)
      } else {
        if (!siteCodes.includes(body.language) || !validMailbox(actor.email))
          throw new HttpError(400, 'Check the test email settings.')
        if (
          db
            .prepare("SELECT 1 FROM mailQueue WHERE kind='test' AND recipientId=? AND createdAt>?")
            .get(actor.id, new Date(Date.now() - 60000).toISOString())
        )
          throw new HttpError(429, 'Please wait a minute before another test.')
        enqueue(db, 'test', null, actor, 'admin', body.language)
        audit(db, user.id, 'Test email requested', 'Account #' + actor.id)
      }
      return dashboard(actor)
    })
  }

  // A short lease lets a later process recover a send interrupted by a restart.
  // Commit the claim before SMTP. Never hold a database lock across network I/O.
  function claim() {
    const row = db
      .prepare(
        "SELECT * FROM mailQueue WHERE status IN ('queued','sending') AND due<=? ORDER BY id LIMIT 1",
      )
      .get(Date.now())
    if (!row) return null
    const recipient = db.prepare('SELECT * FROM users WHERE id=? AND suspended=0').get(row.recipientId)
    if (
      !recipient ||
      fingerprint(recipient.email) !== row.emailHash ||
      (!recipient.admin && row.role === 'admin') ||
      (!recipient.emailAlerts && row.kind !== 'test') ||
      !allows(preferences(db), row.kind) ||
      !stillRelevant(db, row)
    ) {
      db.prepare("UPDATE mailQueue SET status='skipped',error=NULL WHERE id=?").run(row.id)
      return { skip: true }
    }
    db.prepare("UPDATE mailQueue SET status='sending',attempts=attempts+1,due=? WHERE id=?").run(
      Date.now() + 180000,
      row.id,
    )
    return { ...row, to: recipient.email, attempts: row.attempts + 1 }
  }
  let timer,
    working,
    stopped = false
  async function deliver() {
    for (let i = 0; i < 30 && !stopped; i++) {
      const cfg = config()
      if (
        !cfg.configured ||
        !db
          .prepare("SELECT 1 FROM mailQueue WHERE status IN ('queued','sending') AND due<=? LIMIT 1")
          .get(Date.now())
      )
        break
      const job = write(db, claim)
      if (!job) break
      if (job.skip) continue
      try {
        await mailer.send({
          ...sample(job, cfg),
          to: job.to,
          messageId: job.messageKey + '@' + cfg.sender.split('@')[1],
        })
      } catch (error) {
        const delay = backoff[job.attempts - 1]
        const later = delay && !error.permanent
        db.prepare(
          "UPDATE mailQueue SET status=?,due=?,error=? WHERE id=? AND attempts=? AND status='sending'",
        ).run(
          later ? 'queued' : 'failed',
          Date.now() + (delay || 0),
          later ? 'Temporary failure. Retrying.' : 'Delivery failed. Check mail settings and recipient.',
          job.id,
          job.attempts,
        )
        continue
      }
      db.prepare(
        "UPDATE mailQueue SET status='sent',sentAt=?,error=NULL WHERE id=? AND attempts=? AND status='sending'",
      ).run(now(), job.id, job.attempts)
    }
  }
  function flush() {
    if (!working)
      working = deliver().finally(() => {
        working = null
      })
    return working
  }
  function start() {
    if (!mailer.configured || timer) return
    timer = setInterval(
      () => flush().catch(() => console.error('Email queue could not be processed.')),
      pollMs,
    )
    timer.unref()
  }
  async function stop() {
    stopped = true
    clearInterval(timer)
    await working
    await recovery.drain()
    mailer.close()
  }
  return { start, stop, flush, api, recovery }
}
