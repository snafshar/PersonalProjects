import React, { useMemo } from 'react'
import { Check, Globe2, Landmark } from 'lucide-react'
import { convertUsd, currencyCodes, formatMinor, tomanEquivalent } from '../shared/currency'
import './Currency.css'

const usdOnly = { USD: '1' }

function localizedNames(fa) {
  const names = new Intl.DisplayNames(fa ? 'fa-IR' : 'en-US', { type: 'currency' })
  return Object.fromEntries(currencyCodes.map((code) => [code, names.of(code)]))
}

export function CurrencySelect({
  value = 'USD',
  onChange,
  fa,
  currencies = usdOnly,
  name = 'paymentCurrency',
  disabled = false,
  enabledOnly = false,
}) {
  // ICU currency names vary by browser. Hydrate stable ISO codes first.
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])
  const names = useMemo(() => (mounted ? localizedNames(fa) : {}), [fa, mounted])
  const groups = useMemo(() => {
    const codes = [...new Set(['USD', 'EUR', 'IRR', ...currencyCodes])]
    const available = codes.filter((code) => Object.hasOwn(currencies, code))
    const requests = codes.filter((code) => !Object.hasOwn(currencies, code))
    const options = (list) =>
      list.map((code) => (
        <option key={code} value={code}>
          {names[code] && names[code] !== code ? code + ' · ' + names[code] : code}
        </option>
      ))
    return (
      <>
        <optgroup label={fa ? 'ارزهای فعال' : 'Enabled currencies'}>{options(available)}</optgroup>
        {!enabledOnly && !!requests.length && (
          <optgroup label={fa ? 'فقط درخواست بررسی' : 'Availability on request'}>
            {options(requests)}
          </optgroup>
        )}
      </>
    )
  }, [names, currencies, enabledOnly, fa])
  return (
    <select
      className="currency-select"
      name={name}
      disabled={disabled}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {groups}
    </select>
  )
}

// The toman figure is for reading only. Keep even fractional toman for odd rial totals.
function Amount({ currency, minor, fa }) {
  return (
    <span className="local-amount">
      <bdi dir="ltr">{formatMinor(minor, currency, fa)}</bdi>
      {currency === 'IRR' && (
        <span className="toman">
          <bdi dir="ltr">
            {new Intl.NumberFormat(fa ? 'fa-IR' : 'en-US', { maximumFractionDigits: 1 }).format(
              tomanEquivalent(minor),
            )}
          </bdi>{' '}
          {fa ? 'تومان' : 'toman'}
        </span>
      )}
    </span>
  )
}

export function LocalAmount({ item, fa }) {
  if (!item.paymentMinor) return null
  return <Amount currency={item.paymentCurrency || 'USD'} minor={item.paymentMinor} fa={fa} />
}

export function MethodName({ currency, fa }) {
  return currency === 'IRR'
    ? fa
      ? 'پرداخت داخلی ایران'
      : 'Iran domestic payment'
    : fa
      ? 'پرداخت بین‌المللی'
      : 'International payment'
}

export function RateTerms({ currency, rate, fa }) {
  if (currency === 'USD') return null
  if (!rate) return fa ? 'مبلغ ثابت پیشنهادی نوا' : 'Fixed quote from Nava'
  return (
    <bdi dir="ltr">
      1 USD = {rate} {currency}
    </bdi>
  )
}

// Only an estimate may use the latest settings. A payment or receipt always uses LocalAmount.
function estimatedMinor(usdCents, currency, rate) {
  if (!rate || !usdCents) return null
  try {
    return convertUsd(usdCents, currency, rate)
  } catch {
    // An amount outside the supported range needs a staff quote.
    return null
  }
}

export function PlanEstimate({ usdCents, currency, rate, fa }) {
  const minor = estimatedMinor(usdCents, currency, rate)
  if (!minor) return fa ? 'نیاز به اعلام قیمت' : 'Quote required'
  return <Amount {...{ currency, minor, fa }} />
}

export function CurrencyEstimate({ currency, currencies = usdOnly, usdCents, fa }) {
  if (!currency || currency === 'USD') return null
  const enabled = Object.hasOwn(currencies, currency)
  const rate = currencies[currency]
  const minor = estimatedMinor(usdCents, currency, rate)
  return (
    <div className="currency-estimate" aria-live="polite">
      {minor && (
        <div className="currency-preview">
          {fa ? 'برآورد به ارز انتخابی' : 'Local estimate'}
          <Amount currency={currency} minor={minor} fa={fa} />
        </div>
      )}
      {rate && (!usdCents || minor) && (
        <div>
          {fa ? 'نرخ برآوردی' : 'Estimated rate'} · <RateTerms {...{ currency, fa, rate }} />
        </div>
      )}
      {!enabled ? (
        <div className="currency-unavailable">
          <bdi>{currency}</bdi> ·{' '}
          {fa
            ? 'درگاه پرداخت فعال نیست. می‌توانید درخواست بررسی بدهید. امکان پرداخت تضمین نمی‌شود.'
            : 'Checkout is not enabled. You can request a quote, subject to provider availability.'}
        </div>
      ) : (
        <div>
          {minor
            ? fa
              ? 'مبلغ نهایی پیش از پرداخت، همراه با لینک نمایش داده می‌شود.'
              : 'Review the final amount with your payment link.'
            : fa
              ? 'نوا مبلغ قابل پرداخت را پس از بررسی اعلام می‌کند.'
              : 'Nava will quote the amount after review.'}
        </div>
      )}
    </div>
  )
}

export function CurrencyPreference({ value = 'USD', onChange, currencies, usdCents, fa, disabled }) {
  const iran = value === 'IRR'
  const domesticEnabled = Object.hasOwn(currencies || usdOnly, 'IRR')
  return (
    <div className="currency-preference">
      <label className="field">
        {fa ? 'ارز دلخواه برای پرداخت' : 'Preferred payment currency'}
        <CurrencySelect {...{ value, onChange, fa, currencies, disabled }} />
      </label>
      <button
        type="button"
        name="domesticIran"
        className="domestic-payment"
        aria-pressed={iran}
        disabled={disabled}
        onClick={() => onChange(iran ? 'USD' : 'IRR')}
      >
        <Landmark size={20} />
        <span>
          <b>{fa ? 'پرداخت داخلی ایران' : 'Iran domestic payment'} · IRR</b>
          <span>
            {domesticEnabled
              ? fa
                ? 'پرداخت ریالی بدون ویزا یا مسترکارت'
                : 'Pay in rials without Visa or Mastercard'
              : fa
                ? 'فقط درخواست بررسی · بدون ویزا یا مسترکارت'
                : 'On request · No Visa or Mastercard needed'}
          </span>
        </span>
        {iran && <Check size={18} />}
      </button>
      {iran && (
        <div className="currency-hint">
          {fa
            ? 'مبلغ پرداخت به ریال است. هر ۱۰ ریال برابر با ۱ تومان است.'
            : 'Domestic checkout uses rials. 10 rials equal 1 toman.'}
        </div>
      )}
      {value !== 'USD' && !iran && (
        <div className="currency-hint">
          <Globe2 size={16} />
          <MethodName currency={value} fa={fa} />
        </div>
      )}
      <CurrencyEstimate {...{ currency: value, currencies, usdCents, fa }} />
    </div>
  )
}
