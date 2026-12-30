import { randomBytes, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const digits = Array.from({ length: 10 }, (_, i) =>
  readFileSync(new URL('./captcha-audio/' + i + '.pcm', import.meta.url)),
)

// Each glyph is a pen path on a 12 × 20 grid. Rasterization avoids exposing
// text or font identifiers in the challenge. Distortions change at each issue.
const paths = [
  [
    [6, 0],
    [10, 1],
    [12, 5],
    [12, 14],
    [10, 18],
    [6, 20],
    [2, 18],
    [0, 14],
    [0, 5],
    [2, 1],
    [6, 0],
  ],
  [
    [1, 5],
    [7, 0],
    [7, 20],
    [2, 20],
    [12, 20],
  ],
  [
    [0, 5],
    [2, 1],
    [6, 0],
    [10, 1],
    [12, 4],
    [12, 7],
    [0, 20],
    [12, 20],
  ],
  [
    [0, 3],
    [3, 0],
    [9, 0],
    [12, 3],
    [12, 6],
    [9, 9],
    [5, 9],
    [9, 9],
    [12, 12],
    [12, 16],
    [9, 20],
    [3, 20],
    [0, 17],
  ],
  [
    [12, 14],
    [0, 14],
    [9, 0],
    [9, 20],
  ],
  [
    [12, 0],
    [1, 0],
    [0, 9],
    [4, 7],
    [8, 7],
    [12, 10],
    [12, 16],
    [9, 20],
    [3, 20],
    [0, 17],
  ],
  [
    [11, 2],
    [8, 0],
    [4, 0],
    [1, 4],
    [0, 10],
    [0, 16],
    [4, 20],
    [9, 20],
    [12, 16],
    [12, 12],
    [9, 9],
    [4, 9],
    [0, 12],
  ],
  [
    [0, 0],
    [12, 0],
    [3, 20],
  ],
  [
    [6, 9],
    [1, 6],
    [1, 3],
    [4, 0],
    [8, 0],
    [11, 3],
    [11, 6],
    [6, 9],
    [0, 13],
    [0, 17],
    [3, 20],
    [9, 20],
    [12, 17],
    [12, 13],
    [6, 9],
  ],
  [
    [1, 18],
    [4, 20],
    [8, 20],
    [11, 16],
    [12, 10],
    [12, 4],
    [8, 0],
    [3, 0],
    [0, 4],
    [0, 8],
    [3, 11],
    [8, 11],
    [12, 8],
  ],
]

function chunk(label, bytes) {
  const part = Buffer.alloc(12 + bytes.length)
  part.writeUInt32BE(bytes.length)
  part.write(label, 4)
  bytes.copy(part, 8)
  part.writeUInt32BE(crc32(part.subarray(4, -4)), part.length - 4)
  return part
}

function renderImage(code) {
  const width = 330,
    height = 104
  const pixels = Buffer.alloc((width + 1) * height) // filter 0, then one palette index per pixel
  function dot(x, y, r, color) {
    for (let row = Math.max(0, Math.ceil(y - r)); row <= Math.min(height - 1, y + r); row++) {
      const dx = Math.sqrt(Math.max(0, r * r - (row - y) ** 2))
      const offset = row * (width + 1) + 1
      pixels.fill(
        color,
        offset + Math.max(0, Math.ceil(x - dx)),
        offset + Math.min(width, Math.floor(x + dx) + 1),
      )
    }
  }
  for (let i = 0; i < 470; i++)
    dot(Math.random() * width, Math.random() * height, Math.random() * 2.2, 1)
  for (const [index, char] of [...code].entries()) {
    const points = paths[char]
    const centerX = 47 + index * 59 + randomInt(-3, 4)
    const centerY = 52 + randomInt(-10, 11)
    const tilt = (Math.random() - 0.5) * 0.4
    const scale = 2.7 + Math.random() * 0.38
    const color = randomInt(3, 6)
    const phase = Math.random() * 6
    const thickness = 4.2 + Math.random() * 1.5
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1]
      const [x1, y1] = points[i]
      for (let j = 0; j <= 42; j++) {
        const x = (x0 + ((x1 - x0) * j) / 42 - 6) * scale
        const y = (y0 + ((y1 - y0) * j) / 42 - 10) * scale
        dot(
          centerX + x + y * tilt + 3 * Math.sin(y * 0.1 + phase),
          centerY + y - x * tilt,
          thickness,
          color,
        )
      }
    }
  }
  for (let i = 0; i < 2; i++) {
    const phase = Math.random() * 6
    for (let x = 0; x < width; x++) dot(x, 31 + 39 * i + 16 * Math.sin(x * 0.038 + phase), 1.6, 2)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 3
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from('edf4ffbed0f599b1e4203d86463894445b9f', 'hex')),
    chunk('IDAT', deflateSync(pixels, { level: 3 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
  return 'data:image/png;base64,' + png.toString('base64')
}

function renderAudio(code) {
  const clips = [...code].map((char) => {
    const raw = digits[char]
    const speed = 0.9 + Math.random() * 0.18
    const frames = Math.floor(raw.length / speed)
    const samples = Buffer.alloc(randomInt(1400, 3000) + frames, 128)
    const offset = samples.length - frames
    for (let i = 0; i < frames; i++) samples[offset + i] = raw[Math.floor(i * speed)]
    return samples
  })
  const pcm = Buffer.concat(clips)
  for (let i = 0; i < pcm.length; i++)
    pcm[i] = Math.max(0, Math.min(255, pcm[i] + Math.round(Math.random() * 4 - 2)))
  const wav = Buffer.alloc(44)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(pcm.length + 36, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(12000, 24)
  wav.writeUInt32LE(12000, 28)
  wav.writeUInt16LE(1, 32)
  wav.writeUInt16LE(8, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(pcm.length, 40)
  return 'data:audio/wav;base64,' + Buffer.concat([wav, pcm]).toString('base64')
}

function randomCode() {
  return String(randomInt(100000)).padStart(5, '0')
}

export function createCaptcha({ generate = randomCode, now = Date.now } = {}) {
  const challenges = new Map()
  return {
    issue() {
      const time = now()
      for (const [id, challenge] of challenges) {
        if (challenge.expires > time && challenges.size < 2048) break
        challenges.delete(id)
      }
      const code = generate()
      const id = randomBytes(24).toString('hex')
      challenges.set(id, { code, expires: time + 5 * 60_000 })
      return { id, image: renderImage(code), audio: renderAudio(code) }
    },
    verify(id, answer) {
      const challenge = challenges.get(id)
      if (!challenge) return false
      // Consume before comparing so failed and malformed guesses also burn the challenge.
      challenges.delete(id)
      if (challenge.expires <= now() || typeof answer !== 'string' || answer.length > 20) return false
      const normalized = answer.trim().replace(/[۰-۹٠-٩]/gu, (c) => String(c.charCodeAt(0) & 15))
      return normalized === challenge.code
    },
  }
}
