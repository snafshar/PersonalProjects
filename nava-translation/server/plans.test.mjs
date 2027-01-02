import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { openDatabase } from './db.mjs'
import { setSession } from './auth.mjs'
import { createApp } from './index.mjs'

async function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-plans-'))
  const db = openDatabase(directory)
  const server = createApp({ directory })
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port + '/api/'
  function client(name) {
    let cookie = ''
    if (name) {
      const { lastInsertRowid } = db
        .prepare("INSERT INTO users(name,email,salt,passwordHash,admin) VALUES (?,?,X'00',X'00',?)")
        .run(name, name + '@example.org', Number(name === 'admin'))
      setSession(
        db,
        { headers: {}, socket: {} },
        {
          setHeader: (_, value) => {
            cookie = value.split(';')[0]
          },
        },
        lastInsertRowid,
      )
    }
    return async (path, body, status = 200) => {
      const method =
        body === undefined
          ? 'GET'
          : path.startsWith('admin/') && !path.endsWith('/delivery')
            ? 'PATCH'
            : 'POST'
      const res = await fetch(origin + path, {
        method,
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      assert.equal(res.headers.get('cache-control'), 'no-store')
      assert.match(res.headers.get('x-robots-tag'), /noindex/)
      if (res.headers.get('content-type')?.includes('application/json')) {
        const result = await res.json()
        assert.equal(res.status, status, method + ' ' + path + ' ' + (result.error || ''))
        if (status >= 400) assert.ok(result.error)
        return result
      }
      assert.equal(res.status, status, method + ' ' + path)
      assert.match(res.headers.get('content-disposition'), /^attachment;/)
      if (path.endsWith('/certificate')) assert.equal(res.headers.get('content-type'), 'application/pdf')
      return Buffer.from(await res.arrayBuffer())
    }
  }
  const operator = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [join(import.meta.dirname, 'operator.mjs'), ...args], {
        env: { ...process.env, DATA_DIR: directory },
        stdio: 'pipe',
      }),
    )
  return {
    directory,
    db,
    operator,
    guest: client(),
    admin: client('admin'),
    customer: client('customer'),
    other: client('other'),
  }
}

const consent = { acceptedRules: true, consentVersion: 1 }
const file = (text) => ({ fileName: 'متن.txt', base64: Buffer.from(text).toString('base64') })
const document = { ...file('سه واژه فارسی'), direction: 'fa-en' }
const premium = {
  ...document,
  ...consent,
  plan: 'premium',
  quoteCents: 48,
  quoteHours: 48,
  certificate: true,
}
const proposal = {
  ...consent,
  direction: 'fa-en',
  requestType: 'organization',
  organization: 'Example',
  scope: 'Translate three training guides',
  deadline: new Date(Date.now() + 7 * 86400000).toISOString(),
  timeZone: 'Asia/Tehran',
  budgetCents: 12000,
  certificate: true,
  notes: 'Keep product names unchanged',
}
const quote = {
  action: 'quote',
  revision: 1,
  quoteCents: 14550,
  quoteHours: 28,
  quoteCertificate: true,
  quoteNotes: 'Includes glossary',
}

test('source words determine both cost and elapsed hours, with Standard as the Custom reference', async (t) => {
  const { guest } = await fixture(t)
  const estimate = (count, plan) =>
    guest('estimate', { ...file('word '.repeat(count)), direction: 'en-fa', plan })
  assert.deepEqual(await estimate(1), {
    baseCurrency: 'EUR',
    settingsRevision: 1,
    words: 1,
    price: 0.05,
    hours: 24,
    certificate: false,
  })
  // A single extra word after a whole number of hours rounds up.
  for (const [plan, rate, min, hours, certificate] of [
    ['standard', 5, 24, 37, false],
    ['professional', 8, 36, 49, true],
    ['express', 12, 8, 25, true],
    ['premium', 16, 48, 61, true],
    ['custom', 5, 24, 37, false],
  ]) {
    assert.deepEqual(await estimate(1, plan), {
      baseCurrency: 'EUR',
      settingsRevision: 1,
      words: 1,
      price: rate / 100,
      hours: min,
      certificate,
    })
    assert.deepEqual(await estimate(3001, plan), {
      baseCurrency: 'EUR',
      settingsRevision: 1,
      words: 3001,
      price: (3001 * rate) / 100,
      hours,
      certificate,
    })
  }
})

test('only valid admin plan edits take effect and fixed checkouts must match every estimate term', async (t) => {
  const { customer, admin } = await fixture(t)
  const settings = 'admin/settings'
  await customer(settings, { certificates: { standard: true } }, 403)
  for (const body of [
    { cents: { custom: 5 } },
    { cents: { premium: 1.5 } },
    { cents: { premium: 0 } },
    { turnaround: { custom: { minimumHours: 1 } } },
    { turnaround: { express: { minimumHours: 0 } } },
    { turnaround: { premium: { minimumHours: 8761 } } },
    { turnaround: { standard: { wordsPerDay: 0 } } },
    { turnaround: { express: { wordsPerDay: 1000001 } } },
    { turnaround: { premium: { invalid: 1 } } },
    { certificates: { express: 'false' } },
    { certificates: { unknown: true } },
    { certificates: [] },
  ])
    await admin(settings, body, 400)
  assert.equal((await customer('settings')).settings.revision, 1)
  await customer('orders', { ...premium, plan: 'custom' }, 400)
  await customer('orders', { ...premium, acceptedRules: false }, 400)
  await customer('orders', { ...premium, consentVersion: 0 }, 409)
  const { order } = await customer('orders', premium, 201)
  const { settings: saved } = await admin(settings, {
    revision: 1,
    cents: { premium: 20 },
    turnaround: { premium: { minimumHours: 20, wordsPerDay: 2 } },
    certificates: { premium: false },
  })
  assert.equal(saved.cents.standard, 5)
  assert.equal(saved.certificates.professional, true)
  assert.equal(saved.revision, 2)
  await admin(settings, { revision: 1, cents: { premium: 18 } }, 409)
  assert.deepEqual(await customer('estimate', premium), {
    baseCurrency: 'EUR',
    settingsRevision: 2,
    words: 3,
    price: 0.6,
    hours: 36,
    certificate: false,
  })
  const fresh = { ...premium, quoteCents: 60, quoteHours: 36, certificate: false }
  for (const stale of [
    { quoteCents: 48 },
    { quoteHours: 48 },
    { certificate: true },
    { quoteHours: undefined },
  ]) {
    await customer('orders', { ...fresh, ...stale }, 409)
  }
  const updated = (await customer('orders', fresh, 201)).order
  assert.equal(updated.estimatedHours, 36)
  assert.equal(updated.price, 0.6)
  assert.equal(updated.certificate, 0)
  assert.deepEqual((await customer('orders')).orders, [updated, order])
  assert.equal(order.estimatedHours, 48)
  assert.equal(order.price, 0.48)
  assert.equal(order.certificate, 1)
})

function checkCertificate(pdf, order, translation) {
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  assert.match(order.certificateId, /^NAVA-\d{4}-[A-F0-9]+$/)
  assert.ok(Date.parse(order.certificateAt))
  assert.ok(pdf.includes(order.certificateId))
  assert.ok(pdf.includes(createHash('sha256').update(translation).digest('hex')))
  assert.ok(!Object.hasOwn(order, 'certificatePdf'))
}

async function pay(admin, order) {
  const path = 'admin/orders/' + order.id
  const { order: linked } = await admin(path, {
    revision: order.revision,
    paymentUrl: 'https://example.org/nava/' + order.id,
  })
  const { order: paid } = await admin(path, {
    revision: linked.revision,
    paymentStatus: 'paid',
    verified: true,
    verifiedCents: Math.round(order.price * 100),
    paymentReference: 'test-payment-' + order.id,
  })
  return paid
}

test('eligible deliveries issue private certificates and replacements bind to the new file through both delivery paths', async (t) => {
  const { customer, guest, other, admin, operator, directory } = await fixture(t)
  const { order } = await customer('orders', premium, 201)
  const path = 'orders/' + order.id
  const cert = path + '/certificate'
  assert.equal(order.certificateId, null)
  await customer(cert, undefined, 404)
  await admin('admin/' + cert, undefined, 404)
  await admin('admin/settings', { certificates: { premium: false } })
  await admin('admin/' + path, { revision: order.revision, status: 'cancelled' })
  await admin('admin/' + path + '/delivery', { ...file('cancelled delivery'), revision: 2 }, 409)
  const { order: reopened } = await admin('admin/' + path, { revision: 2, status: 'submitted' })
  let current = await pay(admin, reopened)
  current = (await admin('admin/' + path, { revision: current.revision, status: 'in_progress' })).order
  const deliver = async (text) => {
    current = (await admin('admin/' + path + '/delivery', { ...file(text), revision: current.revision }))
      .order
    return current
  }
  const first = await deliver('Version one')
  const pdf = await customer(cert)
  checkCertificate(pdf, first, 'Version one')
  assert.deepEqual(await admin('admin/' + cert), pdf)
  await guest(cert, undefined, 401)
  await other(cert, undefined, 404)
  await other('admin/' + cert, undefined, 403)
  await customer('admin/' + cert, undefined, 403)
  const second = await deliver('Version two')
  assert.notEqual(second.certificateId, first.certificateId)
  checkCertificate(await customer(cert), second, 'Version two')
  const replacement = join(directory, 'delivery.txt')
  writeFileSync(replacement, 'Version three')
  const third = operator('deliver', String(order.id), replacement)
  assert.notEqual(third.certificateId, second.certificateId)
  checkCertificate(await customer(cert), third, 'Version three')
  assert.equal((await customer(path + '/delivery')).toString(), 'Version three')
  assert.equal(
    (await admin('admin/overview')).audit.filter((row) => row.action === 'Certificate issued').length,
    3,
  )
  const basic = (
    await customer(
      'orders',
      { ...premium, plan: 'standard', quoteCents: 15, quoteHours: 24, certificate: false },
      201,
    )
  ).order
  await admin('admin/settings', { certificates: { standard: true } })
  await pay(admin, basic)
  const completed = operator('deliver', String(basic.id), replacement)
  assert.equal(completed.status, 'completed')
  assert.equal(completed.certificateId, null)
  await customer('orders/' + basic.id + '/certificate', undefined, 404)
})

test('proposals and staff quotes validate scope, time zone, deadlines, budgets, certificate eligibility and consent', async (t) => {
  const { customer, admin, guest } = await fixture(t)
  const submit = (patch, status = 400) => customer('proposals', { ...proposal, ...patch }, status)
  await guest('proposals', proposal, 401)
  for (const patch of [
    { acceptedRules: false },
    { requestType: 'premium' },
    { scope: ' ' },
    { direction: 'fa-fa' },
    { timeZone: 'Invalid/Timezone' },
    { deadline: new Date(0).toISOString() },
    { deadline: new Date(Date.now() + 6 * 365 * 86400000).toISOString() },
    { budgetCents: 1.5 },
    { budgetCents: -1 },
    { budgetCents: 100000001 },
    { budgetRials: 1000, budgetCents: null },
    { paymentCurrency: 'IRR', budgetCents: 1, budgetRials: 2 },
    { paymentCurrency: 'IRR', budgetCents: null, budgetRials: 1.5 },
    { paymentCurrency: 'IRR', budgetCents: null, budgetRials: -1 },
    { paymentCurrency: 'IRR', budgetCents: null, budgetRials: 1e17 },
    { certificate: 'true' },
    { fileName: 'sample.txt' },
    { ...file('test'), fileName: '../test.txt' },
  ])
    await submit(patch)
  await submit({ consentVersion: 0 }, 409)
  await admin('admin/settings', { ordersOpen: false })
  await submit({}, 403)
  await admin('admin/settings', { ordersOpen: true, certificates: { custom: false } })
  await submit({}, 409)
  const { proposal: pending } = await submit({ certificate: false, budgetCents: null }, 201)
  const review = (patch, status = 400) =>
    admin('admin/proposals/' + pending.id, { ...quote, quoteCertificate: false, ...patch }, status)
  await review({ quoteCertificate: true }, 409)
  for (const patch of [
    { action: 'accept' },
    { quoteCents: 1.5 },
    { quoteCents: 0 },
    { quoteHours: 0 },
    { quoteHours: 43801 },
    { quoteHours: 1.5 },
    { quoteCertificate: 'yes' },
    { quoteNotes: 'x'.repeat(4001) },
  ])
    await review(patch)
  const { proposal: declined } = await review({ action: 'decline', quoteNotes: 'Unavailable' }, 200)
  assert.equal(declined.status, 'declined')
  assert.equal(declined.quoteCents, null)
  await customer('proposals/' + pending.id + '/accept', { ...consent, revision: declined.revision }, 409)
  await review({ revision: declined.revision }, 409)
  assert.deepEqual((await customer('orders')).orders, [])
})

test('a request without a file needs a current, accepted staff quote before a manual payment link can be assigned', async (t) => {
  const { customer, other, admin } = await fixture(t)
  const paymentUrl = 'https://example.org/pay/order'
  const { proposal: pending } = await customer(
    'proposals',
    { ...proposal, paymentUrl, status: 'accepted', quoteCents: 1 },
    201,
  )
  const path = 'proposals/' + pending.id
  const accept = (patch, status) =>
    customer(path + '/accept', { ...consent, revision: pending.revision, ...patch }, status)
  assert.equal(pending.status, 'pending')
  assert.equal(pending.fileName, null)
  assert.equal(pending.referencePrice, null)
  assert.equal(pending.referenceHours, null)
  assert.equal(pending.orderId, null)
  assert.equal(pending.quoteCents, null)
  assert.equal(pending.timeZone, 'Asia/Tehran')
  assert.equal(pending.deadline, proposal.deadline)
  assert.equal(pending.budgetCents, 12000)
  assert.equal(pending.consentVersion, 1)
  assert.ok(Date.parse(pending.consentAt))
  await customer(path + '/file', undefined, 404)
  await accept({}, 409)
  await customer('admin/' + path, quote, 403)
  await customer('admin/proposals', undefined, 403)
  assert.deepEqual((await other('proposals')).proposals, [])
  const { proposal: first } = await admin('admin/' + path, quote)
  assert.equal(first.status, 'quoted')
  await admin('admin/' + path, quote, 409)
  const { proposal: second } = await admin('admin/' + path, {
    ...quote,
    revision: first.revision,
    quoteCents: 13250,
    quoteHours: 24,
    quoteCertificate: false,
  })
  const revision = second.revision
  await accept({ revision: first.revision }, 409)
  await other(path + '/accept', { ...consent, revision }, 404)
  await accept({ revision, acceptedRules: false }, 400)
  await admin('admin/settings', { ordersOpen: false })
  await accept({ revision }, 403)
  await admin('admin/settings', { ordersOpen: true, rulesEn: 'Updated terms' })
  await accept({ revision }, 409)
  assert.deepEqual((await customer('orders')).orders, [])
  assert.deepEqual((await admin('admin/overview')).orders, [])
  const { order } = await accept(
    {
      revision,
      consentVersion: 2,
      quoteCents: 1,
      quoteHours: 1,
      quoteCertificate: true,
      paymentStatus: 'paid',
      paymentUrl,
    },
    200,
  )
  assert.equal(order.plan, 'custom')
  assert.equal(order.proposalId, pending.id)
  assert.equal(order.price, 132.5)
  assert.equal(order.estimatedHours, 24)
  assert.equal(order.certificate, 0)
  assert.equal(order.consentVersion, 2)
  assert.equal(order.hasSource, 0)
  assert.equal(order.paymentStatus, 'unpaid')
  assert.equal(order.paymentUrl, null)
  await customer('orders/' + order.id + '/file', undefined, 404)
  const accepted = (await customer('proposals')).proposals[0]
  assert.equal(accepted.orderId, order.id)
  assert.equal(accepted.consentVersion, 1)
  assert.equal(accepted.status, 'accepted')
  await accept({ revision: accepted.revision, consentVersion: 2 }, 409)
  await admin('admin/' + path, { ...quote, revision: accepted.revision }, 409)
  const pay = 'admin/orders/' + order.id
  await customer(pay, { paymentUrl }, 403)
  await admin(pay, { paymentUrl: 'http://example.org/pay' }, 400)
  await admin(pay, { paymentUrl, revision: order.revision })
  const orders = (await customer('orders')).orders
  assert.equal(orders.length, 1)
  assert.equal(orders[0].paymentUrl, null)
  assert.equal(orders[0].paymentHost, 'example.org')
  assert.equal(orders[0].paymentStatus, 'unpaid')
  assert.deepEqual((await other('orders')).orders, [])
})

test('urgent source and delivery access stay private across quote acceptance, with one order per proposal', async (t) => {
  const { admin, guest, customer, other, db } = await fixture(t)
  const { proposal: pending } = await customer(
    'proposals',
    {
      ...proposal,
      ...document,
      requestType: 'urgent',
      organization: '',
      words: 9000,
      referenceHours: 1,
    },
    201,
  )
  const path = 'proposals/' + pending.id
  assert.equal(pending.words, 3)
  assert.equal(pending.referencePrice, 0.15)
  assert.equal(pending.referenceHours, 24)
  assert.deepEqual((await admin('admin/proposals')).proposals, [pending])
  assert.ok(!Object.hasOwn(pending, 'source'))
  const checkFile = async (url) => {
    assert.equal((await customer(url)).toString(), 'سه واژه فارسی')
    assert.deepEqual(await admin('admin/' + url), await customer(url))
    await other(url, undefined, 404)
    await other('admin/' + url, undefined, 403)
    await guest(url, undefined, 401)
  }
  await checkFile(path + '/file')
  const { proposal: reviewed } = await admin('admin/' + path, quote)
  assert.ok(!Object.hasOwn(reviewed, 'reviewerId'))
  const accept = { ...consent, revision: reviewed.revision }
  const { order } = await customer(path + '/accept', accept)
  await customer(path + '/accept', accept, 409)
  assert.equal(order.hasSource, 1)
  assert.equal(order.certificate, 1)
  assert.equal(order.price, 145.5)
  assert.equal(order.estimatedHours, 28)
  assert.equal(db.prepare('SELECT source FROM proposals WHERE id=?').get(pending.id).source, null)
  await checkFile(path + '/file')
  const url = 'orders/' + order.id
  await checkFile(url + '/file')
  const paid = await pay(admin, order)
  const { order: completed } = await admin('admin/' + url + '/delivery', {
    ...file('Three Persian words'),
    revision: paid.revision,
  })
  assert.equal((await customer(url + '/delivery')).toString(), 'Three Persian words')
  checkCertificate(await customer(url + '/certificate'), completed, 'Three Persian words')
  await other(url + '/delivery', undefined, 404)
  await other(url + '/certificate', undefined, 404)
})

test('language prices are directional, include Custom references and require fresh, exact euro terms', async (t) => {
  const { guest, admin, customer } = await fixture(t)
  const data = {
    ...consent,
    ...file('word '.repeat(101)),
    plan: 'standard',
    direction: 'fr-ja',
    paymentCurrency: 'EUR',
    baseCurrency: 'EUR',
    quoteCents: 606,
    quoteHours: 24,
    certificate: false,
  }
  assert.equal((await guest('estimate', data)).price, 6.06)
  await guest('estimate', { ...data, direction: 'fr-other', targetName: '日本語' }, 400)
  await customer('orders', { ...data, paymentCurrency: 'USD' }, 400)
  await customer('orders', { ...data, baseCurrency: 'USD' }, 409)
  await customer(
    'orders',
    { ...data, quoteCents: 505, price: 5.05, languagePricing: { pairs: { 'fr-ja': 100 } } },
    409,
  )
  const old = (await customer('orders', data, 201)).order
  const edit = { source: { fr: 110 }, target: { ja: 120 }, pairs: { 'fr-ja': 135 } }
  await customer('admin/settings', { languagePricing: edit }, 403)
  for (const bad of [
    { source: { fr: 0 } },
    { target: { bogus: 100 } },
    { pairs: { 'ja-ja': 150 } },
    { pairs: { 'fr-ja': 600 } },
    { pairs: { 'other-other': 1.5 } },
  ])
    await admin('admin/settings', { revision: 1, languagePricing: { ...edit, ...bad } }, 400)
  const { settings } = await admin('admin/settings', { revision: 1, languagePricing: edit })
  assert.deepEqual(settings.languagePricing, edit)
  assert.equal(settings.rulesVersion, 1)
  await admin('admin/settings', { revision: 1, languagePricing: edit }, 409)
  await customer('orders', data, 409)
  assert.equal((await guest('estimate', data)).price, 6.82)
  assert.equal((await guest('estimate', { ...data, direction: 'ja-fr' })).price, 5.05)
  assert.equal((await guest('estimate', { ...data, direction: 'fr-pt' })).price, 5.56)
  const { order } = await customer('orders', { ...data, paymentCurrency: 'IRR', quoteCents: 682 }, 201)
  assert.equal(order.baseCurrency, 'EUR')
  assert.equal(order.paymentCurrency, 'IRR')
  assert.equal(order.paymentMethod, 'iran')
  assert.equal(order.price, 6.82)
  assert.equal(order.paymentMinor, null)
  assert.equal(JSON.parse(order.pricingSnapshot).pairPercent, 135)
  assert.deepEqual((await customer('orders')).orders[1], old)
  await customer(
    'orders/' + order.id + '/currency',
    { revision: 1, language: 'en', currency: 'EUR' },
    409,
  )
  const { proposal: custom } = await customer(
    'proposals',
    {
      ...proposal,
      ...file('word '.repeat(101)),
      direction: 'fr-ja',
      paymentCurrency: 'IRR',
      budgetCents: null,
      budgetRials: 321,
    },
    201,
  )
  assert.equal(custom.referencePrice, 6.82)
  assert.equal(custom.baseCurrency, 'EUR')
  assert.equal(custom.paymentCurrency, 'IRR')
})

test('old dollar terms stay distinct from an explicitly quoted euro invoice', async (t) => {
  const { db, admin, customer } = await fixture(t)
  const buyer = db.prepare("SELECT id FROM users WHERE name='customer'").get()
  db.prepare(
    `INSERT INTO orders(userId,fileName,source,direction,plan,notes,words,price,baseCurrency,paymentCurrency)
 VALUES(?,'legacy.txt',X'41','en-fa','standard','',200,10,'USD','EUR')`,
  ).run(buyer.id)
  const request = { revision: 1, paymentUrl: 'https://www.paypal.com/invoice/p/fixture' }
  await admin('admin/orders/1', request, 400)
  const invoice = {
    ...request,
    paymentCurrency: 'EUR',
    paymentMethod: 'international',
    paymentRate: null,
    paymentMinor: 951,
    providerConfirmed: true,
  }
  await admin('admin/orders/1', invoice)
  const { order } = await customer('orders/1/payment')
  assert.equal(order.baseCurrency, 'USD')
  assert.equal(order.price, 10)
  assert.equal(order.paymentMinor, 951)
  assert.equal(order.paymentCurrency, 'EUR')
  const verify = {
    revision: 2,
    paymentStatus: 'paid',
    verified: true,
    verifiedMethod: 'international',
    verifiedCurrency: 'EUR',
    verifiedMinor: 951,
    paymentReference: 'legacy-euro-001',
  }
  await admin('admin/orders/1', { ...verify, verifiedMinor: 1000 }, 400)
  await admin('admin/orders/1', verify)
  const event = (await customer('orders/1/payment')).events[0]
  assert.equal(event.amountCents, 1000)
  assert.equal(event.baseCurrency, 'USD')
  assert.equal(event.currency, 'EUR')
  assert.equal(event.amountMinor, 951)
})
