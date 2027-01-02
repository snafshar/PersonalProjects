import { aiText } from '../shared/locale'
import { useSite } from './Locale'
import { LanguagePair, initialPair } from './Languages'
import { parsePair } from '../shared/languages'
import { aiDisclaimerEn, aiDisclaimerFa } from '../shared/content'
import React, { useRef, useState } from 'react'
import {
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
import { fixedPlans, allPlans, estimateFor, priceDetails } from '../shared/rates.js'
import CustomFields, { proposalInput } from './CustomFields'
import './Estimate.css'

function details(fa, ui) {
  return {
    standard: {
      icon: Feather,
      description: ui.t('Everyday documents and personal letters.', 'برای متن‌های روزمره و شخصی'),
      features: fa ? ['ترجمه متن عمومی', 'بازخوانی متن'] : ['General translation', 'Proofreading'],
    },
    professional: {
      icon: BookOpenCheck,
      description: ui.t('Academic papers and business documents.', 'برای مقالات علمی و اسناد تجاری'),
      features: fa ? ['مترجم متخصص', 'بازبینی مستقل'] : ['Subject specialist', 'Independent review'],
    },
    express: {
      icon: Zap,
      description: ui.t(
        'Time-sensitive projects with a tight deadline.',
        'برای پروژه‌هایی با مهلت کوتاه',
      ),
      features: fa
        ? ['مترجم متخصص و بازبین', 'اولویت در صف ترجمه']
        : ['Specialist and reviewer', 'Priority turnaround'],
    },
    premium: {
      icon: Gem,
      description: ui.t(
        'Technical documents with recurring terms.',
        'برای اسناد تخصصی با اصطلاحات یکسان',
      ),
      features: fa
        ? ['بازبینی تخصصی', 'واژه‌نامه اختصاصی پروژه']
        : ['Specialist review', 'Project terminology glossary'],
    },
  }
}

function unitPrice(ui, settings, plan, direction) {
  const { unit } = priceDetails(settings, plan, direction)
  return ui.expanded
    ? ui.money(unit, 'EUR', 6)
    : '€' + unit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
}

function LanguageTerms({ fa, settings, draft }) {
  const ui = useSite()
  const { sourcePercent, targetPercent, pairPercent } = priceDetails(
    settings,
    'standard',
    draft.direction,
  )
  const factor = pairPercent ?? (sourcePercent * targetPercent) / 100
  const percent = (n) => n.toLocaleString(ui.format) + (fa ? '٪' : '%')
  return (
    <div className="plan-languages" aria-live="polite">
      <strong dir="auto">{ui.pair(draft)}</strong>
      <span>
        {pairPercent !== null
          ? ui.t('Pair-specific rate', 'نرخ اختصاصی این جفت زبان')
          : factor === 100 && sourcePercent === 100
            ? ui.t('Base plan rates', 'نرخ پایه طرح‌ها')
            : ui.t('Source and target rate', 'نرخ بر اساس زبان مبدأ و مقصد')}
        {(pairPercent !== null || factor !== 100 || sourcePercent !== 100) && (
          <>
            {' '}
            ·{' '}
            {ui.expanded
              ? ui.t('{percent} of base price').replace('{percent}', percent(factor))
              : fa
                ? percent(factor) + ' نرخ پایه'
                : percent(factor) + ' of base'}
          </>
        )}
      </span>
      <button
        className="link"
        type="button"
        onClick={() => {
          const form = document.getElementById('estimate')
          if (form) {
            form.scrollIntoView({ block: 'start' })
            form.querySelector('[name=sourceLanguage]')?.focus({ preventScroll: true })
          } else location.hash = 'account/new'
        }}
      >
        {ui.t('Change languages', 'تغییر زبان‌ها')}
      </button>
    </div>
  )
}

export function Pricing({ fa, choose, settings, estimator }) {
  const ui = useSite()
  const copy = details(fa, ui)
  const draft = estimator?.draft ?? { direction: initialPair(settings) }
  const { direction } = draft
  const currency = draft.paymentCurrency || 'EUR'
  const domestic = currency === 'IRR'
  const rate = domestic && settings.currencies?.[currency]
  const certificateName = ui.t('Nava Certificate of Translation', 'گواهی ترجمه نوا')
  return (
    <div className="plan-comparison">
      {estimator && (
        <div className="plan-currency">
          <LanguageTerms {...{ fa, settings, draft }} />
          <label className="field">
            {ui.t('Payment currency', 'ارز پرداخت')}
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
              {ui.t('Estimates for 1,000 words', 'برآورد برای ۱٬۰۰۰ کلمه')} ·{' '}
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
          const name = ui.plan(id)
          const { hours, certificate } = estimateFor(settings, id, 1000, direction)
          return (
            <article key={id} className={'plan ' + id}>
              <div className="plan-icon">
                <Icon size={23} />
              </div>
              <h3>{name}</h3>
              <p>{description}</p>
              {!domestic ? (
                <div className="rate">
                  <strong dir="ltr">{unitPrice(ui, settings, id, direction)}</strong>{' '}
                  {ui.t('per word', 'برای هر کلمه')}
                </div>
              ) : (
                <div className="plan-local">
                  <PlanEstimate
                    baseCents={priceDetails(settings, id, direction, 1000).cents}
                    {...{ currency, rate, fa }}
                  />
                  {rate && <span>{ui.t('Estimate for 1,000 words', 'برآورد برای ۱٬۰۰۰ کلمه')}</span>}
                </div>
              )}
              <div className="plan-time">
                <Clock3 size={16} />
                <span>
                  {ui.time(hours)} {ui.t('for 1,000 words', 'برای ۱٬۰۰۰ کلمه')}
                </span>
              </div>
              <ul>
                {features.map((f) => (
                  <li key={f}>
                    <Check size={16} />
                    {ui.t(f)}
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
                {ui.expanded
                  ? ui.t('Choose {plan}').replace('{plan}', name)
                  : fa
                    ? 'انتخاب ' + name
                    : 'Choose ' + name}
              </button>
            </article>
          )
        })}
        <article className="plan custom">
          <div className="plan-icon">
            <SlidersHorizontal size={23} />
          </div>
          <div>
            <h3>{ui.plan('custom')}</h3>
            <p>
              {ui.t(
                'For urgent work or organizations, propose a budget and deadline for your project.',
                'برای نیازهای فوری یا سازمانی، بودجه و مهلت دلخواهتان را پیشنهاد دهید.',
              )}
            </p>
          </div>
          <button className="btn secondary" onClick={() => choose('custom')}>
            {ui.t('Choose Custom', 'انتخاب طرح سفارشی')} <ArrowRight className="next-arrow" size={17} />
          </button>
        </article>
      </div>
      <p className="plan-disclaimer">
        {ui.t(
          'Prices depend on the language pair, plan and number of source words.',
          'هزینه بر اساس زبان‌ها، طرح و تعداد واژه‌های متن مبدأ محاسبه می‌شود.',
        )}
      </p>
      <p className="plan-disclaimer">
        {ui.t(
          'Times are estimates for 1,000 words, starting once payment is confirmed and all files are received.',
          'زمان‌ها برای نمونه‌ای هزارکلمه‌ای برآورد شده‌اند و پس از تأیید پرداخت و دریافت کامل فایل‌ها محاسبه می‌شوند.',
        )}
      </p>
      {allPlans.some((id) => settings.certificates[id]) && (
        <p className="plan-disclaimer">
          {ui.t(
            'A Nava certificate records the translation service. Check with your recipient if you need a sworn or notarized translation.',
            'گواهی نوا انجام ترجمه را تأیید می‌کند. اگر ترجمه رسمی لازم است، پیش از سفارش شرایط پذیرش را از گیرنده بپرسید.',
          )}
        </p>
      )}
    </div>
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
  direction: 'it-es',
  sourceName: '',
  targetName: '',
  plan: 'standard',
  notes: '',
  doc: null,
  paymentCurrency: 'EUR',
}

function EstimateSummary({ fa, custom, estimate, words, unit, paymentCurrency, currencies, baseCents }) {
  const ui = useSite()
  const domestic = paymentCurrency === 'IRR'
  const { price, hours, certificate } = estimate
  return (
    <div className="estimate-summary" aria-live="polite" aria-atomic="true">
      {custom && (
        <b>
          {ui.t('Standard plan reference for this file', 'نمونه برآورد طرح استاندارد برای این فایل')}
        </b>
      )}
      <div className="estimate-numbers">
        <div>
          <span>
            {fa
              ? domestic
                ? 'برآورد ریالی'
                : 'برآورد به یورو'
              : ui.t('Estimated price') + ' (' + paymentCurrency + ')'}
          </span>
          {domestic ? (
            <strong className="domestic-price">
              <PlanEstimate {...{ currency: paymentCurrency, baseCents, rate: currencies?.IRR, fa }} />
            </strong>
          ) : (
            <strong dir="ltr">{ui.money(price)}</strong>
          )}
        </div>
        <div>
          <span>{ui.t('Estimated turnaround', 'زمان تقریبی تحویل')}</span>
          <strong>{ui.time(hours)}</strong>
        </div>
      </div>
      {domestic ? (
        <details className="estimate-arithmetic">
          <summary>{ui.t('How the base price is calculated', 'نحوه محاسبه قیمت پایه')}</summary>
          <bdi dir="ltr">
            {unit} × {words.toLocaleString(ui.format)} = {ui.money(price)}
          </bdi>
          <p>
            {ui.t(
              'Review your final rial total before paying.',
              'مبلغ نهایی قابل پرداخت به ریال پیش از پرداخت اعلام می‌شود.',
            )}
          </p>
        </details>
      ) : (
        <div className="estimate-arithmetic">
          <bdi dir="ltr">
            {unit} × {words.toLocaleString(ui.format)}
          </bdi>{' '}
          {ui.expanded
            ? ui.t('Source words')
            : fa
              ? 'کلمه مبدأ'
              : 'source ' + (words === 1 ? 'word' : 'words')}
        </div>
      )}
      <p>
        {custom
          ? ui.t(
              'We’ll quote your custom price and timing after review.',
              'مبلغ و زمان پیشنهادی پروژه سفارشی پس از بررسی اعلام می‌شود.',
            )
          : ui.t(
              'Timing is an estimate from payment confirmation and receipt of all files.',
              'این زمان تقریبی است و از تأیید پرداخت و دریافت همه فایل‌ها محاسبه می‌شود.',
            )}
      </p>
      {!custom && certificate && (
        <div className="estimate-certificate">
          <BadgeCheck size={19} />
          {ui.t('Includes a Nava Certificate of Translation', 'همراه با گواهی ترجمه نوا')}
        </div>
      )}
    </div>
  )
}

function FileDrop({ fa, compact, drag, counting, dropProps }) {
  const ui = useSite()
  return (
    <button
      type="button"
      {...dropProps}
      className={'drop-zone' + (compact ? ' optional-file' : '') + (drag ? ' dragging' : '')}
    >
      {counting ? (
        <>
          <LoaderCircle className="spin" size={compact ? 19 : 40} />
          <strong>{ui.t('Counting words…', 'در حال شمارش کلمات…')}</strong>
        </>
      ) : compact ? (
        <>
          <Paperclip size={19} />
          <strong>{ui.t('Attach a document (optional)', 'پیوست سند (اختیاری)')}</strong>
          <span>{ui.t('See a Standard plan estimate', 'برای مشاهده برآورد طرح استاندارد')}</span>
          <span className="formats" dir="ltr">
            PDF, DOCX, TXT <span>•</span> {ui.t('Max 10 MB', 'حداکثر ۱۰ مگابایت')}
          </span>
        </>
      ) : (
        <>
          <img src="/folder.svg" alt="" width="90" height="74" />
          <strong>{ui.t('Upload your document', 'بارگذاری سند برای برآورد')}</strong>
          <span className="drag-label">
            {ui.t(
              'Drag and drop a file here or choose one below',
              'فایل را در این قسمت بکشید و رها کنید',
            )}
          </span>
          <span className="btn upload">
            <Upload size={18} />
            {ui.t('Choose file', 'انتخاب فایل')}
          </span>
          <span className="formats" dir="ltr">
            PDF, DOCX, TXT <span>•</span> {ui.t('Max 10 MB', 'حداکثر ۱۰ مگابایت')}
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
  const ui = useSite()
  const { direction, plan, notes, doc, chosen, paymentCurrency = 'EUR' } = draft
  const custom = plan === 'custom'
  let pairAvailable = true
  try {
    parsePair(draft, settings)
  } catch {
    pairAvailable = false
  }
  const estimate = doc && estimateFor(settings, plan, doc.words, direction)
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
      pairAvailable,
      settings.rulesVersion,
      settings.currencies?.[paymentCurrency],
      draft.custom,
      estimate?.price,
      estimate?.hours,
      settings.certificates[plan],
      doc,
      plan,
      paymentCurrency,
      direction,
      draft.sourceName,
      draft.targetName,
      notes,
    ],
  )
  const change = (props) => {
    setDraft((old) => ({ ...old, ...props }))
    setError('')
    if ('plan' in props || 'doc' in props) setUploadError('')
  }
  async function choosePair(pair) {
    if (busy) return
    const oldSource = direction.split('-')[0]
    if (!doc || pair.direction.split('-')[0] === oldSource) return change(pair)
    // Keep the previous pair and count together if refreshing the file fails.
    await upload(doc, pair, doc)
  }
  function selectPlan(id) {
    change({ plan: id, chosen: true })
    if (id === 'custom') {
      requestAnimationFrame(() => {
        selector.current?.focus({ preventScroll: true })
        selector.current?.closest('.estimate').scrollIntoView({ block: 'start' })
      })
    }
  }

  async function upload(file, pair = draft, existing = null) {
    if (!file || busy) return
    setError('')
    setUploadError('')
    if (!existing && !/\.(pdf|docx|txt)$/i.test(file.name))
      return setUploadError(
        ui.t('Choose a PDF, DOCX or TXT file.', 'فایل PDF، DOCX یا TXT انتخاب کنید.'),
      )
    if (!existing && (file.size > 10 * 1024 * 1024 || !file.size))
      return setUploadError(
        ui.t(
          'Choose a non-empty document up to 10 MB.',
          'فایل باید دارای محتوا و حداکثر ۱۰ مگابایت باشد.',
        ),
      )
    setBusy('upload')
    try {
      const languages = parsePair(pair, settings)
      const data = existing
        ? { fileName: existing.fileName, base64: existing.base64 }
        : { fileName: file.name, base64: await readFile(file) }
      const { words, settingsRevision, price, hours, certificate } = await api('/estimate', {
        ...data,
        ...languages,
        baseCurrency: 'EUR',
        paymentCurrency,
        plan,
      })
      const local = estimateFor(settings, plan, words, languages.direction)
      if (
        settingsRevision !== settings.revision ||
        (price != null && local.price !== price) ||
        (hours != null && local.hours !== hours) ||
        (certificate != null && local.certificate !== certificate)
      )
        await refresh()
      change({ ...languages, doc: { ...data, words } })
    } catch (e) {
      if (e.status === 400) await refresh()
      if (existing) {
        setError(
          ui.t(
            'Language unchanged. Recount failed. Please try again.',
            'زبان تغییر نکرد. شمارش دوباره انجام نشد. دوباره تلاش کنید.',
          ),
        )
        return
      }
      setUploadError(
        fa
          ? 'خواندن فایل ممکن نیست. فایل متنی یا سند قابل جست‌وجو انتخاب کنید.'
          : ui.error(e, 'Unable to read the file. Choose a searchable document.'),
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
        setUploadError(ui.t('Upload one file at a time.', 'فقط یک فایل انتخاب کنید.'))
      else upload(e.dataTransfer.files[0])
    },
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || (!doc && !custom) || !settings.ordersOpen || (checkout && !accepted)) return
    setError('')
    let languages
    try {
      languages = parsePair(draft, settings)
    } catch (e) {
      setError(fa ? 'دو زبان متفاوت و در دسترس انتخاب کنید.' : ui.error(e))
      return
    }
    let proposal
    if (custom) {
      try {
        proposal = proposalInput(draft, fa, settings.certificates.custom, ui)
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
      ...languages,
      notes,
      paymentCurrency,
      baseCurrency: 'EUR',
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
          quoteCents: priceDetails(settings, plan, direction, doc.words).cents,
          quoteHours: estimate.hours,
          certificate: estimate.certificate,
        })
        onSubmit(result.order)
      }
    } catch (e) {
      if (e.status === 400) await refresh()
      if (e.status === 409) {
        setAccepted(false)
        await refresh()
        setError(
          fa
            ? 'شرایط به‌روز شده است. لطفاً برآورد و قوانین را دوباره بررسی کنید.'
            : ui.error(e, 'The terms changed. Review the latest estimate and rules.'),
        )
      } else setError(fa ? 'ارسال انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.' : ui.error(e))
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
      <LanguagePair {...{ draft, fa, settings }} busy={!!busy} onChange={choosePair} />
      {!pairAvailable && (
        <div className="error" role="alert">
          <p>
            {ui.t(
              'This language pair is no longer available. Review the languages before continuing.',
              'این ترکیب زبان دیگر در دسترس نیست. پیش از ادامه، زبان‌های جدید را بررسی کنید.',
            )}
          </p>
          <button
            type="button"
            className="link"
            disabled={!!busy}
            onClick={() =>
              choosePair({ direction: initialPair(settings), sourceName: '', targetName: '' })
            }
          >
            {ui.t('Reset languages', 'بازنشانی زبان‌ها')}
          </button>
        </div>
      )}
      <fieldset className="estimate-body" disabled={!!busy || !pairAvailable}>
        {!ready ? (
          <>
            {drop}
            {chosen && (
              <p className="selected-plan" role="status">
                {ui.plan(plan)} ·{' '}
                {paymentCurrency === 'EUR' && (
                  <>
                    <bdi dir="ltr">{unitPrice(ui, settings, plan, direction)}</bdi>{' '}
                    {ui.t('per word', 'برای هر کلمه')} ·{' '}
                  </>
                )}
                {ui.t('Estimated minimum', 'حداقل زمان تقریبی')}{' '}
                {ui.time(settings.turnaround[plan].minimumHours)}
              </p>
            )}
            <div className="custom-link">
              <button type="button" className="link" onClick={() => selectPlan('custom')}>
                <CalendarClock size={16} />
                {ui.t('Request a custom quote', 'درخواست قیمت سفارشی')}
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
                    {doc.words.toLocaleString(ui.format)}{' '}
                    {ui.expanded ? ui.t('words') : fa ? 'کلمه' : doc.words === 1 ? 'word' : 'words'}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={ui.t('Remove file', 'حذف فایل')}
                  onClick={() => change({ doc: null })}
                >
                  <X size={20} />
                </button>
              </div>
            )}
            <label className="field">
              {ui.t('Translation plan', 'طرح ترجمه')}
              <select
                name="plan"
                value={plan}
                ref={selector}
                onChange={(e) => selectPlan(e.target.value)}
              >
                {allPlans.map((id) => (
                  <option key={id} value={id}>
                    {ui.plan(id)}
                    {paymentCurrency === 'IRR' ? '' : ' · '}
                    {paymentCurrency === 'IRR'
                      ? ''
                      : id === 'custom'
                        ? ui.t('Request a quote', 'با پیشنهاد شما')
                        : unitPrice(ui, settings, id, direction) +
                          ' ' +
                          ui.t('per word', 'برای هر کلمه')}
                  </option>
                ))}
              </select>
            </label>
            {custom && (
              <p className="custom-intro">
                {ui.t(
                  'Propose your budget and deadline. We’ll send a quote to your account for you to review and accept before payment.',
                  'بودجه و مهلت دلخواه خود را پیشنهاد دهید. پس از بررسی، قیمت و زمان تحویل را در حساب خود می‌بینید. فقط پس از پذیرش پیشنهاد نوا می‌توانید پرداخت کنید.',
                )}
              </p>
            )}
            {custom && !doc && drop}
            {doc && (
              <EstimateSummary
                {...{ fa, custom, estimate, paymentCurrency }}
                currencies={settings.currencies}
                baseCents={priceDetails(settings, plan, direction, doc.words).cents}
                words={doc.words}
                unit={unitPrice(ui, settings, plan, direction)}
              />
            )}
            <CurrencyPreference
              value={paymentCurrency}
              onChange={(currency) => change({ paymentCurrency: currency })}
              currencies={settings.currencies}
              baseCents={doc && priceDetails(settings, plan, direction, doc.words).cents}
              fa={fa}
            />
            {custom ? (
              <CustomFields {...{ fa, draft, change }} available={settings.certificates.custom} />
            ) : (
              checkout && (
                <label className="field">
                  {ui.t('Translator notes (optional)', 'یادداشت برای مترجم (اختیاری)')}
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
              <aside className="ai-note">
                <b>{ui.t('AI use', 'استفاده از هوش مصنوعی')}</b>
                <span>{ui.expanded ? ui.t(aiText) : fa ? aiDisclaimerFa : aiDisclaimerEn}</span>
              </aside>
            )}
            {checkout && (
              <Consent fa={fa} settings={settings} checked={accepted} onChange={setAccepted} />
            )}
            {!settings.ordersOpen && (
              <p>{ui.t('New orders are paused.', 'پذیرش سفارش موقتاً متوقف است.')}</p>
            )}
            <button
              type="submit"
              className="btn"
              disabled={!settings.ordersOpen || (checkout && !accepted)}
            >
              {busy === 'submit' ? <LoaderCircle className="spin" /> : ui.t(...label)}
              <ArrowRight size={18} className="next-arrow" />
            </button>
            {checkout && !custom && (
              <small>
                {ui.t(
                  'Payment details follow submission.',
                  'پس از ثبت سفارش، جزئیات پرداخت نمایش داده می‌شود.',
                )}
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
