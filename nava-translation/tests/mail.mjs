import { switchInterface } from './site-language.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { createApp } from '../server/index.mjs'
import { openDatabase } from '../server/db.mjs'
import { setSession } from '../server/auth.mjs'

// In-memory sink. No provider, SMTP environment or customer data is used.
const directory = mkdtempSync(join(tmpdir(), 'nava-mail-'))
const attempts = []
const mailer = {
  sender: 'notify@example.test',
  configured: true,
  missing: [],
  async send(message) {
    attempts.push(message)
    if (attempts.length === 1) throw Object.assign(new Error('Test rejection'), { permanent: true })
  },
  close() {},
}
const origin = 'https://nava.example.test'
const server = createApp({ directory, mailOptions: { mailer, origin, pollMs: 100 } })
const db = openDatabase(directory)
const errors = []
let browser, url

async function session(admin) {
  const id = db
    .prepare("INSERT INTO users(name,email,salt,passwordHash,admin) VALUES(?,?,X'00',X'00',?)")
    .run(
      admin ? 'Admin' : 'Customer',
      admin ? 'staff@example.test' : 'user@example.test',
      Number(admin),
    ).lastInsertRowid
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
const click = (page, name) => page.getByRole('button', { name, exact: true }).click()
async function layout(page, name) {
  await page.evaluate(() => document.fonts.ready)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
  if (process.env.CAPTURES)
    await page.screenshot({ path: join(process.env.CAPTURES, 'mail-' + name + '.png') })
}
async function waitForStatus(status) {
  const current = () => db.prepare('SELECT status FROM mailQueue WHERE kind=?').get('test')?.status
  for (let i = 0; i < 100 && current() !== status; i++) await wait(50)
  assert.equal(current(), status)
}

try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + server.address().port
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  const customer = await session(false)
  await customer.goto(url + '/#account/profile')
  assert.equal((await customer.request.get(url + '/api/admin/mail')).status(), 403)
  await customer.selectOption('[name=mailLanguage]', 'fa')
  await customer.uncheck('[name=emailAlerts]')
  await click(customer, 'Save changes')
  await customer.getByText('Changes saved', { exact: true }).waitFor()
  await customer.setViewportSize({ width: 390, height: 830 })
  await customer.goto(url + '/fa#account/profile')
  await customer.locator('[name=mailLanguage]').waitFor()
  assert.equal(await customer.inputValue('[name=mailLanguage]'), 'fa')
  assert.equal(await customer.isChecked('[name=emailAlerts]'), false)
  await layout(customer, 'profile-fa')

  const staff = await session(true)
  await staff.goto(url + '/#account/admin')
  await click(staff.locator('.control-sidebar'), 'Email notifications')
  const panel = staff.locator('.mail-panel')
  await panel.locator('[name=enabled]').check()
  await panel.locator('[name=proposal]').uncheck()
  await click(panel, 'Save settings')
  await panel.getByText('Email settings saved.').waitFor()
  await layout(staff, 'settings-en')
  await click(panel, 'Preview')
  await panel.locator('[name=event]').selectOption('payment.assigned')
  const frame = panel.frameLocator('iframe')
  await frame.getByText('Your payment link is ready').waitFor()
  assert.equal(await frame.locator('a').getAttribute('href'), origin + '/#account/payment/123')
  assert.equal(await frame.locator('html').getAttribute('dir'), 'ltr')
  assert.equal(await panel.locator('iframe').getAttribute('sandbox'), '')
  await layout(staff, 'preview-en')
  await switchInterface(staff)
  await staff.setViewportSize({ width: 390, height: 830 })
  await panel.locator('[name=language]').selectOption('fa')
  await frame.getByText('لینک پرداخت شما آماده است').waitFor()
  assert.equal(await frame.locator('html').getAttribute('dir'), 'rtl')
  assert.equal(await frame.locator('a').getAttribute('href'), origin + '/fa#account/payment/123')
  assert.equal(await frame.locator('html').evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await layout(staff, 'preview-fa')
  await panel.locator('[name=event]').selectOption('test')
  await frame.getByText('ایمیل آزمایشی شما رسید').waitFor()
  assert.equal(await frame.locator('a').getAttribute('href'), origin + '/fa#account/admin')
  assert.ok(await panel.locator('[name=recipient]').isDisabled())
  assert.equal(attempts.length, 0)
  await click(panel, 'تنظیمات')
  assert.equal(await panel.locator('[name=proposal]').isChecked(), false)
  await panel.locator('[name=language]').selectOption('fa')
  await layout(staff, 'settings-fa')
  await click(panel, 'ارسال ایمیل آزمایشی')
  await waitForStatus('failed')
  await click(panel, 'گزارش ارسال')
  await click(panel, 'به‌روزرسانی ایمیل‌ها')
  await panel.locator('.mail-failed').waitFor()
  await click(panel, 'تلاش دوباره')
  await waitForStatus('sent')
  await click(panel, 'به‌روزرسانی ایمیل‌ها')
  await panel.locator('.mail-sent').waitFor()
  assert.match(await panel.locator('.mail-record').innerText(), /s\*\*\*@example\.test/)
  assert.equal(attempts.length, 2)
  assert.equal(attempts[0].to, 'staff@example.test')
  assert.equal(attempts[0].messageId, attempts[1].messageId)
  assert.match(attempts[1].html, /dir="rtl"/)
  await layout(staff, 'history-fa')
  assert.deepEqual(errors, [])
  console.log(
    'Passed email preferences, admin settings, bilingual previews, test delivery, masked log, retry and Persian mobile layout.',
  )
} finally {
  await browser?.close()
  if (server.listening) await new Promise((resolve) => server.close(resolve))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
