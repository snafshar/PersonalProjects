import { openDatabase, write } from '../server/db.mjs'
import { updateOrder } from '../server/payments.mjs'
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
// one-use verification paths still execute for registration, sign-in and contact.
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
  const capture = async (name, target = page) => {
    await target.evaluate(() => document.fonts.ready)
    assert.equal(
      await target.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      'Horizontal overflow in ' + name,
    )
    if (process.env.CAPTURES)
      await target.screenshot({ path: join(process.env.CAPTURES, name + '.png') })
  }
  const origin = 'http://127.0.0.1:' + server.address().port
  await page.goto(origin, { waitUntil: 'networkidle' })
  await capture('home')
  const footer = page.locator('footer')
  // A fresh site has no direct chat destinations. It must not expose share links.
  assert.equal(await footer.getByRole('link', { name: /WhatsApp|Telegram/i }).count(), 0)
  assert.equal(await link('Instagram').getAttribute('href'), 'https://www.instagram.com/')
  await footer.getByRole('link', { name: 'About us' }).click()
  await page.waitForURL(origin + '/about')
  await page.getByRole('heading', { name: 'About us', level: 1 }).waitFor()
  await capture('about')
  await footer.getByRole('link', { name: 'Website rules' }).click()
  await page.waitForURL(origin + '/rules')
  await page.getByRole('heading', { name: 'Website rules and disclaimer', level: 1 }).waitFor()
  await link('Home').click()
  await page.waitForURL(origin + '/')
  await click('Swap languages')
  assert.equal(await page.getByRole('button', { name: 'Source language' }).getAttribute('value'), 'fa')
  await page.locator('input[type=file]').setInputFiles({
    name: 'نامه.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('روز خوبی داشته باشید'),
  })
  await check('€0.20')
  await page.locator('.quote select[name=plan]').selectOption('professional')
  await check('€0.32')
  await capture('estimate')
  await click('Continue to order')
  await page.locator('dialog.auth').getByRole('button', { name: 'Sign up', exact: true }).click()
  await page.fill('input[name=name]', 'Sample User')
  const consent = page.locator('.nava-consent input[type=checkbox]')
  assert.equal(await consent.isChecked(), false)
  assert.equal(await consent.evaluate((e) => e.validity.valueMissing), true)
  await page.locator('.nava-consent button').click()
  const policy = page.locator('dialog.nava-policy[open]')
  await policy.getByRole('heading', { name: 'Rules of the website' }).waitFor()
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
  await check('€0.32')
  await capture('payment-request')
  await link('My orders').click()
  await check('Submitted')
  assert.equal(await page.locator('.admin-access').count(), 0)
  await page.locator('.account-summary').click()
  await check('Persian to English')
  await check('Friendly tone')
  await check('€0.32')
  await capture('submitted')
  const translated = join(directory, 'letter.txt')
  writeFileSync(translated, 'Have a good day.')
  const fixture = openDatabase(directory)
  write(fixture, () => {
    updateOrder(fixture, null, 1, { revision: 1, paymentUrl: 'https://example.com/pay/123' })
    updateOrder(fixture, null, 1, {
      revision: 2,
      paymentStatus: 'paid',
      paymentReference: 'txn-browser-1',
      verifiedCents: 32,
      verified: true,
    })
  })
  fixture.close()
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
  for (const section of [
    'Customers',
    'Payments',
    'Tickets',
    'Blog',
    'Site settings',
    'Activity',
    'Orders',
  ]) {
    await sidebar.getByRole('button', { name: section, exact: true }).click()
    await capture('admin-' + section.toLowerCase().replace(' ', '-'))
  }
  await sidebar.getByRole('button', { name: 'Blog', exact: true }).click()
  await page.locator('.post-list button').first().click()
  await page.locator('.post-form .search-preview span').waitFor()
  await page.locator('.post-languages button[lang="fa"]').click()
  assert.match(await page.locator('.post-form .search-preview span').innerText(), /[آ-ی]/)
  await capture('admin-blog-edit')
  await click('All articles')
  await sidebar.getByRole('button', { name: 'Site settings', exact: true }).click()
  await click('Homepage content')
  await page.fill('#title-stepsEn0', 'Submit a document')
  await page.fill('#title-faqEn0', 'Which file types are accepted?')
  await click('Social links')
  await page.getByLabel('Public contact email', { exact: true }).fill('contact@example.org')
  await page.getByLabel('WhatsApp', { exact: true }).fill('+1 (202) 555-0142')
  await page.getByLabel('Telegram', { exact: true }).fill('@example_support')
  await page.getByLabel('Instagram', { exact: true }).fill('https://www.instagram.com/example/')
  await click('SEO')
  const homeTitle = 'English and Persian document translation | Nava'
  await page.getByLabel('Homepage title').fill(homeTitle)
  await page.locator('.search-preview span').filter({ hasText: homeTitle }).waitFor()
  await capture('admin-seo')
  await page.locator('.site-language button[lang="fa"]').click()
  assert.match(await page.locator('.search-preview span').innerText(), /ترجمه/)
  await click('Review changes')
  await click('Publish')
  await check('Published')
  const visitor = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  visitor.on('pageerror', (e) => errors.push(e.message))
  visitor.setDefaultTimeout(5000)
  await visitor.goto(origin, { waitUntil: 'networkidle' })
  assert.equal(await visitor.title(), homeTitle)
  await visitor.getByText('Submit a document', { exact: true }).waitFor()
  await visitor.getByText('Which file types are accepted?', { exact: true }).waitFor()
  const checkSocials = async () => {
    const destinations = await visitor
      .locator('.nava-socials a')
      .evaluateAll((links) => links.map((a) => a.href))
    assert.deepEqual(destinations.sort(), [
      'https://t.me/example_support',
      'https://wa.me/12025550142',
      'https://www.instagram.com/example/',
    ])
  }
  await checkSocials()
  const nav = visitor.locator('header nav')
  await nav.getByRole('link', { name: 'Blog' }).click()
  await visitor.waitForURL(origin + '/blog')
  await capture('blog', visitor)
  const featured = visitor.locator('.post-card.feature')
  const slugPath = await featured.getAttribute('href')
  assert.match(slugPath, /^\/blog\/[a-z0-9-]+$/)
  const openArticle = async (path, lang) => {
    const title = await featured.locator('h2').innerText()
    await featured.click()
    await visitor.waitForURL(origin + path)
    await visitor.locator('article .read-copy h2').first().waitFor()
    assert.equal(await visitor.locator('article h1').innerText(), title)
    assert.equal(await visitor.locator('link[rel=canonical]').getAttribute('href'), origin + path)
    assert.equal(await visitor.locator('html').getAttribute('lang'), lang)
    const json = JSON.parse(await visitor.locator('script[type="application/ld+json"]').textContent())
    assert.equal(json['@graph'].find((item) => item['@type'] === 'BlogPosting').headline, title)
    await capture('article-' + lang, visitor)
  }
  await openArticle(slugPath, 'en')
  await visitor.locator('.article-outline summary').click()
  const chapter = visitor.locator('.article-outline a').first()
  await chapter.click()
  assert.equal(await visitor.locator('article h2:target').textContent(), await chapter.textContent())
  await visitor.evaluate(() => history.replaceState(null, '', location.pathname))
  await visitor.locator('.locale').click()
  await visitor.waitForURL(origin + '/fa' + slugPath)
  await visitor.locator('html[dir=rtl]').waitFor()
  await visitor.setViewportSize({ width: 320, height: 740 })
  await visitor.getByRole('button', { name: 'منو' }).click()
  await nav.getByRole('link', { name: 'وبلاگ' }).click()
  await visitor.waitForURL(origin + '/fa/blog')
  await capture('blog-mobile-fa', visitor)
  await openArticle('/fa' + slugPath, 'fa')
  await visitor.locator('article').getByRole('link', { name: 'تماس با ما' }).click()
  await visitor.waitForURL(origin + '/fa/contact')
  await visitor.locator('.captcha-entry img').waitFor()
  await capture('contact-mobile-fa', visitor)
  await checkSocials()
  assert.equal(
    await visitor.locator('.contact-email').getAttribute('href'),
    'mailto:contact@example.org',
  )
  await visitor.locator('.locale').click()
  await visitor.waitForURL(origin + '/contact')
  await visitor.setViewportSize({ width: 1366, height: 900 })
  const inquiry = visitor.locator('.contact-form')
  await inquiry.locator('.captcha-entry img').waitFor()
  await capture('contact', visitor)
  const subject = 'Short Persian letter'
  const message = 'آیا می‌توانید این نامه را تا فردا ترجمه کنید؟'
  await inquiry.getByLabel('Name').fill('Guest User')
  await inquiry.getByLabel('Email').fill('guest@example.org')
  await inquiry.getByLabel('Subject').fill(subject)
  await inquiry.getByLabel('Message', { exact: true }).fill(message)
  const send = inquiry.getByRole('button', { name: 'Send message' })
  const answer = inquiry.locator('[name=captchaAnswer]')
  await answer.fill('99999')
  await send.click()
  await inquiry
    .getByRole('alert')
    .filter({ hasText: /security code/i })
    .waitFor()
  await inquiry.locator('.captcha-entry img').waitFor()
  await answer.fill(captchaAnswer)
  await send.click()
  await visitor.getByRole('heading', { name: 'Message received' }).waitFor()
  await visitor.locator('header .brand').click()
  await visitor.locator('.locale').click()
  await visitor.getByText('بارگذاری فایل', { exact: true }).waitFor()
  await visitor.close()
  // The article and direct links must also be readable without client JavaScript.
  const reader = await browser.newPage({ javaScriptEnabled: false })
  reader.setDefaultTimeout(5000)
  await reader.goto(origin + '/fa/blog')
  await reader.locator('.post-card.feature').click()
  await reader.waitForURL(origin + '/fa' + slugPath)
  await reader.locator('article .read-copy p').first().waitFor()
  await reader.locator('footer').getByRole('link', { name: 'تماس با ما' }).click()
  await reader.waitForURL(origin + '/fa/contact')
  assert.equal(await reader.locator('a[href="https://t.me/example_support"]').count(), 1)
  assert.equal(await reader.locator('a[href="https://wa.me/12025550142"]').count(), 1)
  assert.equal((await reader.content()).includes(message), false)
  await reader.close()
  await sidebar.getByRole('button', { name: 'Contact inbox', exact: true }).click()
  const row = page.locator('.inbox-row')
  await row.getByText(subject).click()
  assert.equal(await sidebar.locator('.inbox-count').textContent(), '1')
  assert.equal(await row.count(), 1)
  await check(message)
  await check('guest@example.org')
  const reply = new URL(await link('Reply by email').getAttribute('href'))
  assert.equal(reply.protocol, 'mailto:')
  assert.equal(reply.pathname, 'guest@example.org')
  assert.equal(reply.searchParams.get('subject'), 'Re: ' + subject)
  await page.locator('.inbox-actions select').selectOption('resolved')
  await row.getByText('Resolved').waitFor()
  assert.equal(await sidebar.locator('.inbox-count').count(), 0)
  await capture('contact-inbox')
  const refreshed = page.waitForResponse(origin + '/api/admin/inbox')
  await click('Refresh inbox')
  assert.equal((await (await refreshed).json()).messages[0].status, 'resolved')
  await row.getByText('Resolved').waitFor()
  assert.equal(await sidebar.locator('.inbox-count').count(), 0)
  await sidebar.getByRole('button', { name: 'Orders', exact: true }).click()
  await page.locator('button.admin-row').first().click()
  await page.getByText('txn-browser-1').waitFor()
  await capture('admin-edit-order')
  await sidebar.getByRole('link', { name: 'My account', exact: true }).click()
  await page.waitForURL('**/#account/orders')
  await page.setViewportSize({ width: 375, height: 812 })
  await page.locator('.account-summary').click()
  await link('Payment details').click()
  await page.waitForURL('**/#account/payment/1')
  await check('Payment receipt')
  assert.equal(await link('Pay now').count(), 0)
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
    'Passed policies, CAPTCHA, consent, orders, payments, delivery, profile, tickets, admin, direct chats, bilingual blog, contact inbox and responsive RTL checks.',
  )
} finally {
  await browser?.close()
  await new Promise((resolve) => server.close(resolve))
  rmSync(directory, { recursive: true, force: true })
}
