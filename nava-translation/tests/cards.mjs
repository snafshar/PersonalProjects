// Optional asset refresh. Capture the site's own CSS artwork in link-preview dimensions.
// Run after npm run build, then rebuild to include the new static cards.
import { chromium } from 'playwright-core'
import { createApp } from '../server/index.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const directory = mkdtempSync(join(tmpdir(), 'nava-cards-'))
const server = createApp({ directory })
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  async function capture(name) {
    await page.evaluate(async () => {
      for (const img of document.images) {
        img.loading = 'eager'
        await img.decode()
      }
      await document.fonts.ready
    })
    await page.screenshot({ path: 'public/' + name + '.jpg', type: 'jpeg', quality: 92 })
  }
  for (const lang of ['', '/fa']) {
    await page.goto(base + lang, { waitUntil: 'networkidle' })
    await page.addStyleTag({
      content: `
    .hero {min-height:630px;height:630px;padding-top:115px;background:url('/landscape.webp') no-repeat center bottom/100% auto;display:flex;flex-direction:column;justify-content:start;align-items:center}
    .hero h1{font-size:85px}
    .hero h1:lang(fa){font-size:63px}
    .hero::before{content:'';display:block;width:87px;height:78px;background:url('/nava.svg') center/contain no-repeat;margin-bottom:26px}
    .hero > :not(h1,.tagline),header,footer,main > :not(.hero){display:none}
  `,
    })
    await capture(lang ? 'translation-fa' : 'translation')
  }
  for (let i = 0; i < 4; i++) {
    await page.goto(base + '/blog', { waitUntil: 'networkidle' })
    await page.evaluate((n) => document.body.replaceChildren(document.querySelector('.art-' + n)), i)
    await page.addStyleTag({ content: '.post-art{width:1200px;height:630px;aspect-ratio:auto}' })
    await capture('cover-' + i)
  }
} finally {
  await browser.close()
  server.close()
  rmSync(directory, { recursive: true, force: true })
}
