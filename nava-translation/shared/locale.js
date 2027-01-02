import { messages, messageLocales } from './messages.js'
import { languageName } from './languages.js'
import { duration, planName } from './rates.js'

import { codeOf, siteCodes, languageCode, localeNumber, languageNames, isRtl } from './interfaces.js'
export * from './interfaces.js'
export const localized = (path, lang) => {
  const locale = codeOf(lang)
  return locale === 'en' ? path : '/' + locale + (path === '/' ? '' : path)
}
export const routeLanguages = (path) =>
  ['/', '/about', '/contact'].includes(path) ? siteCodes : ['en', 'fa']
export function message(lang, en, fa) {
  if (lang === 'fa') return fa ?? en
  if (lang === 'en' || !Object.hasOwn(messages, en)) return en
  return messages[en]?.[messageLocales.indexOf(lang)] || en
}
export function siteUi(code) {
  const lang = languageCode(code)
  const fa = lang === 'fa'
  const expanded = lang !== 'en' && !fa
  const format = localeNumber(lang)
  const t = (en, ir) => message(lang, en, ir)
  const plan = (id) => t(planName(id), planName(id, true))
  const names = expanded ? languageNames(lang) : null
  const language = (id, name = '') => {
    if (id === 'other') return name || t('Other language', 'زبان دیگر')
    return names?.(id) || languageName(id, fa, name)
  }
  const pair = (record) => {
    const [a, b] = record.direction.split('-')
    const sep = fa ? ' به ' : expanded ? (lang === 'ar' ? ' ← ' : ' → ') : ' to '
    return language(a, record.sourceName) + sep + language(b, record.targetName)
  }
  const time = (hours) => {
    if (!expanded || !hours) return duration(hours, fa)
    const unit = (n, unit) =>
      new Intl.NumberFormat(format, { style: 'unit', unit, unitDisplay: 'long' }).format(n)
    const days = Math.floor(hours / 24)
    return [days && unit(days, 'day'), hours % 24 && unit(hours % 24, 'hour')].filter(Boolean).join(' ')
  }
  const money = (price, currency = 'EUR', digits = 2) =>
    new Intl.NumberFormat(expanded ? format : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: digits,
    }).format(price)
  const error = (e, fallback = 'Please check your details and try again.') => {
    if (!expanded) return e.message
    const text = Object.hasOwn(messages, e.message)
      ? e.message
      : e.status === 429
        ? 'Too many requests. Please try again in a minute.'
        : e.status >= 500
          ? 'The service is temporarily unavailable. Please try again.'
          : fallback
    return t(text)
  }
  return {
    lang,
    format,
    rtl: isRtl(lang),
    expanded,
    t,
    language,
    pair,
    plan,
    time,
    money,
    error,
    href: (path) => localized(path, lang),
  }
}
export function localFaq(t, currency = 'EUR') {
  return [
    [
      'Translation languages',
      'You can request any pair of languages. If a language is missing, choose the unlisted option or contact support.',
    ],
    [
      'How are words counted?',
      'We count the source text using the selected language. For Chinese and Japanese, word boundaries may differ between tools. Ask us to review an unusual result before payment.',
    ],
    [
      'Which files can I upload?',
      'Upload a searchable PDF, DOCX or UTF-8 TXT up to 10 MB. Run OCR on scans first and check the text.',
    ],
    [
      'How is the estimate calculated?',
      'The price depends on readable source words, the languages and your plan. Estimated times start after payment and receipt of all files. Confirm fixed deadlines before paying.',
    ],
    ['Can I limit AI use?', aiText],
    [
      'What does the certificate cover?',
      'A Nava certificate records the service provided. It is not a sworn, notarized or official translation. Check acceptance with the recipient.',
    ],
    [
      'How do I request a custom quote?',
      'Choose Custom, describe the project and enter your deadline and time zone. Review the price, scope and timing before accepting.',
    ],
    ...(currency === 'IRR'
      ? [
          [
            'Iran domestic payment',
            'For orders from Iran only. Pay with a domestic bank card where available. 10 rials equal 1 toman.',
          ],
        ]
      : []),
    [
      'How do I pay?',
      'After ordering, use the payment link in your account. Check the amount, currency and payee. If you have already paid, submit the reference and wait for confirmation.',
    ],
    [
      'How do I protect sensitive information?',
      'Remove unnecessary personal details before uploading. Files submitted with orders are private. Never send passwords or card numbers to support.',
    ],
  ].map(([q, a]) => [t(q), t(a)])
}
export const aiText =
  'For all plans, AI may be used for up to 100% of the translation unless you prohibit or limit it in the notes. Restrictions may affect the price.'
export const localIntro =
  'Nava connects you with a translation team for personal documents, academic work and business projects in any language.'
export const localTagline =
  'Choose two languages and upload a document for a price and delivery estimate.'
export const localContact =
  'For a price and delivery estimate, tell us the source and target languages, document type, approximate word count and preferred deadline.'
