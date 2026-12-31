import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import { createCaptcha } from './captcha.mjs'
import { createApp } from './index.mjs'

const customer = { name: 'Customer A', email: 'A@Example.com', password: 'testing-example-245' }
const another = { ...customer, email: 'b@example.com' }
const source = 'A test document. سلام دنیا'
const upload = {
  fileName: 'متن.txt',
  base64: Buffer.from(source).toString('base64'),
  direction: 'en-fa',
  plan: 'standard',
}

async function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-test-'))
  const dist = join(directory, 'dist')
  mkdirSync(dist)
  writeFileSync(join(dist, 'index.html'), '<main>Hello</main>')
  writeFileSync(join(dist, 'assets.js'), 'console.log("app")')
  let server
  let url
  async function start() {
    server = createApp({ directory, dist, captcha: createCaptcha({ generate: () => '12345' }) })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = 'http://127.0.0.1:' + server.address().port
  }
  async function stop() {
    server.close()
    await once(server, 'close')
  }
  t.after(async () => {
    if (server?.listening) await stop()
    rmSync(directory, { recursive: true, force: true })
  })
  await start()

  const request = (path, options) => fetch(url + path, options)
  async function api(
    endpoint,
    { cookie = '', body, status = 200, method = body ? 'POST' : 'GET', headers = {} } = {},
  ) {
    if (['signup', 'signin'].includes(endpoint) && body && !Object.hasOwn(body, 'captchaId')) {
      const { id } = await api('captcha')
      body = { acceptedRules: true, consentVersion: 1, captchaId: id, captchaAnswer: '12345', ...body }
    }
    const response = await request('/api/' + endpoint, {
      method,
      headers: { 'Content-Type': 'application/json', cookie, ...headers },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    assert.equal(response.status, status, endpoint + ' ' + JSON.stringify(data))
    assert.equal(response.headers.get('cache-control'), 'no-store')
    if (status >= 400) assert.equal(typeof data.error, 'string')
    const session = response.headers.get('set-cookie')
    return { ...data, cookie: session?.split(';')[0], session }
  }
  const register = (account) => api('signup', { body: account, status: 201 })
  const operator = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [join(import.meta.dirname, 'operator.mjs'), ...args.map(String)], {
        env: { ...process.env, DATA_DIR: directory },
        encoding: 'utf8',
      }),
    )
  return { request, api, register, start, stop, directory, operator }
}

test('Missing pages and same-origin assets isolate private data', async (t) => {
  const { request } = await setup(t)
  const missing = await request('/account/profile')
  assert.equal(missing.status, 404)
  assert.match(missing.headers.get('x-robots-tag'), /noindex/)
  assert.equal(
    (await request('/assets.js')).headers.get('content-type'),
    'text/javascript; charset=utf-8',
  )
  for (const path of ['/data/nava.sqlite', '/..%2Fnava.sqlite', '/server/index.mjs']) {
    assert.equal((await request(path)).status, 404)
  }
})

test('registration, session recovery, profile editing and signout across restarts', async (t) => {
  const { api, start, stop, register } = await setup(t)
  assert.equal((await api('me')).user, null)
  await api('signup', { body: { ...customer, password: 'tiny' }, status: 400 })
  await api('signup', { body: customer, headers: { 'sec-fetch-site': 'cross-site' }, status: 403 })
  await api('signup', { body: customer, headers: { 'Content-Type': 'text/plain' }, status: 415 })
  const { cookie, user, session } = await register(customer)
  assert.match(session, /HttpOnly; SameSite=Lax/)
  assert.ok(Date.parse(user.consentAt))
  assert.deepEqual(user, {
    id: 1,
    name: customer.name,
    email: 'a@example.com',
    phone: '',
    admin: 0,
    consentVersion: 1,
    consentAt: user.consentAt,
    mailLanguage: 'en',
    emailAlerts: 1,
  })
  await api('signup', { body: { ...customer, email: 'a@example.com' }, status: 409 })
  await api('signin', { body: { ...customer, password: 'incorrect' }, status: 401 })
  const profile = { name: 'آریا', phone: '+1234567890' }
  const updated = await api('me', {
    method: 'PATCH',
    cookie,
    body: { ...profile, email: 'attempt@example.com' },
  })
  assert.deepEqual(updated.user, { ...user, ...profile })
  await stop()
  await start()
  assert.deepEqual((await api('me', { cookie })).user, updated.user)
  assert.match((await api('signout', { body: {}, cookie })).session, /Max-Age=0/)
  assert.equal((await api('me', { cookie })).user, null)
  const login = await api('signin', { body: customer, headers: { 'x-forwarded-proto': 'https' } })
  assert.notEqual(login.cookie, cookie)
  assert.match(login.session, /Secure/)
  assert.deepEqual(login.user, updated.user)
})

test('estimates derive price from text and plan, validating input files', async (t) => {
  const { api } = await setup(t)
  for (const [plan, price] of [
    ['standard', 0.25],
    ['professional', 0.4],
    ['express', 0.6],
  ]) {
    const result = await api('estimate', {
      body: { ...upload, direction: 'fa-en', plan, price: -10, words: 100 },
    })
    assert.equal(result.words, 5)
    assert.equal(result.price, price)
  }
  for (const invalid of [
    { fileName: '../text.txt' },
    { fileName: 'file.bin' },
    { plan: 'constructor' },
    { plan: { toString: 'x' } },
    { direction: 'en-en' },
    { base64: 'abc' },
  ]) {
    await api('estimate', { body: { ...upload, ...invalid }, status: 400 })
  }
  await api('estimate', { body: { ...upload, base64: 'A'.repeat(14 * 1024 * 1024) }, status: 413 })
})

test('private orders, independently priced submissions and operator document delivery', async (t) => {
  const { request, api, register, operator, directory } = await setup(t)
  await api('orders', { body: upload, status: 401 })
  const { cookie } = await register(customer)
  const second = await register(another)
  const { order } = await api('orders', {
    cookie,
    body: {
      ...upload,
      acceptedRules: true,
      consentVersion: 1,
      quoteCents: 25,
      quoteHours: 24,
      certificate: false,
      price: 99,
      notes: 'Keep formatting',
    },
    status: 201,
  })
  assert.equal(order.price, 0.25)
  assert.equal(order.status, 'submitted')
  assert.equal(order.notes, 'Keep formatting')
  assert.deepEqual((await api('orders', { cookie })).orders, [order])
  assert.deepEqual((await api('orders', { cookie: second.cookie })).orders, [])
  const path = 'orders/' + order.id
  await api(path + '/file', { cookie: second.cookie, status: 404 })
  await api(path + '/delivery', { cookie, status: 404 })
  const file = await request('/api/' + path + '/file', { headers: { cookie } })
  assert.equal(await file.text(), source)
  assert.match(file.headers.get('content-disposition'), /attachment; filename\*=UTF-8''%/)
  assert.equal(operator('orders')[0].email, 'a@example.com')
  const coordinator = { ...another, email: 'coordinator@example.org' }
  const staffAccount = await register(coordinator)
  operator('grant-admin', staffAccount.user.id)
  const { cookie: staff } = await api('signin', { body: coordinator })
  await api('admin/' + path, {
    method: 'PATCH',
    cookie: staff,
    body: { revision: 1, paymentUrl: 'https://example.org/orders/1' },
  })
  await api('admin/' + path, {
    method: 'PATCH',
    cookie: staff,
    body: {
      revision: 2,
      paymentStatus: 'paid',
      verified: true,
      verifiedCents: 25,
      paymentReference: 'verified-1',
    },
  })
  assert.equal(operator('status', order.id, 'in_progress').status, 'in_progress')
  const downloaded = join(directory, 'original.txt')
  operator('source', order.id, downloaded)
  assert.equal(readFileSync(downloaded, 'utf8'), source)
  const translated = join(directory, 'translation.txt')
  writeFileSync(translated, 'ترجمه')
  operator('deliver', order.id, translated)
  const completed = (await api('orders', { cookie })).orders[0]
  assert.equal(completed.status, 'completed')
  assert.equal(completed.deliveryName, 'translation.txt')
  const delivery = await request('/api/' + path + '/delivery', { headers: { cookie } })
  assert.equal(await delivery.text(), 'ترجمه')
  await api(path + '/delivery', { cookie: second.cookie, status: 404 })
})

test('private ticket threads, support replies, closure and reopening', async (t) => {
  const { api, register, operator } = await setup(t)
  const { cookie } = await register(customer)
  const second = await register(another)
  const { ticket } = await api('tickets', {
    cookie,
    body: { subject: 'Help', body: 'How do I upload?' },
    status: 201,
  })
  const path = 'tickets/' + ticket.id + '/messages'
  await api(path, { cookie: second.cookie, body: { body: 'Other customer' }, status: 404 })
  await api(path, { cookie, body: { body: '', revision: 1 }, status: 400 })
  assert.deepEqual((await api('tickets', { cookie: second.cookie })).tickets, [])
  assert.equal(operator('tickets')[0].id, ticket.id)
  assert.equal(operator('reply', ticket.id, 'Choose a file.').status, 'answered')
  assert.equal(operator('thread', ticket.id).messages.length, 2)
  operator('close', ticket.id)
  const thread = (await api('tickets', { cookie })).tickets[0]
  assert.equal(thread.status, 'closed')
  assert.equal(thread.messages[1].role, 'support')
  const reopened = await api(path, {
    cookie,
    body: { body: 'Which types?', revision: thread.revision },
    status: 201,
  })
  assert.equal(reopened.ticket.status, 'open')
  assert.equal(reopened.ticket.messages.length, 3)
})

test('server requires a fresh challenge and explicit acceptance of current terms', async (t) => {
  const { api, register } = await setup(t)
  const { id } = await api('captcha')
  const body = { ...customer, captchaId: id, acceptedRules: true, consentVersion: 1 }
  await api('signup', { body: { ...body, captchaAnswer: '00000' }, status: 400 })
  await api('signup', { body: { ...body, captchaAnswer: '12345' }, status: 400 })
  await api('signup', { body: { ...customer, acceptedRules: false }, status: 400 })
  await api('signup', { body: { ...customer, consentVersion: 0 }, status: 409 })
  const { cookie } = await register(customer)
  await api('signin', { body: { ...customer, captchaId: null }, status: 400 })
  await api('orders', { cookie, body: upload, status: 400 })
  await api('orders', {
    cookie,
    body: { ...upload, acceptedRules: true, consentVersion: 1, quoteCents: 99 },
    status: 409,
  })
  assert.deepEqual((await api('orders', { cookie })).orders, [])
  await api('admin/overview', { cookie, status: 403 })
})
