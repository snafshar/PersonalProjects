import { switchInterface } from './site-language.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { openDatabase } from '../server/db.mjs'
import { setSession } from '../server/auth.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-currencies-'))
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
async function shot(p, name) {
  await p.evaluate(() => document.fonts.ready)
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    false,
    name,
  )
  if (process.env.CAPTURES)
    await p.screenshot({ path: join(process.env.CAPTURES, 'currencies-' + name + '.png') })
}
try {
  const buyer = await session(false)
  const staff = await session(true)
  const nav = staff.locator('.control-sidebar')
  const payNow = buyer.getByRole('link', { name: 'Pay now', exact: true })
  const choice = buyer.locator('[name=paymentCurrency]')
  const order = (id) => db.prepare('SELECT * FROM orders WHERE id=?').get(id)
  const publish = async () => {
    await click(staff, 'Review changes')
    await click(staff, 'Publish')
    await text(staff.locator('.site-actions'), 'Published')
  }
  const currencies = async () => {
    await click(nav, 'Site settings')
    await click(staff, 'Currencies')
  }
  // Only temporary data. The example provider is never visited.
  await staff.goto(url + '/#account/admin')
  await currencies()
  await staff.check('[name=enable-IRR]')
  await staff.fill('[name=fx-IRR]', '100001')
  await shot(staff, 'site-settings')
  await publish()
  await buyer.goto(url, { waitUntil: 'networkidle' })
  const pricingRegion = buyer.locator('[name=pricingCurrency]')
  assert.deepEqual(
    await pricingRegion.locator('option').evaluateAll((options) => options.map((o) => o.value)),
    ['EUR', 'IRR'],
  )
  const faq = buyer.locator('#faq')
  assert.doesNotMatch(await faq.innerText(), /Iranian bank card|rial\b|IRR/)
  await pricingRegion.selectOption('IRR')
  await text(faq, 'Can I use an Iranian bank card?')
  assert.doesNotMatch(await buyer.locator('.plan.standard').innerText(), /€|EUR/)
  await text(buyer.locator('.plan-languages'), 'Italian to Spanish')
  await text(buyer.locator('.plan.standard'), '5,000,050 IRR')
  await switchInterface(buyer)
  await text(buyer.locator('.plan.standard'), '۵٬۰۰۰٬۰۵۰ IRR')
  await switchInterface(buyer)
  await buyer.setViewportSize({ width: 320, height: 880 })
  await buyer.locator('.plan-currency').scrollIntoViewIfNeeded()
  await shot(buyer, 'pricing')
  await pricingRegion.selectOption('EUR')
  assert.doesNotMatch(await faq.textContent(), /Iranian bank card|rial\b|IRR/)
  assert.doesNotMatch(await buyer.locator('.plan.standard').innerText(), /IRR|toman/)
  await buyer.setViewportSize({ width: 1366, height: 945 })
  await staff.fill('[name=fx-IRR]', '')
  await publish()

  async function submitOrder(id, code) {
    await buyer.goto(url + '/#account/new')
    await buyer.locator('#estimate input[type=file]').setInputFiles({
      name: code + '.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('word '.repeat(201)),
    })
    await text(buyer, '€10.05')
    assert.equal(await choice.inputValue(), 'EUR')
    assert.deepEqual(
      await choice.locator('option').evaluateAll((options) => options.map((o) => o.value)),
      ['EUR', 'IRR'],
    )
    if (code === 'EUR') {
      await shot(buyer, 'euro-estimate')
    } else {
      await choice.selectOption('IRR')
      await text(buyer, 'Nava will quote the amount after review.')
      await switchInterface(buyer)
      await buyer.setViewportSize({ width: 320, height: 880 })
      await shot(buyer, 'estimate-fa')
      await switchInterface(buyer)
    }
    assert.equal(await choice.inputValue(), code)
    await buyer.locator('.nava-consent input').check()
    await click(buyer, 'Submit order')
    await buyer.waitForURL('**/#account/payment/' + id)
    await text(buyer, code === 'EUR' ? 'Awaiting link' : 'Awaiting local quote')
    assert.equal(order(id).paymentCurrency, code)
    assert.equal(order(id).paymentMinor, null)
    assert.equal(await choice.count(), 0)
    assert.equal(await payNow.count(), 0)
    const request = code === 'EUR' ? 'Request payment link' : 'Request local quote'
    await click(buyer, request)
    await buyer.getByRole('button', { name: request }).waitFor({ state: 'hidden' })
    await text(buyer, 'View request #' + id)
    assert.equal(order(id).paymentCurrency, code)
  }

  async function checkout(id, code, amount, minor, display) {
    await submitOrder(id, code)
    await click(nav, 'Orders')
    await click(staff, 'Refresh')
    await staff
      .locator('button.admin-row')
      .filter({ hasText: code + '.txt' })
      .click()
    if (code === 'IRR') await staff.fill('[name=localTotal]', '۱۲۳۴۵۶۷')
    await text(staff.locator('.admin-local-summary'), display)
    const provider =
      code === 'EUR'
        ? 'https://www.paypal.com/invoice/p/fixture-' + id
        : 'https://example.org/fixture/' + id
    await staff.fill('[name=paymentUrl]', provider)
    if (code === 'IRR') await staff.check('[name=providerConfirmed]')
    await click(staff, 'Save changes')
    await text(staff, 'Changes saved')
    assert.equal(order(id).paymentMinor, minor)
    assert.equal(order(id).paymentMethod, code === 'IRR' ? 'iran' : 'international')
    await click(buyer, 'Refresh')
    await payNow.waitFor()
    assert.equal(await choice.count(), 0)
    const record = buyer.locator('.pay-record')
    await text(record, display)
    const path = await payNow.getAttribute('href')
    assert.match(path, /^\/api\/orders\/\d+\/pay\/\d+$/)
    const checkout = () => buyer.request.get(url + path, { maxRedirects: 0 })
    assert.equal((await checkout()).headers().location, provider)
    assert.equal((await staff.request.get(url + path, { maxRedirects: 0 })).status(), 404)
    if (code === 'EUR') {
      assert.equal((await record.textContent()).includes('USD'), false)
      await shot(buyer, 'euro-checkout')
    } else {
      await currencies()
      await staff.uncheck('[name=enable-IRR]')
      await publish()
      await click(buyer, 'Refresh')
      await text(buyer, 'Payment paused')
      assert.equal(await payNow.count(), 0)
      assert.equal((await checkout()).status(), 409)
      await staff.check('[name=enable-IRR]')
      await staff.fill('[name=fx-IRR]', '110001')
      await publish()
      await click(buyer, 'Refresh')
      await payNow.waitFor()
      await click(nav, 'Orders')
      await staff.locator('button.admin-row').filter({ hasText: 'IRR.txt' }).click()
      await text(record, 'Fixed quote from Nava')
      await text(record, '123,456.7 toman')
      await switchInterface(buyer)
      await text(record, '۱٬۲۳۴٬۵۶۷ IRR')
      await text(record, '۱۲۳٬۴۵۶٫۷ تومان')
      await shot(buyer, 'pay-fa')
      await switchInterface(buyer)
    }
    await click(buyer, 'I already paid')
    await buyer.fill('[name=reference]', 'reported-' + code)
    await click(buyer, 'Send for verification')
    await text(buyer, 'Payment under review')
    assert.equal(await payNow.count(), 0)
    assert.equal((await checkout()).status(), 409)
    await click(staff, 'Refresh')
    await text(staff, 'reported-' + code)
    for (const status of ['paid', 'refunded']) {
      await staff.selectOption('[name=paymentStatus]', status)
      await staff.fill('[name=reference]', status + '-' + code)
      await staff.check('[name=verified]')
      await staff.fill('[name=total]', '10.06')
      await click(staff, 'Save changes')
      await text(staff, 'Enter the exact order total you verified with the provider.')
      await staff.fill('[name=total]', amount)
      staff.once('dialog', (d) => d.accept())
      await click(staff, 'Save changes')
      await text(staff, status + '-' + code)
      await click(buyer, 'Refresh')
      await text(record, status === 'paid' ? 'Payment receipt' : 'Refund record')
      await text(record, display)
      await text(record, status + '-' + code)
      assert.equal(order(id).paymentMinor, minor)
      if (code === 'IRR') {
        await text(record, '123,456.7 toman')
        await switchInterface(buyer)
        await shot(buyer, status + '-fa')
        await switchInterface(buyer)
      }
    }
    await buyer.locator('.payment-history summary').click()
    await text(buyer, 'Full refund confirmed')
    assert.equal(await buyer.locator('.event-terms').getByText(display, { exact: true }).count(), 4)
    assert.equal(order(id).paymentStatus, 'refunded')
  }
  await checkout(1, 'EUR', '10.05', 1005, '10.05 EUR')
  await checkout(2, 'IRR', '1234567', 1234567, '1,234,567 IRR')
  // Dashboard revenue excludes the two refunded orders and never combines unlike units.
  const paid = db.prepare(`INSERT INTO orders(userId,fileName,source,direction,plan,notes,words,price,
    paymentStatus,paymentCurrency,paymentMethod,paymentMinor) VALUES
    (1,'report.txt',X'61','en-fa','standard','',201,10.05,'paid',?,?,?)`)
  for (const [code, minor] of [
    ['EUR', 905],
    ['IRR', 1234567],
    ['KWD', 3011],
    ['EUR', 105],
    ['USD', 1005],
  ])
    paid.run(code, code === 'IRR' ? 'iran' : 'international', minor)
  await click(nav, 'Overview')
  await text(staff.locator('.ctl-metrics'), '10.10 EUR')
  assert.deepEqual((await staff.locator('.ctl-total').allTextContents()).sort(), [
    '1,234,567 IRR',
    '10.05 USD',
    '10.10 EUR',
    '3.011 KWD',
  ])
  await shot(staff, 'totals')
  assert.deepEqual(errors, [])
  console.log(
    'Passed rate and manual currency settings, local estimates, requests, link controls, settlement, refunds, stale links and English/Persian layouts.',
  )
} finally {
  await browser.close()
  await new Promise((r) => server.close(r))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
