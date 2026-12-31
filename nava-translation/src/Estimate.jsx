import React, { useRef, useState } from 'react'
import {
  ArrowLeftRight,
  ChevronDown,
  Upload,
  LoaderCircle,
  FileText,
  X,
  ArrowRight,
  Check,
  Feather,
  Zap,
  BookOpenCheck,
  Gem,
  CalendarClock,
  Clock3,
  BadgeCheck,
  SlidersHorizontal,
  Paperclip,
} from 'lucide-react'
import { api } from './api'
import { Consent } from './Policies'
import {
  CurrencyPreference,
  CurrencyEstimate,
  CurrencySelect,
  PlanEstimate,
  RateTerms,
} from './Currency'
import { orderUsdCents } from '../shared/currency'
import { fixedPlans, allPlans, planName, estimateFor, duration } from '../shared/rates.js'
import CustomFields, { proposalInput } from './CustomFields'
import './Estimate.css'

function details(fa) {
  return {
    standard: {
      icon: Feather,
      description: fa ? 'برای متن‌های روزمره و شخصی' : 'Everyday documents and personal letters.',
      features: fa
        ? ['ترجمه انسانی', 'بازخوانی توسط مترجم']
        : ['Human translation', 'Translator proofreading'],
    },
    professional: {
      icon: BookOpenCheck,
      description: fa ? 'برای مقالات علمی و اسناد تجاری' : 'Academic papers and business documents.',
      features: fa ? ['مترجم متخصص', 'بازبینی مستقل'] : ['Subject specialist', 'Independent review'],
    },
    express: {
      icon: Zap,
      description: fa
        ? 'برای پروژه‌هایی با مهلت کوتاه'
        : 'Time-sensitive projects with a tight deadline.',
      features: fa
        ? ['مترجم متخصص و بازبین', 'اولویت در صف ترجمه']
        : ['Specialist and reviewer', 'Priority turnaround'],
    },
    premium: {
      icon: Gem,
      description: fa
        ? 'برای اسناد تخصصی با اصطلاحات یکسان'
        : 'Technical documents with recurring terms.',
      features: fa
        ? ['بازبینی تخصصی', 'واژه‌نامه اختصاصی پروژه']
        : ['Specialist review', 'Project terminology glossary'],
    },
  }
}

function money(dollars) {
  return '$' + dollars.toFixed(2)
}

export function Pricing({ fa, choose, settings, estimator }) {
  const copy = details(fa)
  const currency = estimator?.draft.paymentCurrency || 'USD'
  const rate = currency !== 'USD' && settings.currencies?.[currency]
  const certificateName = fa ? 'گواهی ترجمه نوا' : 'Nava Certificate of Translation'
  return (
    <div className="plan-comparison">
      {estimator && (
        <div className="plan-currency">
          <label className="field">
            {fa ? 'ارز دلخواه برای پرداخت' : 'Preferred payment currency'}
            <CurrencySelect
              value={currency}
              onChange={(paymentCurrency) => estimator.setDraft((old) => ({ ...old, paymentCurrency }))}
              fa={fa}
              currencies={settings.currencies}
              name="pricingCurrency"
            />
          </label>
          {rate ? (
            <div aria-live="polite">
              {fa ? 'برآورد برای ۱٬۰۰۰ کلمه' : 'Estimates for 1,000 words'} ·{' '}
              <RateTerms {...{ currency, rate, fa }} />
            </div>
          ) : (
            <CurrencyEstimate currency={currency} currencies={settings.currencies} fa={fa} />
          )}
        </div>
      )}
      <div className="plans">
        {fixedPlans.map((id) => {
          const { icon: Icon, description, features } = copy[id]
          const name = planName(id, fa)
          const { hours, certificate } = estimateFor(settings, id, 1000)
          return (
            <article key={id} className={'plan ' + id}>
              <div className="plan-icon">
                <Icon size={23} />
              </div>
              <h3>{name}</h3>
              <p>{description}</p>
              <div className="rate">
                <strong dir="ltr">{money(settings.cents[id] / 100)}</strong>{' '}
                {fa ? 'دلار برای هر کلمه' : 'USD per word'}
              </div>
              {rate && (
                <div className="plan-local">
                  <PlanEstimate usdCents={settings.cents[id] * 1000} {...{ currency, rate, fa }} />
                  <span>{fa ? 'برآورد برای ۱٬۰۰۰ کلمه' : 'Estimate for 1,000 words'}</span>
                </div>
              )}
              <div className="plan-time">
                <Clock3 size={16} />
                <span>
                  {duration(hours, fa)} {fa ? 'برای ۱٬۰۰۰ کلمه' : 'for 1,000 words'}
                </span>
              </div>
              <ul>
                {features.map((f) => (
                  <li key={f}>
                    <Check size={16} />
                    {f}
                  </li>
                ))}
                {certificate && (
                  <li>
                    <BadgeCheck size={17} />
                    {certificateName}
                  </li>
                )}
              </ul>
              <button
                className={'btn ' + (id === 'professional' ? '' : 'secondary')}
                onClick={() => choose(id)}
              >
                {fa ? 'انتخاب ' + name : 'Choose ' + name}
              </button>
            </article>
          )
        })}
        <article className="plan custom">
          <div className="plan-icon">
            <SlidersHorizontal size={23} />
          </div>
          <div>
            <h3>{planName('custom', fa)}</h3>
            <p>
              {fa
                ? 'برای نیازهای فوری یا سازمانی، بودجه و مهلت دلخواهتان را پیشنهاد دهید.'
                : 'For urgent work or organizations, propose a budget and deadline for your project.'}
            </p>
          </div>
          <button className="btn secondary" onClick={() => choose('custom')}>
            {fa ? 'انتخاب طرح سفارشی' : 'Choose Custom'} <ArrowRight className="next-arrow" size={17} />
          </button>
        </article>
      </div>
      <p className="plan-disclaimer">
        {fa
          ? 'مبلغ نهایی ارز انتخابی پیش از پرداخت اعلام می‌شود. امکان پرداخت داخلی ایران به ریال به درگاه موجود بستگی دارد.'
          : 'Review the final amount before paying. Domestic payment in Iranian rials depends on provider availability.'}
      </p>
      <p className="plan-disclaimer">
        {fa
          ? 'زمان‌ها برای نمونه‌ای هزارکلمه‌ای برآورد شده‌اند و پس از تأیید پرداخت و دریافت کامل فایل‌ها محاسبه می‌شوند.'
          : 'Times are estimates for 1,000 words, starting once payment is confirmed and all files are received.'}
      </p>
      {allPlans.some((id) => settings.certificates[id]) && (
        <p className="plan-disclaimer">
          {fa
            ? 'گواهی نوا انجام ترجمه را تأیید می‌کند. اگر ترجمه رسمی لازم است، پیش از سفارش شرایط پذیرش را از گیرنده بپرسید.'
            : 'A Nava certificate records the translation service. Check with your recipient if you need a sworn or notarized translation.'}
        </p>
      )}
    </div>
  )
}

function Flag({ en }) {
  return (
    <svg className="flag" aria-hidden="true" viewBox="0 0 30 30">
      {en ? (
        <>
          <path fill="#183583" d="M0 0h30v30H0z" />
          <path stroke="white" strokeWidth="6" d="M-5 0l40 30M35 0L-5 30" />
          <path stroke="#e01b3b" strokeWidth="2" d="M-6 1l40 30M34 -1L-6 29" />
          <path stroke="white" strokeWidth="9" d="M15 0v30M0 15h30" />
          <path stroke="#e01b3b" strokeWidth="5" d="M15 0v30M0 15h30" />
        </>
      ) : (
        <>
          <path fill="#fff" d="M0 0h30v30H0z" />
          <path fill="#21a55f" d="M0 0h30v10H0z" />
          <path fill="#e5253d" d="M0 20h30v10H0z" />
          <path
            d="M15 12v6M13.5 12q-3 3 1.5 6 4.5-3 1.5-6M13 12q-3 1-1 5m5-5q3 1 1 5"
            stroke="#dc1933"
            strokeWidth=".85"
            fill="none"
          />
        </>
      )}
    </svg>
  )
}

function Language({ en, fa, from, swap }) {
  return (
    <label className="language">
      <Flag en={en} />
      {en ? (fa ? 'انگلیسی' : 'English') : fa ? 'فارسی' : 'Persian'}
      <ChevronDown size={16} />
      <select
        aria-label={from ? (fa ? 'زبان مبدأ' : 'Source language') : fa ? 'زبان مقصد' : 'Target language'}
        value={en ? 'en' : 'fa'}
        onChange={swap}
      >
        <option value="en">{fa ? 'انگلیسی' : 'English'}</option>
        <option value="fa">{fa ? 'فارسی' : 'Persian'}</option>
      </select>
    </label>
  )
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(new Error('Cannot open this file.'))
    reader.readAsDataURL(file)
  })
}

export const emptyDraft = {
  direction: 'en-fa',
  plan: 'standard',
  notes: '',
  doc: null,
  paymentCurrency: 'USD',
}

function EstimateSummary({ fa, custom, estimate }) {
  const { price, hours, certificate } = estimate
  return (
    <div className="estimate-summary" aria-live="polite" aria-atomic="true">
      {custom && (
        <b>
          {fa ? 'نمونه برآورد طرح استاندارد برای این فایل' : 'Standard plan reference for this file'}
        </b>
      )}
      <div className="estimate-numbers">
        <div>
          <span>{fa ? 'برآورد به دلار آمریکا' : 'Estimated price (USD)'}</span>
          <strong dir="ltr">{money(price)}</strong>
        </div>
        <div>
          <span>{fa ? 'زمان تقریبی تحویل' : 'Estimated turnaround'}</span>
          <strong>{duration(hours, fa)}</strong>
        </div>
      </div>
      <p>
        {custom
          ? fa
            ? 'مبلغ و زمان پیشنهادی پروژه سفارشی پس از بررسی اعلام می‌شود.'
            : 'We’ll quote your custom price and timing after review.'
          : fa
            ? 'این زمان تقریبی است و از تأیید پرداخت و دریافت همه فایل‌ها محاسبه می‌شود.'
            : 'Timing is an estimate from payment confirmation and receipt of all files.'}
      </p>
      {!custom && certificate && (
        <div className="estimate-certificate">
          <BadgeCheck size={19} />
          {fa ? 'همراه با گواهی ترجمه نوا' : 'Includes a Nava Certificate of Translation'}
        </div>
      )}
    </div>
  )
}

function FileDrop({ fa, compact, drag, counting, dropProps }) {
  return (
    <button
      type="button"
      {...dropProps}
      className={'drop-zone' + (compact ? ' optional-file' : '') + (drag ? ' dragging' : '')}
    >
      {counting ? (
        <>
          <LoaderCircle className="spin" size={compact ? 19 : 40} />
          <strong>{fa ? 'در حال شمارش کلمات…' : 'Counting words…'}</strong>
        </>
      ) : compact ? (
        <>
          <Paperclip size={19} />
          <strong>{fa ? 'پیوست سند (اختیاری)' : 'Attach a document (optional)'}</strong>
          <span>{fa ? 'برای مشاهده برآورد طرح استاندارد' : 'See a Standard plan estimate'}</span>
          <span className="formats" dir="ltr">
            PDF, DOCX, TXT <span>•</span> {fa ? 'حداکثر ۱۰ مگابایت' : 'Max 10 MB'}
          </span>
        </>
      ) : (
        <>
          <img src="/folder.svg" alt="" width="90" height="74" />
          <strong>
            {fa
              ? 'برآورد هزینه و زمان تحویل با بارگذاری فایل'
              : 'Upload to estimate price and delivery time'}
          </strong>
          <span className="drag-label">
            {fa ? 'فایل را در این قسمت بکشید و رها کنید' : 'Drag and drop your document here'}
          </span>
          <span className="btn upload">
            <Upload size={18} />
            {fa ? 'انتخاب فایل' : 'Choose file'}
          </span>
          <span className="formats" dir="ltr">
            PDF, DOCX, TXT <span>•</span> {fa ? 'حداکثر ۱۰ مگابایت' : 'Max 10 MB'}
          </span>
        </>
      )}
    </button>
  )
}

export function Estimator({
  fa,
  draft,
  setDraft,
  checkout,
  onSubmit,
  onContinue,
  onProposal,
  settings,
  refresh,
}) {
  const { direction, plan, notes, doc, chosen, paymentCurrency = 'USD' } = draft
  const custom = plan === 'custom'
  const estimate = doc && estimateFor(settings, plan, doc.words)
  const input = useRef(null)
  const selector = useRef(null)
  const [busy, setBusy] = useState('')
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [accepted, setAccepted] = useState(false)
  React.useEffect(
    () => setAccepted(false),
    [
      settings.rulesVersion,
      estimate?.price,
      estimate?.hours,
      settings.certificates[plan],
      doc,
      plan,
      paymentCurrency,
    ],
  )
  const change = (props) => {
    setDraft((old) => ({ ...old, ...props }))
    setError('')
    if ('plan' in props || 'doc' in props) setUploadError('')
  }
  const swap = () => change({ direction: direction === 'en-fa' ? 'fa-en' : 'en-fa' })
  function selectPlan(id) {
    change({ plan: id, chosen: true })
    if (id === 'custom') {
      requestAnimationFrame(() => {
        selector.current?.focus({ preventScroll: true })
        selector.current?.closest('.estimate').scrollIntoView({ block: 'start' })
      })
    }
  }

  async function upload(file) {
    if (!file || busy) return
    setError('')
    setUploadError('')
    if (!/\.(pdf|docx|txt)$/i.test(file.name))
      return setUploadError(
        fa ? 'فایل PDF، DOCX یا TXT انتخاب کنید.' : 'Choose a PDF, DOCX or TXT file.',
      )
    if (file.size > 10 * 1024 * 1024 || !file.size)
      return setUploadError(
        fa
          ? 'فایل باید دارای محتوا و حداکثر ۱۰ مگابایت باشد.'
          : 'Choose a non-empty document up to 10 MB.',
      )
    setBusy('upload')
    try {
      const data = { fileName: file.name, base64: await readFile(file) }
      const { words, price, hours, certificate } = await api('/estimate', { ...data, direction, plan })
      const local = estimateFor(settings, plan, words)
      if (
        (price != null && local.price !== price) ||
        (hours != null && local.hours !== hours) ||
        (certificate != null && local.certificate !== certificate)
      )
        await refresh()
      change({ doc: { ...data, words } })
    } catch (e) {
      setUploadError(
        fa ? 'خواندن فایل ممکن نیست. فایل متنی یا سند قابل جست‌وجو انتخاب کنید.' : e.message,
      )
    } finally {
      setBusy('')
    }
  }
  const dropProps = {
    onClick: () => input.current.click(),
    onDragOver: (e) => {
      e.preventDefault()
      setDrag(true)
    },
    onDragLeave: () => setDrag(false),
    onDrop: (e) => {
      e.preventDefault()
      setDrag(false)
      if (e.dataTransfer.files.length > 1)
        setUploadError(fa ? 'فقط یک فایل انتخاب کنید.' : 'Upload one file at a time.')
      else upload(e.dataTransfer.files[0])
    },
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || (!doc && !custom) || !settings.ordersOpen || (checkout && !accepted)) return
    setError('')
    let proposal
    if (custom) {
      try {
        proposal = proposalInput(draft, fa, settings.certificates.custom)
      } catch (e) {
        setError(e.message)
        return
      }
    }
    if (!checkout) return onContinue()
    setBusy('submit')
    const data = {
      ...doc,
      plan,
      direction,
      notes,
      paymentCurrency,
      acceptedRules: accepted,
      consentVersion: settings.rulesVersion,
    }
    try {
      if (custom) {
        const result = await api('/proposals', { ...data, ...proposal })
        onProposal(result.proposal)
      } else {
        const result = await api('/orders', {
          ...data,
          quoteCents: doc.words * settings.cents[plan],
          quoteHours: estimate.hours,
          certificate: estimate.certificate,
        })
        onSubmit(result.order)
      }
    } catch (e) {
      if (e.status === 409) {
        setAccepted(false)
        await refresh()
        setError(fa ? 'شرایط به‌روز شده است. لطفاً برآورد و قوانین را دوباره بررسی کنید.' : e.message)
      } else setError(fa ? 'ارسال انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.' : e.message)
    } finally {
      setBusy('')
    }
  }

  const drop = (
    <>
      <FileDrop
        fa={fa}
        compact={custom}
        drag={drag}
        counting={busy === 'upload'}
        dropProps={dropProps}
      />
      {uploadError && (
        <p className="error estimate-upload-error" role="alert">
          {uploadError}
        </p>
      )}
    </>
  )
  const ready = custom || !!doc
  const label = custom
    ? checkout
      ? ['Submit proposal', 'ارسال درخواست']
      : ['Review proposal', 'بررسی درخواست']
    : checkout
      ? ['Submit order', 'ثبت سفارش']
      : ['Continue to order', 'ادامه سفارش']
  return (
    <form className="estimate" id="estimate" method="post" onSubmit={submit}>
      <fieldset disabled={!!busy} className="language-row">
        <Language en={direction === 'en-fa'} fa={fa} from swap={swap} />
        <button
          type="button"
          className="swap"
          aria-label={fa ? 'جابه‌جایی زبان‌ها' : 'Swap languages'}
          onClick={swap}
        >
          <ArrowLeftRight size={20} />
        </button>
        <Language en={direction === 'fa-en'} fa={fa} swap={swap} />
      </fieldset>
      <fieldset className="estimate-body" disabled={!!busy}>
        {!ready ? (
          <>
            {drop}
            {chosen && (
              <p className="selected-plan" role="status">
                {planName(plan, fa)} · <bdi dir="ltr">{money(settings.cents[plan] / 100)}</bdi>{' '}
                {fa ? 'برای هر کلمه' : 'per word'} · {fa ? 'حداقل زمان تقریبی' : 'Estimated minimum'}{' '}
                {duration(settings.turnaround[plan].minimumHours, fa)}
              </p>
            )}
            <div className="custom-link">
              <button type="button" className="link" onClick={() => selectPlan('custom')}>
                <CalendarClock size={16} />
                {fa ? 'درخواست قیمت سفارشی' : 'Request a custom quote'}
                <ArrowRight size={15} className="next-arrow" />
              </button>
            </div>
          </>
        ) : (
          <div className="quote">
            {doc && (
              <div className="doc">
                <FileText size={25} />
                <div>
                  <b dir="auto">{doc.fileName}</b>
                  <span>
                    {doc.words.toLocaleString(fa ? 'fa' : 'en')}{' '}
                    {fa ? 'کلمه' : doc.words === 1 ? 'word' : 'words'}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={fa ? 'حذف فایل' : 'Remove file'}
                  onClick={() => change({ doc: null })}
                >
                  <X size={20} />
                </button>
              </div>
            )}
            <label className="field">
              {fa ? 'طرح ترجمه' : 'Translation plan'}
              <select
                name="plan"
                value={plan}
                ref={selector}
                onChange={(e) => selectPlan(e.target.value)}
              >
                {allPlans.map((id) => (
                  <option key={id} value={id}>
                    {planName(id, fa)} ·{' '}
                    {id === 'custom'
                      ? fa
                        ? 'با پیشنهاد شما'
                        : 'Request a quote'
                      : money(settings.cents[id] / 100) + ' ' + (fa ? 'برای هر کلمه' : 'per word')}
                  </option>
                ))}
              </select>
            </label>
            {custom && (
              <p className="custom-intro">
                {fa
                  ? 'بودجه و مهلت دلخواه خود را پیشنهاد دهید. پس از بررسی، قیمت و زمان تحویل را در حساب خود می‌بینید. فقط پس از پذیرش پیشنهاد نوا می‌توانید پرداخت کنید.'
                  : 'Propose your budget and deadline. We’ll send a quote to your account for you to review and accept before payment.'}
              </p>
            )}
            {custom && !doc && drop}
            {doc && <EstimateSummary {...{ fa, custom, estimate }} />}
            <CurrencyPreference
              value={paymentCurrency}
              onChange={(currency) => change({ paymentCurrency: currency })}
              currencies={settings.currencies}
              usdCents={estimate && orderUsdCents(estimate.price)}
              fa={fa}
            />
            {custom ? (
              <CustomFields {...{ fa, draft, change }} available={settings.certificates.custom} />
            ) : (
              checkout && (
                <label className="field">
                  {fa ? 'یادداشت برای مترجم (اختیاری)' : 'Translator notes (optional)'}
                  <textarea
                    rows={3}
                    name="notes"
                    maxLength={4000}
                    value={notes}
                    dir="auto"
                    onChange={(e) => change({ notes: e.target.value })}
                  />
                </label>
              )
            )}
            {checkout && (
              <Consent fa={fa} settings={settings} checked={accepted} onChange={setAccepted} />
            )}
            {!settings.ordersOpen && (
              <p>{fa ? 'پذیرش سفارش موقتاً متوقف است.' : 'New orders are paused.'}</p>
            )}
            <button
              type="submit"
              className="btn"
              disabled={!settings.ordersOpen || (checkout && !accepted)}
            >
              {busy === 'submit' ? <LoaderCircle className="spin" /> : label[fa ? 1 : 0]}
              <ArrowRight size={18} className="next-arrow" />
            </button>
            {checkout && !custom && (
              <small>
                {fa
                  ? 'پس از ثبت سفارش، جزئیات پرداخت نمایش داده می‌شود.'
                  : 'Payment details follow submission.'}
              </small>
            )}
          </div>
        )}
        <input
          hidden
          type="file"
          ref={input}
          accept=".pdf,.docx,.txt"
          onChange={(e) => {
            upload(e.target.files[0])
            e.target.value = ''
          }}
        />
      </fieldset>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
  )
}
