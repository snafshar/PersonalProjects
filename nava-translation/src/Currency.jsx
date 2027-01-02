import { useSite } from './Locale'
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
  const ui = useSite()
  return (
    <select
      className="currency-select"
      name={name}
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="EUR">{ui.t('Euro (EUR)', 'یورو (EUR)')}</option>
      <option value="IRR">{ui.t('Iranian rial (IRR)', 'ریال ایران (IRR)')}</option>
    </select>
  )
}

// The toman figure is for reading only. Keep even fractional toman for odd rial totals.
function Amount({ currency, minor, fa }) {
  const ui = useSite()
  return (
    <span className="local-amount">
      <bdi dir="ltr">{formatMinor(minor, currency, ui.format)}</bdi>
      {currency === 'IRR' && (
        <span className="toman">
          <bdi dir="ltr">
            {new Intl.NumberFormat(ui.format, { maximumFractionDigits: 1 }).format(
              tomanEquivalent(minor),
            )}
          </bdi>{' '}
          {ui.t('toman', 'تومان')}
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
  const ui = useSite()
  return currency === 'IRR'
    ? ui.t('Iran domestic payment', 'پرداخت داخلی ایران')
    : ui.t('International payment', 'پرداخت بین‌المللی')
}

export function RateTerms({ currency, rate, fa, baseCurrency = 'EUR' }) {
  const ui = useSite()
  if (currency === baseCurrency) return null
  if (!rate) return ui.t('Fixed quote from Nava', 'مبلغ ثابت پیشنهادی نوا')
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
  const ui = useSite()
  const minor = estimatedMinor(baseCents, currency, rate, baseCurrency)
  if (!minor) return ui.t('Quote required', 'نیاز به اعلام قیمت')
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
  const ui = useSite()
  if (!currency || currency === baseCurrency) return null
  const enabled = Object.hasOwn(currencies, currency)
  const rate = currencies[currency]
  const minor = estimatedMinor(baseCents, currency, rate, baseCurrency)
  return (
    <div className="currency-estimate" aria-live="polite">
      {minor && showTotal && (
        <div className="currency-preview">
          {ui.t('Local estimate', 'برآورد به ارز انتخابی')}
          <Amount currency={currency} minor={minor} fa={fa} />
        </div>
      )}
      {rate && (!baseCents || minor) && (
        <div>
          {ui.t('Estimated rate', 'نرخ برآوردی')} ·{' '}
          <RateTerms {...{ currency, fa, rate, baseCurrency }} />
        </div>
      )}
      {!enabled ? (
        <div className="currency-unavailable">
          <bdi>{currency}</bdi> ·{' '}
          {ui.t(
            'Checkout is not enabled. You can request a quote, subject to provider availability.',
            'درگاه پرداخت فعال نیست. می‌توانید درخواست بررسی بدهید. امکان پرداخت تضمین نمی‌شود.',
          )}
        </div>
      ) : (
        <div>
          {minor
            ? ui.t(
                'Review the final amount with your payment link.',
                'مبلغ نهایی پیش از پرداخت، همراه با لینک نمایش داده می‌شود.',
              )
            : ui.t(
                'Nava will quote the amount after review.',
                'نوا مبلغ قابل پرداخت را پس از بررسی اعلام می‌کند.',
              )}
        </div>
      )}
    </div>
  )
}

export function CurrencyPreference({ value = 'EUR', onChange, currencies, baseCents, fa, disabled }) {
  const ui = useSite()
  return (
    <div className="currency-preference">
      <label className="field">
        {ui.t('Payment currency', 'ارز پرداخت')}
        <CurrencySelect {...{ value, onChange, fa, disabled }} />
      </label>
      <div className="currency-hint" aria-live="polite">
        {value === 'IRR'
          ? ui.t(
              'For orders from Iran only. Pay with a domestic bank card where available. 10 rials equal 1 toman.',
              'فقط برای سفارش‌های داخل ایران، در صورت دسترسی به درگاه با کارت بانکی ایرانی پرداخت کنید. هر ۱۰ ریال برابر با ۱ تومان است.',
            )
          : ui.t(
              'Your order’s payment link will be in euros.',
              'لینک پرداخت سفارش شما به یورو خواهد بود.',
            )}
      </div>
      <CurrencyEstimate {...{ currency: value, currencies, baseCents, fa, showTotal: false }} />
    </div>
  )
}
