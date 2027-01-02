import { test } from 'node:test'
import assert from 'node:assert/strict'
import { languages, initialPair } from '../shared/languages.js'
import {
  allPlans,
  cents,
  certificates,
  defaultLanguagePricing,
  estimateFor,
  priceDetails,
  turnaround,
  validateLanguagePricing,
} from '../shared/rates.js'

const settings = { cents, certificates, turnaround, languagePricing: defaultLanguagePricing }
const price = (direction, words = 1000, plan = 'standard') =>
  priceDetails(settings, plan, direction, words).cents

test('every selectable language has a valid source and target rate and disabled defaults are skipped', () => {
  assert.deepEqual(validateLanguagePricing(defaultLanguagePricing), defaultLanguagePricing)
  for (const { code } of languages) {
    const other = code === 'en' ? 'fa' : 'en'
    assert.ok(price(code + '-' + other) > 0)
    assert.ok(price(other + '-' + code) > 0)
  }
  assert.equal(initialPair({}), 'it-es')
  assert.equal(initialPair({}, '/english-to-persian'), 'en-fa')
  assert.equal(initialPair({}, '/persian-to-english'), 'fa-en')
  assert.equal(
    initialPair({ disabledLanguages: ['it', 'es'] })
      .split('-')
      .some((v) => ['it', 'es'].includes(v)),
    false,
  )
  assert.equal(price('en-fa'), 5000)
  assert.equal(price('fa-en'), 5000)
  assert.equal(price('en-ja'), 6000)
  assert.equal(price('zh_hk-ko'), 7200)
  assert.equal(price('ar_eg-zh_tw'), 6600)
  assert.equal(price('other-en'), 6250)
  assert.equal(price('other-other'), 7813)
})

test('round the entire amount once, including half cents, small orders and percentages on both sides', () => {
  assert.equal(price('en-ar', 1), 6)
  assert.equal(price('en-ar', 10), 55)
  assert.equal(price('fr-ja', 4, 'professional'), 38)
  const discounted = {
    ...settings,
    languagePricing: { source: { en: 25 }, target: { fa: 25 }, pairs: {} },
  }
  assert.equal(priceDetails(discounted, 'standard', 'en-fa', 1).cents, 1)
  assert.equal(priceDetails(discounted, 'standard', 'en-fa', 1600).cents, 500)
  assert.equal(priceDetails(discounted, 'standard', 'en-fa', 0).cents, 0)
  assert.throws(() => price('en-fa', Number.MAX_SAFE_INTEGER, 'premium'), RangeError)
  for (const words of [-1, 1.1, '12', NaN]) assert.throws(() => price('en-fa', words), RangeError)
})

test('direction overrides replace both percentages, also for Custom reference estimates', () => {
  const edited = {
    ...settings,
    languagePricing: validateLanguagePricing({
      source: { en: 120 },
      target: { fa: 135 },
      pairs: { 'en-fa': 100, 'fa-en': 150 },
    }),
  }
  assert.deepEqual(priceDetails(edited, 'standard', 'en-fa', 1000), {
    unit: 0.05,
    cents: 5000,
    sourcePercent: 120,
    targetPercent: 135,
    pairPercent: 100,
  })
  for (const plan of allPlans) {
    const basic = estimateFor(settings, plan, 1000, 'en-fa')
    assert.deepEqual(estimateFor(edited, plan, 1000, 'en-fa'), basic)
    assert.deepEqual(estimateFor(edited, plan, 1000, 'fa-en'), { ...basic, price: basic.price * 1.5 })
  }
  assert.equal(estimateFor(edited, 'standard', 1000, 'fr-fa').price, 67.5)
  assert.equal(estimateFor(edited, 'standard', 1000, 'en-fr').price, 60)
})

test('price tables reject unknown or malformed entries and preserve explicit 100% pair prices', () => {
  const blank = { source: {}, target: {}, pairs: {} }
  for (const input of [
    null,
    [],
    {},
    { ...blank, third: {} },
    { ...blank, source: null },
    { ...blank, pairs: [] },
    { ...blank, target: { xx: 100 } },
    { ...blank, pairs: JSON.parse('{"__proto__":120}') },
  ])
    assert.throws(() => validateLanguagePricing(input), RangeError)
  for (const value of [0, 24, 501, 60.5, true, '100', -1, null, Infinity])
    assert.throws(() => validateLanguagePricing({ ...blank, target: { ja: value } }), RangeError)
  for (const code of ['fa-en-fa', 'en-en', 'en-xx', 'fr-', 'en', '-fr', 'EN-fa'])
    assert.throws(() => validateLanguagePricing({ ...blank, pairs: { [code]: 150 } }), RangeError)
  assert.deepEqual(
    validateLanguagePricing({ source: { ja: 100 }, target: { en: 25 }, pairs: { 'other-other': 100 } }),
    { source: {}, target: { en: 25 }, pairs: { 'other-other': 100 } },
  )
})
