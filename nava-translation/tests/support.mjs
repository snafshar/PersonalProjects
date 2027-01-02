import { switchInterface } from './site-language.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { openDatabase } from '../server/db.mjs'
import { setSession } from '../server/auth.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-support-'))
const server = createApp({ directory })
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
    await p.screenshot({ path: join(process.env.CAPTURES, 'support-' + name + '.png') })
}
try {
  const buyer = await session(false)
  const staff = await session(true)
  db.exec(`INSERT INTO orders(userId,fileName,source,direction,plan,notes,words,price,estimatedHours,baseCurrency,paymentCurrency)
  VALUES(1,'report.txt',X'41','en-fa','standard','',1500,75,24,'EUR','EUR')`)
  await buyer.goto(url + '/#account/payment/1')
  await buyer.getByRole('link', { name: 'Contact support about this order' }).click()
  await buyer.waitForURL('**/#account/tickets/new/1')
  assert.equal(await buyer.inputValue('select[name=orderId]'), '1')
  await buyer.selectOption('[name=category]', 'payment')
  await buyer.selectOption('[name=priority]', 'urgent')
  await buyer.fill('[name=subject]', 'Please confirm billing')
  await buyer.fill('textarea[name=body]', 'May I have a link for my translation?')
  await click(buyer, 'Submit ticket')
  await buyer.waitForURL('**/#account/tickets/1')
  await text(buyer, 'Open')
  await staff.goto(url + '/#account/admin')
  const nav = staff.locator('.control-sidebar')
  await click(nav, 'Tickets')
  await staff.locator('.admin-row').first().click()
  await text(staff, 'May I have a link for my translation?')
  await staff.fill('[name=body]', 'I will assign the link now.')
  await shot(staff, 'reply')
  await click(staff, 'Save changes')
  await text(staff, 'Changes saved')
  await click(buyer, 'Refresh')
  await text(buyer, 'I will assign the link now.')
  await text(buyer, 'Answered')
  await click(buyer, 'Close ticket')
  await text(buyer, 'Closed')
  await buyer.fill('textarea[name=body]', 'Thank you. Can you check this again?')
  await click(buyer, 'Reopen and reply')
  await text(buyer, 'Open')
  await switchInterface(buyer)
  await buyer.setViewportSize({ width: 320, height: 820 })
  await shot(buyer, 'mobile-fa')
  await switchInterface(buyer)
  await buyer.setViewportSize({ width: 390, height: 825 })
  await click(staff, 'Open order #1')
  await staff.fill('input[name=paymentUrl]', 'https://example.org/checkout/123')
  await click(staff, 'Save changes')
  await text(staff, 'Changes saved')
  await buyer.locator('a[href="#account/payment/1"]').first().click()
  await click(buyer, 'I already paid')
  await buyer.fill('[name=reference]', 'order-1-missing')
  await click(buyer, 'Send for verification')
  await text(buyer, 'Payment under review')
  await click(staff, 'Refresh')
  await text(staff, 'order-1-missing')
  await staff.selectOption('[name=paymentStatus]', 'reject')
  await staff.fill('[name=paymentNote]', 'Please check the transaction number.')
  await click(staff, 'Save changes')
  await text(staff, 'Please check the transaction number.')
  await click(buyer, 'Refresh')
  await text(buyer, 'Please check the transaction number.')
  await click(buyer, 'I already paid')
  await buyer.fill('[name=reference]', 'order-1-correct')
  await click(buyer, 'Send for verification')
  await text(buyer, 'Payment under review')
  await click(staff, 'Refresh')
  await text(staff, 'order-1-correct')
  async function settle(action, reference) {
    await staff.selectOption('[name=paymentStatus]', action)
    await staff.fill('[name=total]', '75.00')
    await staff.fill('[name=reference]', reference)
    await staff.check('[name=verified]')
    staff.once('dialog', (d) => d.accept())
    await click(staff, 'Save changes')
    await text(staff, reference)
    await click(buyer, 'Refresh')
  }
  await settle('paid', 'verified-order-1')
  await text(buyer, 'Payment receipt')
  await settle('refunded', 'refund-order-1')
  await text(buyer, 'Refund record')
  await buyer.locator('.payment-history summary').click()
  await text(buyer, 'Full refund confirmed')
  await switchInterface(buyer)
  await buyer.setViewportSize({ width: 320, height: 860 })
  await shot(buyer, 'refund-fa')
  assert.deepEqual(errors, [])
  const order = db.prepare('SELECT * FROM orders WHERE id=1').get()
  assert.equal(order.status, 'cancelled')
  assert.equal(order.paymentUrl, null)
  assert.equal(order.paymentStatus, 'refunded')
  assert.equal(db.prepare('SELECT count(*) AS n FROM messages WHERE ticketId=1').get().n, 3)
  console.log(
    'Passed customer and staff support, closure, reopening, rejection, resubmission, confirmation, refund, history and mobile Persian layout.',
  )
} finally {
  await browser.close()
  await new Promise((r) => server.close(r))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
