import React, { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { languages, initialPair, languageName } from '../shared/languages'
import { fixedPlans, planName, priceDetails } from '../shared/rates'

const percentOK = (value) => Number.isInteger(value) && value >= 25 && value <= 500
const format = (number, fa) =>
  number.toLocaleString(fa ? 'fa-IR' : 'en-US', { maximumFractionDigits: 2 })

export default function LanguagePricing({ fa, draft, update }) {
  const t = (en, ir) => (fa ? ir : en)
  const [direction, select] = useState(() => initialPair(draft))
  const [source, target] = direction.split('-')
  const pricing = draft.languagePricing
  const scopes = {
    source: t('Source', 'مبدأ'),
    target: t('Target', 'مقصد'),
    pairs: t('Pair override', 'نرخ اختصاصی جفت زبان'),
  }
  const labels = (code) =>
    code === 'other' ? t('Any unlisted language', 'هر زبان خارج از فهرست') : languageName(code, fa)
  const sorted = React.useMemo(() => {
    const sort = new Intl.Collator(fa ? 'fa' : 'en')
    return [
      'other',
      ...languages
        .map((l) => l.code)
        .sort((a, b) => sort.compare(languageName(a, fa), languageName(b, fa))),
    ]
  }, [fa])
  function pick(scope, code) {
    if (scope === 'pairs') return select(code)
    const from = scope === 'source' ? code : source
    const to = scope === 'target' ? code : target
    select(from === to && from !== 'other' ? target + '-' + source : from + '-' + to)
  }
  function change(scope, key, value) {
    const map = { ...pricing[scope] }
    if (value === undefined || (scope !== 'pairs' && value === 100)) delete map[key]
    else map[key] = value
    update('languagePricing', { ...pricing, [scope]: map })
  }
  function fields(scope, code) {
    const override = scope === 'pairs'
    const value = pricing[scope][code] ?? (override ? '' : 100)
    const valid = (override && value === '') || percentOK(value)
    return (
      <div className="pricing-fields">
        {!override && (
          <label className="field">
            {scope === 'source' ? t('Source language', 'زبان مبدأ') : t('Target language', 'زبان مقصد')}
            <select
              name={'pricing' + (scope === 'source' ? 'Source' : 'Target')}
              value={code}
              onChange={(event) => pick(scope, event.target.value)}
            >
              {sorted.map((id) => (
                <option key={id} value={id}>
                  {labels(id)}
                  {id !== 'other' ? ' · ' + id.toUpperCase().replace('_', '-') : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          {scopes[scope]} (%)
          <input
            type="number"
            inputMode="numeric"
            name={override ? 'pairPercent' : scope + 'Percent'}
            min="25"
            max="500"
            step="1"
            dir="ltr"
            value={value}
            placeholder={
              override ? t('Use both language rates', 'استفاده از نرخ هر دو زبان') : undefined
            }
            required={!override}
            aria-invalid={!valid}
            onChange={(event) => {
              const raw = event.target.value
              change(scope, code, raw === '' ? (override ? undefined : '') : Number(raw))
            }}
          />
        </label>
        {!valid && (
          <span className="error">
            {t('Enter 25–500 as a whole number.', 'عدد صحیح بین ۲۵ و ۵۰۰ وارد کنید.')}
          </span>
        )}
      </div>
    )
  }
  const override = pricing.pairs[direction]
  const sourceRate = pricing.source[source] ?? 100
  const targetRate = pricing.target[target] ?? 100
  const factor = override ?? (sourceRate * targetRate) / 100
  const valid =
    percentOK(sourceRate) && percentOK(targetRate) && (override === undefined || percentOK(override))
  const cents = Object.fromEntries(
    fixedPlans.map((plan) => [plan, Math.round(Number(draft.rates[plan]) * 100)]),
  )
  const validCents = Object.values(cents).every((n) => Number.isSafeInteger(n) && n >= 1 && n <= 100000)
  const rows = Object.entries(pricing).flatMap(([scope, map]) =>
    Object.keys(map).map((key) => ({ scope, key, value: map[key] })),
  )
  return (
    <div className="site-stack pricing-settings">
      <div className="site-plan-intro">
        <h2>{t('Language pricing', 'قیمت‌گذاری زبان‌ها')}</h2>
        <p>
          {t(
            'Set the base EUR price per word in Service & pricing. At 100% a language keeps the base price. Set each language as a source or target from 25% to 500%.',
            'در بخش خدمات و قیمت، قیمت پایه هر کلمه به یورو را مشخص کنید. نرخ ۱۰۰٪ به معنای قیمت پایه است. برای هر زبان مبدأ یا مقصد از ۲۵٪ تا ۵۰۰٪ تعیین کنید.',
          )}
        </p>
      </div>
      <section className="site-plan-settings">
        <div className="pricing-pair">
          {fields('source', source)}
          <button
            type="button"
            className="link"
            aria-label={t('Swap languages', 'جابه‌جایی زبان‌ها')}
            onClick={() => select(target + '-' + source)}
          >
            <ArrowLeftRight size={19} />
          </button>
          {fields('target', target)}
        </div>
        <p>
          {t(
            'Source and target percentages multiply. For example, 120% and 110% give 132% of the base. An optional pair rate replaces both percentages for this direction only. Clear it to restore the language rates.',
            'درصد مبدأ و مقصد در هم ضرب می‌شوند. برای مثال، ۱۲۰٪ و ۱۱۰٪ برابر با ۱۳۲٪ نرخ پایه است. نرخ اختصاصی فقط برای این جهت جایگزین هر دو درصد می‌شود. برای بازگشت به نرخ‌های زبان‌ها این فیلد را خالی بگذارید.',
          )}
        </p>
        {fields('pairs', direction)}
        {valid && validCents && (
          <div className="pricing-sample" aria-live="polite">
            <h3>
              {t('1,000 source words', '۱٬۰۰۰ کلمه مبدأ')} · {format(factor, fa)}%
            </h3>
            <dl>
              {fixedPlans.map((plan) => (
                <div key={plan}>
                  <dt>{planName(plan, fa)}</dt>
                  <dd dir="ltr">
                    €{(priceDetails({ ...draft, cents }, plan, direction, 1000).cents / 100).toFixed(2)}
                  </dd>
                </div>
              ))}
            </dl>
            <small>
              {t(
                'Custom uses Standard as a reference. Published rates apply to new requests only.',
                'در طرح سفارشی قیمت استاندارد برای مقایسه است. نرخ‌ها پس از انتشار فقط برای درخواست‌های جدید به کار می‌روند.',
              )}
            </small>
          </div>
        )}
      </section>
      <section className="site-plan-settings">
        <h3>
          {t('Language and pair rates', 'نرخ‌های زبان‌ها و جفت‌ها')} ({rows.length})
        </h3>
        {!rows.length ? (
          <p>{t('All languages use base rates.', 'همه زبان‌ها نرخ پایه دارند.')}</p>
        ) : (
          <ul className="pricing-entries">
            {rows.map(({ scope, key, value }) => (
              <li key={scope + '-' + key}>
                <button
                  type="button"
                  className="link"
                  onClick={(event) => {
                    pick(scope, key)
                    event.currentTarget
                      .closest('.pricing-settings')
                      .querySelector('[name=' + (scope === 'pairs' ? 'pair' : scope) + 'Percent]')
                      .focus()
                  }}
                >
                  <span>
                    {scopes[scope]} · {key.split('-').map(labels).join(t(' to ', ' به '))}
                  </span>
                  <b className={!percentOK(value) ? 'error' : undefined}>
                    {value === '' ? '—' : format(value, fa) + '%'}
                  </b>
                </button>
                <button type="button" className="link" onClick={() => change(scope, key, undefined)}>
                  {t('Remove', 'حذف')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
