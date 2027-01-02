import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { createCaptcha } from '../server/captcha.mjs'
import { openDatabase } from '../server/db.mjs'
import { register } from '../server/auth.mjs'
import { switchInterface } from './site-language.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-reset-browser-'))
const email = 'reader@example.org'
const messages = []
const mailer = {
  configured: true,
  sender: 'sender@example.org',
  missing: [],
  async send(m) {
    messages.push(m)
  },
  close() {},
}
const db = openDatabase(directory)
await register(db, 'Reader', email, 'temporary browser password')
const server = createApp({
  directory,
  captcha: createCaptcha({ generate: () => '12345' }),
  mailOptions: { mailer, origin: 'https://nava.example.org', adminEmails: '' },
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  const page = await browser.newPage({ viewport: { width: 320, height: 740 } })
  const errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  const origin = 'http://127.0.0.1:' + server.address().port
  const dialog = page.locator('dialog.auth')
  const click = (name) => dialog.getByRole('button', { name, exact: true }).click()
  const fill = (key, value) => dialog.locator('[name=' + key + ']').fill(value)
  const check = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await dialog.evaluate((el) => el.scrollWidth > el.clientWidth), false, name)
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      name,
    )
    if (process.env.CAPTURES)
      await page.screenshot({ path: join(process.env.CAPTURES, 'reset-' + name + '.png') })
  }
  const captcha = async () => {
    await dialog.locator('.captcha-entry img').waitFor()
    await fill('captchaAnswer', '12345')
  }
  await page.goto(origin, { waitUntil: 'networkidle' })
  await switchInterface(page)
  await page.locator('header').getByRole('button', { name: 'ورود', exact: true }).click()
  await click('رمز عبور را فراموش کرده‌اید؟')
  await dialog.locator('.captcha-entry img').waitFor()
  await check('request-fa')
  await click('کد را دریافت کرده‌ام')
  await check('reset-fa')
  await click('بازگشت به ورود')
  await page.keyboard.press('Escape')
  await switchInterface(page)
  await page.locator('header').getByRole('button', { name: 'Sign in', exact: true }).click()
  await fill('email', email)
  await click('Forgot password?')
  assert.equal(await dialog.locator('[name=email]').inputValue(), email)
  await captcha()
  await click('Send recovery code')
  await dialog.locator('[name=code]').waitFor()
  await check('code-en')
  assert.equal(messages.length, 1)
  const code = messages[0].text.match(/(?:[A-Z2-9]{4} ){3}[A-Z2-9]{4}/)[0]
  const password = 'new browser account passphrase'
  await fill('password', password)
  await fill('repeatPassword', 'an incorrect password')
  await fill('code', 'incorrect')
  await click('Reset password')
  await dialog.getByText('The passwords do not match.').waitFor()
  await fill('repeatPassword', password)
  await click('Reset password')
  await dialog.getByText('This recovery code is invalid or expired.').waitFor()
  await fill('code', code)
  await click('Reset password')
  await dialog.getByText('Password updated. Sign in with your new password.').waitFor()
  await check('success-en')
  assert.equal(messages.length, 2)
  assert.ok(!page.url().includes(code))
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n, 0)
  await fill('email', email)
  await fill('password', password)
  await captcha()
  await click('Sign in')
  await page.waitForURL('**/#account/orders')
  await page.getByText('No orders yet', { exact: true }).waitFor()
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n, 1)
  assert.deepEqual(errors, [])
  console.log(
    'Passed recovery via mock SMTP, English and Persian mobile forms, mismatch, invalid code, reset and sign-in.',
  )
} finally {
  await browser?.close()
  await new Promise((resolve) => server.close(resolve))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
