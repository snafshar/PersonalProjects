import { isIP } from 'node:net'
import { domainToASCII } from 'node:url'
import nodemailer from 'nodemailer'

const hasControls = (value) => /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(value)
const dnsHost = (host) =>
  host.length <= 253 &&
  host.split('.').every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))

// Accept one bare mailbox. Never pass a display name, recipient list, group,
// quoted address or address with control characters to a header parser.
export function validMailbox(value) {
  if (typeof value !== 'string' || value.length > 254 || hasControls(value)) return false
  const [local, domain, extra] = value.split('@')
  if (
    !local ||
    !domain ||
    extra !== undefined ||
    Buffer.byteLength(local) > 64 ||
    !local.split('.').every((part) => /^[\p{L}\p{M}\p{N}!#$%&'*+/=?^_`{|}~-]+$/u.test(part)) ||
    !/^[\p{L}\p{M}\p{N}.-]+$/u.test(domain)
  )
    return false
  const ascii = domainToASCII(domain)
  return (
    ascii.includes('.') &&
    !isIP(ascii) &&
    dnsHost(ascii) &&
    Buffer.byteLength(local) + 1 + ascii.length <= 254
  )
}

function failure(message, permanent) {
  return Object.assign(new Error(message), { permanent })
}

function smtpFailure(error) {
  // SMTP responses and library errors can contain credentials, addresses and
  // private message content. Only expose fixed diagnostics to the queue.
  const code = error?.responseCode
  if (code >= 400 && code < 500) return failure('Mail provider temporarily unavailable.', false)
  if (error?.code === 'EAUTH') return failure('Mail provider authentication failed.', true)
  if (error?.code === 'ETLS') return failure('Secure mail connection failed.', true)
  if ((code >= 500 && code < 600) || ['EENVELOPE', 'EMESSAGE', 'ECONFIG'].includes(error?.code))
    return failure('Mail provider rejected the message.', true)
  return failure('Could not confirm mail delivery with the provider.', false)
}

export function createMailer(env = process.env) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass, MAIL_FROM: from } = env
  const port = env.SMTP_PORT || '587'
  const sender = validMailbox(from) ? from : null
  const missing = []
  if (typeof host !== 'string' || (!isIP(host) && !dnsHost(host))) missing.push('SMTP_HOST')
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) missing.push('SMTP_PORT')
  if (typeof user !== 'string' || !user.trim() || hasControls(user)) missing.push('SMTP_USER')
  if (typeof pass !== 'string' || !pass.trim() || hasControls(pass)) missing.push('SMTP_PASS')
  if (!sender) missing.push('MAIL_FROM')
  const configured = missing.length === 0
  const secure = Number(port) === 465
  const transport = configured
    ? nodemailer.createTransport({
        host,
        port: Number(port),
        secure,
        requireTLS: !secure,
        tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
        auth: { user, pass },
        forceAuth: true,
        dnsTimeout: 5000,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 20000,
        disableFileAccess: true,
        disableUrlAccess: true,
        logger: false,
        debug: false,
      })
    : null

  return {
    configured,
    missing,
    sender,
    async send({ to, subject, html, text, messageId }) {
      if (!transport) throw failure('Mail delivery requires setup.', true)
      const id =
        typeof messageId === 'string' && messageId.startsWith('<') && messageId.endsWith('>')
          ? messageId.slice(1, -1)
          : messageId
      if (
        !validMailbox(to) ||
        !validMailbox(id) ||
        typeof subject !== 'string' ||
        !subject.trim() ||
        hasControls(subject) ||
        typeof html !== 'string' ||
        typeof text !== 'string'
      )
        throw failure('Invalid mail recipient or message.', true)
      let result
      try {
        result = await transport.sendMail({
          envelope: { from: sender, to: [to] },
          from: { address: sender },
          to: { address: to },
          subject,
          html,
          text,
          messageId: '<' + id + '>',
        })
      } catch (error) {
        throw smtpFailure(error)
      }
      if (result?.accepted?.length !== 1 || result.rejected?.length)
        throw failure('Mail provider did not accept the recipient.', true)
    },
    close() {
      transport?.close()
    },
  }
}
