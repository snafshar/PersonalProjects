import { switchInterface } from './site-language.mjs'
// An isolated customer and coordinator use the same order. No email or provider
// is contacted. Session setup follows tests/currencies.mjs.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { openDatabase } from '../server/db.mjs'
import { setSession } from '../server/auth.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-pricing-'))
const server = createApp({
  directory,
  mailOptions: { mailer: { configured: false, missing: [], close() {} } },
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + server.address().port
const db = openDatabase(directory)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const desktop = { width: 1366, height: 945 }
const mobile = { width: 320, height: 820 }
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
    await page.screenshot({ path: join(process.env.CAPTURES, 'pricing-' + name + '.png') })
}
try {
  const buyer = await session('customer')
  const staff = await session('coordinator', true)
  const estimate = buyer.locator('#estimate')
  const summary = estimate.locator('.estimate-numbers')
  const standard = buyer.locator('.plan.standard .rate')
  const controls = staff.locator('.pricing-settings')
  const publish = async () => {
    await click(staff, 'Review changes')
    await click(staff, 'Publish')
    await text(staff.locator('.site-actions'), 'Published')
  }
  const upload = async () => {
    await estimate.locator('input[type=file]').setInputFiles({
      name: 'document.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('word '.repeat(100)),
    })
    await estimate.locator('.doc').waitFor()
  }
  const consent = estimate.locator('.nava-consent input')
  const order = () => db.prepare('SELECT * FROM orders WHERE id=1').get()
  await buyer.goto(url, { waitUntil: 'networkidle' })
  await upload()
  await text(summary, '€5.00')
  await click(estimate, 'Continue to order')
  await consent.check()
  await staff.goto(url + '/#account/admin', { waitUntil: 'networkidle' })
  await click(staff.locator('.control-sidebar'), 'Site settings')
  await click(staff, 'Language pricing')
  await controls.locator('[name=sourcePercent]').fill('120')
  await controls.locator('[name=targetPercent]').fill('110')
  await text(controls, '€66.00')
  await controls.locator('[name=pairPercent]').fill('135')
  await text(controls, '€67.50')
  await controls.scrollIntoViewIfNeeded()
  await layout(staff, 'admin')
  await publish()
  // The old consent cannot commit the earlier total after an admin rate change.
  await click(estimate, 'Submit order')
  await text(summary, '€6.75')
  assert.equal(await consent.isChecked(), false)
  assert.equal(order(), undefined)
  await consent.check()
  await click(estimate, 'Submit order')
  await buyer.waitForURL('**/#account/payment/1')
  assert.equal(order().price, 6.75)
  assert.equal(order().baseCurrency, 'EUR')
  assert.equal(JSON.parse(order().pricingSnapshot).pairPercent, 135)
  await buyer.goto(url, { waitUntil: 'networkidle' })
  await text(standard, '€0.0675')
  await text(buyer.locator('.plan-languages'), 'Italian to Spanish')
  await upload()
  await text(summary, '€6.75')
  await click(estimate, 'Swap languages')
  await text(summary, '€5.00')
  await text(standard, '€0.05')
  await click(estimate, 'Swap languages')
  await text(summary, '€6.75')
  await estimate.locator('[name=targetLanguage]').click()
  await buyer.locator('[name=findLanguage]').fill('Japanese')
  await buyer.locator('button[data-language=ja]').click()
  await text(summary, '€7.20')
  await text(standard, '€0.072')
  await buyer.setViewportSize(mobile)
  await switchInterface(buyer)
  await text(buyer.locator('.plan-languages'), 'ایتالیایی به ژاپنی')
  await text(summary, '€7.20')
  await estimate.scrollIntoViewIfNeeded()
  await layout(buyer, 'customer-fa')
  await controls.locator('[name=pairPercent]').fill('')
  await text(controls, '€66.00')
  await publish()
  await staff.setViewportSize(mobile)
  await switchInterface(staff)
  await controls.locator('[name=sourcePercent]').scrollIntoViewIfNeeded()
  await layout(staff, 'admin-fa')
  await buyer.goto(url, { waitUntil: 'networkidle' })
  await text(standard, '€0.066')
  assert.equal(order().price, 6.75)
  assert.equal(JSON.parse(order().pricingSnapshot).pairPercent, 135)
  assert.deepEqual(errors, [])
  console.log(
    'Passed language pricing, live pair changes, reversed rates, settings publication, stale checkout, order snapshots and mobile RTL.',
  )
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
