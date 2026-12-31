import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import { languageName, parsePair } from '../shared/languages.js'

// Built from the site's branding and fonts by tests/certificate-template.mjs.
// Each placeholder occupies 160 bytes in the last PDF content stream.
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

// Keep the original bilingual PDF, including embedded fonts. For long or
// non-ASCII labels, extend only the final stream. No object offsets change.
// Update its length and startxref using the trusted, local template layout.
function addLabel(pdf, source, target) {
  const script = fileURLToPath(new URL('./certificate-language.py', import.meta.url))
  const result = execFileSync(
    'prlimit',
    ['--as=1073741824', '--cpu=4', '--core=0', '--', '/usr/bin/python3', '-I', '-X', 'utf8', script],
    {
      input: JSON.stringify([source, target]) + '\n',
      env: { LANG: 'C.UTF-8', PATH: '/usr/bin:/bin', HOME: process.env.HOME },
      timeout: 6000,
      maxBuffer: 2 * 1024 * 1024,
      killSignal: 'SIGKILL',
      stdio: 'pipe',
    },
  )
  const head = result.indexOf(10)
  const [w, h] = result.subarray(0, head).toString('ascii').split(' ').map(Number)
  const image = result.subarray(head + 1)
  if (!w || !h || w * h !== image.length) throw new Error('Invalid certificate label.')
  const scale = Math.min(0.13, 205 / w, 35 / h)
  const width = (scale * w).toFixed(2),
    height = (scale * h).toFixed(2)
  const x = (300 - width / 2).toFixed(2),
    y = (308 - height / 2).toFixed(2)
  // ActualText preserves the UTF-16 spelling for assistive readers and
  // extraction. Hex encoding keeps names separate from the PDF syntax.
  const text = Buffer.from('\uFEFF' + source + ' to ' + target, 'utf16le')
    .swap16()
    .toString('hex')
  const label = `/Span << /ActualText <${text}> >> BDC
q BT /Data 10 Tf 3 Tr 300 304 Td (x) Tj ET Q
q ${width} 0 0 ${height} ${x} ${y} cm
BI /W ${w} /H ${h} /BPC 8 /CS [/Indexed /DeviceRGB 255 <${palette}>] /F [/AHx /Fl] ID
${deflateSync(image).toString('hex')}>
EI Q
EMC\n`
  const streamStart = pdf.lastIndexOf('stream\n', offsets.id) + 7
  const streamEnd = pdf.indexOf('endstream', streamStart)
  const len = pdf.lastIndexOf('/Length ', streamStart) + 8
  const crossref = pdf.indexOf('xref\n', streamEnd)
  if (len < 8 || pdf.subarray(streamEnd, crossref).toString('ascii') !== 'endstream\nendobj\n')
    throw Error('Invalid certificate template.')
  const priorLength = streamEnd - streamStart
  const prefix =
    pdf.subarray(0, len).toString('latin1') +
    (priorLength + label.length) +
    pdf.subarray(len + String(priorLength).length, streamEnd).toString('latin1') +
    label +
    pdf.subarray(streamEnd, crossref).toString('latin1')
  const tail = pdf
    .subarray(crossref)
    .toString('latin1')
    .replace(/startxref\n\d+/, 'startxref\n' + prefix.length)
  return Buffer.from(prefix + tail, 'latin1')
}
const palette = Buffer.from(
  Array.from({ length: 256 }, (_, alpha) =>
    [18, 38, 79].map((channel) => Math.round(255 + ((channel - 255) * alpha) / 255)),
  ).flat(),
).toString('hex')

export function certificatePdf({
  id,
  certificateId,
  certificateAt,
  direction,
  sourceName,
  targetName,
  delivery,
}) {
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    typeof certificateId !== 'string' ||
    !/^[A-Za-z0-9-]{1,42}$/.test(certificateId) ||
    typeof certificateAt !== 'string' ||
    !Number.isFinite(Date.parse(certificateAt)) ||
    !(delivery instanceof Uint8Array) ||
    !delivery.length
  ) {
    throw new TypeError('Incomplete certificate record.')
  }
  let pair
  try {
    pair = parsePair({ direction, sourceName, targetName })
  } catch {
    throw new TypeError('Invalid language pair on certificate.')
  }
  const [from, to] = direction.split('-')
  const source = languageName(from, false, pair.sourceName)
  const target = languageName(to, false, pair.targetName)
  const label = source + ' to ' + target
  const issued = new Date(certificateAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
  const digest = createHash('sha256').update(delivery).digest('hex')
  const pdf = Buffer.from(template)
  function field(name, y, value, size = 11.5) {
    // Courier-Bold is a PDF standard font with a fixed advance of 0.6 em.
    const x = (300 - value.length * size * 0.3).toFixed(2)
    const escaped = value.replace(/[()\\]/g, '\\$&')
    const line = `BT /Data ${size} Tf 0.07 0.15 0.31 rg ${x} ${840 - y} Td (${escaped}) Tj ET`
    if (line.length > slotLength) throw new RangeError('Certificate field overflow.')
    pdf.write(line.padEnd(slotLength), offsets[name], slotLength, 'ascii')
  }
  field('id', 404, certificateId, Math.min(11.5, 420 / certificateId.length))
  field('issued', 448, issued)
  field('order', 492, '#' + id)
  field('digest', 631, digest, 10.3)
  if (label.length > 40 || /[^\x20-\x7e]/.test(label)) {
    pdf.fill(32, offsets.direction, offsets.direction + slotLength)
    return addLabel(pdf, source, target)
  }
  field('direction', 536, label, Math.min(11.5, Math.floor(3500 / label.length) / 10))
  return pdf
}
