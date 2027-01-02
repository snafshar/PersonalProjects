import test from 'node:test'
import assert from 'node:assert/strict'
import { mailKinds, renderMail } from './mail-templates.mjs'

const sample = {
  origin: 'https://nava.example.test',
  brand: 'Nava',
  role: 'customer',
  language: 'en',
  ref: 1002,
  kind: 'order.received',
}
const groups = {
  order: 'received accepted started paused cancelled reopened delivered replaced',
  payment:
    'quote quote_accepted quote_declined assigned replaced removed reported rejected paid refunded',
  proposal: 'received quoted revised declined accepted',
  ticket: 'opened customer_reply support_reply closed reopened updated link_request',
}
const expected = Object.entries(groups).flatMap(([group, events]) =>
  events.split(' ').map((event) => group + '.' + event),
)

test('All lifecycle notices have distinct bilingual customer and admin content and a single private action', () => {
  assert.deepEqual(mailKinds, [...expected, 'test'])
  for (const language of ['en', 'fa']) {
    for (const kind of expected) {
      const ticket = kind.startsWith('ticket.')
      const proposal = kind.startsWith('proposal.')
      const payment = kind.startsWith('payment.') || kind === 'order.accepted'
      const path = ticket ? 'tickets/1002' : proposal ? 'proposals' : payment ? 'payment/1002' : 'orders'
      const bodies = new Set()
      for (const role of ['customer', 'admin']) {
        const { subject, html, text } = renderMail({ ...sample, language, kind, role })
        const fa = language === 'fa'
        assert.ok(subject.includes(fa ? '۱۰۰۲' : '#1002'))
        assert.doesNotMatch(subject, /[\r\n]/)
        assert.equal(/\p{Script=Arabic}/u.test(text), fa)
        assert.equal(/\p{Script=Arabic}/u.test(subject), fa)
        assert.ok(html.includes(`lang="${language}" dir="${fa ? 'rtl' : 'ltr'}"`))
        assert.ok(html.includes('width=device-width'))
        const target =
          sample.origin + (fa ? '/fa' : '/') + '#account/' + (role === 'admin' ? 'admin' : path)
        assert.deepEqual(
          Array.from(html.matchAll(/href="([^"]+)"/g), (m) => m[1]),
          [target],
        )
        assert.doesNotMatch(html, /<img|<script|<iframe|<form|<input|<link|<object|<embed|<style/)
        assert.doesNotMatch(text, /https?:\/\//i)
        assert.ok(text.split('\n\n').some((line) => line.length > 45))
        bodies.add(text)
      }
      assert.equal(bodies.size, 2)
    }
    const preview = renderMail({ ...sample, kind: 'test', language, role: 'admin', ref: undefined })
    assert.ok(preview.html.includes('#account/admin'))
    assert.doesNotMatch(preview.text, /null|undefined/)
  }
})

test('Only eligible deliveries mention the certificate, without claiming special authority', () => {
  for (const language of ['en', 'fa']) {
    for (const kind of expected) {
      const options = { ...sample, kind, language }
      const normal = renderMail(options)
      const certified = renderMail({ ...options, certificate: true })
      if (['order.replaced', 'order.delivered'].includes(kind)) {
        const phrase = language === 'en' ? 'Nava Certificate of Translation' : 'گواهی ترجمه نوا'
        assert.ok(certified.text.includes(phrase))
        assert.ok(certified.html.includes(phrase))
        assert.ok(!normal.text.includes(phrase))
        assert.doesNotMatch(certified.html, /automatic|sworn|notari[sz]ed|official|خودکار|رسمی/i)
      } else assert.deepEqual(certified, normal)
    }
  }
})

test('Reject invalid events, references, recipients and insecure action origins', () => {
  for (const bad of [
    { kind: '__proto__' },
    { kind: 'toString' },
    { kind: 'test' },
    { role: 'visitor' },
    { role: 'constructor' },
    { language: 'xx' },
    { ref: '42' },
    { ref: -1 },
    { ref: 0 },
    { ref: 1.5 },
    { ref: Number.MAX_SAFE_INTEGER + 1 },
    { ref: '1/other' },
    { origin: 'http://example.test' },
    { origin: 'https://example.test/#x' },
    { origin: 'https://evil@location.test' },
    { origin: 'https://example.test/path' },
    { origin: 'https://example.test/?test=123' },
  ])
    assert.throws(() => renderMail({ ...sample, ...bad }), TypeError)
})

test('Mail never incorporates order contents, provider URLs or user-submitted messages', () => {
  const base = { ...sample, kind: 'payment.assigned' }
  assert.deepEqual(
    renderMail(base),
    renderMail({
      ...base,
      amount: '12345',
      paymentLink: 'https://provider.test',
      fileName: 'myfile',
      message: 'extra note',
      notes: 'private',
    }),
  )
  const { subject, html } = renderMail({ ...base, brand: 'Nava & <img>\r\n\u202eStudio' })
  assert.doesNotMatch(subject, /[\r\n\u202e]/)
  assert.ok(html.includes('Nava &amp; &lt;img&gt;'))
  assert.doesNotMatch(html, /<img>/)
  assert.doesNotMatch(renderMail({ ...base, brand: 'https://provider.test' }).text, /provider\.test/)
})

import { siteCodes, localeTag, localized, isRtl, message } from '../shared/locale.js'

test('Each locale covers every event for both audiences with a single private localized action', () => {
  for (const language of siteCodes) {
    for (const kind of mailKinds) {
      const responses = []
      for (const role of kind === 'test' ? ['admin'] : ['customer', 'admin']) {
        const { subject, text, html } = renderMail({
          ...sample,
          kind,
          role,
          language,
          certificate: true,
        })
        assert.ok(
          html.includes(
            'lang="' + localeTag(language) + '" dir="' + (isRtl(language) ? 'rtl' : 'ltr') + '"',
          ),
        )
        assert.doesNotMatch(subject, /undefined|\bnull\b|[\r\n]/)
        assert.doesNotMatch(text, /undefined|\bnull\b|https?:\/\//)
        const target = sample.origin + localized('/', language) + '#account/'
        assert.equal(html.match(/href="/g).length, 1)
        assert.ok(html.includes('href="' + target + (role === 'admin' ? 'admin' : '')))
        if (!['en', 'fa'].includes(language) && kind === 'order.delivered')
          assert.ok(text.includes(message(language, 'Includes a Nava Certificate of Translation')))
        responses.push(text)
      }
      assert.equal(new Set(responses).size, responses.length)
    }
  }
})
