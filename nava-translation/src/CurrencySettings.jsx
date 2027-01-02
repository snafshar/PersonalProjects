import { useSite } from './Locale'
import React from 'react'
import { convertBase } from '../shared/currency'
import './CurrencySettings.css'

function cleanRate(value) {
  return (
    value
      .trim()
      .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
      .replace('٫', '.') || null
  )
}

export function validRate(code, rate) {
  if (code === 'EUR') return rate === '1'
  if (code !== 'IRR') return false
  if (rate === null) return true
  try {
    convertBase(100, code, rate, 'EUR')
    return true
  } catch {
    return false
  }
}

export function changedCurrencies(before, after) {
  return ['EUR', 'IRR'].filter((code) => before[code] !== after[code])
}

function RateField({ code, value, fa, update }) {
  const ui = useSite()

  const valid = validRate(code, value)
  return (
    <label className="field fx-rate">
      <span>
        <bdi>{code}</bdi> {ui.t('per 1 EUR', 'به ازای یک یورو')}
      </span>
      <input
        name={'fx-' + code}
        dir="ltr"
        inputMode="decimal"
        autoComplete="off"
        maxLength={64}
        value={value ?? ''}
        placeholder={ui.t('Quote per order', 'قیمت‌گذاری هر سفارش')}
        aria-invalid={!valid}
        onChange={(event) => update(code, cleanRate(event.target.value))}
      />
      {!valid && (
        <span className="error">
          {ui.t(
            'Use up to 12 decimal places. One EUR must round to a positive amount within payment limits.',
            'حداکثر ۱۲ رقم اعشار مجاز است. معادل یک یورو باید پس از گرد کردن مثبت و در محدوده پرداخت باشد.',
          )}
        </span>
      )}
    </label>
  )
}

export default function CurrencySettings({ fa, currencies, onChange }) {
  const ui = useSite()

  const t = ui.t
  const domestic = 'IRR' in currencies

  function update(code, value) {
    const next = { ...currencies }
    if (value === undefined) delete next[code]
    else next[code] = value
    onChange(next)
  }

  return (
    <div className="site-stack fx-settings">
      <div className="site-plan-intro">
        <h2>{t('Payment currencies', 'ارزهای پرداخت')}</h2>
        <p>
          {t(
            'Plan prices are in euros. Customers ordering outside Iran pay in EUR. Customers ordering from Iran pay in IRR. Each payment needs a dedicated link from staff.',
            'مبنای قیمت طرح‌ها یورو است. سفارش‌های خارج از ایران به یورو و سفارش‌های داخل ایران به ریال پرداخت می‌شوند. هر پرداخت به لینک جداگانه‌ای از طرف تیم نوا نیاز دارد.',
          )}
        </p>
        <p>
          {t(
            'Enter rials per euro or leave the rate blank to quote each order. Changing the rate preserves amounts already assigned to links.',
            'تعداد ریال به ازای هر یورو را وارد کنید یا برای قیمت‌گذاری هر سفارش خالی بگذارید. تغییر نرخ بر مبلغ لینک‌های قبلی اثری ندارد.',
          )}
        </p>
      </div>
      <section className="site-plan-settings">
        <label className="site-switch">
          <span>
            {t('Iran domestic payments', 'پرداخت داخلی ایران')} · <bdi>IRR</bdi>
          </span>
          <input
            name="enable-IRR"
            role="switch"
            type="checkbox"
            checked={domestic}
            onChange={(event) => update('IRR', event.target.checked ? null : undefined)}
          />
        </label>
        <p>
          {t(
            'Requires a permitted domestic provider that accepts Iranian cards without Visa or Mastercard. Settle in whole rials. Customers also see the equivalent in toman (10 rials = 1 toman).',
            'درگاه داخلی مجاز با امکان پرداخت با کارت بانکی ایران بدون ویزا یا مسترکارت لازم است. تسویه به ریال و بدون اعشار است. معادل تومان هم به مشتری نمایش داده می‌شود (۱۰ ریال برابر با ۱ تومان).',
          )}
        </p>
        {domestic ? (
          <RateField code="IRR" value={currencies.IRR} {...{ fa, update }} />
        ) : (
          <p>
            {t(
              'Rial requests can be reviewed, but new domestic checkout links cannot be issued while disabled.',
              'در حالت غیرفعال، امکان بررسی درخواست‌های ریالی وجود دارد اما لینک پرداخت داخلی جدید صادر نمی‌شود.',
            )}
          </p>
        )}
      </section>
    </div>
  )
}

export function CurrencyReview({ fa, before, after }) {
  return (
    <ul className="fx-review">
      {changedCurrencies(before, after).map((code) => (
        <li key={code}>
          <bdi>{code}</bdi> ·{' '}
          {after[code] === undefined ? (
            fa ? (
              'غیرفعال'
            ) : (
              'Disabled'
            )
          ) : after[code] === null ? (
            fa ? (
              'قیمت‌گذاری هر سفارش'
            ) : (
              'Quote per order'
            )
          ) : (
            <bdi dir="ltr">
              1 EUR = {after[code]} {code}
            </bdi>
          )}
        </li>
      ))}
    </ul>
  )
}
