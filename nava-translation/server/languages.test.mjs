import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'
import { languages, pairLabel, parsePair } from '../shared/languages.js'
import { analyze } from './analyze.mjs'
import { setSession } from './auth.mjs'
import { certificatePdf } from './certificate.mjs'
import { openDatabase, siteSettings } from './db.mjs'
import { completeOrder } from './delivery.mjs'
import { setupPlans } from './plan-schema.mjs'
import { proposalApi } from './proposals.mjs'

test('all catalogue languages work in both directions with labels in both interfaces', () => {
  assert.ok(languages.length > 300)
  assert.equal(new Set(languages.map((item) => item.code)).size, languages.length)
  for (const { code, en, fa, native } of languages) {
    assert.ok(en && fa && native)
    const second = code === 'en' ? 'fa' : 'en'
    for (const direction of [code + '-' + second, second + '-' + code]) {
      const pair = parsePair({ direction, sourceName: 'forged', targetName: 'forged' })
      assert.deepEqual(pair, { direction, sourceName: '', targetName: '' })
      assert.ok(pairLabel(pair).includes(en))
      assert.ok(pairLabel(pair, true).includes(fa))
    }
  }
  assert.equal(pairLabel({ direction: 'fr-ja' }), 'French to Japanese')
  assert.equal(pairLabel({ direction: 'fr-ja' }, true), 'فرانسوی به ژاپنی')
  assert.equal(
    pairLabel(
      parsePair({ direction: 'other-other', sourceName: '  Test   dialect', targetName: 'گویش محلی' }),
    ),
    'Test dialect to گویش محلی',
  )
})

test('rejects duplicate, invalid, unavailable and unsafe language names', () => {
  for (const direction of [null, 1, {}, 'fr-xx', 'fr-ja-en', 'en-en', 'other-zh', 'ru-other']) {
    assert.throws(() => parsePair({ direction }), RangeError)
  }
  for (const sourceName of [
    'fr',
    'French',
    'FRANÇAIS',
    'فرانسوی',
    'www.invalid.com',
    'Test\nLang',
    'Test\u202eLang',
    '<b>Language</b>',
    '1234',
    'A'.repeat(41),
  ]) {
    assert.throws(() => parsePair({ direction: 'other-fr', sourceName }), RangeError)
  }
  assert.throws(
    () =>
      parsePair({ direction: 'other-other', sourceName: 'Local dialect', targetName: 'Local-Dialect' }),
    RangeError,
  )
  assert.throws(
    () => parsePair({ direction: 'other-fr', sourceName: 'Test' }, { allowUnlisted: false }),
    RangeError,
  )
  const disabled = { disabledLanguages: ['ja'] }
  assert.throws(() => parsePair({ direction: 'en-ja' }, disabled), RangeError)
  assert.throws(() => parsePair({ direction: 'other-en', sourceName: '日本語' }, disabled), RangeError)
})

test('word analysis segments scripts written without spaces and accepts every source locale', async () => {
  for (const { code } of languages)
    assert.equal(await analyze('test.txt', Buffer.from('word'), code + '-other'), 1)
  for (const [direction, text] of [
    ['ja-en', '私は学生です。'],
    ['th-en', 'สวัสดีประเทศไทย'],
    ['zh_cn-fa', '今天是星期一。'],
  ]) {
    assert.ok((await analyze('test.txt', Buffer.from(text), direction)) > 1)
  }
})

test('certificates include the correct regional and Unicode names as accessible text', () => {
  const sample = {
    id: 1,
    certificateId: 'NAVA-2026-1234',
    certificateAt: '2026-05-01',
    delivery: Buffer.from('private data'),
  }
  for (const pair of [
    { direction: 'fr_fr-ja' },
    { direction: 'ar_ae-zh_cn' },
    { direction: 'other-other', sourceName: '日本語試験', targetName: 'Língua local' },
  ]) {
    const pdf = certificatePdf({ ...sample, ...pair })
    const text = execFileSync('pdftotext', ['-layout', '-', '-'], {
      input: pdf,
      encoding: 'utf8',
      timeout: 5000,
    })
    assert.ok(text.includes(pairLabel(pair)))
    assert.equal(text.includes('private data'), false)
  }
  assert.throws(() => certificatePdf({ ...sample, direction: 'other-fr' }), TypeError)
})

test('the v1 multilingual migration preserves existing custom orders, receipts, files and references', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY);
    INSERT INTO users VALUES (9);
    CREATE TABLE proposals(id INTEGER PRIMARY KEY,userId INTEGER,createdAt TEXT,direction TEXT CHECK(direction IN ('en-fa','fa-en')),
      requestType TEXT,organization TEXT,scope TEXT,deadline TEXT,timeZone TEXT,certificate INTEGER,notes TEXT,words INTEGER,
      consentVersion INTEGER NOT NULL,consentAt TEXT NOT NULL,status TEXT,paymentCurrency TEXT NOT NULL DEFAULT 'USD');
    INSERT INTO proposals VALUES (12,9,'2025-01-01','fa-en','urgent','','Manual','2025-01-02','UTC',1,'',1,7,'2025-01-01','accepted','EUR');
    CREATE TABLE orders(id INTEGER PRIMARY KEY,userId INTEGER,fileName TEXT,source BLOB,hasSource INTEGER GENERATED ALWAYS AS (source IS NOT NULL),
      direction TEXT CHECK(direction IN ('en-fa','fa-en')),plan TEXT,notes TEXT,words INTEGER,price REAL,status TEXT,certificatePdf BLOB,
      consentVersion INTEGER,consentAt TEXT,proposalId INTEGER REFERENCES proposals(id),paymentMinor INTEGER,paymentReference TEXT);
    CREATE UNIQUE INDEX receipt ON orders(paymentReference);
    INSERT INTO orders VALUES (13,9,'source.txt',X'4142','fa-en','custom','Notes',1,7.90,'completed',X'4344',8,'2025-01-02',12,715,'ref');
    CREATE TABLE links(id INTEGER PRIMARY KEY, orderId INTEGER REFERENCES orders(id));
    INSERT INTO links VALUES(1,13);
    PRAGMA foreign_keys=OFF;
    BEGIN IMMEDIATE;`)
  const snapshot = () => [
    db
      .prepare(
        'SELECT id,userId,direction,consentVersion,consentAt,status,paymentCurrency FROM proposals',
      )
      .get(),
    db
      .prepare(
        'SELECT id,source,hasSource,direction,proposalId,paymentMinor,paymentReference,certificatePdf,consentVersion,consentAt FROM orders',
      )
      .get(),
  ]
  const v1 = snapshot()
  setupPlans(db)
  setupPlans(db)
  db.exec('COMMIT;PRAGMA foreign_keys=ON')
  assert.deepEqual(snapshot(), v1)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  assert.deepEqual(
    db
      .prepare('SELECT name FROM sqlite_sequence ORDER BY name')
      .all()
      .map((row) => row.name),
    ['orders', 'proposals'],
  )
  assert.ok(db.prepare("SELECT sql FROM sqlite_schema WHERE name='receipt'").get())
  assert.throws(() => db.exec('UPDATE proposals SET consentAt=NULL'))
  assert.throws(() => db.exec("UPDATE orders SET direction='other-en'"))
  assert.throws(() => db.exec('UPDATE orders SET source=NULL'))
  assert.throws(() => db.exec("UPDATE orders SET source=NULL,purgedAt='2026-01-01'"))
  db.exec("UPDATE orders SET source=NULL,certificatePdf=NULL,purgedAt='2026-01-01'")
  assert.throws(() => completeOrder(db, 9, 13, 'new.txt', Buffer.from('redelivery')), { status: 409 })
})

test('customer proposal retains unlisted names, rechecks language availability and prevents substitution at acceptance', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nava-pairs-'))
  const db = openDatabase(directory)
  t.after(() => {
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  function client(name, admin = false) {
    const user = db
      .prepare(
        "INSERT INTO users(name,email,salt,passwordHash,admin) VALUES(?,?,X'00',X'00',?) RETURNING id,admin",
      )
      .get(name, name + '@example.org', Number(admin))
    let cookie
    setSession(
      db,
      { headers: {}, socket: {} },
      {
        setHeader: (_, value) => {
          cookie = value.split(';')[0]
        },
      },
      user.id,
    )
    return (path, body) => {
      const req = Readable.from([Buffer.from(JSON.stringify(body))])
      req.headers = { cookie }
      req.method = admin ? 'PATCH' : 'POST'
      return proposalApi(db, req, {}, (admin ? '/api/admin' : '/api') + '/proposals' + path, user, admin)
    }
  }
  const customer = client('customer')
  const admin = client('admin', true)
  const settings = siteSettings(db)
  const update = (allowUnlisted) =>
    db.prepare('UPDATE settings SET data=?').run(JSON.stringify({ ...settings, allowUnlisted }))
  const consent = { acceptedRules: true, consentVersion: settings.rulesVersion }
  const pair = { direction: 'other-fr', sourceName: 'گویش محلی' }
  const { proposal } = await customer('', {
    ...consent,
    ...pair,
    scope: 'Translate the guide',
    requestType: 'urgent',
    deadline: new Date(Date.now() + 86400000).toISOString(),
    timeZone: 'UTC',
    certificate: true,
    notes: 'No AI',
    staffOrigin: 1,
    fileName: 'sample.txt',
    base64: Buffer.from('سلام دنیا').toString('base64'),
  })
  assert.equal(proposal.staffOrigin, 0)
  assert.equal(proposal.words, 2)
  const path = '/' + proposal.id
  const quote = {
    action: 'quote',
    revision: proposal.revision,
    quoteCents: 1500,
    quoteHours: 10,
    quoteCertificate: true,
  }
  update(false)
  await assert.rejects(admin(path, quote), { status: 409 })
  update(true)
  const { proposal: reviewed } = await admin(path, quote)
  const accept = { ...consent, revision: reviewed.revision, direction: 'es-en', sourceName: 'forged' }
  update(false)
  await assert.rejects(customer(path + '/accept', accept), { status: 409 })
  update(true)
  const { order } = await customer(path + '/accept', accept)
  assert.equal(order.direction, pair.direction)
  assert.equal(order.sourceName, pair.sourceName)
  assert.equal(order.notes.includes('No AI'), true)
  assert.equal(order.price, 15)
  assert.equal(order.certificate, 1)
  assert.equal(order.hasSource, 1)
})

test('unlisted labels respect disabled languages even when accents or keyboard variants differ', () => {
  const disabledLanguages = ['fr', 'fa']
  for (const name of ['Francais', 'Français', 'فارسي', 'فارسی']) {
    assert.throws(
      () => parsePair({ direction: 'en-other', targetName: name }, { disabledLanguages }),
      /unavailable/,
    )
  }
})

test('an unlisted label in another interface cannot evade a language rate or availability setting', () => {
  for (const sourceName of ['francés', '法语', 'Französisch', 'フランス語', 'الفرنسية', 'французский']) {
    const input = { sourceName, direction: 'other-en' }
    assert.throws(() => parsePair(input, { euroVersion: 1 }), /correct price/)
    assert.throws(() => parsePair(input, { disabledLanguages: ['fr'] }), /unavailable/)
  }
})
