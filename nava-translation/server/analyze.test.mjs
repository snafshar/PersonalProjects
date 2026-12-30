import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { analyze } from './analyze.mjs'

test('counts English contractions, Persian half-spaces, and numbers, ignoring punctuation', async () => {
  const text = "می‌روم خانه. قیمت ۲۰۰ تومان\nDon't panic!"
  assert.equal(await analyze('دو زبان.TXT', Buffer.from(text)), 7)
})

test('rejects empty, binary, invalid UTF-8, oversize and unsupported files', async () => {
  for (const [name, data] of [
    ['file.txt', ''],
    ['file.txt', ' .,?! '],
    ['file.txt', 'abc\x00'],
    ['file.txt', Buffer.from([255, 254, 253])],
    ['file.txt', Buffer.alloc(10 * 1024 * 1024 + 1, 'a')],
    ['file.doc', 'text'],
    ['file.pdf', 'text'],
    ['file.pdf', '%PDF-1.6\ninvalid'],
    ['file.docx', 'text'],
    ['file.docx', 'PK\x03\x04invalid'],
  ]) {
    await assert.rejects(analyze(name, Buffer.from(data)), { status: 400 })
  }
})

async function docx(xml, padding = 0) {
  const { stdout } = await promisify(execFile)(
    'python3',
    [
      '-IS',
      '-c',
      `
import sys, zipfile
with zipfile.ZipFile(sys.stdout.buffer, 'w', compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr('word/document.xml', sys.argv[1] + ' ' * int(sys.argv[2]))
    z.writestr('docProps/core.xml', '<title>Not in the main document</title>')
`,
      xml,
      String(padding),
    ],
    { encoding: 'buffer', timeout: 5000 },
  )
  return stdout
}

const root = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'

test('DOCX preserves split words across formatting and separates paragraphs and tabs', async () => {
  const file = await docx(`${root}<w:body>
    <w:p><w:r><w:t>Trans</w:t></w:r><w:r><w:t>lation</w:t></w:r></w:p>
    <w:p><w:r><w:t>سلام</w:t><w:tab/><w:t>جهان</w:t></w:r></w:p>
    </w:body></w:document>`)
  assert.equal(await analyze('sample.docx', file), 3)
})

test('DOCX rejects document type definitions, malformed XML and excessive expansion', async () => {
  const content = `${root}<w:body><w:p><w:r><w:t>example</w:t></w:r></w:p></w:body></w:document>`
  for (const file of [
    await docx('<!DOCTYPE document>' + content),
    await docx(content.slice(0, -1)),
    await docx(content, 32 * 1024 * 1024),
  ]) {
    await assert.rejects(analyze('sample.docx', file), { status: 400 })
  }
})

// Build a minimal PDF with accurate stream lengths and cross-reference offsets.
function pdf(text) {
  const stream = `BT /F1 14 Tf 50 100 Td (${text}) Tj ET\n`
  const objects = [
    '/Type /Catalog /Pages 2 0 R',
    '/Type /Pages /Kids [3 0 R] /Count 1',
    '/Type /Page /Parent 2 0 R /MediaBox [0 0 400 400] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R',
    '/Type /Font /Subtype /Type1 /BaseFont /Helvetica',
    `/Length ${stream.length}`,
  ]
  let file = '%PDF-1.4\n'
  const entries = ['0000000000 65535 f ']
  for (const [i, body] of objects.entries()) {
    entries.push(String(file.length).padStart(10, '0') + ' 00000 n ')
    file += `${i + 1} 0 obj\n<< ${body} >>\n`
    if (i === 4) file += `stream\n${stream}endstream\n`
    file += 'endobj\n'
  }
  const offset = file.length
  file += `xref\n0 6\n${entries.join('\n')}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`
  return Buffer.from(file)
}

test('PDF counts text layer words and explains when no text was extracted', async () => {
  assert.equal(await analyze('original.PDF', pdf('A small test document')), 4)
  await assert.rejects(analyze('scan.pdf', pdf('')), /No readable words/)
})
