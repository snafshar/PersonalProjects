import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// Built from the site's branding and fonts by tests/certificate-template.mjs.
// Each placeholder occupies 160 bytes in an uncompressed PDF content stream.
// Fill only those slots, preserving all stream lengths and cross-references.
const template = readFileSync(new URL('./certificate-template.pdf', import.meta.url))
const slotLength = 160
const fields = ['id', 'issued', 'order', 'direction', 'digest']
const offsets = Object.fromEntries(
  fields.map((name) => {
    const index = template.indexOf(('%NAVA-' + name).padEnd(slotLength), 0, 'ascii')
    if (index < 0) throw new Error('Missing certificate field: ' + name)
    return [name, index]
  }),
)

export function certificatePdf({ id, certificateId, certificateAt, direction, delivery }) {
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    typeof certificateId !== 'string' ||
    !/^[A-Za-z0-9-]{1,42}$/.test(certificateId) ||
    typeof certificateAt !== 'string' ||
    !Number.isFinite(Date.parse(certificateAt)) ||
    !['en-fa', 'fa-en'].includes(direction) ||
    !(delivery instanceof Uint8Array) ||
    !delivery.length
  ) {
    throw new TypeError('Incomplete certificate record.')
  }
  const issued = new Date(certificateAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
  const digest = createHash('sha256').update(delivery).digest('hex')
  const pdf = Buffer.from(template)
  function field(name, y, value, size = 11.5) {
    // Courier-Bold is a PDF standard font with a fixed advance of 0.6 em.
    const x = (300 - value.length * size * 0.3).toFixed(2)
    const line = `BT /Data ${size} Tf 0.07 0.15 0.31 rg ${x} ${840 - y} Td (${value}) Tj ET`
    if (line.length > slotLength) throw new RangeError('Certificate field overflow.')
    pdf.write(line.padEnd(slotLength), offsets[name], slotLength, 'ascii')
  }
  field('id', 404, certificateId, Math.min(11.5, 420 / certificateId.length))
  field('issued', 448, issued)
  field('order', 492, '#' + id)
  field('direction', 536, direction === 'en-fa' ? 'English to Persian' : 'Persian to English')
  field('digest', 631, digest, 10.3)
  return pdf
}
