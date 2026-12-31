import React, { useEffect, useRef, useState } from 'react'
import {
  LayoutDashboard,
  ClipboardList,
  BookOpen,
  Mail,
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
  ExternalLink,
} from 'lucide-react'
import Proposals from './Proposals'
import OrderTerms, { orderName } from './OrderTerms'
import { planName } from '../shared/rates'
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
  ['blog', BookOpen, 'Blog', 'وبلاگ'],
  ['settings', Settings2, 'Site settings', 'تنظیمات سایت'],
  ['activity', History, 'Activity', 'رویدادها'],
]
const groups = {
  orders: ['submitted', 'in_progress', 'completed', 'cancelled'],
  payments: ['unpaid', 'paid', 'refunded'],
  tickets: ['open', 'answered', 'closed'],
  customers: ['customer', 'admin', 'suspended'],
}
const words = {
  submitted: 'ثبت شده',
  in_progress: 'در حال ترجمه',
  completed: 'تکمیل شده',
  cancelled: 'لغو شده',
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
const label = (s, fa) => (fa ? words[s] || s : s[0].toUpperCase() + s.slice(1).replaceAll('_', ' '))
const status = (item, section) =>
  section === 'payments'
    ? item.paymentStatus
    : section === 'customers'
      ? item.suspended
        ? 'suspended'
        : item.admin
          ? 'admin'
          : 'customer'
      : item.status
const usd = (value) =>
  '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const date = (value, fa) =>
  new Date(value).toLocaleString(fa ? 'fa-IR' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' })
const tFor = (fa) => (en, faText) => (fa ? faText : en)
function exportData(rows, section) {
  const keys = Object.keys(rows[0]).filter((key) => !['paymentUrl', 'notes', 'messages'].includes(key))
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
  return (
    <div className="ctl-log">
      <div className="ctl-glyph">
        <History size={17} />
      </div>
      <div>
        <b>{item.action}</b>
        <small>
          {item.target} · {people[item.actorId]?.name || (fa ? 'کنسول' : 'Console')}
        </small>
      </div>
      <time>{date(item.createdAt, fa)}</time>
    </div>
  )
}
function Row({ item, section, people, fa, onClick }) {
  const t = tFor(fa)
  const flag = status(item, section)
  const Icon = tabs.find(([key]) => key === section)[1]
  const person = people[item.userId] || item
  const heading = orderName(item, fa) || item.subject || item.name
  return (
    <button className="admin-row" onClick={onClick}>
      <span className="ctl-glyph">
        {section === 'customers' ? person.name.slice(0, 1).toUpperCase() : <Icon size={20} />}
      </span>
      <span className="ctl-name">
        <b dir="auto">{heading}</b>
        <small>
          <bdi>#{item.id}</bdi> · {section === 'customers' ? item.email : person.name}
        </small>
      </span>
      <span className="ctl-context">
        {section === 'payments'
          ? item.paymentUrl
            ? t('Link assigned', 'لینک ثبت شد')
            : t('No link', 'بدون لینک')
          : item.createdAt
            ? date(item.createdAt, fa)
            : item.phone}
      </span>
      {item.price != null && <strong dir="ltr">{usd(item.price)}</strong>}
      <span className={'ctl-badge ' + flag}>{label(flag, fa)}</span>
      <ChevronRight size={17} className="next-arrow" />
    </button>
  )
}
function Overview({ data, fa, show, people }) {
  const t = tFor(fa)
  const open = data.tickets.filter((o) => o.status === 'open').length
  const active = data.orders.filter((o) => ['submitted', 'in_progress'].includes(o.status)).length
  const paid = data.orders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.price, 0)
  const missing = data.orders.filter(
    (o) => o.status !== 'cancelled' && o.paymentStatus === 'unpaid' && !o.paymentUrl,
  )
  return (
    <>
      <div className="ctl-metrics">
        {[
          [Files, t('Active orders', 'سفارش فعال'), active, 'orders'],
          [Wallet, t('Payments received', 'پرداخت دریافتی'), usd(paid), 'payments'],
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
  const t = tFor(fa)
  return (
    <small>
      {item.consentAt
        ? t('Accepted rules v', 'پذیرش قوانین نسخه ') +
          item.consentVersion +
          ' · ' +
          date(item.consentAt, fa)
        : t('No historical consent recorded', 'پذیرش قبلی ثبت نشده است')}
    </small>
  )
}
function Editor({ item, section, person, fa, user, save, busy, openProposal }) {
  const t = tFor(fa)
  const own = section === 'customers' && user.id === item.id
  const ticket = section === 'tickets'
  const customer = section === 'customers'
  const order = !ticket && !customer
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
    if (ticket) {
      if (!body.body.trim()) delete body.body
      else if (body.status === item.status) body.status = 'answered'
    }
    if (order) {
      if (
        body.paymentStatus !== item.paymentStatus &&
        !confirm(
          t(
            'Update the payment record? This does not transfer or refund money.',
            'وضعیت پرداخت تغییر کند؟ این کار موجب انتقال یا بازپرداخت وجه نمی‌شود.',
          ),
        )
      )
        return
      for (const key of Object.keys(body)) if (body[key] === (item[key] ?? '')) delete body[key]
    }
    save(
      (ticket ? 'tickets' : customer ? 'users' : 'orders') + '/' + item.id,
      body,
      ticket ? 'POST' : 'PATCH',
    )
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
        { fileName: delivery.name, base64: reader.result.split(',')[1] },
        'POST',
      )
    reader.readAsDataURL(delivery)
  }
  const options = (group) =>
    groups[group].map((s) => (
      <option key={s} value={s}>
        {label(s, fa)}
      </option>
    ))
  return (
    <div className="ctl-box ctl-editor">
      <h2 dir="auto">{orderName(item, fa) || item.name || item.subject}</h2>
      <p>
        #{item.id} · {person.name} · <bdi>{person.email}</bdi>{' '}
        {person.phone && (
          <>
            {' '}
            · <bdi>{person.phone}</bdi>
          </>
        )}
      </p>
      {!ticket && <ConsentInfo {...{ item, fa }} />}
      {order && (
        <>
          <div className="ctl-summary">
            <strong dir="ltr">{usd(item.price)} USD</strong>
            <span>
              {item.direction === 'en-fa'
                ? t('English to Persian', 'انگلیسی به فارسی')
                : t('Persian to English', 'فارسی به انگلیسی')}
            </span>
            <span>
              {planName(item.plan, fa)}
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
          <OrderTerms admin {...{ item, fa, openProposal }} />
          {item.notes && (
            <p dir="auto" className="ctl-note">
              {item.notes}
            </p>
          )}
        </>
      )}
      {ticket && (
        <div className="ctl-thread">
          {item.messages.map((m, i) => (
            <div key={i} className={'ctl-note ' + m.role}>
              <b>{m.role === 'support' ? t('Support', 'پشتیبانی') : person.name}</b> ·{' '}
              <small>{date(m.createdAt, fa)}</small>
              <p dir="auto">{m.body}</p>
            </div>
          ))}
        </div>
      )}
      <form onSubmit={submit}>
        {order && (
          <>
            <div className="ctl-pair">
              <label className="field">
                {t('Order status', 'وضعیت سفارش')}
                <select name="status" disabled={!!item.deliveryName} defaultValue={item.status}>
                  {groups.orders
                    .filter((s) => s !== 'completed' || item.deliveryName)
                    .map((s) => (
                      <option value={s} key={s}>
                        {label(s, fa)}
                      </option>
                    ))}
                </select>
              </label>
              <label className="field">
                {t('Payment status', 'وضعیت پرداخت')}
                <select name="paymentStatus" defaultValue={item.paymentStatus}>
                  {options('payments')}
                </select>
              </label>
            </div>
            <label className="field">
              {t('Payment link', 'لینک پرداخت')}
              <input
                type="url"
                pattern="https://.+"
                dir="ltr"
                name="paymentUrl"
                maxLength="2048"
                placeholder="https://…"
                defaultValue={item.paymentUrl || ''}
              />
            </label>
            <small>
              {t(
                'Use a provider link for this exact order total. Clear it to remove the link. Verify payments and refunds with your provider before updating the record.',
                'لینک پرداخت مبلغ دقیق سفارش را وارد کنید. برای حذف، فیلد را خالی کنید. پرداخت و بازپرداخت را ابتدا در درگاه بررسی کنید.',
              )}
            </small>
            {item.paymentUrl && (
              <a className="link" href={item.paymentUrl} target="_blank" rel="noopener noreferrer">
                {t('Open saved link', 'باز کردن لینک ذخیره‌شده')} <ExternalLink size={14} />
              </a>
            )}
          </>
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
        {ticket && (
          <>
            <label className="field">
              {t('Reply', 'پاسخ')}
              <textarea name="body" dir="auto" rows={4} maxLength={4000} />
            </label>
            <label className="field">
              {t('Ticket status', 'وضعیت تیکت')}
              <select name="status" defaultValue={item.status}>
                {options('tickets')}
              </select>
            </label>
          </>
        )}
        <button className="btn" disabled={busy}>
          <Check size={18} />
          {t('Save changes', 'ذخیره تغییرات')}
        </button>
      </form>
      {order && item.status !== 'cancelled' && (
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
        </div>
      )}
    </div>
  )
}

export default function Control({ fa, user, setUser, settings, setSettings }) {
  const t = tFor(fa)
  const [section, setSection] = useState('overview')
  const activeTab = useRef(null)
  useEffect(() => {
    if (window.matchMedia('(max-width: 960px)').matches)
      activeTab.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [section, fa])
  const [unread, setUnread] = useState(0)
  const [selected, setSelected] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [limit, setLimit] = useState(25)
  async function reload() {
    setBusy(true)
    setError('')
    try {
      const [result, site] = await Promise.all([api('/admin/overview'), api('/settings')])
      setData(result)
      setUnread(result.unread)
      setSettings(site.settings)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    reload()
  }, [])
  function show(key, id = null, filter = '') {
    if ((key === 'proposals' || section === 'proposals') && !busy) reload()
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
    } catch (e) {
      setError(e.message)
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
  const title = tabs.find(([key]) => key === section)[fa ? 3 : 2]
  const rows = source.filter((o) => {
    const person = people[o.userId || o.actorId] || o
    const text = [
      '#' + o.id,
      o.fileName,
      o.subject,
      o.action,
      o.target,
      person.name,
      person.email,
      person.phone,
    ]
      .join(' ')
      .toLowerCase()
    const matches =
      filter === 'missing'
        ? o.status !== 'cancelled' && o.paymentStatus === 'unpaid' && !o.paymentUrl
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
                {key === 'inbox' && unread > 0 && (
                  <span className="inbox-count" aria-hidden="true">
                    {unread.toLocaleString(fa ? 'fa' : 'en')}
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
            {!['settings', 'blog', 'inbox', 'proposals'].includes(section) && !item && (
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
          ) : section === 'blog' ? (
            <BlogEditor fa={fa} settings={settings} />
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
          ) : item ? (
            <Editor
              key={section + JSON.stringify(item)}
              {...{ item, fa, section, user, save, busy }}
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
                    {groups[section].map((key) => (
                      <option key={key} value={key}>
                        {label(key, fa)}
                      </option>
                    ))}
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
