// Optional design-time step: node tests/certificate-template.mjs
// Chromium shapes the Persian text and embeds just the glyphs needed for this
// document. Ship the resulting blank template with the server, never Chromium.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const load = (name) => readFileSync(new URL('../' + name, import.meta.url))
const fonts = [
  ['DM', 'dm-sans', 'latin-wght-normal', 'normal'],
  ['Serif', 'source-serif-4', 'latin-standard-normal', 'normal'],
  ['Serif', 'source-serif-4', 'latin-standard-italic', 'italic'],
  ['Fa', 'vazirmatn', 'arabic-wght-normal', 'normal'],
]
  .map(([face, family, variant, style]) => {
    const path =
      'node_modules/@fontsource-variable/' + family + '/files/' + family + '-' + variant + '.woff2'
    return `@font-face {font-family:${face};font-style:${style};font-weight:100 900;
    src:url(data:font/woff2;base64,${load(path).toString('base64')}) format('woff2')}`
  })
  .join('\n')
const logo = load('public/nava.svg').toString()
const fields = [
  ['Certificate ID', 'شناسه گواهی'],
  ['Issued', 'زمان صدور'],
  ['Order', 'شماره سفارش'],
  ['Source to target', 'زبان مبدأ به مقصد'],
]
const html = `<!doctype html><html lang="en"><head>
<title>Nava Certificate of Translation</title>
<style>
${fonts}
@page{size:600pt 840pt;margin:0}
*{box-sizing:border-box;margin:0;print-color-adjust:exact}
body{color:#101f43;font:12pt/1.5 DM;width:600pt;height:840pt;position:relative;
 background:linear-gradient(#f4f8ff,white 40%,white 78%,#f6f9ff);overflow:hidden}
[lang=fa]{font-family:Fa;direction:rtl}
main{position:absolute;inset:15pt;border:0.8pt solid #b6c8f0}
header,.row,.hash-label{display:flex;justify-content:space-between;align-items:center}
header{margin:0 40pt;height:91pt;border-bottom:0.7pt solid #cdd8ee}
.brand{display:flex;gap:7pt;align-items:center;font-size:25pt;font-weight:750;letter-spacing:-1pt}
.brand svg{width:34pt}
.category,.label{font-weight:650;font-size:8.3pt;letter-spacing:1.2pt;color:#526891;text-transform:uppercase}
.category{text-align:right}
.category span{font-size:10.2pt;font-weight:500;letter-spacing:normal;display:block}
h1,h2{text-align:center}
h1{margin-top:38pt;font:500 39pt/1 Serif;letter-spacing:-1.6pt;font-variation-settings:"opsz" 56}
em{color:#315eea;font-weight:460}
h2{margin-top:11pt;font-size:22pt;font-weight:560;color:#315eea}
.divider{margin:18pt auto 17pt;display:flex;gap:5pt;justify-content:center;align-items:center}
.divider:before,.divider:after{content:'';width:50pt;height:.6pt;background:#bdcef4}
.divider b{display:block;width:5pt;height:5pt;transform:rotate(45deg);background:#315eea}
.attestation{margin:auto;text-align:center;max-width:457pt;color:#283e65;font-size:12pt;line-height:1.56}
.attestation p[lang=fa]{margin-top:9pt;line-height:1.82;font-size:12.3pt}
.table,.note,.hash{position:absolute;left:55pt;right:55pt}
.table{top:378pt;border-top:.65pt solid #d2def4}
.row{height:44pt;border-bottom:.65pt solid #d2def4;padding:0 11pt}
.row [lang=fa],.hash-label [lang=fa]{font-weight:520;font-size:10.5pt;color:#526891}
.hash{top:576pt;height:79pt;padding:12pt 14pt;background:#edf3ff;border-radius:8pt}
.hash-label{align-items:baseline}
.hash-label .label{color:#34598b}
.note{top:686pt;text-align:center;color:#4b5c78;font-size:10pt;line-height:1.5}
.note p[lang=fa]{margin-top:7pt;line-height:1.72;font-size:10.4pt}
.end{width:40pt;height:2.5pt;position:absolute;background:#315eea;bottom:42pt;left:280pt}
</style></head><body>
<main>
  <header>
    <div class="brand">${logo}Nava</div>
    <div class="category">Translation services<span lang="fa">خدمات ترجمه نوا</span></div>
  </header>
  <h1>Certificate of <em>Translation</em></h1>
  <h2 lang="fa">گواهی ترجمه نوا</h2>
  <div class="divider"><b></b></div>
  <div class="attestation">
    <p>Nava certifies that it delivered the translation identified below for the stated order, from the source language into the target language shown.</p>
    <p lang="fa">نوا گواهی می‌دهد که ترجمه مشخص‌شده در این سند را برای سفارش زیر، از زبان مبدأ به زبان مقصد درج‌شده، تحویل داده است.</p>
  </div>
</main>
<div class="table">
  ${fields.map(([en, fa]) => `<div class="row"><span class="label">${en}</span><span lang="fa">${fa}</span></div>`).join('')}
</div>
<div class="hash">
  <div class="hash-label"><span class="label">Translated file &nbsp; / &nbsp; SHA-256</span><span lang="fa">شناسه دیجیتال فایل ترجمه</span></div>
</div>
<div class="note">
  <p>This is a private service certificate from Nava. It carries no governmental, sworn or notarial authority. Please confirm acceptance with the receiving institution.</p>
  <p lang="fa">این گواهی را نوا به‌عنوان ارائه‌دهنده خدمات ترجمه صادر کرده است و اعتبار ترجمه رسمی یا تأییدیه دولتی یا محضری ندارد. لطفاً پیش از ارائه، پذیرش آن را از نهاد گیرنده جویا شوید.</p>
</div>
<div class="end"></div>
</body></html>`

// Chromium uses a conventional xref table. Modify only this local, single-page
// output. Wrap the original artwork in a saved graphics state, then reserve a
// fixed-size slot for each field. This keeps all offsets constant at issuance.
function withFields(pdf) {
  const file = pdf.toString('latin1')
  const start = Number(file.match(/startxref\s+(\d+)\s+%%EOF\s*$/)[1])
  const [header, count, ...rows] = file.slice(start).split('\n')
  assert.equal(header, 'xref')
  const size = Number(count.match(/^0 (\d+)$/)[1])
  const root = file.slice(start).match(/\/Root (\d+) 0 R/)[1]
  const offsets = rows.slice(0, size).map((line) => Number(line.slice(0, 10)))
  const ordered = [...offsets.slice(1), start].sort((a, b) => a - b)
  const objects = offsets.map((offset, id) => {
    if (!id) return file.slice(0, ordered[0])
    const raw = file.slice(offset, ordered[ordered.indexOf(offset) + 1])
    assert.ok(raw.startsWith(id + ' 0 obj'))
    return raw
  })
  const pages = objects.filter((obj) => /\/Type \/Page\b/.test(obj))
  assert.equal(pages.length, 1)
  const page = objects.indexOf(pages[0])
  const info = Number(file.slice(start).match(/\/Info (\d+) 0 R/)[1])
  objects[info] =
    `${info} 0 obj\n<< /Title (Nava Certificate of Translation) /Author (Nava) >>\nendobj\n`
  const stream = (body) => {
    const id = objects.length
    objects.push(`${id} 0 obj\n<< /Length ${body.length} >>\nstream\n${body}endstream\nendobj\n`)
    return id + ' 0 R'
  }
  const before = stream('q\n')
  const slots = ['id', 'issued', 'order', 'direction', 'digest']
    .map((name) => ('%NAVA-' + name).padEnd(160))
    .join('\n')
  const after = stream('Q\n' + slots + '\n')
  objects[page] = pages[0]
    .replace(/\/Contents (\d+ 0 R)/, `/Contents [${before} $1 ${after}]`)
    .replace('/Font <<', '/Font <</Data << /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >> ')
  assert.ok(objects[page].includes('/Contents [') && objects[page].includes('/Data <<'))
  let output = objects[0]
  const xref = ['xref', '0 ' + objects.length, '0000000000 65535 f ']
  for (const obj of objects.slice(1)) {
    xref.push(String(output.length).padStart(10, '0') + ' 00000 n ')
    output += obj
  }
  const trailer = `trailer\n<< /Size ${objects.length} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${output.length}\n%%EOF\n`
  return Buffer.from(output + xref.join('\n') + '\n' + trailer, 'latin1')
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
try {
  const page = await browser.newPage()
  await page.setContent(html)
  await page.evaluate(() => document.fonts.ready)
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: false })
  writeFileSync(new URL('../server/certificate-template.pdf', import.meta.url), withFields(pdf))
} finally {
  await browser.close()
}
