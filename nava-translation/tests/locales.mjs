import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { createCaptcha } from '../server/captcha.mjs'
import { openDatabase } from '../server/db.mjs'
import { siteCodes, siteUi, localeTag, localized } from '../shared/locale.js'
const directory = mkdtempSync(join(tmpdir(), 'nava-languages-'))
const server = createApp({
  directory,
  captcha: createCaptcha({ generate: () => '12345' }),
  mailOptions: { mailer: { configured: false, missing: ['SMTP'], close() {} } },
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = 'http://127.0.0.1:' + server.address().port
const db = openDatabase(directory)
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message.slice(0, 155))
  })
  page.setDefaultTimeout(10000)
  const find = (selector) => page.locator(selector)
  const selector = 'select[name=siteLanguage]'
  async function choose(code) {
    await find(selector).selectOption(code)
    await find('html[lang="' + localeTag(code) + '"]').waitFor()
    assert.equal(await find('html').getAttribute('dir'), siteUi(code).rtl ? 'rtl' : 'ltr')
    assert.equal(await find(selector).inputValue(), code)
  }
  const overflow = []
  async function check(name, width = 320) {
    await page.setViewportSize({ width, height: 820 })
    const bad = await page.evaluate(async () => {
      await document.fonts.ready
      if (document.documentElement.scrollWidth <= innerWidth) return ''
      return (
        [...document.querySelectorAll('body *')]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return r.left < -1 || r.right > innerWidth + 1
          })
          .slice(0, 6)
          .map((el) => el.localName + '.' + el.className)
          .join(' ') || 'document'
      )
    })
    if (bad) {
      console.log('overflow', name, width, bad)
      overflow.push(name + width)
    }
  }
  const capture = async (name) => {
    if (process.env.CAPTURES)
      await page.screenshot({ path: join(process.env.CAPTURES, 'locale-' + name + '.png') })
  }
  for (const code of siteCodes) {
    const response = await page.goto(origin + localized('/', code), { waitUntil: 'load' })
    assert.equal(response.status(), 200)
    assert.equal(response.headers()['content-language'], localeTag(code))
    assert.equal(await find(selector + ' option').count(), siteCodes.length)
    assert.equal(await find(selector).inputValue(), code)
    assert.equal(await find('[name=sourceLanguage]').getAttribute('value'), 'it')
    assert.equal(await find('[name=targetLanguage]').getAttribute('value'), 'es')
    assert.equal(await find('[name=pricingCurrency]').inputValue(), 'EUR')
    assert.equal(await find('main .plan').count(), 5)
    assert.equal(await find('main .post-card, main [href*="/blog/"]').count(), 0)
    if (siteUi(code).expanded) {
      assert.match(await find('h1').innerText(), /\S/)
      assert.ok((await find('h1').textContent()).includes(siteUi(code).t('Your words,')))
      assert.ok((await find('#pricing').textContent()).includes(siteUi(code).plan('premium')))
    }
    await check(code, 1024)
    await check(code, 320)
    await check(code, 390)
    const stamp = await find('.origin .stamp-paper').boundingBox()
    assert.ok(stamp.width > 100, code)
    await capture(code)
  }
  await page.goto(origin + '/fr?ref=test#estimate', { waitUntil: 'networkidle' })
  await find('input[type=file]').setInputFiles({
    name: 'test-locale.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('una bella giornata'),
  })
  await find('.estimate-summary').waitFor()
  await find('[name=plan]').selectOption('professional')
  await find('[name=paymentCurrency]').selectOption('IRR')
  for (const code of ['ja', 'de', 'hi', 'ar', 'ru', 'zh', 'fa', 'es']) {
    await choose(code)
    assert.equal(page.url(), origin + '/' + code + '?ref=test#estimate')
    assert.ok((await find('.doc').innerText()).includes('test-locale.txt'))
    assert.equal(await find('[name=plan]').inputValue(), 'professional')
    assert.equal(await find('[name=paymentCurrency]').inputValue(), 'IRR')
    assert.equal(await find('.currency-hint').count(), 1)
    await check('estimate-' + code)
  }
  await find('[name=paymentCurrency]').selectOption('EUR')
  await find('#estimate button[type=submit]').click()
  await find('dialog.auth > p button, dialog.auth p button.link').last().click()
  const fill = async (key, value) => find('[name=' + key + ']').fill(value)
  await fill('name', 'QA Reader')
  await fill('email', 'locales@example.org')
  await fill('password', 'synthetic locale password')
  await find('.captcha-entry img').waitFor()
  await fill('captchaAnswer', '12345')
  await find('.nava-consent button').click()
  await find('.policy-summary').waitFor()
  await page.keyboard.press('Escape')
  await find('.nava-consent input').check()
  await find('dialog.auth form .btn').click()
  await find('textarea[name=notes]').waitFor()
  assert.equal(db.prepare('SELECT preferredLocale FROM users').get().preferredLocale, 'es')
  await fill('notes', 'No AI. Keep the table.')
  await find('.nava-consent input').check()
  await choose('ar')
  assert.equal(await find('.nava-consent input').isChecked(), false)
  assert.equal(await find('textarea[name=notes]').inputValue(), 'No AI. Keep the table.')
  assert.equal(await find('[name=paymentCurrency]').inputValue(), 'EUR')
  await check('checkout-ar')
  await find('.nava-consent input').check()
  await find('#estimate button[type=submit]').click()
  await find('.pay-summary').waitFor()
  for (const code of ['de', 'ja', 'hi', 'fr', 'it', 'ar']) {
    await choose(code)
    await check('payment-' + code)
    assert.ok(page.url().endsWith('#account/payment/1'))
  }
  await find('.pay-action button.btn').first().click()
  await find('.pay-action a[href^="#account/tickets/"].btn').waitFor()
  assert.equal(
    db.prepare("SELECT interfaceLocale FROM tickets WHERE category='payment_link'").get()
      .interfaceLocale,
    'ar',
  )
  await find('a[href="#account/orders"]').first().click()
  await find('.account-summary').click()
  await check('orders-ar')
  await page.evaluate(() => {
    location.hash = 'account/new'
  })
  await find('.custom-link button').click()
  await fill('scope', 'Translate our catalogue')
  await fill('organization', 'Testing')
  await choose('zh')
  assert.equal(await find('[name=scope]').inputValue(), 'Translate our catalogue')
  assert.equal(await find('[name=organization]').inputValue(), 'Testing')
  await check('custom-zh')
  await page.goto(origin + '/fr/contact', { waitUntil: 'networkidle' })
  await fill('message', 'Synthetic note')
  await choose('ru')
  assert.equal(await find('[name=message]').inputValue(), 'Synthetic note')
  assert.equal(page.url(), origin + '/ru/contact')
  await check('contact-ru')
  db.prepare('UPDATE users SET admin=1 WHERE email=?').run('locales@example.org')
  await page.goto(origin + '/de#account/admin', { waitUntil: 'networkidle' })
  const tabs = find('.control-sidebar nav button')
  await tabs.first().waitFor()
  for (const code of ['de', 'ar', 'hi']) {
    await choose(code)
    assert.notEqual(await tabs.first().innerText(), 'Overview')
    await check('admin-' + code)
    await tabs.nth(5).click()
    await check('tickets-' + code)
    await tabs.nth(9).click()
    await check('settings-' + code)
    await tabs.nth(10).click()
    await check('database-' + code)
    await tabs.first().click()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(overflow, [])
  console.log(
    'All 11 interfaces, mobile layouts, signup, RTL, consent, draft continuity, currency, checkout, payment, contact and staff pages passed.',
  )
} finally {
  await browser?.close()
  await new Promise((resolve) => server.close(resolve))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
