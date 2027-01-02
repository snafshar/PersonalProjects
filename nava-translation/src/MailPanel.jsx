import { useSite } from './Locale'
import { siteLanguages, localeTag } from '../shared/locale'
import React, { useEffect, useRef, useState } from 'react'
import {
  Check,
  ClipboardList,
  CreditCard,
  Mail,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  ShoppingBag,
} from 'lucide-react'
import { api } from './api'
import './MailPanel.css'

const groups = {
  order: [
    ShoppingBag,
    'Orders',
    'سفارش‌ها',
    'From receipt through delivery and replacements',
    'از دریافت سفارش تا تحویل و جایگزینی فایل',
  ],
  payment: [
    CreditCard,
    'Payments',
    'پرداخت‌ها',
    'Links, verification and refunds',
    'لینک پرداخت، تأیید و بازپرداخت',
  ],
  proposal: [
    ClipboardList,
    'Custom proposals',
    'درخواست‌های سفارشی',
    'Requests, quotes and decisions',
    'درخواست، پیشنهاد قیمت و نتیجه بررسی',
  ],
  ticket: [
    MessageSquare,
    'Support tickets',
    'تیکت‌های پشتیبانی',
    'New tickets, replies and changes in status',
    'ثبت تیکت، پاسخ‌ها و تغییر وضعیت',
  ],
}
const events = {
  'order.received': ['Order received', 'دریافت سفارش'],
  'order.accepted': ['Order accepted', 'پذیرش سفارش'],
  'order.started': ['Translation started', 'شروع ترجمه'],
  'order.paused': ['Translation paused', 'توقف موقت ترجمه'],
  'order.cancelled': ['Order cancelled', 'لغو سفارش'],
  'order.reopened': ['Order reopened', 'بازگشایی سفارش'],
  'order.delivered': ['Translation delivered', 'تحویل ترجمه'],
  'order.replaced': ['Updated translation', 'جایگزینی فایل ترجمه'],
  'payment.quote': ['Revised estimate', 'برآورد جدید'],
  'payment.quote_accepted': ['Revised estimate accepted', 'پذیرش برآورد جدید'],
  'payment.quote_declined': ['Revised estimate declined', 'رد برآورد جدید'],
  'payment.assigned': ['Payment link ready', 'لینک پرداخت آماده است'],
  'payment.replaced': ['Payment link replaced', 'تغییر لینک پرداخت'],
  'payment.removed': ['Payment link removed', 'حذف لینک پرداخت'],
  'payment.reported': ['Payment reported', 'اعلام پرداخت'],
  'payment.rejected': ['Payment unverified', 'تأیید نشدن پرداخت'],
  'payment.paid': ['Payment confirmed', 'تأیید پرداخت'],
  'payment.refunded': ['Refund confirmed', 'تأیید بازپرداخت'],
  'proposal.received': ['Proposal received', 'دریافت درخواست سفارشی'],
  'proposal.quoted': ['Quote ready', 'پیشنهاد قیمت آماده است'],
  'proposal.revised': ['Quote revised', 'اصلاح پیشنهاد قیمت'],
  'proposal.declined': ['Proposal declined', 'رد درخواست سفارشی'],
  'proposal.accepted': ['Quote accepted', 'پذیرش پیشنهاد قیمت'],
  'ticket.opened': ['Ticket opened', 'ثبت تیکت'],
  'ticket.customer_reply': ['Customer reply', 'پاسخ مشتری'],
  'ticket.support_reply': ['Support reply', 'پاسخ پشتیبانی'],
  'ticket.closed': ['Ticket closed', 'بستن تیکت'],
  'ticket.reopened': ['Ticket reopened', 'بازگشایی تیکت'],
  'ticket.updated': ['Ticket updated', 'به‌روزرسانی تیکت'],
  'ticket.link_request': ['Payment link requested', 'درخواست لینک پرداخت'],
  test: ['Test email', 'ایمیل آزمایشی'],
}
const statuses = {
  queued: ['Queued', 'در صف'],
  sending: ['Sending', 'در حال ارسال'],
  sent: ['Sent', 'ارسال شده'],
  failed: ['Failed', 'ناموفق'],
  skipped: ['Skipped', 'ارسال نشده'],
}
const diagnostics = {
  'Temporary failure. Retrying.': 'خطای موقت در ارسال. دوباره تلاش می‌کنیم.',
  'Delivery failed. Check mail settings and recipient.':
    'ارسال انجام نشد. تنظیمات ایمیل و نشانی گیرنده را بررسی کنید.',
}
const label = (map, key, ui) => (map[key] ? ui.t(...map[key]) : key)
const roleLabel = (role, ui) => (role === 'admin' ? ui.t('Admin', 'مدیر') : ui.t('Customer', 'مشتری'))

function Language({ fa, language, setLanguage }) {
  const ui = useSite()

  return (
    <label className="field">
      {ui.t('Email language', 'زبان ایمیل')}
      <select name="language" value={language} onChange={(e) => setLanguage(e.target.value)}>
        {Object.entries(siteLanguages).map(([code, label]) => (
          <option key={code} value={code} lang={localeTag(code)} dir="auto">
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}

function Preview({ fa, kinds }) {
  const ui = useSite()

  const t = ui.t
  const [event, setEvent] = useState(kinds[0])
  const [role, setRole] = useState('customer')
  const [language, setLanguage] = useState(ui.lang)
  const [preview, setPreview] = useState(null)
  const [retry, setRetry] = useState(0)
  const recipient = event === 'test' ? 'admin' : role
  const path = '/admin/mail/preview/' + event + '/' + recipient + '/' + language
  useEffect(() => {
    let current = true
    setPreview(null)
    api(path)
      .then((result) => {
        if (current) setPreview({ ...result, path })
      })
      .catch(() => {
        if (current) setPreview({ error: true, path })
      })
    return () => {
      current = false
    }
  }, [path, retry])
  return (
    <div className="mail-stack">
      <div className="mail-filters">
        <label className="field">
          {t('Event', 'رویداد')}
          <select name="event" value={event} onChange={(e) => setEvent(e.target.value)}>
            {kinds.map((key) => (
              <option key={key} value={key}>
                {label(events, key, ui)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('Recipient', 'گیرنده')}
          <select
            name="recipient"
            value={recipient}
            onChange={(e) => setRole(e.target.value)}
            disabled={event === 'test'}
          >
            {['customer', 'admin'].map((key) => (
              <option key={key} value={key}>
                {roleLabel(key, ui)}
              </option>
            ))}
          </select>
        </label>
        <Language {...{ fa, language, setLanguage }} />
      </div>
      {preview?.path !== path ? (
        <p role="status">{t('Loading preview…', 'در حال بارگیری پیش‌نمایش…')}</p>
      ) : preview.error ? (
        <div role="alert" className="mail-line error">
          {t('Could not load the sample.', 'پیش‌نمایش بارگیری نشد.')}
          <button className="link" onClick={() => setRetry(retry + 1)}>
            {t('Retry', 'تلاش دوباره')}
          </button>
        </div>
      ) : (
        <div className="mail-preview">
          <small>{t('Sample email · No email will be sent', 'نمونه ایمیل · پیامی ارسال نمی‌شود')}</small>
          <h3 lang={language} dir="auto">
            {preview.subject}
          </h3>
          <iframe
            title={t('Sample email', 'نمونه ایمیل')}
            sandbox=""
            referrerPolicy="no-referrer"
            srcDoc={preview.html}
          />
        </div>
      )}
    </div>
  )
}

function History({ fa, data, busy, submit }) {
  const ui = useSite()

  const t = ui.t
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(10)
  const list = data.rows.filter((row) => !filter || row.status === filter)
  const number = (n) => n.toLocaleString(ui.format)
  return (
    <div className="mail-stack">
      <div className="mail-counts">
        {Object.keys(statuses).map((status) => (
          <button
            key={status}
            aria-pressed={status === filter}
            onClick={() => {
              setFilter(filter === status ? '' : status)
              setLimit(10)
            }}
          >
            <span>{label(statuses, status, ui)}</span>
            <strong>{number(data.counts[status] || 0)}</strong>
          </button>
        ))}
      </div>
      <div className="mail-line">
        <small>
          {t(
            'Counts cover all messages. The log shows the latest 100. Sent means the mail provider accepted the message. Inbox delivery can still vary.',
            'آمار مربوط به همه پیام‌هاست. گزارش ۱۰۰ پیام آخر را نشان می‌دهد. وضعیت «ارسال شده» به معنی پذیرش پیام توسط سرویس ایمیل است. رسیدن ایمیل به صندوق ورودی قطعی نیست.',
          )}
        </small>
        {filter && (
          <button className="link" onClick={() => setFilter('')}>
            {t('Clear filter', 'حذف فیلتر')}
          </button>
        )}
      </div>
      {list.length === 0 ? (
        <p className="ctl-empty">{t('No recent emails to show.', 'ایمیلی برای نمایش وجود ندارد.')}</p>
      ) : (
        <div>
          {list.slice(0, limit).map((row) => {
            const date = row.sentAt || row.createdAt
            const canRetry =
              row.status === 'failed' &&
              row.canRetry !== false &&
              data.configured &&
              (row.kind === 'test' || (data.enabled && data.groups[row.kind.split('.')[0]]))
            return (
              <article className="mail-record" key={row.id}>
                <div>
                  <strong dir="auto">{row.subject || label(events, row.kind, ui)}</strong>
                  <small>
                    {roleLabel(row.role, ui)} · <bdi dir="ltr">{row.recipient}</bdi> ·{' '}
                    {row.language !== 'fa' && row.language !== 'en'
                      ? siteLanguages[row.language]
                      : row.language === 'fa'
                        ? t('Persian', 'فارسی')
                        : t('English', 'انگلیسی')}
                  </small>
                  <small>
                    <time dateTime={date}>
                      {new Date(date).toLocaleString(ui.format, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </time>
                    {' · '}
                    {t('Attempts', 'دفعات تلاش')} {number(row.attempts)}
                  </small>
                  {row.error && (
                    <p className="error" dir="auto">
                      {(fa && diagnostics[row.error]) || row.error}
                    </p>
                  )}
                </div>
                <div className="mail-line">
                  <span className={'ctl-badge mail-' + row.status}>
                    {label(statuses, row.status, ui)}
                  </span>
                  {canRetry && (
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() => submit('retry', {}, '/' + row.id + '/retry')}
                    >
                      <RotateCcw size={15} />
                      {t('Retry', 'تلاش دوباره')}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
          {list.length > limit && (
            <button className="link" onClick={() => setLimit(limit + 10)}>
              {t('Show more', 'نمایش بیشتر')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function MailPanel({ fa }) {
  const ui = useSite()

  const t = ui.t
  const [data, setData] = useState(null)
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('settings')
  const [language, setLanguage] = useState(ui.lang)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const seq = useRef(0)
  async function submit(action = 'refresh', body, path = '') {
    const id = ++seq.current
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const latest = await api('/admin/mail' + path, body, action === 'save' ? 'PATCH' : undefined)
      if (seq.current !== id) return
      setData(latest)
      if (action === 'save') setDraft(null)
      setMessage(action)
    } catch (e) {
      if (seq.current !== id) return
      setError(
        e.status === 429
          ? t(
              'Wait a minute before sending another test.',
              'برای ارسال ایمیل آزمایشی بعدی یک دقیقه صبر کنید.',
            )
          : e.status === 409
            ? t(
                'The record changed. Refresh and review it again.',
                'اطلاعات تغییر کرده است. صفحه را به‌روز و دوباره بررسی کنید.',
              )
            : t(
                'Could not complete the request. Check the settings and try again.',
                'درخواست انجام نشد. تنظیمات را بررسی و دوباره تلاش کنید.',
              ),
      )
    } finally {
      if (seq.current === id) setBusy(false)
    }
  }
  useEffect(() => {
    submit()
    return () => {
      ++seq.current
    }
  }, [])
  const refresh = (
    <button className="link" disabled={busy} onClick={() => submit()}>
      <RefreshCw size={16} />
      {t('Refresh mail', 'به‌روزرسانی ایمیل‌ها')}
    </button>
  )
  if (!data)
    return (
      <div className="ctl-box mail-panel">
        {error ? (
          <div className="mail-line">
            <p role="alert" className="error">
              {error}
            </p>
            {refresh}
          </div>
        ) : (
          <p role="status">{t('Loading…', 'در حال بارگیری…')}</p>
        )}
      </div>
    )
  const current = draft || data
  const stale = draft && draft.revision !== data.revision
  const dirty =
    current.enabled !== data.enabled ||
    Object.keys(groups).some((k) => current.groups[k] !== data.groups[k])
  const edit = (changes) => {
    setDraft({
      enabled: current.enabled,
      groups: current.groups,
      revision: current.revision,
      ...changes,
    })
    setMessage('')
  }
  const success = {
    save: t('Email settings saved.', 'تنظیمات ایمیل ذخیره شد.'),
    test: t(
      'Test email queued. Check the delivery log for its status.',
      'ایمیل آزمایشی در صف قرار گرفت. وضعیت آن را در گزارش ارسال بررسی کنید.',
    ),
    retry: t('Retry queued.', 'پیام برای تلاش دوباره در صف قرار گرفت.'),
  }
  return (
    <section className="ctl-box mail-panel">
      <div className="mail-line mail-top">
        <div className="mail-line">
          <span className="ctl-glyph">
            <Mail size={21} />
          </span>
          <div>
            <h2>
              {!data.configured
                ? t('Setup required', 'نیاز به راه‌اندازی')
                : data.enabled
                  ? t('Notifications enabled', 'اعلان‌ها فعال است')
                  : t('Notifications off', 'اعلان‌ها غیرفعال است')}
            </h2>
            <small>
              {t('Admins with alerts selected', 'مدیران متقاضی اعلان')} ·{' '}
              {data.adminCount.toLocaleString(ui.format)}
            </small>
          </div>
        </div>
        {refresh}
      </div>
      <div className="mail-nav">
        {[
          ['settings', t('Settings', 'تنظیمات')],
          ['preview', t('Preview', 'پیش‌نمایش')],
          ['log', t('Delivery log', 'گزارش ارسال')],
        ].map(([key, title]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key)
              setMessage('')
              setError('')
            }}
          >
            {title}
          </button>
        ))}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {success[message] && (
        <p className="ctl-success" role="status">
          {success[message]}
        </p>
      )}
      {tab === 'settings' ? (
        <>
          <div className="mail-stack">
            <p>
              {data.recoveryConfigured
                ? t(
                    'Password recovery is configured. Security emails are separate from routine alerts.',
                    'بازیابی رمز عبور تنظیم شده است. ایمیل‌های امنیتی مستقل از اعلان‌ها هستند.',
                  )
                : t(
                    'Password recovery needs SMTP and an explicit HTTPS address in MAIL_SITE_URL.',
                    'برای بازیابی رمز عبور، SMTP و نشانی امن سایت را در MAIL_SITE_URL روی سرور تنظیم کنید.',
                  )}{' '}
              {t(
                'Administrator recovery also requires a verified address in RECOVERY_ADMIN_EMAILS.',
                'بازیابی حساب مدیر مستلزم ثبت ایمیل تأییدشده در RECOVERY_ADMIN_EMAILS است.',
              )}
            </p>
            {!data.configured && (
              <div className="mail-setup">
                <h3>{t('Connect your mail service', 'اتصال سرویس ایمیل')}</h3>
                <p>
                  {t(
                    'Set SMTP_HOST, SMTP_USER, SMTP_PASS and a single sender address in MAIL_FROM on the server. Set MAIL_SITE_URL or save the HTTPS website URL in SEO settings.',
                    'روی سرور متغیرهای SMTP_HOST، SMTP_USER و SMTP_PASS و یک نشانی ایمیل فرستنده در MAIL_FROM را تنظیم کنید. نشانی امن سایت را در MAIL_SITE_URL یا تنظیمات سئو وارد کنید.',
                  )}
                </p>
                <p>
                  {t(
                    'SMTP_PORT defaults to 587 with STARTTLS. Use 465 for implicit TLS.',
                    'پورت پیش‌فرض SMTP_PORT برابر ۵۸۷ با STARTTLS است. برای اتصال مستقیم با TLS از پورت ۴۶۵ استفاده کنید.',
                  )}
                </p>
                {data.missing.length > 0 && (
                  <p>
                    {t('Missing', 'تنظیمات ناقص')} · <bdi dir="ltr">{data.missing.join(', ')}</bdi>
                  </p>
                )}
              </div>
            )}
            <div className="mail-test">
              <div>
                <h3>{t('Test delivery', 'آزمایش ارسال')}</h3>
                <p>
                  {t(
                    'Only your admin account receives this test.',
                    'این پیام فقط به ایمیل حساب مدیریت شما ارسال می‌شود.',
                  )}
                </p>
              </div>
              <Language {...{ fa, language, setLanguage }} />
              <button
                className="btn compact secondary"
                disabled={busy || !data.configured}
                onClick={() => submit('test', { language }, '/test')}
              >
                <Send size={16} />
                {t('Send test email', 'ارسال ایمیل آزمایشی')}
              </button>
            </div>
            {data.configured && (
              <small>
                {t('From', 'فرستنده')} · <bdi>{data.sender}</bdi> &nbsp; {t('Site', 'سایت')} ·{' '}
                <bdi>{data.origin}</bdi>
              </small>
            )}
          </div>
          <form
            className="mail-stack mail-settings"
            onSubmit={(e) => {
              e.preventDefault()
              if (!busy && dirty && !stale) submit('save', draft)
            }}
          >
            <label className="mail-setting mail-master">
              <span>
                <strong>{t('Email notifications', 'اعلان‌های ایمیلی')}</strong>
                <small>
                  {t(
                    'Notify customers and active admins who have alerts on. Switching off stops pending emails. Earlier events will not be replayed.',
                    'برای مشتریان و مدیران فعال که اعلان‌ها را روشن کرده‌اند ایمیل بفرستید. با خاموش کردن، ارسال پیام‌های در صف متوقف می‌شود. رویدادهای قبلی دوباره ارسال نمی‌شوند.',
                  )}
                </small>
              </span>
              <input
                name="enabled"
                type="checkbox"
                checked={current.enabled}
                disabled={busy || (!data.configured && !current.enabled)}
                onChange={(e) => edit({ enabled: e.target.checked })}
              />
            </label>
            <div className="mail-groups">
              {Object.entries(groups).map(([key, [Icon, en, ir, hint, faHint]]) => (
                <label className="mail-setting" key={key}>
                  <Icon size={18} />
                  <span>
                    <strong>{t(en, ir)}</strong>
                    <small>{t(hint, faHint)}</small>
                  </span>
                  <input
                    name={key}
                    type="checkbox"
                    checked={current.groups[key]}
                    disabled={busy}
                    onChange={(e) => edit({ groups: { ...current.groups, [key]: e.target.checked } })}
                  />
                </label>
              ))}
            </div>
            {stale && (
              <p role="alert" className="error">
                {t(
                  'Another admin changed these settings. Discard your changes to load the latest version.',
                  'مدیر دیگری تنظیمات را تغییر داده است. برای دریافت نسخه جدید از تغییرات خود صرف نظر کنید.',
                )}
              </p>
            )}
            <div className="mail-line">
              <button
                className="btn compact"
                disabled={busy || !dirty || stale || (!data.configured && current.enabled)}
              >
                <Check size={17} />
                {t('Save settings', 'ذخیره تنظیمات')}
              </button>
              {(dirty || stale) && (
                <button type="button" className="link" disabled={busy} onClick={() => setDraft(null)}>
                  {t('Discard changes', 'صرف نظر از تغییرات')}
                </button>
              )}
            </div>
          </form>
        </>
      ) : tab === 'preview' ? (
        <Preview fa={fa} kinds={data.kinds} />
      ) : (
        <History {...{ fa, data, busy, submit }} />
      )}
    </section>
  )
}
