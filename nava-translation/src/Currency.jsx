import React from 'react'
import { convertBase, formatMinor, tomanEquivalent } from '../shared/currency'
import './Currency.css'

const euroOnly = { EUR: '1' }

// The selected currency sets the payment route. Neither the interface nor
// the language of a document determines its settlement currency.
export function CurrencySelect({
  value = 'EUR',
  onChange,
  fa,
  name = 'paymentCurrency',
  disabled = false,
}) {
  return (
    <select
      className="currency-select"
      name={name}
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="EUR">{fa ? 'یورو (EUR)' : 'Euro (EUR)'}</option>
      <option value="IRR">{fa ? 'ریال ایران (IRR)' : 'Iranian rial (IRR)'}</option>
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

export function RateTerms({ currency, rate, fa, baseCurrency = 'EUR' }) {
  if (currency === baseCurrency) return null
  if (!rate) return fa ? 'مبلغ ثابت پیشنهادی نوا' : 'Fixed quote from Nava'
  return (
    <bdi dir="ltr">
      1 {baseCurrency} = {rate} {currency}
    </bdi>
  )
}

// Only an estimate may use the latest settings. A payment or receipt always uses LocalAmount.
function estimatedMinor(baseCents, currency, rate, baseCurrency) {
  if (!rate || !baseCents) return null
  try {
    return convertBase(baseCents, currency, rate, baseCurrency)
  } catch {
    // An amount outside the supported range needs a staff quote.
    return null
  }
}

export function PlanEstimate({ baseCents, currency, rate, fa, baseCurrency = 'EUR' }) {
  const minor = estimatedMinor(baseCents, currency, rate, baseCurrency)
  if (!minor) return fa ? 'نیاز به اعلام قیمت' : 'Quote required'
  return <Amount {...{ currency, minor, fa }} />
}

export function CurrencyEstimate({
  currency,
  currencies = euroOnly,
  baseCents,
  fa,
  baseCurrency = 'EUR',
  showTotal = true,
}) {
  if (!currency || currency === baseCurrency) return null
  const enabled = Object.hasOwn(currencies, currency)
  const rate = currencies[currency]
  const minor = estimatedMinor(baseCents, currency, rate, baseCurrency)
  return (
    <div className="currency-estimate" aria-live="polite">
      {minor && showTotal && (
        <div className="currency-preview">
          {fa ? 'برآورد به ارز انتخابی' : 'Local estimate'}
          <Amount currency={currency} minor={minor} fa={fa} />
        </div>
      )}
      {rate && (!baseCents || minor) && (
        <div>
          {fa ? 'نرخ برآوردی' : 'Estimated rate'} ·{' '}
          <RateTerms {...{ currency, fa, rate, baseCurrency }} />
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

export function CurrencyPreference({ value = 'EUR', onChange, currencies, baseCents, fa, disabled }) {
  return (
    <div className="currency-preference">
      <label className="field">
        {fa ? 'ارز پرداخت' : 'Payment currency'}
        <CurrencySelect {...{ value, onChange, fa, disabled }} />
      </label>
      <div className="currency-hint" aria-live="polite">
        {value === 'IRR'
          ? fa
            ? 'فقط برای سفارش‌های داخل ایران، در صورت دسترسی به درگاه با کارت بانکی ایرانی پرداخت کنید. هر ۱۰ ریال برابر با ۱ تومان است.'
            : 'For orders from Iran only. Pay with a domestic bank card where available. 10 rials equal 1 toman.'
          : fa
            ? 'لینک پرداخت سفارش شما به یورو خواهد بود.'
            : 'Your order’s payment link will be in euros.'}
      </div>
      <CurrencyEstimate {...{ currency: value, currencies, baseCents, fa, showTotal: false }} />
    </div>
  )
}
