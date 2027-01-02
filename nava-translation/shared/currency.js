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

export function formatMinor(minor, code, locale = false) {
  const places = minorDigits(code)
  // Earlier admin callers still pass the Persian toggle.
  const tag = typeof locale === 'string' ? locale : locale ? 'fa-IR' : 'en-US'
  const number = new Intl.NumberFormat(tag, {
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

// EUR is the only base for new work. USD remains available to reproduce
// amounts on pre-upgrade orders. Rate units always refer to the order base.
export function ratesForOrder(settings, order) {
  if (order.baseCurrency !== 'USD') return settings.currencies
  // Existing links use their own locked amount and rate. Unlinked legacy
  // orders need a new manual quote, even if an old conversion was configured.
  const rates = { USD: '1', ...settings.legacyCurrencies, EUR: null }
  // The domestic checkout switch covers both generations. Never apply
  // a rial-per-euro rate to an older price expressed in dollars.
  if (!Object.hasOwn(settings.currencies, 'IRR')) delete rates.IRR
  else rates.IRR = null
  return rates
}

export function convertBase(cents, code, rateText, base = 'EUR') {
  if (base !== 'EUR' && base !== 'USD') throw new RangeError('Unsupported base currency.')
  const places = minorDigits(code)
  const { units, digits } = decimal(rateText, 12)
  const denominator = 100n * scale(digits)
  if (code === base && units !== scale(digits)) throw new RangeError('The base rate must be 1.')
  const numerator = BigInt(positive(cents)) * units * scale(places)
  return positive(Number((numerator + denominator / 2n) / denominator))
}

// Stored prices must round-trip exactly to integer cents.
export function orderBaseCents(price, base = 'EUR') {
  if (base !== 'EUR' && base !== 'USD') throw new RangeError('Unsupported base currency.')
  if (typeof price !== 'number') throw new TypeError('Invalid order total.')
  const cents = parseMinor(String(price), base)
  if (cents / 100 !== price) throw new RangeError('Invalid order total.')
  return cents
}

export function convertUsd(cents, code, rateText) {
  return convertBase(cents, code, rateText, 'USD')
}

export function orderUsdCents(price) {
  return orderBaseCents(price, 'USD')
}
