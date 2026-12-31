import test from 'node:test'
import assert from 'node:assert/strict'
import nodemailer from 'nodemailer'
import { createMailer, validMailbox } from './smtp.mjs'
import { renderMail } from './mail-templates.mjs'

const config = {
  SMTP_HOST: 'smtp.example.test',
  SMTP_USER: 'mailer-test',
  SMTP_PASS: 'dummy-password',
  MAIL_FROM: 'nava@example.test',
}
const message = {
  to: 'recipient+tag@example.test',
  messageId: 'nava-0001@example.test',
  ...renderMail({
    kind: 'payment.assigned',
    role: 'customer',
    language: 'fa',
    ref: 28,
    origin: 'https://nava.example.test',
    brand: 'نوا',
  }),
}

test('Only a single bare address with valid labels and no header syntax is accepted', () => {
  for (const good of [
    'test+tag@example.test',
    'first.last@Sub.Example.test',
    "o'brien@domain.test",
    'name@مثال.ایران',
    'بهرام@example.test',
  ])
    assert.equal(validMailbox(good), true, good)
  for (const bad of [
    null,
    {},
    [],
    undefined,
    12,
    '',
    '@domain.test',
    'a@b',
    'a@@b.test',
    'a@domain.test,other@domain.test',
    'a@domain.test;other@domain.test',
    'Nava <a@domain.test>',
    'a(comment)@domain.test',
    'a@domain.test\nBcc: b@domain.test',
    'a@domain.test\r',
    'a\u0000@domain.test',
    'a\u202e@domain.test',
    'a\u0085@domain.test',
    'a b@domain.test',
    ' a@domain.test',
    'a@domain.test ',
    '.a@b.test',
    'a.@b.test',
    'a..b@c.test',
    'a@domain..test',
    'a@-domain.test',
    'a@domain-.test',
    'a@domain.test.',
    'a@127.0.0.1',
    'a'.repeat(65) + '@example.test',
    'x@' + 'a'.repeat(64) + '.test',
    'ب'.repeat(33) + '@example.test',
  ])
    assert.equal(validMailbox(bad), false, String(bad))
})

test('Incomplete or malformed settings never instantiate the transport', async (t) => {
  const transport = t.mock.method(nodemailer, 'createTransport', () => {
    throw new Error('Unexpected network transport')
  })
  const missing = createMailer({})
  assert.deepEqual(missing.missing, ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'])
  assert.equal(missing.configured, false)
  assert.equal(missing.sender, null)
  await assert.rejects(missing.send(message), { permanent: true })
  missing.close()
  for (const [key, value] of [
    ['SMTP_HOST', 'smtp://host.test'],
    ['SMTP_HOST', 'bad host.test'],
    ['SMTP_PORT', '65536'],
    ['SMTP_PORT', '25x'],
    ['SMTP_PORT', '0'],
    ['SMTP_PORT', '-1'],
    ['SMTP_USER', ''],
    ['SMTP_USER', 'x\r\ny'],
    ['SMTP_PASS', '   '],
    ['MAIL_FROM', 'a@example.test, b@example.test'],
  ]) {
    const mailer = createMailer({ ...config, [key]: value })
    assert.equal(mailer.configured, false)
    assert.deepEqual(mailer.missing, [key])
    assert.ok(!JSON.stringify(mailer).includes(config.SMTP_PASS))
  }
  assert.equal(transport.mock.callCount(), 0)
})

test('Nodemailer composes bilingual MIME in memory with strict authenticated TLS options', async (t) => {
  // Exercise the real composer without creating a network connection.
  const sink = nodemailer.createTransport({ streamTransport: true, buffer: true })
  const close = t.mock.fn()
  const transport = t.mock.method(nodemailer, 'createTransport', () => ({
    close,
    async sendMail(payload) {
      const result = await sink.sendMail(payload)
      const mime = result.message.toString()
      assert.deepEqual(result.envelope, { from: config.MAIL_FROM, to: [message.to] })
      assert.match(mime, /^Message-ID: <nava-0001@example\.test>\r?$/m)
      assert.match(mime, /^Subject: =\?UTF-8\?/im)
      assert.match(mime, /Content-Type: multipart\/alternative/i)
      assert.match(mime, /Content-Type: text\/plain/i)
      assert.match(mime, /Content-Type: text\/html/i)
      assert.doesNotMatch(mime, /^Bcc:|^Cc:|^Content-Disposition: attachment/im)
      return { accepted: [message.to], rejected: [] }
    },
  }))
  for (const port of ['', '465', '2525']) {
    const mailer = createMailer({ ...config, SMTP_PORT: port })
    assert.equal(mailer.configured, true)
    assert.deepEqual(mailer.missing, [])
    assert.equal(mailer.sender, config.MAIL_FROM)
    const [opts] = transport.mock.calls.at(-1).arguments
    assert.equal(opts.host, config.SMTP_HOST)
    assert.equal(opts.port, Number(port || 587))
    assert.equal(opts.secure, port === '465')
    assert.equal(opts.requireTLS, port !== '465')
    assert.deepEqual(opts.tls, { minVersion: 'TLSv1.2', rejectUnauthorized: true })
    assert.equal(opts.forceAuth, true)
    assert.deepEqual(opts.auth, { user: config.SMTP_USER, pass: config.SMTP_PASS })
    assert.equal(opts.disableFileAccess, true)
    assert.equal(opts.disableUrlAccess, true)
    for (const key of ['connectionTimeout', 'greetingTimeout', 'socketTimeout', 'dnsTimeout'])
      assert.ok(opts[key] > 0 && opts[key] <= 30000)
    await mailer.send({
      ...message,
      messageId: port ? message.messageId : '<' + message.messageId + '>',
      cc: 'other@example.test',
      attachments: [{}],
    })
    mailer.close()
  }
  assert.equal(close.mock.callCount(), 3)
})

test('Sender rejects header injection and non-string message parts before composing', async (t) => {
  const sendMail = t.mock.fn()
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail }))
  const mailer = createMailer(config)
  for (const payload of [
    { to: 'Alice <a@example.test>' },
    { to: 'a@domain.test,b@domain.test' },
    { subject: 'ok\r\nBcc: b@example.test' },
    { messageId: '<a@b.test>\nX-Test: 1' },
    { messageId: 'id without domain' },
    { messageId: 'a@b.test> <b@b.test' },
    { text: { path: './x' } },
    { html: { href: 'https://example.test' } },
  ])
    await assert.rejects(mailer.send({ ...message, ...payload }), { permanent: true })
  assert.equal(sendMail.mock.callCount(), 0)
})

test('Provider responses are redacted and classified for bounded retries', async (t) => {
  let outcome
  t.mock.method(nodemailer, 'createTransport', () => ({
    async sendMail() {
      if (outcome instanceof Error) throw outcome
      return outcome
    },
  }))
  const mailer = createMailer(config)
  for (const [err, permanent] of [
    [{ code: 'ETIMEDOUT' }, false],
    [{ code: 'ECONNECTION' }, false],
    [{ code: 'ETLS' }, true],
    [{ code: 'EAUTH', responseCode: 454 }, false],
    [{ code: 'EAUTH', responseCode: 535 }, true],
    [{ code: 'EENVELOPE', responseCode: 450 }, false],
    [{ responseCode: 554 }, true],
  ]) {
    outcome = Object.assign(new Error(config.SMTP_PASS + ' ' + message.to), {
      response: config.SMTP_USER,
      ...err,
    })
    await assert.rejects(mailer.send(message), (error) => {
      assert.equal(error.permanent, permanent)
      for (const value of [config.SMTP_PASS, config.SMTP_USER, message.to])
        assert.ok(![error.stack, error.message, JSON.stringify(error)].join(' ').includes(value))
      return true
    })
  }
  outcome = { accepted: [], rejected: [message.to] }
  await assert.rejects(mailer.send(message), { permanent: true })
})
