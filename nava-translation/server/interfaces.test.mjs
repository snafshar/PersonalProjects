import { test } from 'node:test'
import assert from 'node:assert/strict'
import { messages, messageLocales } from '../shared/messages.js'
import { adminMessages } from '../src/adminMessages.js'
import { siteCodes, siteUi, localFaq } from '../shared/locale.js'
import { languages } from '../shared/languages.js'
import { paymentCopy } from './payment-copy.mjs'
import { policyCopies } from './policies.mjs'

test('all supported locales have complete message rows with matching interpolation keys', () => {
  assert.deepEqual(new Set(siteCodes), new Set(['en', 'fa', ...messageLocales]))
  assert.equal(siteCodes.length, 11)
  const placeholders = (text) => Array.from(text.matchAll(/\{[a-z]+\}/g), (v) => v[0]).sort()
  for (const table of [messages, adminMessages]) {
    for (const [key, translations] of Object.entries(table)) {
      assert.equal(translations.length, messageLocales.length, key)
      for (const text of translations) {
        assert.ok(text.trim(), key)
        assert.deepEqual(placeholders(text), placeholders(key), key)
      }
    }
  }
  for (const lang of messageLocales) {
    assert.ok(paymentCopy(lang))
    assert.ok(policyCopies[lang])
    const ui = siteUi(lang)
    for (const { code } of languages) assert.ok(ui.language(code))
    assert.notEqual(ui.plan('custom'), 'Custom')
    assert.equal(localFaq(ui.t, 'IRR').length, localFaq(ui.t, 'EUR').length + 1)
    assert.equal(
      localFaq(ui.t).some(([q]) => q === ui.t('Iran domestic payment')),
      false,
    )
    assert.equal(ui.href('/'), '/' + lang)
    assert.ok(ui.time(35))
    assert.equal(ui.pair({ direction: 'other-it', sourceName: 'Sample' }).startsWith('Sample'), true)
  }
  assert.equal(siteUi('es').href('/blog'), '/es/blog')
  assert.equal(siteUi('invalid').href('/about'), '/about')
})
