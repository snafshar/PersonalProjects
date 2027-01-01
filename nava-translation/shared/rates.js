import { languages } from './languages.js'

// Defaults for new installations. Existing orders keep the terms shown at checkout.
export const cents = Object.freeze({ standard: 5, professional: 8, express: 12, premium: 16 })
export const fixedPlans = Object.freeze(Object.keys(cents))
export const allPlans = Object.freeze([...fixedPlans, 'custom'])
export const turnaround = {
  standard: { minimumHours: 24, wordsPerDay: 2000 },
  professional: { minimumHours: 36, wordsPerDay: 1500 },
  express: { minimumHours: 8, wordsPerDay: 3000 },
  premium: { minimumHours: 48, wordsPerDay: 1200 },
}
export const certificates = {
  standard: false,
  professional: true,
  express: true,
  premium: true,
  custom: true,
}
const names = {
  standard: ['Standard', 'استاندارد'],
  professional: ['Professional', 'حرفه‌ای'],
  express: ['Express', 'فوری'],
  premium: ['Premium', 'ویژه'],
  custom: ['Custom', 'سفارشی'],
}
export function planName(id, fa = false) {
  return names[id]?.[fa ? 1 : 0] || id
}

const codes = new Set([...languages.map(({ code }) => code), 'other'])
const startingRates = { other: 125 }
for (const code of codes) {
  const family = code.split('_')[0]
  if (['zh', 'ja', 'ko', 'yue', 'hak', 'nan', 'wuu'].includes(family)) startingRates[code] = 120
  if (['th', 'vi', 'ar', 'he', 'arz', 'acm', 'apc', 'ary', 'aeb'].includes(family))
    startingRates[code] = 110
}
export const defaultLanguagePricing = Object.freeze({
  source: Object.freeze({ ...startingRates }),
  target: Object.freeze({ ...startingRates }),
  pairs: Object.freeze({}),
})

function validDirection(direction) {
  const [from, to, ...extra] = direction.split('-')
  return !extra.length && codes.has(from) && codes.has(to) && (from !== to || from === 'other')
}

export function validateLanguagePricing(value) {
  const record = (map) =>
    map &&
    typeof map === 'object' &&
    !Array.isArray(map) &&
    Object.getPrototypeOf(map) === Object.prototype
  if (!record(value) || Object.keys(value).length !== 3)
    throw new RangeError('Provide source, target and language pair prices.')
  const result = {}
  for (const scope of ['source', 'target', 'pairs']) {
    const map = value[scope]
    if (!Object.hasOwn(value, scope) || !record(map))
      throw new RangeError('Invalid language pricing table.')
    const rates = {}
    for (const [key, percent] of Object.entries(map)) {
      if (!(scope === 'pairs' ? validDirection(key) : codes.has(key)))
        throw new RangeError('Choose valid languages for each rate.')
      if (!Number.isInteger(percent) || percent < 25 || percent > 500)
        throw new RangeError('Use whole percentages from 25 to 500.')
      if (scope === 'pairs' || percent !== 100) rates[key] = percent
    }
    result[scope] = rates
  }
  return result
}

// The price is always calculated on the full word count, including fractional
// cents per word. Round half up once to euro cents with a one-cent minimum.
export function priceDetails(settings, plan, direction, words = 1) {
  const id = plan === 'custom' ? 'standard' : plan
  const base = settings.cents[id]
  if (!Number.isSafeInteger(words) || words < 0 || !Number.isSafeInteger(base) || base <= 0)
    throw new RangeError('Invalid word count or base price.')
  if (direction !== undefined && (typeof direction !== 'string' || !validDirection(direction)))
    throw new RangeError('Invalid pricing direction.')
  const [from, to] = (direction || '').split('-')
  const pricing = settings.languagePricing ?? defaultLanguagePricing
  const sourcePercent = pricing.source[from] ?? 100
  const targetPercent = pricing.target[to] ?? 100
  const pairPercent = pricing.pairs[direction] ?? null
  const factor = pairPercent === null ? sourcePercent * targetPercent : pairPercent * 100
  const millionths = BigInt(base) * BigInt(factor)
  const rounded = Number((BigInt(words) * millionths + 5000n) / 10000n)
  if (!Number.isSafeInteger(rounded)) throw new RangeError('Price exceeds payment limits.')
  return {
    unit: Number(millionths) / 1000000,
    cents: words ? Math.max(1, rounded) : 0,
    sourcePercent,
    targetPercent,
    pairPercent,
  }
}

// The Standard numbers are a reference only for Custom proposals.
export function estimateFor(settings, plan, words, direction) {
  const id = plan === 'custom' ? 'standard' : plan
  const { minimumHours, wordsPerDay } = settings.turnaround[id]
  return {
    price: priceDetails(settings, plan, direction, words).cents / 100,
    hours: Math.max(minimumHours, Math.ceil((words * 24) / wordsPerDay)),
    certificate: settings.certificates[id],
  }
}
export function duration(hours, fa = false) {
  if (!hours) return '—'
  const days = Math.floor(hours / 24)
  const rest = hours % 24
  const count = (value, unit) =>
    fa
      ? value.toLocaleString('fa-IR') + ' ' + unit
      : value.toLocaleString('en-US') + ' ' + unit + (value === 1 ? '' : 's')
  return [days && count(days, fa ? 'روز' : 'day'), rest && count(rest, fa ? 'ساعت' : 'hour')]
    .filter(Boolean)
    .join(fa ? ' و ' : ' ')
}
