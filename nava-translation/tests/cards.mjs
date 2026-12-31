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
    await page.evaluate(async (fa) => {
      const logo = document.querySelector('header .brand').cloneNode(true)
      const print = document.createElement('main')
      print.className = 'social-card'
      print.innerHTML = `
        <div class="card-name"></div>
        <h1>${fa ? 'واژه‌های شما،' : 'Your words,'}
          <em>${fa ? 'به هر زبانی' : 'in any language.'}</em>
        </h1>
        <p>${fa ? 'سفارش ترجمه اسناد' : 'Document translation'}</p>
        <div class="landmark west"></div>
        <div class="landmark east"></div>
        <svg viewBox="0 0 1200 190" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M288 90 C400 188 536 161 603 124 C718 63 611 16 585 75 C548 157 823 204 913 75" stroke="#315eea" stroke-dasharray="6 8" stroke-linecap="round" stroke-width="2.5"/>
          <circle cx="288" cy="90" r="7" fill="#e25534"/><circle cx="913" cy="75" r="7" fill="#e25534"/>
        </svg>`
      print.querySelector('.card-name').append(logo)
      document.body.replaceChildren(print)
      const atlas = new Image()
      atlas.src = '/atlas.webp'
      await atlas.decode()
    }, !!lang)
    await page.addStyleTag({
      content: `
      .social-card{position:relative;isolation:isolate;text-align:center;background:#fcf8ef;height:630px;width:1200px;overflow:hidden;padding-top:74px;color:#162744}
      .social-card .brand{display:inline-flex;font:740 44px/1 'DM Sans Variable';letter-spacing:-.055em;gap:12px}
      .card-name img{width:63px;height:auto}
      .social-card h1{font:500 99px/1.04 var(--serif);font-variation-settings:'opsz' 60;margin:55px auto 31px;letter-spacing:-.055em}
      .social-card h1 em{display:block;color:#2453d5}
      .social-card:lang(fa) h1{font:670 80px/1.35 'Vazirmatn Variable';letter-spacing:-.02em;margin-top:45px;margin-bottom:19px}
      .social-card:lang(fa) em{font-style:normal}
      .social-card p{font-size:25px;font-weight:550;letter-spacing:.015em}
      .social-card .landmark{position:absolute;bottom:15px;width:346px;height:346px;background:url('/atlas.webp') no-repeat 0 0 / 400% 400%;mix-blend-mode:multiply;clip-path:inset(5px);z-index:-1}
      .social-card .west{left:-51px}
      .social-card .east{right:-55px;background-position:33.333% 0}
      .social-card svg{position:absolute;bottom:19px;left:0;width:1200px;z-index:-1}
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
