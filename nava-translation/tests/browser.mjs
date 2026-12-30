import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-browser-'))
const server = createApp({ directory })
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let browser
try {
  const operator = (...args) =>
    execFileSync(process.execPath, ['server/operator.mjs', ...args], {
      env: { ...process.env, DATA_DIR: directory },
    })
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const check = (s) => page.getByText(s, { exact: true }).first().waitFor()
  const capture = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      'Horizontal overflow in ' + name,
    )
    if (process.env.CAPTURES) await page.screenshot({ path: join(process.env.CAPTURES, name + '.png') })
  }
  await page.goto('http://127.0.0.1:' + server.address().port, { waitUntil: 'networkidle' })
  await click('Swap languages')
  assert.equal(await page.getByLabel('Source language').inputValue(), 'fa')
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'نامه.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('روز خوبی داشته باشید'),
    })
  await check('$0.20')
  await page.locator('.quote select').selectOption('professional')
  await check('$0.32')
  await capture('estimate')
  await click('Continue to order')
  await page.locator('dialog .link').click()
  await page.fill('input[name=name]', 'Sample User')
  const login = async (label) => {
    await page.fill('input[name=email]', 'test@example.org')
    await page.fill('input[name=password]', 'browser-example-only')
    await page.locator('dialog form').getByRole('button', { name: label }).click()
  }
  await capture('signup')
  await login('Sign up')
  await page.getByLabel('Translator notes').fill('Friendly tone')
  await capture('checkout')
  await page.setViewportSize({ width: 320, height: 740 })
  await capture('checkout-mobile')
  await page.setViewportSize({ width: 1366, height: 900 })
  await click('Submit order')
  await check('Submitted')
  await page.locator('.account-summary').click()
  await check('Persian to English')
  await check('Friendly tone')
  await check('$0.32')
  await capture('submitted')
  const translated = join(directory, 'letter.txt')
  writeFileSync(translated, 'Have a good day.')
  operator('deliver', '1', translated)
  await click('Refresh')
  await check('Completed')
  const download = page.waitForEvent('download')
  await page.getByText('Download translation').click()
  assert.equal(readFileSync(await (await download).path(), 'utf8'), 'Have a good day.')
  await click('Personal information')
  await page.getByLabel('Phone number').fill('+123456789')
  await click('Save changes')
  await check('Changes saved')
  await click('Pricing')
  await check('Standard')
  await capture('prices')
  await click('Choose Express')
  await check('Choose file')
  await page.getByText('Express ·', { exact: false }).first().waitFor()
  await click('Support tickets')
  await click('New ticket')
  await page.getByLabel('Subject').fill('Delivery date')
  await page.getByLabel('Message').fill('Can you confirm the deadline?')
  await click('Submit ticket')
  await check('Open')
  operator('reply', '1', 'Yes, confirmed.')
  await click('Refresh')
  await check('Yes, confirmed.')
  await page.setViewportSize({ width: 375, height: 812 })
  await capture('tickets')
  await click('Sign out')
  await click('Sign in')
  await login('Sign in')
  await check('Completed')
  await page.reload()
  await check('Completed')
  await page.locator('.account-summary').click()
  await capture('orders')
  await click('Profile')
  assert.equal(await page.getByLabel('Phone number').inputValue(), '+123456789')
  await page.locator('.locale').click()
  await page.waitForSelector('html[dir=rtl]')
  await capture('profile')
  await page.locator('.account-menu button').nth(1).click()
  await check('انتخاب فایل')
  await capture('new')
  await page.locator('.brand').first().click()
  await page.waitForSelector('.hero')
  await capture('persian')
  for (const width of [320, 360, 414, 550, 600, 768, 960, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    await capture('fa' + width)
  }
  assert.deepEqual(errors, [])
  console.log('Passed checkout, delivery, profile, tickets, sign-in and responsive RTL checks.')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.close(resolve))
  rmSync(directory, { recursive: true, force: true })
}
