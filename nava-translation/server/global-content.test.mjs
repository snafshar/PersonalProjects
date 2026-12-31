import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { openDatabase } from './db.mjs'
import { aiDisclaimerEn, aiDisclaimerFa, globalRulesEn, globalRulesFa } from '../shared/content.js'
import { globalFaqEn } from '../shared/home.js'

test('language and AI policy upgrade preserves edits, consent and previous versions on restart', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nava-global-'))
  let db = openDatabase(directory)
  t.after(() => {
    if (db.isOpen) db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const read = () => JSON.parse(db.prepare('SELECT data FROM settings').get().data)
  const defaults = read()
  assert.ok(defaults.rulesEn.includes(aiDisclaimerEn))
  assert.ok(defaults.rulesFa.includes(aiDisclaimerFa))
  const previous = read()
  delete previous.globalVersion
  const oldOpening =
    'Nava is a human translation service for English and Persian. We help people share personal letters, research and business documents with readers in another language.'
  const customParagraph = '\n\nOur office hours are Monday through Friday.'
  const customFaq = ['How do I contact an editor?', 'Ask in your account.']
  Object.assign(previous, {
    revision: 5,
    taglineEn: 'Professional human translation in both directions.',
    taglineFa: 'شعار دلخواه',
    aboutEn: oldOpening + customParagraph,
    aboutFa: 'توضیحات ویرایش شده',
    rulesEn: 'Existing service rules and amendments.',
    rulesFa: 'شرایط پیشین',
    faqEn: [
      [
        'Can I translate from Persian to English?',
        'Yes. Use the arrows between the two languages to switch directions, or choose your source language from the dropdown.',
      ],
      customFaq,
      [
        'How is the price calculated?',
        'We multiply the readable source word count by the plan’s base rate in US dollars. The same rates apply in both directions. The first estimate uses Standard. Switch plans to compare prices and delivery times. For a Custom project, the Standard estimate is a reference and staff will quote separately.',
      ],
    ],
    faqFa: Array.from({ length: 12 }, (_, index) => ['سؤال ' + index, 'پاسخ']),
    currencies: { USD: '1', EUR: '0.92' },
    ordersOpen: false,
  })
  previous.stepsFa[0] = [
    'بارگذاری فایل',
    'زبان مبدأ را انتخاب و فایل را بارگذاری کنید تا تعداد کلمات، هزینه و زمان تقریبی تحویل را ببینید.',
  ]
  db.prepare('UPDATE settings SET data=?').run(JSON.stringify(previous))
  db.prepare('UPDATE rulesHistory SET rulesEn=?,rulesFa=? WHERE version=1').run(
    previous.rulesEn,
    previous.rulesFa,
  )
  db.exec(`INSERT INTO users(id,name,email,salt,passwordHash,admin,consentVersion,consentAt)
    VALUES(1,'Editor','editor@example.org',X'FA',X'01',1,1,'2025-03-01')`)
  const user = db.prepare('SELECT * FROM users').get()
  const original = db.prepare('SELECT * FROM rulesHistory').get()
  for (let restart = 0; restart < 2; restart++) {
    db.close()
    db = openDatabase(directory)
    const next = read()
    assert.equal(next.globalVersion, 1)
    assert.equal(next.rulesVersion, 2)
    assert.equal(next.revision, 6)
    assert.equal(next.taglineEn, defaults.taglineEn)
    assert.ok(next.aboutEn.startsWith(defaults.aboutEn.split('\n\n')[0]))
    assert.ok(next.aboutEn.endsWith(customParagraph))
    assert.deepEqual(next.faqEn, [defaults.faqEn[2], customFaq, defaults.faqEn[1], ...globalFaqEn])
    assert.deepEqual(next.stepsFa, defaults.stepsFa)
    for (const field of ['taglineFa', 'aboutFa', 'faqFa', 'currencies', 'ordersOpen']) {
      assert.deepEqual(next[field], previous[field])
    }
    assert.equal(next.rulesEn, globalRulesEn + '\n\n' + previous.rulesEn)
    assert.equal(next.rulesFa, globalRulesFa + '\n\n' + previous.rulesFa)
    assert.deepEqual(db.prepare('SELECT * FROM users').get(), user)
    const history = db.prepare('SELECT * FROM rulesHistory ORDER BY version').all()
    assert.equal(history.length, 2)
    assert.deepEqual(history[0], original)
    assert.equal(history[1].rulesEn, next.rulesEn)
    assert.equal(history[1].rulesFa, next.rulesFa)
    assert.equal(db.prepare('SELECT count(*) AS n FROM audit').get().n, 1)
  }
})
