import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { paymentRulesEn, paymentRulesFa } from '../shared/content.js'
import { paymentFaqEn, paymentFaqFa } from '../shared/home.js'
import { openDatabase } from './db.mjs'
import { setSession } from './auth.mjs'
import { createApp } from './index.mjs'

// Synthetic rates and example-domain checkout fixtures. Never follow the provider redirect.
const euro = { EUR: '1' }
const rates = { ...euro, IRR: null }
const link = (slug) => 'https://payments.example.org/order/' + slug
const consent = { acceptedRules: true, consentVersion: 1 }
const document = {
  ...consent,
  fileName: 'source.txt',
  base64: Buffer.from('text '.repeat(250)).toString('base64'),
  direction: 'en-fa',
  plan: 'standard',
  quoteCents: 1250,
  quoteHours: 24,
  certificate: false,
}

function terms(code, minor, rate = rates[code]) {
  return {
    paymentCurrency: code,
    paymentMinor: minor,
    paymentMethod: code === 'IRR' ? 'iran' : 'international',
    paymentRate: rate,
    providerConfirmed: true,
    paymentUrl: link(code),
  }
}

function verification(quote, reference, refund = false) {
  return {
    paymentStatus: refund ? 'refunded' : 'paid',
    [refund ? 'refundReference' : 'paymentReference']: reference,
    verified: true,
    verifiedCurrency: quote.paymentCurrency,
    verifiedMethod: quote.paymentMethod,
    verifiedMinor: quote.paymentMinor,
  }
}

async function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-currencies-'))
  const db = openDatabase(directory)
  const server = createApp({ directory })
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  function client(name) {
    let cookie = ''
    if (name) {
      const id = db
        .prepare("INSERT INTO users(name,email,salt,passwordHash,admin) VALUES(?,?,X'00',X'00',?)")
        .run(name, name + '@example.org', Number(name === 'admin')).lastInsertRowid
      setSession(
        db,
        { headers: {}, socket: {} },
        {
          setHeader: (_, v) => {
            cookie = v.split(';')[0]
          },
        },
        id,
      )
    }
    return async (path, body, expected = 200) => {
      const method = body === undefined ? 'GET' : path.startsWith('admin/') ? 'PATCH' : 'POST'
      const res = await fetch(base + path, {
        method,
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'manual',
      })
      assert.equal(res.headers.get('cache-control'), 'no-store')
      if (res.status === 302) {
        assert.equal(res.status, expected)
        assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
        return res.headers.get('location')
      }
      assert.equal(res.headers.has('location'), false)
      const result = await res.json()
      assert.equal(res.status, expected, [method, path, result.error].join(' '))
      return result
    }
  }
  const admin = client('admin'),
    customer = client('owner')
  const patch = (id, revision, body, status) =>
    admin('admin/orders/' + id, { revision, ...body }, status)
  const configure = (currencies, revision = 1, status) =>
    admin('admin/settings', { revision, currencies }, status)
  return { db, admin, customer, guest: client(), other: client('other'), patch, configure }
}

test('region is independent of language and immutable, staff may enable domestic quotes, customer requests deduplicate', async (t) => {
  const { admin, customer, guest, other, patch, configure } = await setup(t)
  assert.deepEqual((await guest('settings')).settings.currencies, rates)
  await customer('admin/settings', { currencies: euro }, 403)
  for (const bad of [
    null,
    [],
    {},
    { USD: '1' },
    { EUR: '2' },
    { ...euro, USD: '1' },
    { ...euro, JPY: null },
    { ...euro, IRR: 2 },
    { ...euro, IRR: '0' },
    { ...euro, IRR: '0.9123456789123' },
  ])
    await configure(bad, 1, 400)
  for (const code of ['USD', 'GBP', 'JPY', 'IRT', 'invalid', null])
    await customer('orders', { ...document, paymentCurrency: code }, 400)
  const { order } = await customer(
    'orders',
    { ...document, paymentMethod: 'iran', paymentMinor: 1 },
    201,
  )
  assert.equal(order.price, 12.5)
  assert.equal(order.baseCurrency, 'EUR')
  assert.equal(order.paymentCurrency, 'EUR')
  assert.equal(order.paymentMethod, 'international')
  assert.equal(order.paymentMinor, null)
  await customer('orders/1/currency', { currency: 'IRR', revision: 1, language: 'fa' }, 409)
  await configure(euro)
  const domestic = await customer(
    'orders',
    { ...document, direction: 'en-es', paymentCurrency: 'IRR' },
    201,
  )
  assert.equal(domestic.order.paymentMethod, 'iran')
  const path = 'orders/2/currency'
  const request = { currency: 'IRR', revision: 1, language: 'en' }
  await guest(path, request, 401)
  await other(path, request, 404)
  await customer(path, { ...request, currency: 'USD' }, 400)
  await customer(path, { ...request, currency: 'EUR' }, 409)
  const requested = await customer(path, request)
  assert.equal(requested.order.paymentCurrency, 'IRR')
  assert.ok(requested.ticketId)
  assert.equal((await customer(path, request)).ticketId, requested.ticketId)
  assert.equal((await customer('orders/2/payment')).events.length, 1)
  const { tickets } = await customer('tickets')
  assert.equal(tickets.length, 1)
  assert.match(tickets[0].messages.at(-1).body, /IRR/)
  const quote = terms('IRR', 1234567)
  await patch(2, 1, quote, 409)
  await configure(rates, 2)
  await configure(euro, 2, 409)
  assert.deepEqual((await admin('admin/orders/2/payment')).currencies, rates)
  await patch(2, 1, quote)
  assert.equal((await customer('tickets')).tickets[0].status, 'closed')
  await customer(path, { ...request, revision: 2 }, 409)
})

test('fixed EUR and IRR charges use the exact settlement units, reject mismatches and duplicate references', async (t) => {
  const { customer, admin, patch, configure } = await setup(t)
  const synthetic = { ...euro, IRR: '100001' }
  await configure(synthetic)
  for (const [code, minor] of [
    ['EUR', 1250],
    ['IRR', 1250013],
  ]) {
    const {
      order: { id },
    } = await customer('orders', { ...document, paymentCurrency: code }, 201)
    const quote = terms(code, minor, synthetic[code])
    for (const wrong of [
      { paymentMinor: minor - 1 },
      { paymentCurrency: 'USD' },
      { paymentRate: null },
      { providerConfirmed: false },
    ])
      await patch(id, 1, { ...quote, ...wrong }, 409)
    await patch(id, 1, quote)
    const path = 'orders/' + id + '/payment'
    const linked = await customer(path)
    assert.equal(linked.order.paymentMinor, minor)
    assert.equal(linked.order.paymentUrl, null)
    assert.equal(linked.order.paymentRate, synthetic[code])
    assert.equal(linked.order.price, 12.5)
    assert.equal((await admin('admin/' + path)).order.paymentUrl, quote.paymentUrl)
    const paid = verification(quote, code + '-transaction')
    if (code !== 'EUR') await patch(id, 2, { ...paid, paymentReference: 'eur-TRANSACTION' }, 409)
    await patch(id, 2, paid)
    const receipt = await customer(path)
    assert.equal(receipt.order.paymentStatus, 'paid')
    assert.equal(receipt.order.paymentMinor, minor)
    assert.equal(receipt.order.paymentReference, paid.paymentReference)
    assert.deepEqual(
      receipt.events.map((e) => e.kind),
      ['paid', 'assigned'],
    )
    for (const event of receipt.events) {
      assert.equal(event.baseCurrency, 'EUR')
      assert.equal(event.amountCents, 1250)
      assert.equal(event.currency, code)
      assert.equal(event.amountMinor, minor)
      assert.equal(event.method, quote.paymentMethod)
      assert.equal(event.rate, synthetic[code])
    }
  }
})

test('rate revisions affect only fresh quotes, replacement and removal invalidate previous checkout URLs', async (t) => {
  const { customer, patch, configure } = await setup(t)
  await customer('orders', { ...document, paymentCurrency: 'IRR' }, 201)
  await configure({ ...euro, IRR: '101' })
  await configure({ ...euro, IRR: '120' }, 2)
  const stale = terms('IRR', 1263, '101')
  const current = terms('IRR', 1500, '120')
  await patch(1, 1, stale, 409)
  await patch(1, 1, current)
  await configure({ ...euro, IRR: '101' }, 3)
  assert.equal(await customer('orders/1/pay/2', undefined, 302), current.paymentUrl)
  const replacement = link('new-rial')
  await patch(1, 2, { ...stale, paymentUrl: replacement }, 409)
  await patch(1, 2, { ...current, paymentUrl: replacement })
  await customer('orders/1/pay/2', undefined, 409)
  assert.equal(await customer('orders/1/pay/3', undefined, 302), replacement)
  const cleared = await patch(1, 3, { paymentUrl: null })
  assert.equal(cleared.order.paymentMinor, null)
  assert.equal(cleared.order.paymentRate, null)
  await customer('orders/1/pay/3', undefined, 409)
  await patch(1, 4, stale, 409)
  await patch(1, 4, { ...stale, paymentUrl: link('fresh') })
  const { events } = await customer('orders/1/payment')
  assert.deepEqual(
    events.map((e) => [e.kind, e.amountMinor, e.rate]),
    [
      ['assigned', 1263, '101'],
      ['removed', 1500, '120'],
      ['replaced', 1500, '120'],
      ['assigned', 1500, '120'],
    ],
  )
})

test('old charges remain payable and refundable until link removal, then require a fresh euro quote', async (t) => {
  const { db, customer, patch } = await setup(t)
  const insert = db.prepare(
    "INSERT INTO orders(userId,fileName,source,direction,plan,notes,words,price,baseCurrency,paymentCurrency,paymentMethod,paymentMinor,paymentRate,paymentUrl) VALUES(2,'old.txt',X'01','en-fa','standard','',3,12.5,'USD',?,'international',?,?,?)",
  )
  const legacy = { USD: '1', JPY: '101', KWD: '0.333', EUR: '0.80' }
  const settings = JSON.parse(db.prepare('SELECT data FROM settings').get().data)
  db.prepare('UPDATE settings SET data=?').run(JSON.stringify({ ...settings, legacyCurrencies: legacy }))
  for (const [code, minor] of [
    ['USD', 1250],
    ['JPY', 1263],
    ['KWD', 4163],
  ]) {
    const { lastInsertRowid: id } = insert.run(code, minor, legacy[code], link(code))
    const quote = terms(code, minor, legacy[code])
    assert.equal(await customer('orders/' + id + '/pay/1', undefined, 302), link(code))
    await patch(id, 1, { ...quote, paymentUrl: link('new-' + id) }, 409)
    await patch(id, 1, verification(quote, code + '-transaction'))
    await patch(id, 2, verification(quote, code + '-refund', true))
    const { order, events } = await customer('orders/' + id + '/payment')
    assert.equal(order.paymentMinor, minor)
    assert.equal(order.paymentCurrency, code)
    assert.ok(
      events.every((e) => e.baseCurrency === 'USD' && e.currency === code && e.amountMinor === minor),
    )
  }
  const { lastInsertRowid: id } = insert.run('USD', 1250, '1', link('old'))
  const cleared = await patch(id, 1, { paymentUrl: null })
  assert.equal(cleared.order.baseCurrency, 'USD')
  assert.equal(cleared.order.paymentCurrency, 'EUR')
  assert.equal(cleared.order.paymentMinor, null)
  await patch(id, 2, { paymentUrl: link('exact') }, 400)
  await patch(id, 2, terms('EUR', 1000, '0.80'), 409)
  const termsEUR = terms('EUR', 1138, null)
  await patch(id, 2, termsEUR)
  await patch(
    id,
    3,
    { verified: true, verifiedCents: 1138, paymentStatus: 'paid', paymentReference: 'legacy' },
    400,
  )
  await patch(id, 3, verification(termsEUR, 'legacy'))
  const { order } = await customer('orders/' + id + '/payment')
  assert.equal(order.paymentRate, null)
  assert.equal(order.paymentCurrency, 'EUR')
  assert.equal(order.paymentMinor, 1138)
})

test('Custom keeps the chosen domestic route, staff quote exact rials, disabled checkout still permits verification and full refund', async (t) => {
  const { customer, admin, guest, other, patch, configure } = await setup(t)
  // Individual rial quotes are the default on a fresh installation.
  const { proposal } = await customer(
    'proposals',
    {
      ...consent,
      requestType: 'urgent',
      scope: 'Translate a training guide',
      timeZone: 'Asia/Tehran',
      deadline: new Date(Date.now() + 7 * 86400000).toISOString(),
      direction: 'fa-en',
      budgetRials: 12345678901,
      certificate: true,
      paymentCurrency: 'IRR',
    },
    201,
  )
  assert.equal(proposal.paymentCurrency, 'IRR')
  assert.equal(proposal.budgetRials, 12345678901)
  assert.equal(proposal.budgetCents, null)
  const { proposal: reviewed } = await admin('admin/proposals/1', {
    revision: proposal.revision,
    action: 'quote',
    quoteHours: 12,
    quoteCertificate: true,
    quoteCents: 1250,
  })
  await customer(
    'proposals/1/accept',
    { ...consent, revision: reviewed.revision, paymentCurrency: 'USD' },
    409,
  )
  const { order } = await customer('proposals/1/accept', {
    ...consent,
    revision: reviewed.revision,
    paymentCurrency: 'IRR',
    paymentMinor: 1,
    paymentUrl: link('ignored'),
  })
  assert.equal(order.paymentCurrency, 'IRR')
  assert.equal(order.paymentMethod, 'iran')
  assert.equal(order.paymentMinor, null)
  assert.equal(order.price, 12.5)
  const quote = terms('IRR', 1234567)
  await customer('admin/orders/1', { revision: 1, ...quote }, 403)
  await patch(1, 1, { ...quote, paymentUrl: 'http://payments.example.org/unsafe' }, 400)
  for (const paymentUrl of [
    'https://paypal.me/person',
    'https://www.paypal.com/invoice/123',
    'https://py.pl/abc',
  ])
    await patch(1, 1, { ...quote, paymentUrl }, 400)
  for (const paymentMinor of [0, -10, 1234.5, '1234567', Number.MAX_SAFE_INTEGER + 1]) {
    await patch(1, 1, { ...quote, paymentMinor }, 400)
  }
  for (const wrong of [
    { paymentCurrency: 'USD' },
    { paymentMethod: 'international' },
    { paymentRate: '1' },
    { providerConfirmed: undefined },
    { providerConfirmed: 'true' },
  ])
    await patch(1, 1, { ...quote, ...wrong }, 409)
  await patch(1, 1, quote)
  const path = 'orders/1/payment'
  const checkout = 'orders/1/pay/2'
  await guest(checkout, undefined, 401)
  await other(path, undefined, 404)
  await other(checkout, undefined, 404)
  await other('orders/1/report', { revision: 2, reference: 'foreign-report' }, 404)
  assert.equal(await customer(checkout, undefined, 302), quote.paymentUrl)
  await patch(1, 2, { ...quote, paymentMinor: 1234568, paymentUrl: link('replacement') }, 409)
  await configure(euro, 1)
  await customer(checkout, undefined, 409)
  await patch(1, 2, { ...quote, paymentUrl: link('replacement') }, 409)
  const { order: reported } = await customer('orders/1/report', {
    revision: 2,
    reference: 'IRR-receipt-۱',
    paymentMinor: 1,
    paymentCurrency: 'USD',
    paymentStatus: 'paid',
  })
  assert.equal(reported.paymentStatus, 'unpaid')
  assert.equal(reported.paymentMinor, 1234567)
  assert.equal(reported.paymentReport, 'IRR-receipt-1')
  const paid = verification(quote, 'IRR-transaction')
  const refund = verification(quote, 'IRR-refund', true)
  const mismatches = [
    { verified: false },
    { verifiedMethod: 'international' },
    { verifiedCurrency: 'USD' },
    { verifiedMinor: 123456 },
    { verifiedMinor: '1234567' },
    { verifiedCents: 1250 },
  ]
  for (const wrong of mismatches) await patch(1, 3, { ...paid, ...wrong }, 400)
  await patch(1, 3, paid)
  await patch(1, 3, paid, 409)
  const { order: receipt } = await customer(path)
  assert.equal(receipt.paymentReference, paid.paymentReference)
  assert.equal(receipt.paymentStatus, 'paid')
  assert.equal(receipt.paymentCurrency, 'IRR')
  assert.equal(receipt.paymentRate, null)
  assert.equal(receipt.paymentMinor, 1234567)
  assert.equal(receipt.paymentUrl, null)
  for (const wrong of mismatches) await patch(1, 4, { ...refund, ...wrong }, 400)
  await patch(1, 4, { ...refund, refundReference: 'irr-TRANSACTION' }, 409)
  await patch(1, 4, refund)
  await patch(1, 4, refund, 409)
  await configure({ ...euro, IRR: '12345' }, 2)
  await customer('orders/1/pay/5', undefined, 409)
  const { order: refunded, events } = await customer(path)
  assert.equal(refunded.paymentStatus, 'refunded')
  assert.equal(refunded.refundReference, refund.refundReference)
  assert.equal(refunded.paymentMinor, 1234567)
  assert.equal(refunded.paymentMethod, 'iran')
  assert.deepEqual(
    events.map((e) => e.kind),
    ['refunded', 'paid', 'reported', 'assigned'],
  )
  for (const e of events) {
    assert.equal(e.currency, 'IRR')
    assert.equal(e.amountMinor, 1234567)
    assert.equal(e.method, 'iran')
    assert.equal(e.rate, null)
  }
})

test('migration backfills only locked USD orders and historical balances exactly once', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nava-currency-upgrade-'))
  let db = openDatabase(directory)
  t.after(() => {
    if (db.isOpen) db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  // Recreate the last single-currency schema inside the disposable test database.
  db.exec(`
    ALTER TABLE proposals DROP COLUMN paymentCurrency;
    ALTER TABLE orders DROP COLUMN paymentCurrency;
    ALTER TABLE orders DROP COLUMN paymentMethod;
    ALTER TABLE orders DROP COLUMN paymentMinor;
    ALTER TABLE orders DROP COLUMN paymentRate;
    ALTER TABLE paymentEvents DROP COLUMN currency;
    ALTER TABLE paymentEvents DROP COLUMN method;
    ALTER TABLE paymentEvents DROP COLUMN amountMinor;
    ALTER TABLE paymentEvents DROP COLUMN rate;
    INSERT INTO users(name,email,salt,passwordHash,admin,consentVersion)
      VALUES('Staff','staff@example.org',X'01',X'02',1,1);
    INSERT INTO orders(userId,fileName,source,direction,plan,notes,words,price,consentVersion,paymentStatus,paymentUrl,revision) VALUES
      (1,'open.txt',X'01','en-fa','professional','',3,0.24,1,'unpaid',NULL,1),
      (1,'linked.txt',X'02','fa-en','express','',7,0.84,1,'unpaid','https://payments.example.org/existing',2),
      (1,'paid.txt',X'03','en-fa','standard','',100,29.29,1,'paid',NULL,3),
      (1,'refunded.txt',X'04','fa-en','premium','',5,0.8,1,'refunded',NULL,4);
    INSERT INTO paymentEvents(orderId,actorId,createdAt,amountCents,kind) VALUES
      (2,1,'2025-01-01',84,'assigned'),
      (3,1,'2025-01-02',2929,'paid'),
      (4,1,'2025-01-03',80,'refunded');
  `)
  const settings = JSON.parse(db.prepare('SELECT data FROM settings').get().data)
  delete settings.currencies
  delete settings.currencyVersion
  settings.rulesEn = 'Office policy. Prices are in US dollars.'
  settings.rulesFa = 'قوانین دفتر. قیمت‌ها به دلار آمریکا هستند.'
  settings.faqEn = [['Opening hours?', 'Weekdays']]
  settings.faqFa = [['روز کاری؟', 'شنبه']]
  settings.cents.standard = 6
  db.prepare('UPDATE settings SET data=?').run(JSON.stringify(settings))
  db.prepare('UPDATE rulesHistory SET rulesEn=?,rulesFa=? WHERE version=1').run(
    settings.rulesEn,
    settings.rulesFa,
  )
  const snapshot = () =>
    db
      .prepare(
        'SELECT id,source,price,consentVersion,paymentUrl,paymentStatus,revision FROM orders ORDER BY id',
      )
      .all()
  const original = snapshot()
  for (let i = 0; i < 2; i++) {
    db.close()
    db = openDatabase(directory)
    assert.deepEqual(snapshot(), original)
    assert.equal(db.prepare('SELECT admin FROM users').get().admin, 1)
    const migrated = JSON.parse(db.prepare('SELECT data FROM settings').get().data)
    assert.deepEqual(migrated.currencies, rates)
    assert.equal(migrated.cents.standard, 6)
    assert.equal(migrated.rulesVersion, 2)
    assert.equal(migrated.revision, settings.revision + 1)
    assert.ok(migrated.rulesEn.includes(paymentRulesEn))
    assert.ok(migrated.rulesFa.includes(paymentRulesFa))
    assert.deepEqual(migrated.faqEn, [...settings.faqEn, ...paymentFaqEn])
    assert.deepEqual(migrated.faqFa, [...settings.faqFa, ...paymentFaqFa])
    const history = db.prepare('SELECT * FROM rulesHistory ORDER BY version').all()
    assert.deepEqual(
      history.map((r) => [r.rulesEn, r.rulesFa]),
      [
        [settings.rulesEn, settings.rulesFa],
        [migrated.rulesEn, migrated.rulesFa],
      ],
    )
    const orders = db.prepare('SELECT * FROM orders ORDER BY id').all()
    assert.deepEqual(
      orders.map((o) => o.paymentMinor),
      [null, 84, 2929, 80],
    )
    assert.deepEqual(
      orders.map((o) => o.paymentRate),
      [null, '1', '1', '1'],
    )
    assert.ok(orders.every((o) => o.paymentCurrency === 'USD' && o.paymentMethod === 'international'))
    const events = db.prepare('SELECT * FROM paymentEvents ORDER BY id').all()
    assert.deepEqual(
      events.map((e) => e.amountMinor),
      [84, 2929, 80],
    )
    assert.ok(
      events.every((e) => e.currency === 'USD' && e.method === 'international' && e.rate === '1'),
    )
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  }
})

test('euro upgrade preserves prior quotes, links, consent and edits on repeated startup', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nava-euro-upgrade-'))
  let db = openDatabase(directory)
  t.after(() => {
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const settings = () => JSON.parse(db.prepare('SELECT data FROM settings').get().data)
  const original = settings()
  for (const key of ['languagePricing', 'legacyCurrencies', 'baseCurrency', 'euroVersion'])
    delete original[key]
  original.currencies = { USD: '1', EUR: '0.92', IRR: '800000' }
  original.cents.standard = 7
  original.rulesEn = 'Custom policy for our team.'
  original.rulesFa = 'شرایط ویژه نوا'
  db.prepare('UPDATE settings SET data=?').run(JSON.stringify(original))
  db.prepare('UPDATE rulesHistory SET rulesEn=?,rulesFa=? WHERE version=1').run(
    original.rulesEn,
    original.rulesFa,
  )
  db.exec(`INSERT INTO users (name,email,salt,passwordHash,admin,consentVersion) VALUES('Staff','team@example.org',X'00',X'00',1,1);
 INSERT INTO orders (userId,fileName,source,direction,plan,notes,words,price,consentVersion,baseCurrency,paymentCurrency,paymentMethod,paymentUrl,paymentMinor,paymentRate)
 VALUES(1,'first.txt',X'01','en-fa','standard','',100,7,1,'USD','USD','international',NULL,NULL,NULL),
 (1,'second.txt',X'02','fa-en','standard','',200,14,1,'USD','EUR','international','https://example.org/invoice/2',1288,'0.92'),
 (1,'third.txt',X'03','fr-fa','standard','',200,14,1,'USD','IRR','iran',NULL,NULL,NULL)`)
  const orders = () =>
    db
      .prepare('SELECT * FROM orders ORDER BY id')
      .all()
      .map((row) => ({ ...row }))
  const [open, linked, domestic] = orders()
  for (let n = 0; n < 2; n++) {
    db.close()
    db = openDatabase(directory)
    const s = settings()
    assert.equal(s.baseCurrency, 'EUR')
    assert.deepEqual(s.currencies, rates)
    assert.deepEqual(s.legacyCurrencies, original.currencies)
    assert.equal(s.cents.standard, 7)
    assert.equal(s.rulesVersion, 2)
    assert.equal(s.revision, 2)
    assert.ok(s.rulesEn.includes(original.rulesEn) && s.rulesFa.includes(original.rulesFa))
    assert.equal(db.prepare('SELECT count(*) n FROM rulesHistory').get().n, 2)
    assert.equal(
      db.prepare('SELECT rulesEn FROM rulesHistory WHERE version=1').get().rulesEn,
      original.rulesEn,
    )
    assert.equal(
      db.prepare('SELECT count(*) n FROM users WHERE admin=1 AND consentVersion=1').get().n,
      1,
    )
    assert.deepEqual(orders(), [
      { ...open, paymentCurrency: 'EUR', priorPaymentCurrency: 'USD', revision: open.revision + 1 },
      linked,
      domestic,
    ])
  }
})
