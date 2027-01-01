import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ratesForOrder,
  currencyCodes,
  minorDigits,
  orderUsdCents,
  parseMinor,
  decimalMinor,
  formatMinor,
  convertUsd,
  convertBase,
  orderBaseCents,
  paymentRoute,
  tomanEquivalent,
} from '../shared/currency.js'

test('currency selection is explicit and only IRR uses the domestic route', () => {
  assert.equal(new Set(currencyCodes).size, currencyCodes.length)
  for (const code of ['USD', 'EUR', 'GBP', 'JPY', 'KWD', 'IRR']) {
    assert.ok(currencyCodes.includes(code))
  }
  for (const code of currencyCodes) {
    assert.match(code, /^[A-Z]{3}$/)
    assert.equal(paymentRoute(code), code === 'IRR' ? 'iran' : 'international')
    assert.equal(parseMinor(decimalMinor(123456, code), code), 123456)
  }
  for (const code of ['', 'ZZZ', '$', 'TOMAN']) {
    assert.throws(() => minorDigits(code))
    assert.throws(() => paymentRoute(code))
    assert.throws(() => parseMinor('10', code))
    assert.throws(() => convertUsd(100, code, '1'))
  }
})

test('amounts preserve minor units in Latin, Persian and Arabic numerals', () => {
  for (const [code, digits, input, units, canonical] of [
    ['USD', 2, '29.29', 2929, '29.29'],
    ['EUR', 2, '۲۶۴٫۷۵', 26475, '264.75'],
    ['EUR', 2, '١٢٫٣', 1230, '12.30'],
    ['JPY', 0, '۳۴۵', 345, '345'],
    ['IRR', 0, '۱۲۰۰۰۰', 120000, '120000'],
    ['KWD', 3, '٠٫٠٠١', 1, '0.001'],
    ['KWD', 3, '1.2', 1200, '1.200'],
  ]) {
    assert.equal(minorDigits(code), digits)
    assert.equal(parseMinor(input, code), units)
    assert.equal(decimalMinor(units, code), canonical)
    for (const fa of [false, true]) {
      const display = formatMinor(units, code, fa)
      assert.ok(display.includes(code))
      const numerals = display.replace(/[۰-۹٠-٩]/g, (n) => String(n.charCodeAt(0) % 16))
      assert.equal(numerals.replace(/\D/g, ''), canonical.replace('.', ''))
    }
  }
})

test('ambiguous, non-positive, over-precise and unsafe amounts fail closed', () => {
  for (const value of ['', '0', '-1', '+2', '1e2', '0x10', '1,234', '۱٬۲۳۴', '1.001', '2.2.2']) {
    assert.throws(() => parseMinor(value, 'USD'))
  }
  assert.throws(() => parseMinor('1.5', 'IRR'))
  assert.throws(() => parseMinor('1.5', 'JPY'))
  assert.throws(() => parseMinor('2.4567', 'KWD'))
  assert.throws(() => parseMinor('90071992547409.92', 'EUR'))
  for (const units of [NaN, Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => decimalMinor(units, 'USD'))
    assert.throws(() => convertUsd(units, 'EUR', '1'))
  }
})

// These deliberately synthetic rates exercise decimal boundaries, not market prices.
test('conversion rounds half up exactly once in the destination currency', () => {
  assert.equal(convertUsd(2929, 'USD', '1'), 2929)
  assert.equal(convertUsd(100, 'EUR', '1.005'), 101)
  assert.equal(convertUsd(100, 'EUR', '1.004999'), 100)
  assert.equal(convertUsd(99, 'EUR', '0.5'), 50)
  assert.equal(convertUsd(1, 'JPY', '50'), 1)
  assert.equal(convertUsd(1, 'KWD', '0.35'), 4)
  assert.equal(convertUsd(239, 'IRR', '150000'), 358500)
  assert.throws(() => convertUsd(100, 'USD', '1.01'))
  assert.throws(() => convertUsd(Number.MAX_SAFE_INTEGER, 'EUR', '2'))
  for (const rate of ['', '0', '-1', 'Infinity', '1e3', '1,200', '1.2.3']) {
    assert.throws(() => convertUsd(100, 'EUR', rate))
  }
})

test('toman equivalents retain the exact value of a whole-rial charge', () => {
  assert.equal(tomanEquivalent(1), '0.1')
  assert.equal(tomanEquivalent(1000), '100')
  assert.equal(tomanEquivalent(1005), '100.5')
  assert.throws(() => tomanEquivalent(1.5))
  assert.throws(() => tomanEquivalent(-10))
})

test('legacy USD orders keep their exact price without rounding malformed totals', () => {
  for (const cents of [1, 29, 100, 101, 2929, 26475, 100000000])
    assert.equal(orderUsdCents(cents / 100), cents)
  for (const value of [0, 1.005, -10, Infinity, NaN, null, '29.29'])
    assert.throws(() => orderUsdCents(value))
  assert.equal(
    formatMinor(Number.MAX_SAFE_INTEGER, 'EUR').replace(/[^0-9]/g, ''),
    String(Number.MAX_SAFE_INTEGER),
  )
  assert.throws(() => convertUsd(1, 'JPY', '0.1'))
})

test('EUR base stays exactly at par and Iran rates are per euro', () => {
  assert.equal(orderBaseCents(12.05), 1205)
  assert.equal(convertBase(1205, 'EUR', '1'), 1205)
  assert.throws(() => convertBase(1205, 'EUR', '1.1'))
  assert.equal(convertBase(1250, 'IRR', '100001'), 1250013)
  assert.equal(convertBase(1250, 'EUR', '0.91', 'USD'), 1138)
  assert.throws(() => orderBaseCents(1.001))
  assert.throws(() => orderBaseCents(12.05, 'IRR'))
})

test('legacy settlement honors the Iran switch without confusing USD and EUR rates', () => {
  const old = { baseCurrency: 'USD' }
  const settings = { currencies: { EUR: '1', IRR: '950000' }, legacyCurrencies: { USD: '1' } }
  assert.deepEqual(ratesForOrder(settings, old), { USD: '1', EUR: null, IRR: null })
  settings.legacyCurrencies.IRR = '812345'
  settings.legacyCurrencies.EUR = '0.91'
  assert.deepEqual(ratesForOrder(settings, old), { USD: '1', EUR: null, IRR: null })
  delete settings.currencies.IRR
  assert.ok(!Object.hasOwn(ratesForOrder(settings, old), 'IRR'))
  assert.equal(settings.legacyCurrencies.IRR, '812345')
})
