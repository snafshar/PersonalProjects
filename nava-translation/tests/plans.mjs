import { switchInterface } from './site-language.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index.mjs'
import { openDatabase } from '../server/db.mjs'
import { setSession } from '../server/auth.mjs'
import { createCaptcha } from '../server/captcha.mjs'

const directory = mkdtempSync(join(tmpdir(), 'nava-custom-'))
const server = createApp({ directory, captcha: createCaptcha({ generate: () => '12345' }) })
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = 'http://127.0.0.1:' + server.address().port
const db = openDatabase(directory)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const errors = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const waitText = (page, text) =>
  page.getByText(text, { exact: true }).filter({ visible: true }).first().waitFor()
const page = async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  p.setDefaultTimeout(7000)
  p.on('pageerror', (e) => errors.push(e.message))
  return p
}
async function capture(p, name) {
  await p.evaluate(() => document.fonts.ready)
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'Overflow at ' + name,
  )
  if (process.env.CAPTURES)
    await p.screenshot({ path: join(process.env.CAPTURES, 'plans-' + name + '.png') })
}
async function pdf(p) {
  const download = p.waitForEvent('download')
  await p.locator('a[href$="/certificate"]').first().click()
  const file = await download
  assert.match(file.suggestedFilename(), /^NAVA-\d{4}-[A-F0-9]+\.pdf$/)
  const bytes = readFileSync(await file.path())
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-')
  return bytes
}
try {
  const customer = await page()
  const staff = await page()
  const admin = db
    .prepare(
      "INSERT INTO users (name,email,salt,passwordHash,admin) VALUES ('Coordinator','staff@example.org',X'00',X'00',1)",
    )
    .run()
  let cookie
  setSession(
    db,
    { headers: {}, socket: {} },
    {
      setHeader: (key, val) => {
        cookie = val.split(';')[0].split('=')[1]
      },
    },
    admin.lastInsertRowid,
  )
  await staff.context().addCookies([{ url: origin, name: 'nava_session', value: cookie }])
  await customer.goto(origin, { waitUntil: 'networkidle' })
  await capture(customer, 'home')
  assert.equal(await customer.locator('#pricing .plan').count(), 5)
  await customer.locator('#pricing').evaluate((e) => e.scrollIntoView())
  await capture(customer, 'pricing')
  await button(customer, 'Choose Express').click()
  await switchInterface(customer)
  await customer.locator('html[dir=rtl]').waitFor()
  assert.match(await customer.locator('.selected-plan').innerText(), /فوری/)
  await customer.goto(origin, { waitUntil: 'networkidle' })
  await customer.locator('#estimate input[type="file"]').setInputFiles({
    name: 'Institute.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('research '.repeat(2500)),
  })
  const outputs = customer.locator('.estimate-numbers strong')
  await outputs.first().waitFor()
  for (const [plan, amount, hours] of [
    ['standard', '€125.00', '1 day 6 hours'],
    ['professional', '€200.00', '1 day 16 hours'],
    ['express', '€300.00', '20 hours'],
    ['premium', '€400.00', '2 days 2 hours'],
  ]) {
    if (plan !== 'standard') await customer.selectOption('select[name=plan]', plan)
    assert.deepEqual(await outputs.allTextContents(), [amount, hours])
    assert.equal(await customer.locator('.estimate-certificate').count(), Number(plan !== 'standard'))
  }
  await customer.locator('#estimate').evaluate((e) => e.scrollIntoView())
  await capture(customer, 'premium')
  await customer.selectOption('select[name=plan]', 'custom')
  assert.deepEqual(await outputs.allTextContents(), ['€125.00', '1 day 6 hours'])
  // A change of target updates the Standard comparison in Custom.
  await customer.locator('#estimate [name=targetLanguage]').click()
  await customer.locator('dialog [name=findLanguage]').fill('Japanese')
  await customer.locator('dialog [data-language=ja]').click()
  assert.deepEqual(await outputs.allTextContents(), ['€150.00', '1 day 6 hours'])
  await customer.selectOption('[name=requestType]', 'organization')
  await customer.fill('[name=organization]', 'Language Institute')
  await customer.fill('[name=scope]', 'Translate our research handbook and glossary.')
  const date = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10)
  await customer.fill('[name=deadline]', date + 'T18:00')
  await customer.selectOption('[name=timeZone]', 'Asia/Tehran')
  await customer.fill('[name=budget]', '۲۵۰٫۲۵')
  const currency = customer.locator('#estimate [name=paymentCurrency]')
  await currency.selectOption('IRR')
  assert.equal(await customer.locator('[name=budget]').count(), 0)
  assert.equal(await customer.inputValue('[name=budgetRials]'), '')
  await customer.fill('[name=budgetRials]', '۱۲۰۰۰۰۰')
  await currency.selectOption('EUR')
  assert.equal(await customer.inputValue('[name=budget]'), '۲۵۰٫۲۵')
  assert.equal(await customer.locator('[name=budgetRials]').count(), 0)
  await customer.check('[name=certificate]')
  await customer.fill('[name=notes]', 'Please keep our reference numbers.')
  await switchInterface(customer)
  await customer.locator('html[dir=rtl]').waitFor()
  await customer.setViewportSize({ width: 360, height: 815 })
  await customer.locator('[name=requestType]').evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await capture(customer, 'mobile-fa')
  await switchInterface(customer)
  await customer.locator('html[dir=ltr]').waitFor()
  await customer.setViewportSize({ width: 1366, height: 940 })
  await customer.locator('[name=requestType]').evaluate((e) => e.scrollIntoView({ block: 'start' }))
  await capture(customer, 'proposal')
  await button(customer, 'Review proposal').click()
  const auth = customer.locator('dialog.auth')
  await button(auth, 'Sign up').click()
  await auth.locator('[name=name]').fill('Proposal Customer')
  await auth.locator('[name=email]').fill('team@example.org')
  await auth.locator('[name=password]').fill('isolated-fixture-only')
  await auth.locator('.nava-consent input').check()
  await auth.locator('.captcha-entry img').waitFor()
  await auth.locator('[name=captchaAnswer]').fill('12345')
  await button(auth.locator('form'), 'Sign up').click()
  await customer.waitForURL('**/#account/new')
  assert.equal(await customer.inputValue('[name=organization]'), 'Language Institute')
  assert.equal(await customer.inputValue('[name=timeZone]'), 'Asia/Tehran')
  assert.equal(await button(customer, 'Submit proposal').isDisabled(), true)
  await customer.locator('.nava-consent input').check()
  await button(customer, 'Submit proposal').click()
  await customer.waitForURL('**/#account/proposals')
  await waitText(customer, 'Pending review')
  assert.equal(db.prepare('SELECT count(*) AS n FROM orders').get().n, 0)
  const proposal = db.prepare('SELECT * FROM proposals').get()
  assert.equal(proposal.budgetCents, 25025)
  assert.equal(proposal.baseCurrency, 'EUR')
  assert.equal(proposal.paymentCurrency, 'EUR')
  assert.equal(proposal.direction, 'it-ja')
  assert.equal(proposal.referencePrice, 150)
  await staff.goto(origin + '/#account/admin')
  const sidebar = staff.locator('.control-sidebar')
  await button(sidebar, 'Custom proposals').click()
  await staff.locator('.proposal-summary').first().click()
  const review = staff.locator('.proposal-review')
  await review.locator('[name=quotePrice]').fill('۲۶۴٫۷۵')
  await review.locator('[name=quoteHours]').fill('38')
  assert.ok(await review.locator('[name=quoteCertificate]').isChecked())
  await review.locator('[name=quoteNotes]').fill('Includes the requested glossary.')
  await capture(staff, 'review')
  await button(review, 'Send quote').click()
  await waitText(staff, 'Quote sent')
  await button(customer, 'Refresh proposals').click()
  await waitText(customer, 'Quoted')
  await customer.locator('.proposal-summary').click()
  await customer.locator('.proposal-quote').getByText('€264.75').waitFor()
  await customer.locator('.proposal-quote').evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await capture(customer, 'quote')
  assert.equal(await button(customer, 'Accept quote').isDisabled(), true)
  await customer.locator('.nava-consent input').check()
  await button(customer, 'Accept quote').click()
  await customer.waitForURL('**/#account/payment/1')
  await waitText(customer, '€264.75')
  const acceptedOrder = db.prepare('SELECT * FROM orders WHERE proposalId=?').get(proposal.id)
  assert.equal(acceptedOrder.baseCurrency, 'EUR')
  assert.equal(acceptedOrder.paymentCurrency, 'EUR')
  assert.equal(acceptedOrder.paymentMethod, 'international')
  assert.equal(await customer.getByRole('link', { name: 'Pay now' }).count(), 0)
  await button(customer, 'Request payment link').click()
  await waitText(customer, 'View request #1')
  await customer.reload()
  await waitText(customer, 'View request #1')
  await button(staff, 'Refresh proposals').click()
  await waitText(staff, 'Accepted')
  await button(staff, 'Open order #1').click()
  const payment = 'https://example.org/nava/1'
  await staff.fill('input[name=paymentUrl]', payment)
  await button(staff, 'Save changes').click()
  await waitText(staff, 'Changes saved')
  await button(customer, 'Refresh').click()
  const pay = customer.getByRole('link', { name: 'Pay now' })
  const checkout = await pay.getAttribute('href')
  assert.equal(checkout, '/api/orders/1/pay/2')
  const opened = await customer.request.get(origin + checkout, { maxRedirects: 0 })
  assert.equal(opened.status(), 302)
  assert.equal(opened.headers().location, payment)
  await capture(customer, 'pay')
  await button(customer, 'I already paid').click()
  await customer.fill('[name=reference]', 'receipt-1')
  await button(customer, 'Send for verification').click()
  await waitText(customer, 'Payment under review')
  assert.equal(await pay.count(), 0)
  assert.equal((await customer.request.get(origin + checkout, { maxRedirects: 0 })).status(), 409)
  await button(staff, 'Refresh').click()
  await waitText(staff, 'receipt-1')
  await staff.selectOption('[name=paymentStatus]', 'paid')
  await staff.fill('[name=total]', '264.74')
  await staff.fill('[name=reference]', 'receipt-1')
  await staff.check('[name=verified]')
  await button(staff, 'Save changes').click()
  await waitText(staff, 'Enter the exact order total you verified with the provider.')
  await staff.fill('[name=total]', '۲۶۴٫۷۵')
  await capture(staff, 'verify')
  staff.once('dialog', (d) => d.accept())
  await button(staff, 'Save changes').click()
  await staff.locator('.payment-admin-record:not(.review)').waitFor()
  await button(customer, 'Refresh').click()
  await waitText(customer, 'Payment receipt')
  await capture(customer, 'receipt')
  await button(sidebar, 'Orders').click()
  await staff.locator('button.admin-row').first().click()
  await staff.locator('input[type=file]').setInputFiles({
    name: 'translated.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('فایل ترجمه و واژه‌نامه'),
  })
  staff.once('dialog', (d) => d.accept())
  const response = staff.waitForResponse((r) => r.url().endsWith('/api/admin/orders/1/delivery'))
  await button(staff, 'Deliver translation').click()
  assert.equal((await response).status(), 200)
  const adminPdf = await pdf(staff)
  await button(customer, 'Refresh').click()
  assert.deepEqual(await pdf(customer), adminPdf)
  await capture(customer, 'certificate')
  await customer.getByRole('link', { name: 'My orders' }).click()
  await customer.locator('.account-summary').click()
  await switchInterface(customer)
  await customer.setViewportSize({ width: 320, height: 850 })
  await capture(customer, 'delivery-fa')
  assert.deepEqual(await pdf(customer), adminPdf)
  await button(sidebar, 'Site settings').click()
  await button(staff, 'Service & pricing').click()
  await staff.fill('input[name=minimumHours-premium]', '52')
  await staff.fill('input[name=rate-premium]', '0.18')
  await staff.locator('input[name=certificate-standard]').check()
  await capture(staff, 'settings')
  await button(staff, 'Review changes').click()
  await button(staff, 'Publish').click()
  await waitText(staff, 'Published')
  const { settings } = await (await customer.request.get(origin + '/api/settings')).json()
  assert.equal(settings.turnaround.premium.minimumHours, 52)
  assert.equal(settings.cents.premium, 18)
  assert.equal(settings.certificates.standard, true)
  assert.deepEqual(errors, [])
  console.log(
    'Passed five-plan estimates, RTL drafts, Custom submission, admin review, quote acceptance, payment assignment, delivery, both private PDF downloads and admin plan editing.',
  )
} finally {
  await browser.close()
  await new Promise((r) => server.close(r))
  db.close()
  rmSync(directory, { recursive: true, force: true })
}
