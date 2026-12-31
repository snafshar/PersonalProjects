// Currency arithmetic shared by browser forms and server verification.
// This is a calculation catalogue. Provider availability is a separate choice.
// Pin the precision here so settlement never depends on the device's ICU
// display defaults. Iran's domestic payment links use whole rials.
const precision = new Map()
const register = (digits, codes) => {
  for (const code of codes.trim().split(/\s+/)) precision.set(code, digits)
}
register(0, 'BIF CLP DJF GNF IRR ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF')
register(3, 'BHD IQD JOD KWD LYD OMR TND')
register(
  2,
  `
  AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BRL BSD BTN BWP BYN BZD
  CAD CDF CHF CNY COP CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS
  GIP GMD GTQ GYD HKD HNL HTG HUF IDR ILS INR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR
  LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR
  NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD
  SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD UYU UZS VES WST XCD XCG
  YER ZAR ZMW ZWG
`,
)
export const currencyCodes = Object.freeze([...precision.keys()].sort())

export function minorDigits(code) {
  if (!precision.has(code)) throw new RangeError('Unsupported currency code.')
  return precision.get(code)
}

export function paymentRoute(code) {
  minorDigits(code)
  return code === 'IRR' ? 'iran' : 'international'
}

function positive(value) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError('Amount outside payment limits.')
  return value
}

// Accept decimal strings only. Grouping marks, signs and exponents would
// make pasted numbers ambiguous. Do not silently round a submitted amount.
function decimal(text, places) {
  if (typeof text !== 'string' || text.length > 64) throw new TypeError('Expected a decimal amount.')
  const normalized = text
    .trim()
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
    .replace('٫', '.')
  const parts = /^(\d+)(?:\.(\d+))?$/.exec(normalized)
  const fraction = parts?.[2] || ''
  if (!parts || fraction.length > places) throw new RangeError('Invalid decimal precision.')
  const units = BigInt(parts[1] + fraction)
  if (units <= 0n) throw new RangeError('Enter an amount above zero.')
  return { units, digits: fraction.length }
}

const scale = (digits) => 10n ** BigInt(digits)

export function parseMinor(text, code) {
  const places = minorDigits(code)
  const { units, digits } = decimal(text, places)
  return positive(Number(units * scale(places - digits)))
}

export function decimalMinor(minor, code) {
  const places = minorDigits(code)
  const digits = String(positive(minor)).padStart(places + 1, '0')
  return places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits
}

export function formatMinor(minor, code, fa = false) {
  const places = minorDigits(code)
  const number = new Intl.NumberFormat(fa ? 'fa-IR' : 'en-US', {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  }).format(decimalMinor(minor, code))
  return number + ' ' + code
}

// IRR is the settlement unit. The familiar toman equivalent is a display
// aid only and must never be passed back to a provider expecting rials.
export function tomanEquivalent(rials) {
  const digits = String(positive(rials)).padStart(2, '0')
  return digits.slice(0, -1) + (digits.endsWith('0') ? '' : '.' + digits.at(-1))
}

// One USD buys rateText units of the destination currency. All intermediate
// arithmetic is exact. Round the order total once, half up, in the local unit.
export function convertUsd(usdCents, code, rateText) {
  const places = minorDigits(code)
  const { units, digits } = decimal(rateText, 12)
  const denominator = 100n * scale(digits)
  if (code === 'USD' && units !== scale(digits)) throw new RangeError('USD must be at par.')
  const numerator = BigInt(positive(usdCents)) * units * scale(places)
  return positive(Number((numerator + denominator / 2n) / denominator))
}

// Original order records store dollar totals in a SQLite REAL. Require
// round-tripping to the exact saved price, rejecting fractional cents.
export function orderUsdCents(price) {
  if (typeof price !== 'number') throw new TypeError('Invalid USD order total.')
  const cents = parseMinor(String(price), 'USD')
  if (cents / 100 !== price) throw new RangeError('Invalid USD order total.')
  return cents
}
