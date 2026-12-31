import { execFile } from 'node:child_process'
import { setImmediate } from 'node:timers/promises'

const MiB = 1024 * 1024
// ICU applies dictionary segmentation to scripts without space-delimited
// words, including Japanese, Chinese and Thai. Use the source locale where
// available and a stable fallback for unlisted or unsupported languages.
function wordSegmenter(direction) {
  const locale = (direction?.split('-')[0] || 'und').replaceAll('_', '-')
  return new Intl.Segmenter([locale, 'en'], { granularity: 'word' })
}
let active = 0

function error(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

// Read only the main Word document. Never unpack files on disk or follow
// relationships. Word can split one word across several formatting runs.
const readDocx = String.raw`
import io, sys, zipfile
from xml.parsers import expat

def reject(*args):
    raise ValueError("Invalid Word document")

with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:
    name = "word/document.xml"
    if archive.namelist().count(name) != 1:
        reject()
    part = archive.getinfo(name)
    if part.file_size > 32 * 1024 * 1024 or part.compress_type not in (0, 8):
        reject()
    xml = archive.read(part)

namespaces = ("http://schemas.openxmlformats.org/wordprocessingml/2006/main",
              "http://purl.oclc.org/ooxml/wordprocessingml/main")
stack = []

def start(name, attrs):
    ns, _, tag = name.rpartition("|")
    if ns not in namespaces:
        tag = None
    if len(stack) >= 128 or (not stack and tag != "document"):
        reject()
    stack.append(tag)
    if tag in ("p", "tab", "br", "cr"):
        sys.stdout.write("\n")

def characters(data):
    if stack and stack[-1] == "t":
        sys.stdout.write(data)

parser = expat.ParserCreate(namespace_separator="|")
parser.StartDoctypeDeclHandler = reject
parser.StartElementHandler = start
parser.EndElementHandler = lambda name: stack.pop()
parser.CharacterDataHandler = characters
parser.Parse(xml, True)
`

function extract(buffer, format) {
  const cmd =
    format === 'pdf'
      ? ['pdftotext', '-enc', 'UTF-8', '-', '-']
      : ['python3', '-IS', '-X', 'utf8', '-c', readDocx]
  const limits = ['--as=402653184', '--cpu=5', '--nofile=64', '--core=0', '--']
  return new Promise((resolve, reject) => {
    const child = execFile(
      'prlimit',
      [...limits, ...cmd],
      {
        env: { PATH: process.env.PATH, LANG: 'C.UTF-8' },
        encoding: 'buffer',
        maxBuffer: 16 * MiB,
        timeout: 8000,
        killSignal: 'SIGKILL',
      },
      (failure, stdout, stderr) => {
        if (!failure) return resolve(stdout)
        if (failure.code === 'ENOENT' || stderr.toString().startsWith('prlimit:')) {
          return reject(
            error('Document processing is unavailable. Try a TXT file or try again later.', 503),
          )
        }
        reject(
          error(
            `Cannot read this ${format.toUpperCase()}. Try a smaller, unprotected document or a TXT file.`,
          ),
        )
      },
    )
    // A parser may exit on a malformed header before consuming the stream.
    child.stdin.on('error', () => {})
    child.stdin.end(buffer)
  })
}

export async function analyze(fileName, buffer, direction) {
  const format = typeof fileName === 'string' && /\.(pdf|docx|txt)$/i.exec(fileName)?.[1].toLowerCase()
  if (!format) throw error('Choose a PDF, DOCX or TXT file.')
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw error('The document is empty.')
  if (buffer.length > 10 * MiB) throw error('Choose a file up to 10 MB.')
  if (active >= 3) throw error('Document processing is busy. Please try again shortly.', 503)

  active++
  try {
    if (format === 'pdf' && !buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw error('Choose a valid PDF document.')
    }
    if (format === 'docx' && !buffer.subarray(0, 4).equals(Buffer.from('PK\x03\x04'))) {
      throw error('Choose a valid DOCX document.')
    }

    const bytes = format === 'txt' ? buffer : await extract(buffer, format)
    let text
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      if (/[\x00-\x08\x0e-\x1f]/.test(text)) throw new Error()
    } catch {
      throw error('Could not read the text. Try saving it as a UTF-8 TXT file.')
    }

    const segmenter = wordSegmenter(direction)
    let words = 0
    let segments = 0
    for (const part of segmenter.segment(text)) {
      if (part.isWordLike) words++
      // Yield during large documents so other requests can keep progressing.
      if (++segments % 32768 === 0) await setImmediate()
    }
    if (!words) throw error('No readable words found. For scans, use OCR or upload a text document.')
    return words
  } finally {
    active--
  }
}
