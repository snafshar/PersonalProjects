import { switchInterface } from './site-language.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { openDatabase } from '../server/db.mjs'
import { setSession } from '../server/auth.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-requote-'))
const server = createApp({
  directory,
  mailOptions: { mailer: { configured: false, missing: [], close() {} } },
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = 'http://127.0.0.1:' + server.address().port
const db = openDatabase(directory)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const errors = []
async function session(admin) {
  const name = admin ? 'Coordinator' : 'Translation customer'
  const id = db
    .prepare("INSERT INTO users (name,email,salt,passwordHash,admin) VALUES (?,?,X'00',X'00',?)")
    .run(name, 'test' + admin + '@example.org', Number(admin)).lastInsertRowid
  const page = await browser.newPage({ viewport: { width: 1366, height: 945 } })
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
try {
  const buyer = await session(false)
  const staff = await session(true)
  const note = 'I need a fully human translation. Please do not use AI.'
  const order = () => db.prepare('SELECT * FROM orders WHERE id = 1').get()
  const offers = () => db.prepare('SELECT * FROM priceOffers ORDER BY id').all()
  const pay = buyer.getByRole('link', { name: 'Pay now', exact: true })
  const approve = buyer.getByRole('button', { name: 'Accept revised estimate' })
  const agree = buyer.locator('.nava-consent input')
  const customerOffer = buyer.locator('.offer-terms')
  const editor = staff.locator('.staff-offer')
  const paymentLink = staff.locator('[name=paymentUrl]')

  await buyer.goto(url + '/#account/new')
  await buyer.locator('#estimate input[type=file]').setInputFiles({
    name: 'poem.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('word '.repeat(201)),
  })
  await text(buyer, '€10.05')
  await buyer.fill('[name=notes]', note)
  await agree.check()
  await click(buyer, 'Submit order')
  await buyer.waitForURL('**/#account/payment/1')
  await text(buyer, 'Awaiting link')
  assert.equal(order().price, 10.05)
  assert.equal(order().notes, note)
  assert.equal(order().baseCurrency, 'EUR')
  assert.equal(order().paymentCurrency, 'EUR')
  assert.equal(await pay.count(), 0)

  await staff.goto(url + '/#account/admin')
  await click(staff.locator('.control-sidebar'), 'Orders')
  await staff.locator('button.admin-row').filter({ hasText: 'poem.txt' }).click()
  await text(staff.locator('.ctl-note'), note)
  const disclosure = editor.locator('summary')
  const send = async (price, hours, reason) => {
    if (!(await editor.locator('details[open]').count())) await disclosure.click()
    await editor.locator('[name=offerPrice]').fill(price)
    await editor.locator('[name=offerHours]').fill(hours)
    await editor.locator('[name=offerReason]').fill(reason)
    await click(editor, 'Send revised estimate')
    await text(editor, reason)
    await text(editor, 'Waiting for customer approval. Checkout is paused.')
    assert.equal(await paymentLink.count(), 0)
    assert.equal(order().price, 10.05)
    assert.equal(order().paymentMinor, null)
  }
  await disclosure.click()
  await click(editor, 'Send revised estimate')
  await text(editor, 'Check the amount, hours and explanation.')
  assert.equal(offers().length, 0)
  const first = 'Manual translation per your instructions.'
  await send('21.50', '۴۸', first)
  await click(buyer, 'Refresh')
  await text(customerOffer, first)
  await text(customerOffer, '21.50 EUR')
  assert.equal(offers()[0].hours, 48)
  assert.equal(await approve.isDisabled(), true)
  assert.equal(await pay.count(), 0)

  // Review the offer on a small Persian screen and decline without consenting.
  await buyer.setViewportSize({ width: 320, height: 820 })
  await switchInterface(buyer)
  await text(customerOffer, 'برآورد جدید')
  await buyer.evaluate(() => document.fonts.ready)
  assert.equal(
    await buyer.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    false,
  )
  await click(buyer, 'رد برآورد')
  await text(customerOffer, 'رد شده')
  assert.equal(offers()[0].status, 'declined')
  assert.equal(offers()[0].consentVersion, null)
  assert.equal(order().price, 10.05)
  assert.equal(await pay.count(), 0)
  await switchInterface(buyer)
  await text(buyer, 'Payment is paused. Contact support to discuss other options.')
  assert.equal(await buyer.locator('.pay-action a[href="#account/tickets/new/1"]').count(), 1)
  await click(staff, 'Refresh')
  await text(editor, 'Declined')
  assert.equal(await paymentLink.count(), 0)

  // An old checked box must not authorize a replacement quote.
  await send('17.75', '72', 'Longer timeline, no AI.')
  await click(buyer, 'Refresh')
  await text(customerOffer, '17.75 EUR')
  await agree.check()
  assert.equal(await approve.isEnabled(), true)
  await send('16.35', '96', 'Four days, no AI.')
  const conflict = buyer.waitForResponse((r) => r.url().endsWith('/orders/1/offer'))
  await approve.click()
  assert.equal((await conflict).status(), 409)
  await text(customerOffer, '16.35 EUR')
  assert.equal(await approve.isDisabled(), true)
  assert.equal(await agree.isChecked(), false)
  assert.equal(order().price, 10.05)

  await agree.check()
  await approve.click()
  await text(buyer.locator('.pay-summary'), '€16.35')
  assert.deepEqual(
    offers().map((o) => o.status),
    ['declined', 'superseded', 'accepted'],
  )
  assert.deepEqual(
    offers().map((o) => o.baseCents),
    [1005, 1005, 1005],
  )
  assert.equal(offers()[2].consentVersion, order().consentVersion)
  assert.ok(offers()[2].consentVersion > 0)
  assert.equal(order().estimatedHours, 96)
  assert.equal(order().paymentStatus, 'unpaid')
  assert.equal(await pay.count(), 0)
  await click(staff, 'Refresh')
  await text(editor, 'Accepted')

  // Only an explicit link can enable checkout. Inspect the redirect without
  // connecting to the placeholder provider.
  const link = 'https://example.org/fixture/1'
  await paymentLink.fill(link)
  await click(staff, 'Save changes')
  await disclosure.waitFor({ state: 'hidden' })
  await click(buyer, 'Refresh')
  await pay.waitFor()
  assert.equal(order().paymentMinor, 1635)
  const result = await buyer.request.get(url + (await pay.getAttribute('href')), { maxRedirects: 0 })
  assert.equal(result.headers().location, link)
  assert.equal(order().paymentStatus, 'unpaid')
  assert.deepEqual(errors, [])
  console.log(
    'Passed revised estimates, AI instructions, Persian decline, stale consent, approval and payment release.',
  )
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
