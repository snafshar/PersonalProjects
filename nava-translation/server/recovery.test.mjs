import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { createApp } from './index.mjs'
import { createCaptcha } from './captcha.mjs'
import { openDatabase } from './db.mjs'
import { setSession } from './auth.mjs'

const email = 'reader@example.org'
const password = 'private test password'
const next = 'different test password'
const codeOf = (message) => message.text.match(/(?:[A-Z2-9]{4} ){3}[A-Z2-9]{4}/)[0]

async function setup(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-reset-'))
  const db = openDatabase(directory)
  const messages = []
  const mailer = {
    configured: true,
    sender: 'sender@example.org',
    missing: [],
    async send(m) {
      messages.push(m)
    },
    close() {},
  }
  const mailOptions = { origin: 'https://nava.example.org', adminEmails: '', mailer, ...options }
  const server = createApp({
    directory,
    mailOptions,
    captcha: createCaptcha({ generate: () => '12345' }),
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const api = async (path, body, status = 200, headers = {}) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...headers },
    })
    const data = await response.json()
    assert.equal(response.headers.get('cache-control'), 'no-store')
    if (status !== null) assert.equal(response.status, status, JSON.stringify(data))
    return { data, status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0] }
  }
  async function challenge() {
    const {
      data: { id },
    } = await api('captcha')
    return { captchaId: id, captchaAnswer: '12345' }
  }
  async function request(target = email, status = 202) {
    const res = await api('recovery/request', { email: target, ...(await challenge()) }, status)
    await setImmediate()
    return res
  }
  async function reset(code, status = 200, overrides = {}) {
    const res = await api('recovery/reset', { email, code, password: next, ...overrides }, status)
    await setImmediate()
    return res
  }
  const add = (admin = 0, suspended = 0) =>
    db
      .prepare(
        "INSERT INTO users(name,email,admin,suspended,salt,passwordHash) VALUES('Reader',?,?,?,X'00',X'00')",
      )
      .run(email, admin, suspended)
  return { api, db, request, reset, add, challenge, messages, mailer }
}

test('recovery uses trusted SMTP, one-use CAPTCHA, uniform responses and no secret in staff data', async (t) => {
  const { api, db, request, reset, challenge, messages } = await setup(t)
  const { cookie } = await api(
    'signup',
    { email, password, name: 'Reader', acceptedRules: true, consentVersion: 1, ...(await challenge()) },
    201,
  )
  const second = await api('signin', { email, password, ...(await challenge()) })
  db.exec('UPDATE users SET emailAlerts=0')
  await api('recovery/request', { email }, 400)
  await api('recovery/request', { email }, 403, { 'sec-fetch-site': 'cross-site' })
  await api('recovery/request', { email }, 415, { 'content-type': 'text/plain' })
  await request('invalid@example.org\nBcc: other@example.org', 400)
  const missing = await request('absent@example.org')
  assert.equal(messages.length, 0)
  const proof = await challenge()
  const sent = await api('recovery/request', { email: email.toUpperCase(), ...proof }, 202, {
    'x-forwarded-host': 'untrusted.example.org',
  })
  assert.deepEqual(sent, missing)
  await api('recovery/request', { email, ...proof }, 400)
  await request()
  assert.equal(messages.length, 1)
  const message = messages[0],
    code = codeOf(message)
  assert.equal(message.to, email)
  assert.match(message.html, /https:\/\/nava.example.org/)
  assert.doesNotMatch(message.text, /untrusted|private test password/)
  assert.equal(db.prepare('SELECT count(*) n FROM mailQueue').get().n, 0)
  const record = db.prepare('SELECT * FROM passwordResets').get()
  assert.equal(record.codeHash.length, 32)
  assert.equal(record.expires - record.requested, 600000)
  assert.notEqual(Buffer.from(record.codeHash).toString('utf8'), code)
  await reset(code, 400, { password: 'short' })
  const result = await reset(code.toLowerCase().replaceAll(' ', '-'))
  assert.deepEqual(result, { data: { reset: true }, status: 200, cookie: undefined })
  assert.equal(db.prepare('SELECT count(*) n FROM passwordResets').get().n, 0)
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n, 0)
  assert.equal(db.prepare("SELECT count(*) n FROM audit WHERE action='Password reset'").get().n, 1)
  assert.equal(messages.length, 2)
  assert.match(messages[1].subject, /password has changed/)
  assert.ok(!messages[1].text.includes(code) && !messages[1].text.includes(next))
  await reset(code, 400)
  for (const old of [cookie, second.cookie]) {
    assert.equal((await api('me', undefined, 200, { cookie: old })).data.user, null)
  }
  await api('signin', { email, password, ...(await challenge()) }, 401)
  const login = await api('signin', { email, password: next, ...(await challenge()) })
  assert.equal(login.data.user.email, email)
  assert.equal(login.data.user.consentVersion, 1)
})

test('codes cannot be reused concurrently or applied to a different recipient', async (t) => {
  const { add, request, reset, messages, db } = await setup(t)
  add()
  await request()
  const code = codeOf(messages[0])
  await reset(code, 400, { email: 'someone.else@example.org' })
  const results = await Promise.all([reset(code, null), reset(code, null)])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400])
  assert.equal(messages.length, 2)
  assert.equal(db.prepare("SELECT count(*) n FROM audit WHERE action='Password reset'").get().n, 1)
})

test('expired, superseded or exhausted codes never work and requests have account limits', async (t) => {
  const { db, add, request, reset, messages } = await setup(t)
  add()
  await request()
  const old = codeOf(messages[0])
  db.exec('UPDATE passwordResets SET expires=0, requested=requested-61000')
  await reset(old, 400)
  await request()
  const second = codeOf(messages[1])
  db.exec('UPDATE passwordResets SET requested=requested-61000')
  await request()
  const current = codeOf(messages[2])
  await reset(second, 400)
  for (let i = 0; i < 4; i++) await reset('incorrect', 400)
  assert.equal(db.prepare('SELECT attempts FROM passwordResets').get().attempts, 5)
  await reset(current, 400)
  db.exec('UPDATE passwordResets SET requested=requested-61000')
  await request()
  assert.equal(messages.length, 3)
  db.exec('UPDATE passwordResets SET windowStart=0')
  await request('another@example.org')
  assert.equal(db.prepare('SELECT sends FROM passwordResets').get().sends, 3)
  await request()
  assert.equal(messages.length, 4)
  assert.equal(db.prepare('SELECT sends FROM passwordResets').get().sends, 1)
})

test('role, suspension and mailbox changes revoke recovery. Administrator addresses require operator approval', async (t) => {
  const { db, add, request, reset, messages } = await setup(t)
  add()
  await request()
  const first = codeOf(messages[0])
  db.exec("UPDATE users SET email='other@example.org'")
  assert.equal(db.prepare('SELECT count(*) n FROM passwordResets').get().n, 0)
  db.prepare('UPDATE users SET email=?').run(email)
  await reset(first, 400)
  await request()
  db.exec('UPDATE users SET suspended=1')
  await request()
  await reset(codeOf(messages[1]), 400)
  db.exec('UPDATE users SET suspended=0')
  await request()
  db.exec('UPDATE users SET admin=1')
  const response = await request()
  assert.deepEqual(response, await request('missing@example.org'))
  await reset(codeOf(messages[2]), 400)
  assert.equal(messages.length, 3)
})

test('explicit admin allowlist, Persian security mail and session invalidation', async (t) => {
  const { add, db, request, reset, messages } = await setup(t, {
    adminEmails: 'someone@example.org, READER@example.org',
  })
  add(1)
  db.exec("UPDATE users SET mailLanguage='fa'")
  setSession(db, { headers: {}, socket: {} }, { setHeader() {} }, 1)
  await request()
  assert.match(messages[0].html, /dir="rtl"/)
  assert.match(messages[0].subject, /بازیابی/)
  await reset(codeOf(messages[0]))
  assert.equal(db.prepare('SELECT admin FROM users').get().admin, 1)
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n, 0)
})

test('unconfigured recovery fails closed. The public website setting cannot enable security mail', async (t) => {
  const { add, db, request, reset, messages } = await setup(t, { origin: '' })
  db.exec(`UPDATE settings SET data=json_set(data,'$.siteUrl','https://nava.example.org')`)
  add()
  const unavailable = await request(email, 503)
  assert.deepEqual(unavailable, await request('nobody@example.org', 503))
  await reset('invalid', 503)
  assert.equal(messages.length, 0)
})

test('SMTP errors invalidate the code and responses never echo private diagnostics', async (t) => {
  const { add, db, mailer, request, reset, messages } = await setup(t)
  add()
  mailer.send = async (message) => {
    messages.push(message)
    throw Error('sensitive delivery failure')
  }
  const result = await request()
  assert.deepEqual(result.data, { accepted: true })
  assert.equal(db.prepare('SELECT codeHash FROM passwordResets').get().codeHash, null)
  await reset(codeOf(messages[0]), 400)
})

test('too many recovery attempts are rate limited before credential processing', async (t) => {
  const { reset } = await setup(t)
  for (let i = 0; i < 20; i++) await reset('wrong', 400)
  await reset('wrong', 429)
})

test('Registration saves the selected Arabic locale for both private recovery messages', async (t) => {
  const { api, challenge, request, reset, messages } = await setup(t)
  const input = { email, password, name: 'Reader', acceptedRules: true, consentVersion: 1 }
  await api('signup', { ...input, mailLanguage: 'xy', ...(await challenge()) }, 400)
  const { data } = await api('signup', { ...input, mailLanguage: 'ar', ...(await challenge()) }, 201)
  assert.equal(data.user.mailLanguage, 'ar')
  await request()
  const code = codeOf(messages[0])
  await reset(code)
  assert.equal(messages.length, 2)
  for (const message of messages) {
    assert.match(message.html, /lang="ar" dir="rtl"/)
    assert.match(message.html, /https:\/\/nava.example.org\/ar/)
    assert.match(message.subject, /\p{Script=Arabic}/u)
  }
  assert.ok(!messages[1].text.includes(code))
})
