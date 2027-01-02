import { switchInterface } from './site-language.mjs'
// The server, database, users, downloads and browser context are disposable.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { openDatabase } from '../server/db.mjs'
import { setSession, register } from '../server/auth.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-records-'))
const server = createApp({
  directory,
  mailOptions: { mailer: { configured: false, missing: [], close() {} } },
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + server.address().port
const db = openDatabase(directory)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const password = 'Test-only admin password'
const errors = []
const button = (where, name) => where.getByRole('button', { name, exact: true })
async function session(id) {
  const page = await browser.newPage({ viewport: { width: 1250, height: 900 } })
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(7500)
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

try {
  await register(db, 'Coordinator', 'admin@example.org', password)
  db.exec('UPDATE users SET admin=1')
  const staff = await session(1)
  await staff.goto(url + '/#account/admin')
  const panel = staff.locator('.db-browser')
  const dialog = panel.locator('dialog[open]')
  const submit = dialog.locator('button[type=submit]')
  const field = (name) => dialog.locator('[name=' + name + ']')
  const collection = (name) => panel.locator('[name=collection]').selectOption(name)
  const open = (name) => button(panel, name).click()
  const summary = (name) => panel.locator('summary').filter({ hasText: name })
  async function save(confirm = '') {
    if (confirm) await field('confirm').fill(confirm)
    await field('password').fill(password)
    await submit.click()
    await dialog.waitFor({ state: 'hidden' })
  }
  async function download(confirm) {
    const event = staff.waitForEvent('download')
    await save(confirm)
    const result = await event
    return { name: result.suggestedFilename(), bytes: readFileSync(await result.path()) }
  }
  async function layout() {
    await staff.evaluate(() => document.fonts.ready)
    const overflows = await staff.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('.db-browser, dialog[open]')]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => [e.tagName, e.scrollWidth, e.clientWidth]),
    )
    assert.deepEqual(overflows, [])
  }

  await button(staff.locator('.control-sidebar'), 'Database').click()
  await summary('Coordinator').waitFor()
  await open('Add customer')
  await field('name').fill('Test customer')
  await field('email').fill('new@example.org')
  await field('newPassword').fill('Test-only customer password')
  await field('password').fill('wrong password')
  await submit.click()
  await dialog.getByRole('alert').waitFor()
  assert.equal(await field('password').inputValue(), '')
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n, 1)
  await save()
  await summary('Test customer').waitFor()
  assert.equal(db.prepare('SELECT consentAt FROM users WHERE id=2').get().consentAt, null)
  const buyer = await session(2)
  assert.equal((await buyer.request.get(url + '/api/admin/data')).status(), 403)
  assert.equal(
    (await buyer.request.post(url + '/api/admin/data/users/export', { data: { password } })).status(),
    403,
  )

  await panel.locator('[name=query]').fill('new@example.org')
  await open('Search')
  await summary('Coordinator').waitFor({ state: 'hidden' })
  await summary('Test customer').waitFor()
  await open('Export CSV')
  const csv = await download()
  assert.equal(csv.name, 'nava-users.csv')
  assert.match(csv.bytes.toString(), /new@example.org/)
  assert.doesNotMatch(csv.bytes.toString(), /admin@example.org|passwordHash|salt|tokenHash/)

  await collection('inquiries')
  await open('Add inquiry')
  await field('name').fill('Ada')
  await field('email').fill('ada@example.org')
  await field('subject').fill('Checking progress')
  await field('message').fill('Request received by phone.')
  await save()
  await summary('Ada').click()
  assert.equal(await button(panel, 'Delete record').count(), 0)
  await open('Edit inquiry')
  await field('status').selectOption('resolved')
  await field('subject').fill('Replied by phone')
  await save()
  await summary('resolved').click()
  await panel.getByText('Replied by phone', { exact: true }).waitFor()
  await open('Delete record')
  await field('confirm').fill('delete 2')
  await field('password').fill(password)
  await submit.click()
  await dialog.getByRole('alert').waitFor()
  assert.equal(db.prepare('SELECT COUNT(*) n FROM inquiries').get().n, 1)
  await save('delete 1')
  await panel.getByText('No matching records').waitFor()
  assert.equal(db.prepare('SELECT COUNT(*) n FROM inquiries').get().n, 0)

  await collection('tickets')
  await open('New ticket')
  await field('userId').selectOption('2')
  await field('subject').fill('Delivery options')
  await field('message').fill('Please confirm the source document.')
  await save()
  await summary('Delivery options').click()
  assert.equal(db.prepare('SELECT role FROM messages').get().role, 'support')
  await collection('proposals')
  await open('Offer a quote')
  await field('userId').selectOption('2')
  await field('source').selectOption('fr')
  await field('target').selectOption('ja')
  const region = field('paymentCurrency')
  assert.deepEqual(
    await region.locator('option').evaluateAll((options) => options.map((o) => o.value)),
    ['EUR', 'IRR'],
  )
  await region.selectOption('IRR')
  await field('scope').fill('French invoices')
  await field('quotePrice').fill('98.65')
  await field('quoteHours').fill('36')
  await field('deadline').fill(new Date(Date.now() + 72 * 3600 * 1000).toISOString().slice(0, 16))
  await field('quoteCertificate').check()
  await staff.setViewportSize({ width: 320, height: 680 })
  await layout()
  await save()
  await summary('French invoices').waitFor()
  assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0)
  await buyer.goto(url + '/#account/proposals')
  await buyer.locator('.proposal-summary').click()
  await buyer.locator('.proposal-quote').getByText('€98.65').waitFor()
  const accept = button(buyer, 'Accept quote')
  assert.equal(await accept.isDisabled(), true)
  await buyer.locator('.nava-consent input').check()
  await accept.click()
  await buyer.waitForURL('**/#account/payment/1')
  const order = db.prepare('SELECT * FROM orders').get()
  assert.equal(order.price, 98.65)
  assert.equal(order.baseCurrency, 'EUR')
  assert.equal(order.paymentCurrency, 'IRR')
  assert.equal(order.paymentMethod, 'iran')
  assert.equal(order.direction, 'fr-ja')
  assert.equal(order.certificate, 1)
  assert.equal(order.paymentUrl, null)
  assert.ok(order.consentAt)

  await open('Encrypted backup')
  const secret = 'Recovery phrase used only in this test'
  await field('passphrase').fill(secret)
  await field('again').fill(secret)
  const archive = await download('BACKUP')
  assert.match(archive.name, /\.nava$/)
  assert.equal(archive.bytes.subarray(0, 6).toString(), 'NAVA02')
  assert.ok(!archive.bytes.includes('new@example.org'))
  await collection('sessions')
  await summary('Account #2').click()
  await open('End session')
  await save('revoke 2')
  await summary('Account #2').waitFor({ state: 'hidden' })
  assert.equal((await buyer.request.get(url + '/api/orders/1/payment')).status(), 401)
  await switchInterface(staff)
  await staff.locator('html[dir=rtl]').waitFor()
  await panel.getByText('رکوردها و پشتیبان‌گیری').waitFor()
  await layout()
  assert.deepEqual(errors, [])
  assert.equal(db.prepare('PRAGMA foreign_key_check').get(), undefined)
  console.log(
    'Passed control panel records, reauthentication, filtered CSV, inquiry editing and deletion, support, consent for staff quotes, backups, session revocation and mobile RTL.',
  )
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
