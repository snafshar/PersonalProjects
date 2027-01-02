import { useSite } from './Locale'
import React, { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Mail,
  MailOpen,
  RefreshCw,
  Send,
  Ticket,
} from 'lucide-react'
import Captcha from './Captcha'
import { Socials } from './Policies'
import { api } from './api'
import './Contact.css'

function localError(err, fa) {
  if (!fa) return err.message
  if (err.status === 429) return 'تعداد درخواست‌ها زیاد است. یک دقیقه دیگر دوباره تلاش کنید.'
  if (err.status === 409) return 'وضعیت این پیام تغییر کرده است. صندوق پیام‌ها را به‌روز کنید.'
  if (err.message === 'The security code is incorrect or expired.')
    return 'کد امنیتی نادرست یا منقضی شده است. کد جدید را وارد کنید.'
  if (err.message === 'Enter a valid email address.') return 'نشانی ایمیل معتبر وارد کنید.'
  return err.status === 400
    ? 'لطفاً اطلاعات فرم را بررسی و دوباره ارسال کنید.'
    : 'مشکلی پیش آمد. لطفاً دوباره تلاش کنید.'
}

function InquiryForm({ fa }) {
  const ui = useSite()
  const [submitted, setSubmitted] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function send(e) {
    e.preventDefault()
    if (busy) return
    const input = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    setError('')
    try {
      await api('/contact', input)
      setSubmitted(true)
    } catch (err) {
      setError(ui.expanded ? ui.error(err) : localError(err, fa))
      setAttempt((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }
  if (submitted)
    return (
      <div className="contact-confirm" role="status">
        <CheckCircle2 size={45} />
        <h2>{ui.t('Message received', 'پیام دریافت شد')}</h2>
        <p>
          {ui.t(
            'Your message is in our inbox. We’ll use the email address you provided to reply.',
            'پیام شما به صندوق پشتیبانی رسید. برای پاسخ از نشانی ایمیلی که وارد کردید استفاده می‌کنیم.',
          )}
        </p>
        <button className="btn secondary" onClick={() => setSubmitted(false)}>
          {ui.t('Send another message', 'ارسال پیام دیگر')}
        </button>
      </div>
    )
  return (
    <form className="contact-form" onSubmit={send} method="post">
      <h2>{ui.t('Send a message', 'برای ما بنویسید')}</h2>
      <noscript>
        {ui.t('Enable JavaScript to send a message.', 'برای ارسال پیام جاوااسکریپت را فعال کنید.')}
      </noscript>
      <fieldset disabled={busy}>
        <div className="contact-pair">
          <label className="field">
            {ui.t('Name', 'نام')}
            <input name="name" autoComplete="name" dir="auto" maxLength={100} required />
          </label>
          <label className="field">
            {ui.t('Email', 'ایمیل')}
            <input name="email" autoComplete="email" type="email" dir="ltr" maxLength={254} required />
          </label>
        </div>
        <label className="field">
          {ui.t('Subject', 'موضوع')}
          <input name="subject" dir="auto" required maxLength={160} />
        </label>
        <label className="field">
          {ui.t('Message', 'پیام')}
          <textarea
            name="message"
            rows={4}
            dir="auto"
            maxLength={4000}
            required
            aria-describedby="contact-privacy"
          />
        </label>
        <small id="contact-privacy">
          {ui.t(
            'We store your message and contact details so we can reply. Leave out private documents, passwords and payment details.',
            'برای پاسخ‌گویی، پیام و اطلاعات تماس شما را ذخیره می‌کنیم. از ارسال مدارک شخصی، رمز عبور یا اطلاعات پرداخت خودداری کنید.',
          )}
        </small>
        <Captcha key={attempt} fa={fa} />
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button type="submit" className="btn">
          {busy ? ui.t('Sending…', 'در حال ارسال…') : ui.t('Send message', 'ارسال پیام')}
          <Send size={17} />
        </button>
      </fieldset>
    </form>
  )
}

export default function Contact({ fa, settings, support }) {
  const ui = useSite()
  return (
    <main className="contact-page">
      <div className="contact-grid">
        <section className="contact-intro">
          <h1>
            {ui.expanded ? (
              ui.t('Contact us')
            ) : fa ? (
              <>
                تماس <em>با ما</em>
              </>
            ) : (
              <>
                Contact <em>us</em>
              </>
            )}
          </h1>
          <p>
            {ui.t(
              'For a price and delivery estimate, tell us the source and target languages, document type, approximate word count and preferred deadline.',
              'برای پرسش درباره هزینه و زمان تحویل، زبان‌های مبدأ و مقصد، نوع سند، تعداد تقریبی کلمات و مهلت مورد نظرتان را بنویسید.',
            )}
          </p>
          {settings.contactEmail && (
            <a className="contact-email" href={'mailto:' + settings.contactEmail}>
              <Mail size={18} />
              <bdi>{settings.contactEmail}</bdi>
            </a>
          )}
          <Socials fa={fa} settings={settings} />
          <div className="contact-help">
            <h2>{ui.t('Already placed an order?', 'قبلاً سفارش داده‌اید؟')}</h2>
            <button type="button" className="link" onClick={support}>
              <Ticket size={17} />
              {ui.t('Open support tickets', 'تیکت‌های پشتیبانی')}
              <ArrowUpRight size={16} />
            </button>
          </div>
        </section>
        <div className="contact-card">
          <InquiryForm fa={fa} />
        </div>
      </div>
    </main>
  )
}

export function Inbox({ fa, onUnread }) {
  const ui = useSite()
  const [messages, setMessages] = useState([])
  const [more, setMore] = useState(false)
  const [selected, setSelected] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const statuses = fa
    ? { new: 'جدید', read: 'خوانده‌شده', resolved: 'رسیدگی‌شده' }
    : { new: ui.t('New'), read: ui.t('Read'), resolved: ui.t('Resolved') }

  async function load(append = false) {
    setBusy(true)
    setError('')
    try {
      const data = await api('/admin/inbox' + (append ? '/before/' + messages.at(-1).id : ''))
      onUnread(data.unread)
      setMessages((items) => (append ? [...items, ...data.messages] : data.messages))
      setMore(data.hasMore)
    } catch (err) {
      setError(ui.expanded ? ui.error(err) : localError(err, fa))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    load()
  }, [])

  async function changeStatus(item, status) {
    setBusy(true)
    setError('')
    try {
      const data = await api('/admin/inbox/' + item.id, { status, previous: item.status }, 'PATCH')
      onUnread(data.unread)
      setMessages((items) => items.map((row) => (row.id === item.id ? data.message : row)))
    } catch (err) {
      setError(ui.expanded ? ui.error(err) : localError(err, fa))
    } finally {
      setBusy(false)
    }
  }
  const visible = messages.filter((row) => !filter || row.status === filter)
  return (
    <div className="contact-inbox">
      <div className="contact-toolbar">
        <select
          aria-label={ui.t('Message status', 'وضعیت پیام')}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">{ui.t('All messages', 'همه پیام‌ها')}</option>
          {Object.entries(statuses).map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
        <button className="btn secondary compact" disabled={busy} onClick={() => load()}>
          <RefreshCw size={16} />
          {ui.t('Refresh inbox', 'به‌روزرسانی')}
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!visible.length && !error && (
        <p className="ctl-box ctl-empty">
          {busy
            ? ui.t('Loading…', 'در حال بارگیری…')
            : ui.t('No messages in this view.', 'پیامی در این بخش نیست.')}
        </p>
      )}
      {visible.map((item) => {
        const open = selected === item.id
        const Icon = item.status === 'new' ? Mail : MailOpen
        return (
          <article className="ctl-box" key={item.id}>
            <button
              className="inbox-row"
              aria-expanded={open}
              onClick={() => setSelected(open ? null : item.id)}
            >
              <span className="ctl-glyph">
                <Icon size={19} />
              </span>
              <span className="ctl-name">
                <b dir="auto">{item.subject}</b>
                <small>
                  <bdi>{item.name}</bdi> ·{' '}
                  <time dateTime={item.createdAt}>
                    {new Date(item.createdAt).toLocaleString(ui.format, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </time>
                </small>
              </span>
              <span
                className={
                  'ctl-badge ' +
                  (item.status === 'resolved' ? 'completed' : item.status === 'read' ? 'closed' : '')
                }
              >
                {statuses[item.status]}
              </span>
              <ChevronDown size={18} />
            </button>
            {open && (
              <div className="inbox-body">
                <bdi>{item.email}</bdi>
                <p dir="auto">{item.message}</p>
                <div className="inbox-actions">
                  <a
                    className="btn compact"
                    href={
                      'mailto:' + item.email + '?subject=' + encodeURIComponent('Re: ' + item.subject)
                    }
                  >
                    <Mail size={16} />
                    {ui.t('Reply by email', 'پاسخ با ایمیل')}
                  </a>
                  <label>
                    {ui.t('Status', 'وضعیت')}
                    <select
                      value={item.status}
                      disabled={busy}
                      onChange={(e) => changeStatus(item, e.target.value)}
                    >
                      {Object.entries(statuses).map(([key, title]) => (
                        <option key={key} value={key}>
                          {title}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <small>
                  {ui.t(
                    'Reply opens your email app. Changing the status does not send an email.',
                    'پاسخ در برنامه ایمیل شما باز می‌شود. تغییر وضعیت، پیامی ارسال نمی‌کند.',
                  )}
                </small>
              </div>
            )}
          </article>
        )
      })}
      {more && (
        <button className="btn secondary" disabled={busy} onClick={() => load(true)}>
          {ui.t('Load earlier messages', 'بارگیری پیام‌های قدیمی‌تر')}
        </button>
      )}
    </div>
  )
}
