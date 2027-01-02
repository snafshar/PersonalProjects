import { switchInterface } from './site-language.mjs'
// An isolated customer and coordinator use the same order. No email or provider
// is contacted. Session setup follows tests/currencies.mjs.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { openDatabase } from '../server/db.mjs'
import { setSession } from '../server/auth.mjs'
import { aiDisclaimerEn, aiDisclaimerFa } from '../shared/content.js'

const directory = mkdtempSync(join(tmpdir(), 'nava-world-'))
const server = createApp({
  directory,
  mailOptions: { mailer: { configured: false, missing: [], close() {} } },
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + server.address().port
const db = openDatabase(directory)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const desktop = { width: 1366, height: 945 }
const mobile = { width: 320, height: 730 }
const errors = []
async function session(name, admin = false) {
  const id = db
    .prepare("INSERT INTO users (name,email,salt,passwordHash,admin) VALUES (?,?,X'00',X'00',?)")
    .run(name, name + '@example.org', Number(admin)).lastInsertRowid
  const page = await browser.newPage({ viewport: desktop })
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(9000)
  let value
  setSession(
    db,
    { headers: {}, socket: {} },
    { setHeader: (key, raw) => (value = raw.split(';')[0].split('=')[1]) },
    id,
  )
  await page.context().addCookies([{ name: 'nava_session', value, url }])
  return page
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
const text = (p, name) => p.getByText(name, { exact: true }).filter({ visible: true }).first().waitFor()
async function layout(page, name) {
  await page.evaluate(() => document.fonts.ready)
  const overflow = await page.evaluate(() => {
    const elements = [document.documentElement, ...document.querySelectorAll('dialog[open]')]
    return elements
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => [el.tagName, el.scrollWidth, el.clientWidth])
  })
  assert.deepEqual(overflow, [], name)
  if (process.env.CAPTURES)
    await page.screenshot({ path: join(process.env.CAPTURES, 'world-' + name + '.png') })
}
async function pdf(page) {
  const download = page.waitForEvent('download')
  await page.locator('a[href$="/certificate"]').first().click()
  const file = await download
  assert.match(file.suggestedFilename(), /^NAVA-\d{4}-[A-F0-9]+\.pdf$/)
  const bytes = readFileSync(await file.path())
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-')
  assert.ok(bytes.includes('French to Japanese'))
  return bytes
}

try {
  const buyer = await session('customer')
  const staff = await session('coordinator', true)
  const stranger = await session('other')
  const sidebar = staff.locator('.control-sidebar')
  const estimate = buyer.locator('#estimate')
  const source = estimate.locator('[name=sourceLanguage]')
  const target = estimate.locator('[name=targetLanguage]')
  const picker = buyer.locator('dialog.lang-dialog')
  const search = picker.locator('[name=findLanguage]')
  const custom = picker.locator('[name=customLanguage]')
  const option = (code) => picker.locator('button[data-language="' + code + '"]')
  async function pick(control, query, code) {
    await control.click()
    await search.fill(query)
    await option(code).click()
    await picker.waitFor({ state: 'hidden' })
  }
  async function pair(from, to, home = true) {
    await estimate.locator('[name=sourceLanguage][value="' + from + '"]').waitFor()
    await estimate.locator('[name=targetLanguage][value="' + to + '"]').waitFor()
    if (home) {
      await buyer.locator('.origin[data-banner="' + from + '"]').waitFor()
      await buyer.locator('.destination[data-banner="' + to + '"]').waitFor()
      assert.equal(
        await buyer.locator('main .post-card,main .post-strip,main a[href*="/blog/"]').count(),
        0,
      )
    }
  }

  await buyer.goto(url, { waitUntil: 'networkidle' })
  await pair('it', 'es')
  await layout(buyer, 'home')
  await pick(source, 'français', 'fr')
  await pick(target, '日本語', 'ja')
  await pair('fr', 'ja')
  await layout(buyer, 'fr-ja')
  await source.click()
  await custom.fill('Upper Sorbian (Bautzen)')
  await click(picker, 'Use name')
  await text(source, 'Upper Sorbian (Bautzen)')
  await pair('other', 'ja')
  await click(estimate, 'Swap languages')
  await text(target, 'Upper Sorbian (Bautzen)')
  await pair('ja', 'other')
  await buyer.setViewportSize(mobile)
  await layout(buyer, 'custom')
  await switchInterface(buyer)
  await buyer.locator('html[dir=rtl]').waitFor()
  await pair('ja', 'other')
  await text(target, 'Upper Sorbian (Bautzen)')
  await target.click()
  await search.fill('فرانسوی')
  await layout(buyer, 'picker-fa')
  await option('fr').click()
  await pair('ja', 'fr')
  await estimate.locator('.swap').click()
  await pair('fr', 'ja')
  await text(source, 'فرانسوی')
  await text(target, 'ژاپنی')
  await layout(buyer, 'home-fa')

  await estimate.locator('input[type=file]').setInputFiles({
    name: 'bonjour.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Bonjour tout le monde.'),
  })
  await estimate.locator('.doc').waitFor()
  await pair('fr', 'ja')
  await layout(buyer, 'estimate-fa')
  await switchInterface(buyer)
  await text(estimate, '4 words')
  for (const [from, to] of [
    ['ja', 'fr'],
    ['fr', 'ja'],
  ]) {
    const recount = buyer.waitForResponse((r) => r.url().endsWith('/api/estimate'))
    await click(estimate, 'Swap languages')
    assert.equal((await recount).status(), 200)
    await pair(from, to)
  }
  await estimate.locator('[name=plan]').selectOption('professional')
  await text(estimate, '€0.38')
  await click(estimate, 'Continue to order')
  await buyer.waitForURL('**/#account/new')
  await pair('fr', 'ja', false)
  await text(estimate, aiDisclaimerEn)
  const consent = estimate.locator('.nava-consent input')
  const notes = 'No AI at any stage. Please retain the original headings.'
  await consent.check()
  await estimate.locator('[name=notes]').fill(notes)
  assert.equal(await consent.isChecked(), false)
  await switchInterface(buyer)
  await text(estimate, aiDisclaimerFa)
  assert.equal(await estimate.locator('[name=notes]').inputValue(), notes)
  await pair('fr', 'ja', false)
  await layout(buyer, 'checkout-fa')
  await switchInterface(buyer)
  await click(estimate, 'website rules and disclaimer')
  await text(buyer.locator('.nava-policy'), aiDisclaimerEn)
  await click(buyer.locator('.nava-policy'), 'Close')
  await consent.check()
  await click(estimate, 'Submit order')
  await buyer.waitForURL('**/#account/payment/1')
  await text(buyer.locator('.pay-summary'), 'French to Japanese')
  await layout(buyer, 'payment')
  const order = () => db.prepare('SELECT * FROM orders WHERE id=1').get()
  assert.equal(order().notes, notes)
  assert.equal(order().direction, 'fr-ja')
  assert.equal(order().price, 0.38)
  assert.equal(order().baseCurrency, 'EUR')
  assert.equal(order().paymentCurrency, 'EUR')
  assert.equal(JSON.parse(order().pricingSnapshot).targetPercent, 120)
  assert.equal(order().certificate, 1)
  assert.equal(order().consentVersion, 1)
  await buyer.setViewportSize(desktop)
  await staff.goto(url + '/#account/admin')
  await click(sidebar, 'Orders')
  await staff.locator('button.admin-row').filter({ hasText: 'bonjour.txt' }).click()
  await text(staff.locator('.ctl-summary'), 'French to Japanese')
  await text(staff.locator('.ctl-note'), notes)
  await click(staff, 'Accept order')
  await staff.getByRole('button', { name: 'Accept order' }).waitFor({ state: 'hidden' })
  const provider = 'https://example.org/fixture/1'
  await staff.fill('[name=paymentUrl]', provider)
  const assigned = staff.waitForResponse(
    (r) => r.url().endsWith('/api/admin/orders/1') && r.request().method() === 'PATCH',
  )
  await click(staff, 'Save changes')
  assert.equal((await assigned).status(), 200)
  await click(buyer, 'Refresh')
  const pay = buyer.getByRole('link', { name: 'Pay now', exact: true })
  const path = await pay.getAttribute('href')
  assert.match(path, /^\/api\/orders\/1\/pay\/\d+$/)
  const checkout = () => buyer.request.get(url + path, { maxRedirects: 0 })
  assert.equal((await checkout()).headers().location, provider)
  assert.equal((await stranger.request.get(url + path, { maxRedirects: 0 })).status(), 404)
  await click(buyer, 'I already paid')
  await buyer.fill('[name=reference]', 'order-1-ref')
  await click(buyer, 'Send for verification')
  await text(buyer, 'Payment under review')
  assert.equal((await checkout()).status(), 409)
  await click(staff, 'Refresh')
  await text(staff, 'order-1-ref')
  await staff.selectOption('[name=paymentStatus]', 'paid')
  await staff.fill('[name=reference]', 'order-1-ref')
  await staff.fill('[name=total]', '0.38')
  await staff.check('[name=verified]')
  staff.once('dialog', (d) => d.accept())
  await click(staff, 'Save changes')
  await staff.locator('.payment-admin-record:not(.review)').waitFor()
  assert.equal(order().paymentMinor, 38)
  await click(buyer, 'Refresh')
  await text(buyer, 'Payment receipt')
  await staff.locator('input[type=file]').setInputFiles({
    name: 'japanese.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('皆さん、こんにちは。'),
  })
  staff.once('dialog', (d) => d.accept())
  const delivered = staff.waitForResponse((r) => r.url().endsWith('/api/admin/orders/1/delivery'))
  await click(staff, 'Deliver translation')
  assert.equal((await delivered).status(), 200)
  const certificate = await pdf(staff)
  await click(buyer, 'Refresh')
  assert.deepEqual(await pdf(buyer), certificate)
  assert.equal(order().status, 'completed')
  for (const asset of ['certificate', 'delivery']) {
    assert.equal((await stranger.request.get(url + '/api/orders/1/' + asset)).status(), 404)
  }

  // Removing a language blocks new requests, including by its native name.
  // Existing translations and certificates must still keep the ordered pair.
  await click(sidebar, 'Site settings')
  await click(staff, 'Languages')
  await staff.fill('[name=filterLanguages]', 'Japanese')
  await staff.uncheck('[name=enableLanguage-ja]')
  await layout(staff, 'language-settings')
  await click(staff, 'Review changes')
  await click(staff, 'Publish')
  await text(staff.locator('.site-actions'), 'Published')
  await buyer.reload({ waitUntil: 'networkidle' })
  await switchInterface(buyer)
  await buyer.setViewportSize(mobile)
  await text(buyer.locator('.pay-summary'), 'فرانسوی به ژاپنی')
  assert.deepEqual(await pdf(buyer), certificate)
  await layout(buyer, 'delivered-fa')
  await buyer.goto(url, { waitUntil: 'networkidle' })
  await target.click()
  await search.fill('Japanese')
  assert.equal(await option('ja').count(), 0)
  await custom.fill('日本語')
  await click(picker, 'Use name')
  await text(picker, 'This language is unavailable.')
  await layout(buyer, 'disabled')
  await click(picker, 'Close')
  await pair('it', 'es')

  // Two unlisted dialects keep distinct labels, even if a later site setting
  // prevents customers from requesting new translations in those dialects.
  const dialect = 'Upper Sorbian (Bautzen)'
  const local = 'گویش محلی'
  await source.click()
  await custom.fill(dialect)
  await click(picker, 'Use name')
  await target.click()
  await custom.fill('Upper-Sorbian Bautzen')
  await click(picker, 'Use name')
  await text(picker, 'Choose two different languages.')
  await custom.fill(local)
  await click(picker, 'Use name')
  await pair('other', 'other')
  await text(buyer.locator('.origin .stamp-title'), dialect)
  await text(buyer.locator('.destination .stamp-title'), local)
  await estimate.locator('input[type=file]').setInputFiles({
    name: 'regional.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Dobre ranje.'),
  })
  await text(estimate, '2 words')
  await click(estimate, 'Continue to order')
  await buyer.waitForURL('**/#account/new')
  await consent.check()
  await click(estimate, 'Submit order')
  await buyer.waitForURL('**/#account/payment/2')
  await text(buyer.locator('.pay-summary'), dialect + ' to ' + local)
  const stored = db.prepare('SELECT direction,sourceName,targetName FROM orders WHERE id=2').get()
  assert.deepEqual({ ...stored }, { direction: 'other-other', sourceName: dialect, targetName: local })
  await layout(buyer, 'unlisted')
  // A stale draft in another tab can recover from staff changing availability.
  await stranger.goto(url, { waitUntil: 'networkidle' })
  const stale = stranger.locator('#estimate')
  await stale.locator('input[type=file]').setInputFiles({
    name: 'prior.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Clear instructions'),
  })
  await text(stale, '2 words')
  await click(stale, 'Continue to order')
  await stranger.waitForURL('**/#account/new')
  await stale.locator('[name=notes]').fill('No AI')
  await stale.locator('.nava-consent input').check()
  await staff.uncheck('[name=allowUnlisted]')
  await staff.fill('[name=filterLanguages]', 'Italian')
  await staff.uncheck('[name=enableLanguage-it]')
  await click(staff, 'Review changes')
  await click(staff, 'Publish')
  await text(staff.locator('.site-actions'), 'Published')
  await click(stale, 'Submit order')
  await click(stale, 'Reset languages')
  await stale.locator('[name=sourceLanguage]:not([value=it])').waitFor()
  await text(stale, '2 words')
  assert.equal(await stale.locator('[name=notes]').inputValue(), 'No AI')
  assert.equal(await stale.locator('.nava-consent input').isChecked(), false)
  assert.equal(db.prepare('SELECT count(*) n FROM orders').get().n, 2)
  await buyer.reload({ waitUntil: 'networkidle' })
  await text(buyer.locator('.pay-summary'), dialect + ' to ' + local)
  await buyer.goto(url, { waitUntil: 'networkidle' })
  await source.click()
  await picker.waitFor()
  assert.equal(await custom.count(), 0)
  assert.equal(await option('it').count(), 0)
  await click(picker, 'Close')
  for (const control of [source, target]) {
    assert.ok(!['it', 'ja', 'other'].includes(await control.getAttribute('value')))
  }
  assert.deepEqual(errors, [])
  console.log(
    'Passed multilingual banners and search, unlisted names, RTL mobile, recounts, AI preferences, payment, private delivery, certificate and staff language controls.',
  )
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
