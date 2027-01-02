import { adminMessages } from './adminMessages'
import { messageLocales } from '../shared/messages'
import { useSite, LocaleContext } from './Locale'

import DataAdmin from './DataAdmin'
import MailPanel from './MailPanel'
import { formatMinor, minorDigits, ratesForOrder } from '../shared/currency'
import { StaffTicket } from './Tickets'
import PaymentEditor, { paymentChange } from './PaymentEditor'
import React, { useEffect, useRef, useState } from 'react'
import {
  LayoutDashboard,
  Database,
  ClipboardList,
  BookOpen,
  Mail,
  Send,
  Files,
  Users,
  Ticket,
  Wallet,
  Settings2,
  History,
  ChevronRight,
  RefreshCw,
  Search,
  Download,
  ArrowUpRight,
  UserRound,
  ShieldCheck,
  Check,
  ArrowLeft,
} from 'lucide-react'
import Proposals from './Proposals'
import OrderTerms, { orderName } from './OrderTerms'

import { api } from './api'
import BlogEditor from './BlogEditor'
import { Inbox } from './Contact'
import SiteSettings from './SiteSettings'
import './Control.css'

const tabs = [
  ['overview', LayoutDashboard, 'Overview', 'نمای کلی'],
  ['orders', Files, 'Orders', 'سفارش‌ها'],
  ['proposals', ClipboardList, 'Custom proposals', 'درخواست‌های سفارشی'],
  ['payments', Wallet, 'Payments', 'پرداخت‌ها'],
  ['customers', Users, 'Customers', 'کاربران'],
  ['tickets', Ticket, 'Tickets', 'تیکت‌ها'],
  ['inbox', Mail, 'Contact inbox', 'پیام‌های تماس'],
  ['mail', Send, 'Email notifications', 'اعلان‌های ایمیلی'],
  ['blog', BookOpen, 'Blog', 'وبلاگ'],
  ['settings', Settings2, 'Site settings', 'تنظیمات سایت'],
  ['data', Database, 'Database', 'پایگاه داده'],
  ['activity', History, 'Activity', 'رویدادها'],
]
const groups = {
  orders: ['submitted', 'in_progress', 'completed', 'cancelled'],
  payments: ['unpaid', 'review', 'paid', 'refunded', 'cancelled'],
  tickets: ['open', 'answered', 'closed'],
  customers: ['customer', 'admin', 'suspended'],
}
const words = {
  accepted: 'پذیرفته شده',
  paused: 'متوقف شده',
  submitted: 'ثبت شده',
  in_progress: 'در حال ترجمه',
  completed: 'تکمیل شده',
  cancelled: 'لغو شده',
  review: 'در حال بررسی',
  paid: 'پرداخت شده',
  unpaid: 'پرداخت نشده',
  refunded: 'بازپرداخت شده',
  open: 'باز',
  answered: 'پاسخ داده شده',
  closed: 'بسته',
  customer: 'مشتری',
  admin: 'مدیر',
  suspended: 'مسدود',
}
const statusName = (s, ui) => ui.t(s[0].toUpperCase() + s.slice(1).replaceAll('_', ' '), words[s] || s)
const waitingForOffer = (order) =>
  order.status === 'submitted' && ['pending', 'declined'].includes(order.offerStatus)
const needsLink = (order) =>
  order.status !== 'cancelled' &&
  order.paymentStatus === 'unpaid' &&
  !order.paymentUrl &&
  !waitingForOffer(order)
const status = (item, section) =>
  section === 'payments'
    ? item.paymentReportedAt
      ? 'review'
      : item.paymentStatus === 'unpaid' && item.status === 'cancelled'
        ? 'cancelled'
        : item.paymentStatus
    : section === 'customers'
      ? item.suspended
        ? 'suspended'
        : item.admin
          ? 'admin'
          : 'customer'
      : item.pausedAt
        ? 'paused'
        : item.status === 'submitted' && item.acceptedAt
          ? 'accepted'
          : item.status
const basePrice = (item, ui) =>
  item.price.toLocaleString(ui.format, { style: 'currency', currency: item.baseCurrency })
const date = (value, ui) =>
  new Date(value).toLocaleString(ui.format, { dateStyle: 'medium', timeStyle: 'short' })
function exportData(rows, section) {
  const keys = Object.keys(rows[0]).filter(
    (key) =>
      ![
        'paymentUrl',
        'paymentReference',
        'paymentReport',
        'refundReference',
        'paymentNote',
        'notes',
        'messages',
      ].includes(key),
  )
  function safe(value) {
    const text = String(value ?? '')
    return '"' + (/^[\s]*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
  }
  const csv = [keys.join(','), ...rows.map((row) => keys.map((k) => safe(row[k])).join(','))].join(
    '\r\n',
  )
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
  anchor.download = section + '.csv'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
}
function HistoryLine({ item, people, fa }) {
  const ui = useSite()

  return (
    <div className="ctl-log">
      <div className="ctl-glyph">
        <History size={17} />
      </div>
      <div>
        <b>{item.action}</b>
        <small>
          {item.target} · {people[item.actorId]?.name || ui.t('Console', 'کنسول')}
        </small>
      </div>
      <time>{date(item.createdAt, ui)}</time>
    </div>
  )
}
function Row({ item, section, people, fa, onClick }) {
  const ui = useSite()

  const t = ui.t
  const flag = status(item, section)
  const Icon = tabs.find(([key]) => key === section)[1]
  const person = people[item.userId] || item
  const heading = orderName(item, fa, ui) || item.subject || item.name
  return (
    <button className="admin-row" onClick={onClick}>
      <span className="ctl-glyph">
        {section === 'customers' ? person.name.slice(0, 1).toUpperCase() : <Icon size={20} />}
      </span>
      <span className="ctl-name">
        <b dir="auto">{heading}</b>
        {section === 'tickets' && item.unread && (
          <span className="ticket-indicator">{t('Unread', 'خوانده نشده')}</span>
        )}
        {section === 'tickets' && item.priority === 'urgent' && (
          <span className="ctl-badge urgent">{t('Urgent', 'فوری')}</span>
        )}
        <small>
          <bdi>#{item.id}</bdi> · {section === 'customers' ? item.email : person.name}
        </small>
      </span>
      <span className="ctl-context">
        {waitingForOffer(item)
          ? item.offerStatus === 'pending'
            ? t('Awaiting approval', 'در انتظار تأیید مشتری')
            : t('Estimate declined', 'برآورد رد شد')
          : section === 'payments'
            ? item.paidAt || item.refundedAt || item.paymentReportedAt
              ? date(item.refundedAt || item.paidAt || item.paymentReportedAt, ui)
              : item.paymentUrl
                ? t('Link assigned', 'لینک ثبت شد')
                : item.paymentStatus === 'unpaid' && item.status !== 'cancelled'
                  ? t('No link', 'بدون لینک')
                  : '—'
            : item.createdAt
              ? date(item.updatedAt || item.createdAt, ui)
              : item.phone}
      </span>
      {item.price != null && (
        <strong dir="ltr">
          {item.paymentMinor
            ? formatMinor(item.paymentMinor, item.paymentCurrency, ui.format)
            : item.paymentCurrency !== item.baseCurrency
              ? item.paymentCurrency + ' · ' + ui.t('Quote', 'استعلام')
              : basePrice(item, ui)}
        </strong>
      )}
      <span className={'ctl-badge ' + flag}>{statusName(flag, ui)}</span>
      <ChevronRight size={17} className="next-arrow" />
    </button>
  )
}
function Overview({ data, fa, show, people }) {
  const ui = useSite()

  const t = ui.t
  const open = data.tickets.filter((o) => o.status === 'open').length
  const active = data.orders.filter((o) => ['submitted', 'in_progress'].includes(o.status)).length
  const paid = new Map()
  for (const { paymentStatus, paymentMinor, paymentCurrency: code } of data.orders) {
    if (paymentStatus === 'paid' && paymentMinor)
      paid.set(code, (paid.get(code) ?? 0n) + BigInt(paymentMinor))
  }
  const received = Array.from(paid, ([code, total]) => {
    const digits = minorDigits(code)
    const raw = total.toString().padStart(digits + 1, '0')
    const exact = digits ? raw.slice(0, -digits) + '.' + raw.slice(-digits) : raw
    const amount = new Intl.NumberFormat(ui.format, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(exact)
    return (
      <small className="ctl-total" key={code}>
        {amount} {code}
      </small>
    )
  })
  const review = data.orders.filter((o) => o.paymentReportedAt)
  const missing = data.orders.filter(needsLink)
  return (
    <>
      <div className="ctl-metrics">
        {[
          [Files, t('Active orders', 'سفارش فعال'), active, 'orders'],
          [
            Wallet,
            t('Payments received', 'پرداخت دریافتی'),
            received.length ? received : '—',
            'payments',
          ],
          [Users, t('Accounts', 'حساب‌ها'), data.users.length, 'customers'],
          [Ticket, t('Open tickets', 'تیکت باز'), open, 'tickets'],
        ].map(([Icon, name, value, dest]) => (
          <button key={dest} className="ctl-box" onClick={() => show(dest)}>
            <span>
              <Icon size={19} />
              {name}
            </span>
            <strong dir="ltr">{value}</strong>
            <ArrowUpRight size={16} />
          </button>
        ))}
      </div>
      {review.length > 0 && (
        <button className="ctl-alert" onClick={() => show('payments', null, 'review')}>
          <Wallet size={19} />
          {t('Payments awaiting verification', 'پرداخت‌های در انتظار بررسی')} ({review.length}){' '}
          <ChevronRight className="next-arrow" size={16} />
        </button>
      )}
      {missing.length > 0 && (
        <button className="ctl-alert" onClick={() => show('payments', null, 'missing')}>
          <Wallet size={19} />
          {t('Orders awaiting a payment link', 'سفارش‌های بدون لینک پرداخت')} ({missing.length}){' '}
          <ChevronRight className="next-arrow" size={16} />
        </button>
      )}
      <div className="ctl-box">
        <div className="ctl-head">
          <h2>{t('Latest orders', 'آخرین سفارش‌ها')}</h2>
          <button className="link" onClick={() => show('orders')}>
            {t('View all', 'مشاهده همه')}
          </button>
        </div>
        {data.orders.slice(0, 5).map((item) => (
          <Row
            key={item.id}
            {...{ item, fa, people }}
            section="orders"
            onClick={() => show('orders', item.id)}
          />
        ))}
        {!data.orders.length && (
          <p className="ctl-empty">
            {t('New translation orders will appear here.', 'سفارش‌های جدید اینجا نمایش داده می‌شوند.')}
          </p>
        )}
      </div>
      <div className="ctl-box">
        <div className="ctl-head">
          <h2>{t('Recent activity', 'آخرین رویدادها')}</h2>
          <button className="link" onClick={() => show('activity')}>
            {t('View all', 'مشاهده همه')}
          </button>
        </div>
        {data.audit.slice(0, 4).map((item) => (
          <HistoryLine key={item.id} {...{ item, people, fa }} />
        ))}
        {!data.audit.length && (
          <p className="ctl-empty">{t('No activity yet.', 'هنوز رویدادی ثبت نشده است.')}</p>
        )}
      </div>
    </>
  )
}

function ConsentInfo({ item, fa }) {
  const ui = useSite()

  const t = ui.t
  return (
    <small>
      {item.consentAt
        ? t('Accepted rules v', 'پذیرش قوانین نسخه ') +
          item.consentVersion +
          ' · ' +
          date(item.consentAt, ui)
        : t('No historical consent recorded', 'پذیرش قبلی ثبت نشده است')}
    </small>
  )
}
function Editor({ item, section, person, fa, user, save, busy, openProposal, currencies }) {
  const ui = useSite()

  const t = ui.t
  const own = section === 'customers' && user.id === item.id
  const [formError, setFormError] = useState('')
  const customer = section === 'customers'
  const order = !customer
  function submit(e) {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget))
    if (customer) {
      if (!own) {
        for (const key of ['admin', 'suspended', 'revokeSessions']) body[key] = !!body[key]
        if (
          (body.admin !== !!item.admin ||
            body.suspended !== !!item.suspended ||
            body.revokeSessions ||
            body.email !== item.email) &&
          !confirm(
            t(
              'Change this account’s access and revoke its sessions? Administrators can read all customer files.',
              'دسترسی این کاربر تغییر کند و از حساب خارج شود؟ مدیران به همه فایل‌ها دسترسی دارند.',
            ),
          )
        )
          return
      } else delete body.email
    }
    setFormError('')
    if (order) {
      try {
        const patch = paymentChange(item, body, fa, ui)
        if (patch) save('orders/' + item.id, patch, 'PATCH')
      } catch (err) {
        setFormError(err.message)
      }
    } else save('users/' + item.id, body, 'PATCH')
  }
  const [delivery, setDelivery] = useState(null)
  const [uploadError, setUploadError] = useState('')
  async function deliver() {
    if (!delivery || busy) return
    if (delivery.size > 10 * 1024 * 1024 || !delivery.size)
      return setUploadError(
        t('Choose a nonempty file up to 10 MB.', 'فایل باید دارای محتوا و حداکثر ۱۰ مگابایت باشد.'),
      )
    if (
      !confirm(
        t(
          'Send this document to the customer and complete the order?',
          'فایل به مشتری ارسال و سفارش تکمیل شود؟',
        ),
      )
    )
      return
    const reader = new FileReader()
    reader.onerror = () => setUploadError(t('Cannot open this file.', 'فایل باز نشد.'))
    reader.onload = () =>
      save(
        'orders/' + item.id + '/delivery',
        { revision: item.revision, fileName: delivery.name, base64: reader.result.split(',')[1] },
        'POST',
      )
    reader.readAsDataURL(delivery)
  }
  return (
    <div className="ctl-box ctl-editor">
      <h2 dir="auto">{orderName(item, fa, ui) || item.name || item.subject}</h2>
      <p>
        #{item.id} · {person.name} · <bdi>{person.email}</bdi>{' '}
        {person.phone && (
          <>
            {' '}
            · <bdi>{person.phone}</bdi>
          </>
        )}
      </p>
      <ConsentInfo {...{ item, fa }} />
      {order && (
        <>
          <div className="ctl-summary">
            <strong dir="ltr">
              {basePrice(item, ui)} {item.baseCurrency}
            </strong>
            <span>
              <bdi>{ui.pair(item)}</bdi>
            </span>
            <span>
              {ui.plan(item.plan)}
              {item.words > 0 && (
                <>
                  {' · '}
                  {item.words} {t('words', 'کلمه')}
                </>
              )}
            </span>
            {!!item.hasSource && (
              <a className="link" href={'/api/admin/orders/' + item.id + '/file'} download>
                <Download size={15} />
                {t('Original', 'فایل اصلی')}
              </a>
            )}
          </div>
          {item.acceptedAt ? (
            <p>
              {t('Accepted', 'پذیرفته شده')} · {date(item.acceptedAt, ui)}
            </p>
          ) : (
            item.status === 'submitted' &&
            !item.pausedAt && (
              <button
                className="btn secondary compact"
                type="button"
                disabled={busy}
                onClick={() =>
                  save('orders/' + item.id, { revision: item.revision, acceptOrder: true }, 'PATCH')
                }
              >
                <Check size={16} />
                {t('Accept order', 'پذیرش سفارش')}
              </button>
            )
          )}
          <OrderTerms admin {...{ item, fa, openProposal }} />
          {item.notes && (
            <p dir="auto" className="ctl-note">
              {item.notes}
            </p>
          )}
        </>
      )}
      {(!item.purgedAt || item.paymentStatus === 'paid') && (
        <form onSubmit={submit} onChange={() => setFormError('')}>
          {order && (
            <PaymentEditor
              label={(s) => statusName(s, ui)}
              {...{ item, fa, groups, currencies, save, busy }}
            />
          )}
          {customer && (
            <>
              <label className="field">
                {t('Full name', 'نام کامل')}
                <input name="name" dir="auto" required maxLength={100} defaultValue={item.name} />
              </label>
              <div className="ctl-pair">
                <label className="field">
                  {t('Email', 'ایمیل')}
                  <input
                    name="email"
                    type="email"
                    dir="ltr"
                    disabled={own}
                    required
                    maxLength={254}
                    defaultValue={item.email}
                  />
                </label>
                <label className="field">
                  {t('Phone', 'تلفن')}
                  <input name="phone" type="tel" dir="ltr" maxLength={40} defaultValue={item.phone} />
                </label>
              </div>
              {!own && (
                <div className="ctl-permissions">
                  {[
                    ['admin', t('Administrator', 'مدیر')],
                    ['suspended', t('Suspend account', 'مسدود کردن حساب')],
                    ['revokeSessions', t('Sign out all devices', 'خروج از همه دستگاه‌ها')],
                  ].map(([key, title]) => (
                    <label key={key}>
                      <input type="checkbox" name={key} defaultChecked={!!item[key]} />
                      {title}
                    </label>
                  ))}
                </div>
              )}
            </>
          )}
          {formError && (
            <span className="error" role="alert">
              {formError}
            </span>
          )}
          <button className="btn" disabled={busy}>
            <Check size={18} />
            {t('Save changes', 'ذخیره تغییرات')}
          </button>
        </form>
      )}
      {order && !item.purgedAt && item.status !== 'cancelled' && (
        <div className="ctl-deliver">
          <h3>{t('Delivery', 'تحویل ترجمه')}</h3>
          {item.plan === 'premium' && (
            <small>
              {t(
                'Include the terminology glossary in the translated document.',
                'واژه‌نامه تخصصی را در فایل ترجمه بگنجانید.',
              )}
            </small>
          )}
          {item.deliveryName && (
            <a className="link" href={'/api/admin/orders/' + item.id + '/delivery'} download>
              {item.deliveryName}
            </a>
          )}
          {item.paymentStatus === 'refunded' ? (
            <small>
              {t(
                'Refund recorded. Delivery changes are locked.',
                'بازپرداخت ثبت شده و امکان تغییر فایل تحویل وجود ندارد.',
              )}
            </small>
          ) : item.paymentStatus !== 'paid' ? (
            <small>
              {t(
                'Verify payment before starting or delivering the translation.',
                'پیش از شروع یا تحویل ترجمه، پرداخت را تأیید کنید.',
              )}
            </small>
          ) : (
            <>
              <label className="field">
                {t('Translated document · PDF, DOCX or TXT', 'فایل ترجمه · PDF، DOCX یا TXT')}
                <input
                  type="file"
                  accept=".docx,.pdf,.txt"
                  onChange={(e) => {
                    setDelivery(e.target.files[0])
                    setUploadError('')
                  }}
                />
              </label>
              {uploadError && <span className="error">{uploadError}</span>}
              <button className="btn secondary" disabled={!delivery || busy} onClick={deliver}>
                {item.deliveryName
                  ? t('Replace translation', 'جایگزینی ترجمه')
                  : t('Deliver translation', 'تحویل ترجمه')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export default function StaffWorkspace(props) {
  const site = useSite()
  const locale = React.useMemo(() => {
    if (!site.expanded) return site
    const index = messageLocales.indexOf(site.lang)
    const t = (key, fa) => adminMessages[key]?.[index] || site.t(key, fa)
    return { ...site, t }
  }, [site])
  return (
    <LocaleContext.Provider value={locale}>
      <Control {...props} />
    </LocaleContext.Provider>
  )
}
function Control({ fa, user, setUser, settings, setSettings }) {
  const ui = useSite()

  const t = ui.t
  const [section, setSection] = useState('overview')
  const activeTab = useRef(null)
  useEffect(() => {
    if (window.matchMedia('(max-width: 960px)').matches)
      activeTab.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [section, ui.lang])
  const [unread, setUnread] = useState(0)
  const [unreadTickets, setUnreadTickets] = useState(0)
  const [selected, setSelected] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [limit, setLimit] = useState(25)
  const fetchSequence = useRef(0)
  async function reload() {
    const version = ++fetchSequence.current
    setBusy(true)
    setError('')
    try {
      const [result, site] = await Promise.all([api('/admin/overview'), api('/settings')])
      if (version !== fetchSequence.current) return
      setData(result)
      setUnread(result.unread)
      setUnreadTickets(result.tickets.filter((o) => o.unread).length)
      setSettings(site.settings)
    } catch (e) {
      if (version === fetchSequence.current)
        setError(
          ui.error(
            e,
            e.status === 409
              ? 'The list has changed. Reload and review the current version.'
              : undefined,
          ),
        )
    } finally {
      if (version === fetchSequence.current) setBusy(false)
    }
  }
  useEffect(() => {
    reload()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible')
        api('/admin/tickets/unread')
          .then(({ unread }) => setUnreadTickets(unread))
          .catch(() => {})
    }, 30000)
    return () => clearInterval(timer)
  }, [])
  function show(key, id = null, filter = '') {
    if (
      (['proposals', 'payments', 'orders', 'tickets', 'overview'].includes(key) ||
        section === 'proposals') &&
      !busy
    )
      reload()
    setQuery('')
    setFilter(filter)
    setSelected(id)
    setSection(key)
    setError('')
    setMessage('')
    setLimit(25)
    window.scrollTo(0, 0)
  }
  async function save(path, body, verb) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await api('/admin/' + path, body, verb)
      if (result.user?.id === user.id) setUser(result.user)
      setMessage(t('Changes saved', 'تغییرات ذخیره شد'))
      await reload()
      window.scrollTo(0, 0)
      return true
    } catch (e) {
      if (e.status === 409) await reload()
      setError(
        ui.error(
          e,
          e.status === 409 ? 'The list has changed. Reload and review the current version.' : undefined,
        ),
      )
      window.scrollTo(0, 0)
    } finally {
      setBusy(false)
    }
  }
  async function publish(partial) {
    const result = await api('/admin/settings', partial, 'PATCH')
    setSettings(result.settings)
    await reload()
    return result.settings
  }
  const people = Object.fromEntries((data?.users || []).map((u) => [u.id, u]))
  const source =
    {
      orders: data?.orders,
      payments: data?.orders,
      tickets: data?.tickets,
      customers: data?.users,
      activity: data?.audit,
    }[section] || []
  const item = source.find((o) => o.id === selected)
  const title = t(...tabs.find(([key]) => key === section).slice(2))
  const rows = source.filter((o) => {
    const person = people[o.userId || o.actorId] || o
    const text = [
      '#' + o.id,
      o.fileName,
      o.direction && ui.pair(o),
      o.subject,
      o.orderId && '#' + o.orderId,
      o.category,
      o.priority,
      o.paymentReport,
      o.paymentReference,
      o.refundReference,
      ...(o.messages || []).map((message) => message.body),
      o.action,
      o.target,
      person.name,
      person.email,
      person.phone,
    ]
      .join(' ')
      .toLowerCase()
    const matches =
      filter === 'unread'
        ? o.unread
        : filter === 'urgent'
          ? o.priority === 'urgent'
          : filter === 'missing'
            ? needsLink(o)
            : !filter || status(o, section) === filter
    return matches && text.includes(query.toLowerCase().trim())
  })
  return (
    <main className="control">
      <div className="control-layout">
        <aside className="control-sidebar ctl-box">
          <div className="ctl-owner">
            <span className="ctl-glyph">
              <ShieldCheck size={23} />
            </span>
            <div>
              <b>{t('Control panel', 'پنل مدیریت')}</b>
              <small>{user.name}</small>
            </div>
          </div>
          <nav>
            {tabs.map(([key, Icon, en, ir]) => (
              <button
                key={key}
                ref={section === key ? activeTab : null}
                aria-current={section === key ? 'page' : undefined}
                onClick={() => show(key)}
              >
                <Icon size={18} />
                {t(en, ir)}
                {key === 'tickets' && unreadTickets > 0 && (
                  <span className="ticket-indicator" aria-hidden="true">
                    {unreadTickets.toLocaleString(ui.format)}
                  </span>
                )}
                {key === 'inbox' && unread > 0 && (
                  <span className="inbox-count" aria-hidden="true">
                    {unread.toLocaleString(ui.format)}
                  </span>
                )}
              </button>
            ))}
            <a href="#account/orders">
              <UserRound size={18} />
              {t('My account', 'حساب من')}
            </a>
          </nav>
        </aside>
        <div className="control-main">
          <div className="ctl-headline">
            <h1>
              {item ? (
                <button onClick={() => show(section)}>
                  <ArrowLeft size={20} className="next-arrow" />
                  {title}
                </button>
              ) : (
                title
              )}
            </h1>
            {!['settings', 'blog', 'inbox', 'proposals', 'mail', 'data'].includes(section) && (
              <button
                className="ctl-refresh"
                aria-label={t('Refresh', 'به‌روزرسانی')}
                disabled={busy}
                onClick={reload}
              >
                <RefreshCw size={18} />
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="ctl-success">
              {message}
            </p>
          )}
          {!data ? (
            busy && <p>{t('Loading…', 'در حال بارگیری…')}</p>
          ) : section === 'data' ? (
            <DataAdmin settings={settings} customers={data.users} fa={fa} refresh={reload} open={show} />
          ) : section === 'blog' ? (
            <BlogEditor fa={fa} settings={settings} />
          ) : section === 'mail' ? (
            <MailPanel fa={fa} />
          ) : section === 'inbox' ? (
            <Inbox fa={fa} onUnread={setUnread} />
          ) : section === 'proposals' ? (
            <Proposals
              admin
              fa={fa}
              settings={settings}
              customers={people}
              initialId={selected}
              openOrder={(id) => show('payments', id)}
            />
          ) : section === 'settings' ? (
            <SiteSettings {...{ settings, fa }} save={publish} history={data.rulesHistory} />
          ) : section === 'overview' ? (
            <Overview {...{ data, fa, show, people }} />
          ) : item && section === 'tickets' ? (
            <StaffTicket
              key={item.id}
              {...{ item, fa, busy, save }}
              person={people[item.userId]}
              openOrder={(id) => show('payments', id)}
              refresh={reload}
            />
          ) : item ? (
            <Editor
              key={section + JSON.stringify(item)}
              {...{ item, fa, section, user, save, busy }}
              currencies={ratesForOrder(settings, item)}
              openProposal={(id) => show('proposals', id)}
              person={people[item.userId] || item}
            />
          ) : (
            <>
              <div className="ctl-tools">
                <label>
                  <Search size={18} />
                  <input
                    type="search"
                    value={query}
                    aria-label={t('Search', 'جستجو')}
                    placeholder={t('Search by name, ID or email', 'جستجوی نام، شماره یا ایمیل')}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      setLimit(25)
                    }}
                  />
                </label>
                {groups[section] && (
                  <select
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value)
                      setLimit(25)
                    }}
                    aria-label={t('Filter', 'فیلتر')}
                  >
                    <option value="">{t('All statuses', 'همه وضعیت‌ها')}</option>
                    {(section === 'orders'
                      ? [...groups.orders, 'accepted', 'paused']
                      : groups[section]
                    ).map((key) => (
                      <option key={key} value={key}>
                        {statusName(key, ui)}
                      </option>
                    ))}
                    {section === 'tickets' && (
                      <>
                        <option value="unread">{t('Unread', 'خوانده نشده')}</option>
                        <option value="urgent">{t('Urgent', 'فوری')}</option>
                      </>
                    )}
                    {section === 'payments' && (
                      <option value="missing">{t('Missing link', 'بدون لینک')}</option>
                    )}
                  </select>
                )}
                <button
                  disabled={!rows.length}
                  className="btn secondary"
                  onClick={() => exportData(rows, section)}
                >
                  <Download size={16} /> CSV
                </button>
              </div>
              <div className="ctl-box">
                {rows.slice(0, limit).map((item) =>
                  section === 'activity' ? (
                    <HistoryLine key={item.id} {...{ item, fa, people }} />
                  ) : (
                    <Row
                      key={item.id}
                      {...{ item, people, section, fa }}
                      onClick={() => {
                        setSelected(item.id)
                        window.scrollTo(0, 0)
                      }}
                    />
                  ),
                )}
                {!rows.length && (
                  <p className="ctl-empty">{t('No matching records.', 'موردی پیدا نشد.')}</p>
                )}
                {rows.length > limit && (
                  <button className="ctl-more link" onClick={() => setLimit(limit + 25)}>
                    {t('Show more', 'مشاهده بیشتر')}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
