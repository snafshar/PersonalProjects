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
} from 'lucide-react'
import { api } from './api'
import { Consent } from './Policies'

function plans(fa, cents) {
  return [
    {
      id: 'standard',
      name: fa ? 'استاندارد' : 'Standard',
      cents: cents.standard,
      icon: Feather,
      description: fa
        ? 'برای متن‌های روزمره و شخصی'
        : 'For everyday documents and personal correspondence.',
      features: fa
        ? ['ترجمه انسانی', 'بازخوانی توسط مترجم']
        : ['Human translation', 'Translator proofreading'],
    },
    {
      id: 'professional',
      name: fa ? 'حرفه‌ای' : 'Professional',
      cents: cents.professional,
      icon: BookOpenCheck,
      description: fa ? 'برای مقالات علمی و اسناد تجاری' : 'For academic papers and business documents.',
      features: fa
        ? ['مترجم متخصص', 'بازبینی توسط ویراستار دوم']
        : ['Subject specialist', 'Independent editorial review'],
    },
    {
      id: 'express',
      name: fa ? 'فوری' : 'Express',
      cents: cents.express,
      icon: Zap,
      description: fa
        ? 'برای پروژه‌هایی با مهلت کوتاه'
        : 'For time-sensitive projects with a tight deadline.',
      features: fa
        ? ['تمام امکانات حرفه‌ای', 'اولویت در صف ترجمه']
        : ['Everything in Professional', 'Priority turnaround'],
    },
  ]
}
function money(n) {
  return '$' + (n / 100).toFixed(2)
}

export function Pricing({ fa, choose, settings }) {
  return (
    <div className="plans">
      {plans(fa, settings.cents).map(({ id, name, cents, description, features, icon: Icon }) => (
        <article key={id} className={'plan ' + id}>
          <div className="plan-icon">
            <Icon size={23} />
          </div>
          <h3>{name}</h3>
          <p>{description}</p>
          <div className="rate">
            <strong dir="ltr">{money(cents)}</strong> {fa ? 'به ازای هر کلمه' : 'per word'}
          </div>
          <ul>
            {features.map((f) => (
              <li key={f}>
                <Check size={17} />
                {f}
              </li>
            ))}
          </ul>
          <button
            className={'btn ' + (id === 'professional' ? '' : 'secondary')}
            onClick={() => choose(id)}
          >
            {fa ? 'انتخاب ' + name : 'Choose ' + name}
          </button>
        </article>
      ))}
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

export const emptyDraft = { direction: 'en-fa', plan: 'standard', notes: '', doc: null }

export function Estimator({ fa, draft, setDraft, checkout, onSubmit, onContinue, settings, refresh }) {
  const [accepted, setAccepted] = useState(false)
  React.useEffect(
    () => setAccepted(false),
    [settings.rulesVersion, settings.cents[draft.plan], draft.doc],
  )
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')
  const { direction, plan, notes, doc, chosen } = draft
  const change = (props) => setDraft((old) => ({ ...old, ...props }))
  const swap = () => change({ direction: direction === 'en-fa' ? 'fa-en' : 'en-fa' })
  const selected = plans(fa, settings.cents).find((p) => p.id === plan)
  const remove = () => {
    change({ doc: null, notes: '' })
    setError('')
  }

  async function upload(file) {
    if (!file || busy) return
    setError('')
    if (!/\.(pdf|docx|txt)$/i.test(file.name))
      return setError(fa ? 'فایل PDF، DOCX یا TXT انتخاب کنید.' : 'Choose a PDF, DOCX or TXT file.')
    if (file.size > 10 * 1024 * 1024 || !file.size)
      return setError(
        fa
          ? 'فایل باید دارای محتوا و حداکثر ۱۰ مگابایت باشد.'
          : 'Choose a non-empty document up to 10 MB.',
      )
    setBusy(true)
    try {
      const data = { fileName: file.name, base64: await readFile(file) }
      const { words } = await api('/estimate', { ...data, direction, plan })
      change({ doc: { ...data, words } })
    } catch (e) {
      setError(fa ? 'خواندن فایل ممکن نیست. فایل متنی یا سند قابل جست‌وجو انتخاب کنید.' : e.message)
    } finally {
      setBusy(false)
    }
  }
  async function submit() {
    if (!checkout) return onContinue()
    setBusy(true)
    setError('')
    try {
      const { order } = await api('/orders', {
        ...doc,
        plan,
        direction,
        notes,
        acceptedRules: accepted,
        consentVersion: settings.rulesVersion,
        quoteCents: doc.words * selected.cents,
      })
      onSubmit(order)
    } catch (e) {
      if (e.status === 409) {
        refresh()
        setAccepted(false)
      }
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="estimate" id="estimate">
      <fieldset disabled={busy} className="language-row">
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
      {!doc ? (
        <button
          className={'drop-zone' + (drag ? ' dragging' : '')}
          disabled={busy}
          onClick={() => input.current.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            if (e.dataTransfer.files.length > 1)
              setError(fa ? 'فقط یک فایل انتخاب کنید.' : 'Upload one file at a time.')
            else upload(e.dataTransfer.files[0])
          }}
        >
          {busy ? (
            <>
              <LoaderCircle className="spin" size={40} />
              <strong>{fa ? 'در حال شمارش کلمات…' : 'Counting words…'}</strong>
            </>
          ) : (
            <>
              <img src="/folder.svg" alt="" width="90" height="74" />
              <strong>{fa ? 'بارگذاری فایل برای برآورد هزینه' : 'Upload to estimate the price'}</strong>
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
      ) : (
        <div className="quote">
          <div className="doc">
            <FileText size={25} />
            <div>
              <b dir="auto">{doc.fileName}</b>
              <span>
                {doc.words.toLocaleString(fa ? 'fa' : 'en')}{' '}
                {fa ? 'کلمه' : doc.words === 1 ? 'word' : 'words'}
              </span>
            </div>
            <button disabled={busy} aria-label={fa ? 'حذف فایل' : 'Remove file'} onClick={remove}>
              <X size={20} />
            </button>
          </div>
          <label className="field">
            {fa ? 'نوع ترجمه' : 'Translation plan'}
            <select
              value={plan}
              disabled={busy}
              onChange={(e) => change({ plan: e.target.value, chosen: true })}
            >
              {plans(fa, settings.cents).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {money(p.cents)} {fa ? 'برای هر کلمه' : 'per word'}
                </option>
              ))}
            </select>
          </label>
          {checkout && (
            <label className="field">
              {fa ? 'یادداشت برای مترجم (اختیاری)' : 'Translator notes (optional)'}
              <textarea
                rows={3}
                disabled={busy}
                maxLength={4000}
                value={notes}
                dir="auto"
                onChange={(e) => change({ notes: e.target.value })}
              />
            </label>
          )}
          <div className="total" aria-live="polite">
            {fa ? 'هزینه تخمینی' : 'Estimated price'}
            <strong dir="ltr">{money(doc.words * selected.cents)}</strong>
          </div>
          {checkout && <Consent fa={fa} settings={settings} checked={accepted} onChange={setAccepted} />}
          {!settings.ordersOpen && (
            <p>{fa ? 'پذیرش سفارش موقتاً متوقف است' : 'New orders are paused.'}</p>
          )}
          <button
            className="btn"
            disabled={busy || !settings.ordersOpen || (checkout && !accepted)}
            onClick={submit}
          >
            {busy ? (
              <LoaderCircle className="spin" />
            ) : checkout ? (
              fa ? (
                'ثبت سفارش'
              ) : (
                'Submit order'
              )
            ) : fa ? (
              'ادامه سفارش'
            ) : (
              'Continue to order'
            )}
            <ArrowRight size={18} className="next-arrow" />
          </button>
          {checkout && (
            <small>
              {fa
                ? 'پس از ثبت سفارش، جزئیات پرداخت نمایش داده می‌شود.'
                : 'Payment details follow submission.'}
            </small>
          )}
        </div>
      )}
      {!doc && chosen && (
        <p className="selected-plan" role="status">
          {selected.name} · <bdi dir="ltr">{money(selected.cents)}</bdi>{' '}
          {fa ? 'به ازای هر کلمه' : 'per word'}
        </p>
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
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  )
}
