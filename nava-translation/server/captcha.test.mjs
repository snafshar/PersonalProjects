import test from 'node:test'
import assert from 'node:assert/strict'
import { createCaptcha } from './captcha.mjs'

test('CAPTCHA serves randomized image and audio without a plaintext answer', () => {
  const captcha = createCaptcha({ generate: () => '04127' })
  const first = captcha.issue()
  const second = captcha.issue()
  assert.deepEqual(Object.keys(first).sort(), ['audio', 'id', 'image'])
  assert.match(first.image, /^data:image\/png;base64,/)
  assert.match(first.audio, /^data:audio\/wav;base64,/)
  assert.equal(Buffer.from(first.image.split(',')[1], 'base64').toString('ascii', 1, 4), 'PNG')
  const wave = Buffer.from(first.audio.split(',')[1], 'base64')
  assert.equal(wave.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wave.readUInt32LE(40), wave.length - 44)
  assert.notEqual(first.id, second.id)
  assert.notEqual(first.image, second.image)
  assert.notEqual(first.audio, second.audio)
  assert.equal(captcha.verify(first.id, '۰۴۱۲۷'), true)
  assert.equal(captcha.verify(first.id, '04127'), false)
  assert.equal(captcha.verify(second.id, '٠٤١٢٧'), true)
})

test('CAPTCHA consumes failed attempts, rejects unknown IDs and expires after five minutes', () => {
  let date = 1000
  const captcha = createCaptcha({ generate: () => '56789', now: () => date })
  assert.equal(captcha.verify('bogus', '56789'), false)
  for (const answer of ['99999', 56789, null, {}, '56789'.repeat(100)]) {
    const { id } = captcha.issue()
    assert.equal(captcha.verify(id, answer), false)
    assert.equal(captcha.verify(id, '56789'), false)
  }
  const { id } = captcha.issue()
  date += 300000
  assert.equal(captcha.verify(id, '56789'), false)
  assert.equal(captcha.verify(captcha.issue().id, '56789'), true)
})
