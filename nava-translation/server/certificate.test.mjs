import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { certificatePdf } from './certificate.mjs'

const sample = {
  id: 912,
  certificateId: 'NAVA-2026-0123456789ABCDEF',
  certificateAt: '2026-09-04T09:30:00+03:30',
  direction: 'en-fa',
  delivery: new TextEncoder().encode('Private delivery content'),
  fileName: 'confidential source.txt',
  email: 'private-customer@example.org',
}
function extract(pdf) {
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  const directory = mkdtempSync(join(tmpdir(), 'nava-certificate-'))
  try {
    const path = join(directory, 'certificate.pdf')
    writeFileSync(path, pdf)
    return execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8', timeout: 5000 })
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

test('certificate is a readable bilingual PDF bound to the delivered translation', () => {
  const pdf = certificatePdf(sample)
  const text = extract(pdf)
  assert.equal((text.match(/\f/g) || []).length, 1)
  assert.match(text, /Certificate of Translation/)
  assert.match(text, /گواهی ترجمه نوا/)
  assert.match(text, /Nava certifies that it delivered the translation/)
  assert.match(text, /English to Persian/)
  assert.match(text, /2026-09-04 06:00 UTC/)
  assert.match(text, /#912/)
  assert.ok(text.includes(sample.certificateId))
  assert.ok(text.includes(createHash('sha256').update(sample.delivery).digest('hex')))
  assert.match(text, /no governmental, sworn or notarial authority/)
  assert.match(text, /confirm acceptance with the receiving institution/)
  assert.doesNotMatch(text, /automatic|private-customer|confidential source|Private delivery content/i)
  assert.equal(pdf.includes('Private delivery content'), false)
  assert.equal(pdf.includes('%NAVA-'), false)
})

test('separate certificates do not overwrite each other or share references', () => {
  const one = certificatePdf(sample)
  const edited = {
    ...sample,
    direction: 'fa-en',
    delivery: Buffer.from('revised'),
    id: 42,
    certificateId: 'NAVA-2026-12345678',
  }
  const text = extract(certificatePdf(edited))
  assert.match(text, /Persian to English/)
  assert.ok(text.includes(edited.certificateId))
  assert.ok(!text.includes(sample.certificateId))
  assert.ok(text.includes(createHash('sha256').update(edited.delivery).digest('hex')))
  assert.deepEqual(one, certificatePdf(sample))
})

test('incomplete records and unsafe PDF field values cannot become certificates', () => {
  for (const invalid of [
    { id: null },
    { id: 0 },
    { certificateAt: null },
    { certificateAt: 'invalid' },
    { delivery: null },
    { delivery: new Uint8Array() },
    { direction: 'fa-fa' },
    { certificateId: null },
    { certificateId: 'NAVA) Tj ET' },
    { certificateId: 'x'.repeat(43) },
  ])
    assert.throws(() => certificatePdf({ ...sample, ...invalid }), TypeError)
})
