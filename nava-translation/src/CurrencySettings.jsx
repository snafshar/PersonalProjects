import React, { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { convertUsd, currencyCodes } from '../shared/currency'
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
  if (rate === null) return true
  try {
    convertUsd(100, code, rate)
    return true
  } catch {
    return false
  }
}

export function changedCurrencies(before, after) {
  return currencyCodes.filter((code) => before[code] !== after[code])
}

function RateField({ code, value, fa, update }) {
  const valid = validRate(code, value)
  return (
    <label className="field fx-rate">
      <span>
        <bdi>{code}</bdi> {fa ? 'به ازای یک دلار آمریکا' : 'per 1 USD'}
      </span>
      <input
        name={'fx-' + code}
        dir="ltr"
        inputMode="decimal"
        autoComplete="off"
        maxLength={64}
        value={value ?? ''}
        placeholder={fa ? 'قیمت‌گذاری هر سفارش' : 'Quote per order'}
        aria-invalid={!valid}
        onChange={(event) => update(code, cleanRate(event.target.value))}
      />
      {!valid && (
        <span className="error">
          {fa
            ? 'حداکثر ۱۲ رقم اعشار مجاز است. معادل یک دلار باید پس از گرد کردن مثبت و در محدوده پرداخت باشد.'
            : 'Use up to 12 decimal places. One USD must round to a positive amount within payment limits.'}
        </span>
      )}
    </label>
  )
}

export default function CurrencySettings({ fa, currencies, onChange }) {
  const t = (en, ir) => (fa ? ir : en)
  const [choice, setChoice] = useState('')
  const names = new Intl.DisplayNames([fa ? 'fa' : 'en'], { type: 'currency' })
  const international = currencyCodes.filter((code) => code !== 'USD' && code !== 'IRR')
  const available = international.filter((code) => !(code in currencies))
  const enabled = international.filter((code) => code in currencies)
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
            'USD is always available and remains the base for plan prices. Enable a currency only when your provider can accept it. Every order still needs its own payment link.',
            'دلار آمریکا همیشه فعال و مبنای قیمت طرح‌هاست. فقط ارزی را فعال کنید که درگاهتان می‌پذیرد. هر سفارش همچنان به لینک پرداخت جداگانه نیاز دارد.',
          )}
        </p>
        <p>
          {t(
            'Enter your rate in local units per US dollar or leave it blank to quote each order. Staff maintain these rates. Rate changes preserve assigned amounts. Disabling a currency pauses checkout for existing links too.',
            'نرخ را به واحد پول محلی برای هر دلار آمریکا وارد کنید یا برای قیمت‌گذاری هر سفارش خالی بگذارید. به‌روزرسانی نرخ‌ها با مدیر است. تغییر نرخ بر مبالغ تعیین‌شده اثری ندارد. غیرفعال کردن ارز، پرداخت با لینک‌های موجود را هم متوقف می‌کند.',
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
        {domestic && <RateField code="IRR" value={currencies.IRR} {...{ fa, update }} />}
      </section>
      <section className="site-plan-settings">
        <h3>{t('International payments', 'پرداخت بین‌المللی')}</h3>
        <div className="fx-add">
          <label className="field">
            {t('Additional currency', 'ارز دیگر')}
            <select
              name="addCurrency"
              value={choice}
              disabled={!available.length}
              onChange={(event) => setChoice(event.target.value)}
            >
              <option value="">
                {available.length
                  ? t('Choose a currency', 'ارزی انتخاب کنید')
                  : t('All currencies enabled', 'همه ارزها فعال‌اند')}
              </option>
              {available.map((code) => (
                <option key={code} value={code}>
                  {code} · {names.of(code)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn secondary"
            disabled={!available.includes(choice)}
            onClick={() => {
              update(choice, null)
              setChoice('')
            }}
          >
            <Plus size={16} aria-hidden />
            {t('Add currency', 'افزودن ارز')}
          </button>
        </div>
        {enabled.map((code) => (
          <div key={code} className="fx-row">
            <span>
              <strong>{code}</strong> · {names.of(code)}
            </span>
            <RateField code={code} value={currencies[code]} {...{ fa, update }} />
            <button
              type="button"
              className="link"
              aria-label={t('Disable ', 'غیرفعال کردن ') + code}
              onClick={() => update(code, undefined)}
            >
              <Trash2 size={15} aria-hidden />
              {t('Disable', 'غیرفعال کردن')}
            </button>
          </div>
        ))}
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
              1 USD = {after[code]} {code}
            </bdi>
          )}
        </li>
      ))}
    </ul>
  )
}
