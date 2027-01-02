import { useSite } from './Locale'
import LanguagePricing from './LanguagePricing'
import { LanguageSettings } from './Languages'
import CurrencySettings, { CurrencyReview, changedCurrencies, validRate } from './CurrencySettings'
import SearchPreview from './SearchPreview'
import React, { useEffect, useRef, useState } from 'react'
import { Check, Eye, Monitor, Smartphone, Plus, Trash2 } from 'lucide-react'
import { api } from './api'
import { Policy } from './Policies'
import './SiteSettings.css'

import {
  fixedPlans as plans,
  allPlans,
  estimateFor,
  defaultLanguagePricing,
  validateLanguagePricing,
} from '../shared/rates'
const hex = /^#[0-9a-f]{6}$/i
const lists = ['stepsEn', 'stepsFa', 'faqEn', 'faqFa']
const keys = [
  'brand',
  'allowUnlisted',
  'contactEmail',
  'siteUrl',
  'siteTitleEn',
  'siteTitleFa',
  'siteDescriptionEn',
  'siteDescriptionFa',
  'searchVerification',
  'accent',
  'taglineEn',
  'taglineFa',
  'bannerEn',
  'bannerFa',
  'signupOpen',
  'ordersOpen',
  'showPrices',
  'whatsapp',
  'telegram',
  'instagram',
  'aboutEn',
  'aboutFa',
  'rulesEn',
  'rulesFa',
]

function edit(settings) {
  return {
    ...settings,
    languagePricing: settings.languagePricing ?? defaultLanguagePricing,
    currencies: settings.currencies ?? { EUR: '1' },
    rates: Object.fromEntries(plans.map((k) => [k, (settings.cents[k] / 100).toFixed(2)])),
  }
}
function changes(base, draft) {
  const patch = {}
  for (const key of keys) {
    if (draft[key] !== base[key]) patch[key] = draft[key]
  }
  if (JSON.stringify(base.disabledLanguages) !== JSON.stringify(draft.disabledLanguages))
    patch.disabledLanguages = draft.disabledLanguages
  for (const key of lists) {
    if (draft[key] !== base[key] && JSON.stringify(draft[key]) !== JSON.stringify(base[key])) {
      patch[key] = draft[key]
    }
  }
  for (const key of plans) {
    const value = Number(draft.rates[key]) * 100
    const { minimumHours, wordsPerDay } = draft.turnaround[key]
    if (
      Number(minimumHours) !== base.turnaround[key].minimumHours ||
      Number(wordsPerDay) !== base.turnaround[key].wordsPerDay
    ) {
      patch.turnaround ??= {}
      patch.turnaround[key] = { minimumHours: Number(minimumHours), wordsPerDay: Number(wordsPerDay) }
    }
    if (Math.abs(value - base.cents[key]) > 0.00001) {
      patch.cents ??= {}
      patch.cents[key] = Math.round(value)
    }
  }
  for (const key of allPlans) {
    if (draft.certificates[key] !== base.certificates[key]) {
      patch.certificates ??= {}
      patch.certificates[key] = draft.certificates[key]
    }
  }
  if (
    JSON.stringify(base.languagePricing ?? defaultLanguagePricing) !==
    JSON.stringify(draft.languagePricing)
  )
    patch.languagePricing = draft.languagePricing
  if (changedCurrencies(base.currencies ?? { EUR: '1' }, draft.currencies).length) {
    patch.currencies = draft.currencies
  }
  return patch
}

function validTiming({ minimumHours, wordsPerDay }) {
  const within = (value, max) =>
    Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= max
  return within(minimumHours, 8760) && within(wordsPerDay, 1000000)
}

function PlanSettings({ fa, draft, update }) {
  const ui = useSite()

  const t = ui.t
  function setTiming(id, field, value) {
    update('turnaround', { ...draft.turnaround, [id]: { ...draft.turnaround[id], [field]: value } })
  }
  return (
    <>
      <div className="site-plan-intro">
        <h2>{t('Price, timing and certificates', 'قیمت، زمان و گواهی')}</h2>
        <p>
          {t(
            'Turnaround uses the source word count and daily capacity, rounded up to the next hour. The minimum applies to short files. Changes apply to new requests only.',
            'زمان تحویل بر اساس تعداد کلمات متن مبدأ و ظرفیت روزانه محاسبه و به ساعت بعد گرد می‌شود. برای فایل‌های کوتاه، حداقل زمان اعمال می‌شود. تغییرات فقط برای درخواست‌های جدید است.',
          )}
        </p>
      </div>
      {allPlans.map((id) => {
        const custom = id === 'custom'
        const label = ui.plan(id)
        const sample =
          !custom &&
          validTiming(draft.turnaround[id]) &&
          Number(draft.rates[id]) >= 0.01 &&
          Number(draft.rates[id]) <= 1000
            ? estimateFor(
                { ...draft, cents: { [id]: Math.round(Number(draft.rates[id]) * 100) } },
                id,
                2000,
              )
            : null
        const certLabel = custom
          ? t('Allow certificate requests', 'امکان درخواست گواهی')
          : t('Nava certificate', 'گواهی نوا')
        return (
          <section className="site-plan-settings" key={id} aria-label={label}>
            <div className="site-tools">
              <h3>{label}</h3>
              <label className="site-switch">
                {certLabel}
                <input
                  name={'certificate-' + id}
                  type="checkbox"
                  role="switch"
                  aria-label={label + ' · ' + certLabel}
                  checked={draft.certificates[id]}
                  onChange={(e) =>
                    update('certificates', { ...draft.certificates, [id]: e.target.checked })
                  }
                />
              </label>
            </div>
            {custom ? (
              <p>
                {t(
                  'Review each proposal and set a total price, turnaround and certificate terms in Custom proposals.',
                  'برای هر درخواست، قیمت کل، زمان تحویل و شرایط گواهی را در بخش درخواست‌های سفارشی مشخص کنید.',
                )}
              </p>
            ) : (
              <>
                <div className="site-plans">
                  <label className="field">
                    {t('EUR per word', 'یورو به ازای هر کلمه')}
                    <input
                      name={'rate-' + id}
                      aria-label={label + ' · ' + t('EUR per word', 'یورو به ازای هر کلمه')}
                      required
                      type="number"
                      dir="ltr"
                      min="0.01"
                      max="1000"
                      inputMode="decimal"
                      step="0.01"
                      value={draft.rates[id]}
                      onChange={(e) => update('rates', { ...draft.rates, [id]: e.target.value })}
                    />
                  </label>
                  {[
                    ['minimumHours', t('Minimum hours', 'حداقل ساعت'), 8760],
                    ['wordsPerDay', t('Words per day', 'کلمه در روز'), 1000000],
                  ].map(([field, name, max]) => (
                    <label className="field" key={field}>
                      {name}
                      <input
                        aria-label={label + ' · ' + name}
                        name={field + '-' + id}
                        required
                        type="number"
                        dir="ltr"
                        min="1"
                        max={max}
                        inputMode="numeric"
                        step="1"
                        value={draft.turnaround[id][field]}
                        onChange={(e) => setTiming(id, field, e.target.value)}
                      />
                    </label>
                  ))}
                </div>
                {sample && (
                  <small>
                    {t('Base estimate for 2,000 words', 'برآورد پایه برای ۲٬۰۰۰ کلمه')} ·{' '}
                    <bdi dir="ltr">€{sample.price.toFixed(2)}</bdi> · {ui.time(sample.hours)}
                  </small>
                )}
              </>
            )}
          </section>
        )
      })}
    </>
  )
}

function HomepagePreview({ draft, fa, language }) {
  const ui = useSite()

  const [small, setSmall] = useState(false)
  const persian = language === 'Fa'
  return (
    <div className="site-sample">
      <div className="site-sample-toolbar">
        <strong>{ui.t('Homepage preview', 'پیش‌نمایش صفحه اصلی')}</strong>
        {[
          [false, Monitor, ui.t('Desktop', 'رایانه')],
          [true, Smartphone, ui.t('Mobile', 'موبایل')],
        ].map(([value, Icon, title]) => (
          <button
            type="button"
            key={title}
            aria-label={title}
            aria-pressed={small === value}
            title={title}
            onClick={() => setSmall(value)}
          >
            <Icon size={16} />
          </button>
        ))}
      </div>
      <div
        className={'site-mini' + (small ? ' site-mini-phone' : '')}
        style={{ '--sample': hex.test(draft.accent) ? draft.accent : '#315eea' }}
        dir={persian ? 'rtl' : 'ltr'}
        lang={persian ? 'fa' : 'en'}
      >
        {draft['banner' + language] && (
          <div className="site-mini-banner">{draft['banner' + language]}</div>
        )}
        <div className="site-mini-head">
          <b>
            <img src="/nava.svg" width="17" alt="" />
            {draft.brand}
          </b>
          {draft.showPrices && <span>{persian ? 'تعرفه‌ها' : 'Pricing'}</span>}
          <span>{persian ? 'ورود' : 'Sign in'}</span>
          {draft.signupOpen && <span className="site-mini-btn">{persian ? 'ثبت نام' : 'Sign up'}</span>}
        </div>
        <div className="site-mini-body">
          <div>
            {persian ? 'واژه‌های شما،' : 'Your words,'}{' '}
            <em>{persian ? 'به هر زبانی' : 'in any language.'}</em>
          </div>
          <small>{draft['tagline' + language]}</small>
          <div className="site-mini-upload">
            <img alt="" width="31" src="/folder.svg" />
            <span className="site-mini-btn">
              {draft.ordersOpen
                ? persian
                  ? 'انتخاب فایل'
                  : 'Choose file'
                : persian
                  ? 'ثبت سفارش بسته است'
                  : 'Orders paused'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function HomepageCopy({ fa, language, draft, update }) {
  const ui = useSite()

  const languageDir = language === 'Fa' ? 'rtl' : 'ltr'
  const questionInputs = useRef([])
  const followAdd = useRef(false)
  const count = draft['faq' + language].length
  useEffect(() => {
    if (followAdd.current) questionInputs.current[count - 1]?.focus()
    followAdd.current = false
  }, [count])
  function group(kind) {
    const faq = kind === 'faq'
    const key = kind + language
    const entries = draft[key]
    function change(index, part, value) {
      const next = entries.slice()
      next[index] = [...next[index]]
      next[index][part] = value
      update(key, next)
    }
    function remove(index) {
      if (
        entries[index].some((s) => s.trim()) &&
        !window.confirm(ui.t('Remove this question from the draft?', 'این پرسش از پیش‌نویس حذف شود؟'))
      )
        return
      update(
        key,
        entries.filter((_, i) => i !== index),
      )
    }
    return (
      <div className="site-copy-group">
        <div className="site-tools">
          <h2>
            {faq
              ? ui.t('Frequently asked questions', 'سؤالات متداول')
              : ui.t('How it works', 'مراحل سفارش')}
          </h2>
          {faq && <span>{entries.length} / 12</span>}
        </div>
        {entries.map(([title, body], i) => {
          const number = (i + 1).toLocaleString(ui.format)
          return (
            <div className="site-copy-item" key={key + i}>
              <div className="site-tools">
                <label htmlFor={'title-' + key + i}>
                  {faq ? ui.t('Question ', 'پرسش ') : ui.t('Step title ', 'عنوان مرحله ')}
                  {number}
                </label>
                {faq && entries.length > 1 && (
                  <button
                    type="button"
                    aria-label={ui.t('Remove question ', 'حذف پرسش ') + number}
                    onClick={() => remove(i)}
                  >
                    <Trash2 size={16} /> {ui.t('Remove', 'حذف')}
                  </button>
                )}
              </div>
              <input
                id={'title-' + key + i}
                ref={
                  faq
                    ? (el) => {
                        questionInputs.current[i] = el
                      }
                    : undefined
                }
                dir={languageDir}
                lang={language.toLowerCase()}
                required
                maxLength={140}
                value={title}
                onChange={(event) => change(i, 0, event.target.value)}
              />
              <label className="field">
                {faq ? ui.t('Answer ', 'پاسخ ') : ui.t('Step description ', 'توضیح مرحله ')}
                {number}
                <textarea
                  required
                  maxLength={1500}
                  dir={languageDir}
                  lang={language.toLowerCase()}
                  rows={3}
                  value={body}
                  onChange={(event) => change(i, 1, event.target.value)}
                />
              </label>
            </div>
          )
        })}
        {faq && entries.length < 12 && (
          <button
            type="button"
            className="btn compact secondary"
            onClick={() => {
              followAdd.current = true
              update(key, [...entries, ['', '']])
            }}
          >
            <Plus size={16} />
            {ui.t('Add question', 'افزودن پرسش')}
          </button>
        )}
      </div>
    )
  }
  return (
    <>
      {group('steps')}
      {group('faq')}
    </>
  )
}

function Confirm({ fa, close, publish, topics, version, before, after }) {
  const ui = useSite()

  const panel = useRef(null)
  useEffect(() => {
    const el = panel.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog className="site-confirm" ref={panel} onCancel={close} aria-labelledby="confirm-title">
      <h2 id="confirm-title">{ui.t('Publish changes?', 'تغییرات منتشر شوند؟')}</h2>
      <p>
        {ui.t(
          'These sections will update for visitors.',
          'تغییرات این بخش‌ها برای کاربران اعمال می‌شود.',
        )}
      </p>
      <ul>
        {topics.map((title) => (
          <li key={title}>{title}</li>
        ))}
      </ul>
      {after && <CurrencyReview {...{ fa, before, after }} />}
      {version && (
        <p>
          {fa
            ? 'نسخه جدید قوانین برای ثبت نام و سفارش‌های جدید اعمال خواهد شد.'
            : ui
                .t('New sign-ups and orders will require acceptance of rules version {version}.')
                .replace('{version}', version)}
        </p>
      )}
      <div>
        <button type="button" className="btn secondary" onClick={close}>
          {ui.t('Cancel', 'انصراف')}
        </button>
        <button type="button" className="btn" onClick={publish}>
          {ui.t('Publish', 'انتشار')}
        </button>
      </div>
    </dialog>
  )
}

export default function SiteSettings({ settings, fa, history = [], save, onDirtyChange }) {
  const ui = useSite()

  const [base, setBase] = useState(settings)
  const [draft, setDraft] = useState(() => edit(settings))
  const [tab, setTab] = useState('style')
  const [language, setLanguage] = useState(fa ? 'Fa' : 'En')
  const [preview, setPreview] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(false)
  const patch = changes(base, draft)
  const dirty = Object.keys(patch).length > 0
  const conflict = settings.revision > base.revision
  const ruleChange = patch.rulesEn !== undefined || patch.rulesFa !== undefined
  const persian = language === 'Fa'
  const copyDirection = persian ? 'rtl' : 'ltr'
  const about = tab === 'about'
  const tabs = [
    ['style', ui.t('Appearance', 'ظاهر'), ['brand', 'tagline', 'banner', 'accent']],
    ['homepage', ui.t('Homepage content', 'محتوای صفحه اصلی'), ['steps', 'faq']],
    [
      'service',
      ui.t('Service & pricing', 'خدمات و قیمت'),
      ['ordersOpen', 'signupOpen', 'showPrices', 'cents', 'turnaround', 'certificates'],
    ],
    ['languages', ui.t('Languages', 'زبان‌های ترجمه'), ['disabledLanguages', 'allowUnlisted']],
    ['language-pricing', ui.t('Language pricing', 'قیمت‌گذاری زبان‌ها'), ['languagePricing']],
    ['currencies', ui.t('Currencies', 'ارزها'), ['currencies']],
    [
      'social',
      ui.t('Social links', 'راه‌های ارتباطی'),
      ['whatsapp', 'telegram', 'instagram', 'contactEmail'],
    ],
    ['seo', ui.t('SEO', 'سئو'), ['siteUrl', 'siteTitle', 'siteDescription', 'searchVerification']],
    ['about', ui.t('About us', 'درباره ما'), ['about']],
    ['rules', ui.t('Website rules', 'قوانین'), ['rules']],
  ]
  const changedTitles = tabs
    .filter(([, , fields]) => fields.some((f) => Object.keys(patch).some((k) => k.startsWith(f))))
    .map(([, name]) => name)
  const discard = ui.t('Discard your unpublished changes?', 'تغییرات ذخیره نشده کنار گذاشته شود؟')
  function reset(next) {
    setBase(next)
    setDraft(edit(next))
    setError('')
    setSaved(false)
  }
  function update(key, value) {
    setDraft((old) => ({ ...old, [key]: value }))
    setSaved(false)
    setError('')
  }

  useEffect(() => {
    if (!dirty && settings.revision > base.revision) reset(settings)
  }, [settings, base.revision, dirty])
  useEffect(() => {
    onDirtyChange?.(dirty)
    if (!dirty) return
    function warn(e) {
      e.preventDefault()
      e.returnValue = ''
    }
    function leave(e) {
      if (
        !e.target.closest(
          '.control-sidebar button, .control-sidebar a, header button:not(.locale), header a',
        )
      )
        return
      if (!window.confirm(discard)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener('click', leave, true)
    window.addEventListener('beforeunload', warn)
    return () => {
      document.removeEventListener('click', leave, true)
      window.removeEventListener('beforeunload', warn)
    }
  }, [dirty, onDirtyChange, discard])

  function review(e) {
    e.preventDefault()
    if (!dirty || busy || conflict) return
    setError('')
    for (const key of ['brand', 'taglineEn', 'taglineFa', 'rulesEn', 'rulesFa', 'aboutEn', 'aboutFa']) {
      if (!draft[key].trim()) {
        setTab(key.startsWith('rules') ? 'rules' : key.startsWith('about') ? 'about' : 'style')
        if (key !== 'brand') setLanguage(key.slice(-2))
        return setError(
          ui.t('Fill in the required text before publishing.', 'فیلدهای الزامی را تکمیل کنید.'),
        )
      }
    }
    for (const key of lists) {
      if (
        patch[key]?.some(
          ([title, body]) => !title.trim() || !body.trim() || title.length > 140 || body.length > 1500,
        )
      ) {
        setTab('homepage')
        setLanguage(key.slice(-2))
        return setError(
          ui.t(
            'Complete all titles, descriptions, questions and answers before publishing.',
            'عنوان و متن همه مراحل و پرسش‌ها را کامل کنید.',
          ),
        )
      }
    }
    if (!hex.test(draft.accent)) {
      setTab('style')
      return setError(ui.t('Enter a color like #315eea.', 'کد رنگ شش‌رقمی وارد کنید.'))
    }
    if (
      plans.some((k) => {
        const value = Number(draft.rates[k]) * 100
        return (
          !Number.isFinite(value) ||
          value < 1 ||
          value > 100000 ||
          Math.abs(value - Math.round(value)) > 0.00001
        )
      })
    ) {
      setTab('service')
      return setError(
        ui.t(
          'Use EUR rates from €0.01 to €1,000 with up to two decimals.',
          'نرخ با دو رقم اعشار، از ۰٫۰۱ تا ۱۰۰۰ یورو وارد کنید.',
        ),
      )
    }
    if (plans.some((k) => !validTiming(draft.turnaround[k]))) {
      setTab('service')
      return setError(
        ui.t(
          'Enter whole numbers from 1 to 8,760 for minimum hours and 1 to 1,000,000 for daily word capacity.',
          'حداقل ساعت را بین ۱ و ۸۷۶۰ و ظرفیت روزانه را بین ۱ و ۱٬۰۰۰٬۰۰۰ کلمه به صورت عدد صحیح وارد کنید.',
        ),
      )
    }
    try {
      validateLanguagePricing(draft.languagePricing)
    } catch (e) {
      setTab('language-pricing')
      return setError(fa ? 'برای هر نرخ زبان یک عدد صحیح از ۲۵ تا ۵۰۰ وارد کنید.' : ui.error(e))
    }
    if (Object.entries(draft.currencies).some(([code, rate]) => !validRate(code, rate))) {
      setTab('currencies')
      return setError(
        ui.t(
          'Correct the highlighted rates or clear them to quote per order.',
          'نرخ‌های مشخص‌شده را اصلاح کنید یا برای قیمت‌گذاری هر سفارش خالی بگذارید.',
        ),
      )
    }
    setConfirming(true)
  }

  async function publish() {
    if (busy) return
    setConfirming(false)
    setBusy(true)
    try {
      const latest = await save({ ...patch, revision: base.revision })
      reset(latest)
      setSaved(true)
    } catch (e) {
      setError(fa ? 'ذخیره انجام نشد. ورودی‌ها و به‌روز بودن نسخه را بررسی کنید.' : ui.error(e))
    } finally {
      setBusy(false)
    }
  }
  async function oldRules(version) {
    setLoading(true)
    setError('')
    try {
      const { rules } = await api('/admin/rules/' + version)
      setPreview({ kind: 'rules', settings: { ...draft, ...rules, rulesVersion: version } })
    } catch (e) {
      setError(fa ? 'بازیابی این نسخه ممکن نیست.' : ui.error(e))
    } finally {
      setLoading(false)
    }
  }

  function control(key) {
    return { value: draft[key], onChange: (e) => update(key, e.target.value) }
  }
  const languages = (
    <div className="site-language" role="group" aria-label={ui.t('Content language', 'زبان محتوا')}>
      {['En', 'Fa'].map((lang) => (
        <button
          type="button"
          lang={lang.toLowerCase()}
          key={lang}
          aria-pressed={language === lang}
          onClick={() => setLanguage(lang)}
        >
          {lang === 'En' ? 'English' : 'فارسی'}
        </button>
      ))}
    </div>
  )

  return (
    <form className="site-settings" onSubmit={review}>
      <fieldset disabled={busy}>
        <div className="site-tabs">
          {tabs.map(([id, label]) => (
            <button type="button" key={id} onClick={() => setTab(id)} aria-pressed={tab === id}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'style' && (
          <div className="site-style">
            <div className="site-stack">
              <label className="field">
                {ui.t('Brand name', 'نام برند')}
                <input dir="auto" required maxLength={60} {...control('brand')} />
              </label>
              <div className="site-accent">
                <label className="field">
                  {ui.t('Accent color', 'رنگ اصلی')}
                  <input dir="ltr" maxLength={7} required {...control('accent')} />
                </label>
                <input
                  type="color"
                  aria-label={ui.t('Pick a color', 'انتخاب رنگ')}
                  value={hex.test(draft.accent) ? draft.accent : '#315eea'}
                  onChange={(e) => update('accent', e.target.value)}
                />
              </div>
              {languages}
              <label className="field">
                {ui.t('Tagline', 'توضیح کوتاه')}
                <textarea
                  rows={2}
                  dir={copyDirection}
                  maxLength={200}
                  required
                  {...control('tagline' + language)}
                />
              </label>
              <label className="field">
                {ui.t('Announcement (optional)', 'اطلاعیه (اختیاری)')}
                <textarea
                  rows={2}
                  dir={copyDirection}
                  maxLength={500}
                  {...control('banner' + language)}
                />
              </label>
            </div>
            <HomepagePreview draft={draft} fa={fa} language={language} />
          </div>
        )}
        {tab === 'homepage' && (
          <div className="site-stack">
            {languages}
            <HomepageCopy fa={fa} language={language} draft={draft} update={update} />
          </div>
        )}
        {tab === 'service' && (
          <div className="site-stack">
            <PlanSettings {...{ fa, draft, update }} />
            {[
              ['ordersOpen', ui.t('Accept new orders', 'پذیرش سفارش جدید')],
              ['signupOpen', ui.t('Allow new registrations', 'امکان ثبت نام')],
              ['showPrices', ui.t('Show pricing on the homepage', 'نمایش طرح‌ها در صفحه اصلی')],
            ].map(([key, title]) => (
              <label key={key} className="site-switch">
                {title}
                <input
                  type="checkbox"
                  role="switch"
                  checked={draft[key]}
                  onChange={(e) => update(key, e.target.checked)}
                />
              </label>
            ))}
          </div>
        )}
        {tab === 'languages' && <LanguageSettings {...{ fa, draft, update }} />}
        {tab === 'language-pricing' && <LanguagePricing {...{ fa, draft, update }} />}
        {tab === 'currencies' && (
          <CurrencySettings
            fa={fa}
            currencies={draft.currencies}
            onChange={(next) => update('currencies', next)}
          />
        )}
        {tab === 'seo' && (
          <div className="site-stack site-seo">
            <h2>{ui.t('Search appearance', 'نمایش در موتورهای جستجو')}</h2>
            <label className="field">
              {ui.t('Public website URL', 'نشانی عمومی سایت')}
              <input dir="ltr" type="url" placeholder="https://example.com" {...control('siteUrl')} />
              <small>
                {ui.t(
                  'Enter the public HTTPS domain after deployment. Only requests on that domain are eligible for indexing. Private previews stay excluded.',
                  'دامنه عمومی HTTPS را وارد کنید. تا آن زمان صفحات پیش‌نمایش از نمایه‌سازی خارج می‌مانند.',
                )}
              </small>
            </label>
            {languages}
            <label className="field">
              {ui.t('Homepage title', 'عنوان صفحه اصلی')}
              <input dir={copyDirection} maxLength={100} {...control('siteTitle' + language)} />
              <small>
                {draft['siteTitle' + language].length} ·{' '}
                {ui.t('Leave empty for the default title', 'خالی برای عنوان خودکار')}
              </small>
            </label>
            <label className="field">
              {ui.t('Homepage search description', 'توضیح صفحه اصلی')}
              <textarea
                dir={copyDirection}
                maxLength={250}
                rows={3}
                {...control('siteDescription' + language)}
              />
              <small>
                {draft['siteDescription' + language].length} ·{' '}
                {ui.t('Leave empty for the default description', 'خالی برای توضیحات خودکار')}
              </small>
            </label>
            <SearchPreview fa={fa} settings={draft} language={language} />
            <label className="field">
              {ui.t('Google Search Console verification token', 'کد تأیید گوگل')}
              <input dir="ltr" maxLength={160} {...control('searchVerification')} />
              <small>
                {ui.t(
                  'Use the public verification tag’s content value. Never enter an API key.',
                  'فقط مقدار محتوای تگ تأیید را وارد کنید.',
                )}
              </small>
            </label>
            <p>
              <a className="link" href="/sitemap.xml" target="_blank" rel="noopener">
                Sitemap
              </a>
              <a href="/robots.txt" className="link" target="_blank" rel="noopener">
                robots.txt
              </a>
              <a href="/feed.xml" className="link" target="_blank" rel="noopener">
                RSS
              </a>
            </p>
          </div>
        )}
        {tab === 'social' && (
          <div className="site-stack">
            <h2>{ui.t('Homepage contact links', 'راه‌های ارتباطی صفحه اصلی')}</h2>
            <p>
              {ui.t(
                'Use a WhatsApp number with country code and a Telegram username, or paste direct chat URLs. Blank chat destinations are hidden.',
                'شماره واتس‌اپ همراه با کد کشور و نام کاربری تلگرام را وارد کنید. گفت‌وگوهای بدون مقصد نمایش داده نمی‌شوند.',
              )}
            </p>
            {[
              ['contactEmail', ui.t('Public contact email', 'ایمیل عمومی'), 'hello@example.com'],
              ['whatsapp', ui.t('WhatsApp', 'واتس‌اپ'), 'https://wa.me/15550123456'],
              ['telegram', ui.t('Telegram', 'تلگرام'), 'https://t.me/username'],
              ['instagram', ui.t('Instagram', 'اینستاگرام'), 'https://www.instagram.com/username/'],
            ].map(([key, label, placeholder]) => (
              <label className="field" key={key}>
                {label}
                <input
                  type={key === 'instagram' ? 'url' : key === 'contactEmail' ? 'email' : 'text'}
                  maxLength={key === 'contactEmail' ? 254 : 2048}
                  dir="ltr"
                  placeholder={placeholder}
                  {...control(key)}
                />
              </label>
            ))}
          </div>
        )}
        {(tab === 'about' || tab === 'rules') && (
          <div className="site-stack">
            <div className="site-tools">
              {languages}
              <button
                type="button"
                className="link"
                disabled={!draft[tab + language].trim()}
                onClick={() =>
                  setPreview({
                    kind: tab,
                    settings: { ...draft, rulesVersion: base.rulesVersion + Number(ruleChange) },
                  })
                }
              >
                <Eye size={16} />
                {ui.t('Preview', 'پیش‌نمایش')}
              </button>
            </div>
            <label className="field">
              {about ? ui.t('About us', 'درباره ما') : ui.t('Rules of the website', 'قوانین وب‌سایت')}
              <textarea
                rows={14}
                dir={copyDirection}
                maxLength={about ? 20000 : 50000}
                required
                {...control(tab + language)}
              />
            </label>
            <p>
              {ui.t(
                'Start headings with ## and a space. Separate paragraphs with a blank line.',
                'عنوان‌ها را با ## و یک فاصله شروع کنید. بین بندها یک سطر خالی بگذارید.',
              )}
            </p>
            {!about && history.length > 0 && (
              <div className="site-history">
                <h2>{ui.t('Published versions', 'نسخه‌های منتشر شده')}</h2>
                {history.map(({ version, createdAt }) => (
                  <button
                    key={version}
                    type="button"
                    disabled={loading}
                    onClick={() => oldRules(version)}
                  >
                    <span>
                      {ui.t('Version ', 'نسخه ')}
                      {version} · {new Date(createdAt).toLocaleDateString(ui.format)}
                    </span>
                    <Eye size={17} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </fieldset>
      {conflict && (
        <p role="alert" className="error">
          {ui.t(
            'Settings changed elsewhere. Copy your edits before reloading the latest version.',
            'تنظیمات تغییر کرده است. قبل از ادامه پیش‌نویس خود را کپی کرده و نسخه جدید را بارگیری کنید.',
          )}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="site-actions">
        <div role="status">
          {saved && (
            <>
              <Check size={17} />
              {ui.t('Published', 'منتشر شد')}
            </>
          )}
          {dirty && !saved && ui.t('Unpublished changes', 'تغییرات ذخیره نشده')}
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={!dirty || busy}
          onClick={() => {
            if (window.confirm(discard)) reset(settings)
          }}
        >
          {conflict ? ui.t('Reload', 'بارگیری مجدد') : ui.t('Discard', 'انصراف')}
        </button>
        <button className="btn" disabled={!dirty || busy || conflict}>
          {busy ? ui.t('Publishing…', 'در حال انتشار…') : ui.t('Review changes', 'مرور تغییرات')}
        </button>
      </div>
      {preview && <Policy {...preview} fa={persian} close={() => setPreview(null)} />}
      {confirming && (
        <Confirm
          fa={fa}
          close={() => setConfirming(false)}
          publish={publish}
          topics={changedTitles}
          before={base.currencies ?? { EUR: '1' }}
          after={patch.currencies}
          version={ruleChange ? base.rulesVersion + 1 : null}
        />
      )}
    </form>
  )
}
