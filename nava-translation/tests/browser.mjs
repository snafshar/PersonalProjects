import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { createCaptcha } from '../server/captcha.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-browser-'))
// Only this temporary server uses a known answer. The normal challenge and
// one-use verification paths still execute for both registration and sign-in.
const captchaAnswer = '12345'
const server = createApp({ directory, captcha: createCaptcha({ generate: () => captchaAnswer }) })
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
  const link = (name) => page.getByRole('link', { name, exact: true })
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
  await capture('home')
  const footer = page.locator('footer')
  for (const [platform, expected] of [
    ['WhatsApp', 'wa.me'],
    ['Telegram', 't.me'],
    ['Instagram', 'www.instagram.com'],
  ]) {
    const url = new URL(
      await page
        .locator('.nava-socials')
        .getByRole('link', { name: new RegExp(platform, 'i') })
        .getAttribute('href'),
    )
    assert.equal(url.protocol, 'https:')
    assert.equal(url.hostname, expected)
  }
  await footer.getByText(/about us/i).click()
  const policy = page.locator('dialog.nava-policy[open]')
  await policy.getByRole('heading', { name: 'About us' }).waitFor()
  await capture('about')
  await policy.getByRole('button', { name: 'Close' }).click()
  await footer.getByText(/rules/i).click()
  await policy.getByRole('heading', { name: 'Rules of the website' }).waitFor()
  await page.keyboard.press('Escape')
  await policy.waitFor({ state: 'detached' })
  await page.evaluate(() => window.scrollTo(0, 0))
  await click('Swap languages')
  assert.equal(await page.getByLabel('Source language').inputValue(), 'fa')
  await page.locator('input[type=file]').setInputFiles({
    name: 'نامه.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('روز خوبی داشته باشید'),
  })
  await check('$0.20')
  await page.locator('.quote select').selectOption('professional')
  await check('$0.32')
  await capture('estimate')
  await click('Continue to order')
  await page.locator('dialog.auth').getByRole('button', { name: 'Sign up', exact: true }).click()
  await page.fill('input[name=name]', 'Sample User')
  const consent = page.locator('.nava-consent input[type=checkbox]')
  assert.equal(await consent.isChecked(), false)
  assert.equal(await consent.evaluate((e) => e.validity.valueMissing), true)
  await page.locator('.nava-consent button').click()
  await policy.getByRole('combobox').selectOption('8')
  await capture('rules')
  await page.keyboard.press('Escape')
  await policy.waitFor({ state: 'detached' })
  assert.equal(await page.inputValue('input[name=name]'), 'Sample User')
  await consent.check()
  const login = async (label) => {
    await page.fill('input[name=email]', 'test@example.org')
    await page.fill('input[name=password]', 'browser-example-only')
    await page.locator('.captcha-entry img').waitFor()
    await page.fill('input[name=captchaAnswer]', captchaAnswer)
    await page.locator('dialog.auth form').getByRole('button', { name: label, exact: true }).click()
  }
  await page.locator('.captcha-entry img').waitFor()
  await capture('signup')
  await login('Sign up')
  await page.getByLabel('Translator notes').fill('Friendly tone')
  assert.equal(await consent.isChecked(), false)
  assert.equal(await consent.evaluate((e) => e.validity.valueMissing), true)
  await consent.check()
  await capture('checkout')
  await page.setViewportSize({ width: 320, height: 740 })
  await capture('checkout-mobile')
  await page.setViewportSize({ width: 1366, height: 900 })
  await click('Submit order')
  await page.waitForURL('**/#account/payment/1')
  await link('My orders').waitFor()
  await check('$0.32')
  await capture('payment-request')
  await link('My orders').click()
  await check('Submitted')
  assert.equal(await page.locator('.admin-access').count(), 0)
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
  await page.waitForSelector('.hero')
  operator('grant-admin', '1')
  await click('Sign in')
  await login('Sign in')
  await check('Completed')
  await page.reload()
  await check('Completed')
  await page.locator('.admin-access').first().click()
  await page.waitForURL('**/#account/admin')
  const sidebar = page.locator('.control-sidebar')
  await sidebar.waitFor()
  await capture('admin-mobile')
  await page.setViewportSize({ width: 1366, height: 900 })
  await capture('admin')
  await page.locator('.locale').click()
  await page.waitForSelector('html[dir=rtl]')
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await capture('admin-fa' + width)
  }
  await page.locator('.locale').click()
  await page.waitForSelector('html[dir=ltr]')
  for (const section of ['Customers', 'Payments', 'Tickets', 'Site settings', 'Activity', 'Orders']) {
    await sidebar.getByRole('button', { name: section, exact: true }).click()
    await capture('admin-' + section.toLowerCase().replace(' ', '-'))
  }
  await sidebar.getByRole('button', { name: 'Site settings', exact: true }).click()
  await click('Homepage content')
  await page.fill('#title-stepsEn0', 'Submit a document')
  await page.fill('#title-faqEn0', 'Which file types are accepted?')
  await click('Social links')
  await page.getByLabel('Instagram', { exact: true }).fill('https://www.instagram.com/example/')
  await click('Review changes')
  await click('Publish')
  await check('Published')
  const visitor = await browser.newPage()
  await visitor.goto('http://127.0.0.1:' + server.address().port, { waitUntil: 'networkidle' })
  await visitor.getByText('Submit a document', { exact: true }).waitFor()
  await visitor.getByText('Which file types are accepted?', { exact: true }).waitFor()
  assert.equal(
    await visitor.locator('.nava-socials a').last().getAttribute('href'),
    'https://www.instagram.com/example/',
  )
  await visitor.locator('.locale').click()
  await visitor.getByText('بارگذاری فایل', { exact: true }).waitFor()
  await visitor.close()
  await sidebar.getByRole('button', { name: 'Orders', exact: true }).click()
  await page.locator('button.admin-row').first().click()
  const paymentUrl = 'https://example.com/pay/123'
  await page.fill('input[name=paymentUrl]', paymentUrl)
  await capture('admin-edit-order')
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/admin/orders/1') && response.request().method() === 'PATCH',
  )
  await click('Save changes')
  assert.equal((await saved).status(), 200)
  await sidebar.getByRole('link', { name: 'My account', exact: true }).click()
  await page.waitForURL('**/#account/orders')
  await page.setViewportSize({ width: 375, height: 812 })
  await page.locator('.account-summary').click()
  await link('Payment details').click()
  await page.waitForURL('**/#account/payment/1')
  assert.equal(await link('Pay now').getAttribute('href'), paymentUrl)
  await capture('payment-mobile')
  await link('My orders').click()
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
  console.log(
    'Passed policies, CAPTCHA, consent, orders, payments, delivery, profile, tickets, admin and responsive RTL checks.',
  )
} finally {
  await browser?.close()
  await new Promise((resolve) => server.close(resolve))
  rmSync(directory, { recursive: true, force: true })
}
