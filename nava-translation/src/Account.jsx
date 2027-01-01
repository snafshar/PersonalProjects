import { pairLabel } from '../shared/languages'
import { LocalAmount } from './Currency'
import React, { useEffect, useState } from 'react'
import {
  Check,
  ChevronDown,
  CircleDollarSign,
  Download,
  FilePlus2,
  ClipboardList,
  FileText,
  Files,
  MessageSquareText,
  Plus,
  RefreshCw,
  Ticket,
  UserRound,
} from 'lucide-react'
import { planName } from '../shared/rates'
import Proposals from './Proposals'
import OrderTerms, { orderName } from './OrderTerms'
import { api } from './api.js'
import './Account.css'
import { PaymentStatus } from './Payment'
import Tickets, { useTicketCount } from './Tickets'
import { Settings2 } from 'lucide-react'

const tabs = [
  ['orders', Files, 'My orders', 'سفارش‌های من', 'Orders', 'سفارش‌ها'],
  ['new', FilePlus2, 'New order', 'سفارش جدید', 'New order', 'سفارش جدید'],
  ['proposals', ClipboardList, 'Custom proposals', 'درخواست‌های سفارشی', 'Quotes', 'درخواست‌ها'],
  ['pricing', CircleDollarSign, 'Pricing', 'تعرفه‌ها', 'Pricing', 'تعرفه‌ها'],
  ['tickets', Ticket, 'Support tickets', 'تیکت‌های پشتیبانی', 'Tickets', 'تیکت‌ها'],
  ['profile', UserRound, 'Personal information', 'اطلاعات شخصی', 'Profile', 'پروفایل'],
]

export default function Account({
  user,
  setUser,
  tab,
  go,
  fa,
  children,
  settings,
  refresh,
  onAccepted,
  onCustom,
  ticketRoute,
}) {
  const [unread, setUnread] = useTicketCount(tab)
  const [proposalId, setProposalId] = useState(null)
  function openProposal(id) {
    setProposalId(id)
    go('proposals')
  }
  const title = tabs.find(([key]) => key === tab)?.[fa ? 3 : 2]
  return (
    <main className="account">
      <div className="account-layout">
        <aside className="account-menu">
          <div className="account-user">
            <span aria-hidden="true">{Array.from(user.name)[0].toUpperCase()}</span>
            <div>
              <strong dir="auto">{user.name}</strong>
              <small dir="ltr">{user.email}</small>
            </div>
          </div>
          <nav aria-label={fa ? 'حساب کاربری' : 'Account'}>
            {tabs.map(([key, Icon, en, ir, shortEn, shortFa]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setProposalId(null)
                  go(key)
                }}
                aria-current={tab === key ? 'page' : undefined}
                aria-description={
                  key === 'tickets' && unread > 0
                    ? fa
                      ? unread.toLocaleString('fa-IR') + ' تیکت خوانده نشده'
                      : unread + ' unread'
                    : undefined
                }
              >
                <Icon size={19} />
                {key === 'tickets' && unread > 0 && (
                  <b className="account-unread" aria-hidden="true">
                    {unread > 99 ? '99+' : unread.toLocaleString(fa ? 'fa-IR' : 'en')}
                  </b>
                )}
                <span>{fa ? ir : en}</span>
                <span>{fa ? shortFa : shortEn}</span>
              </button>
            ))}
          </nav>
          {Boolean(user.admin) && (
            <a className="admin-access" href="#account/admin">
              <Settings2 size={18} />
              {fa ? 'پنل مدیریت' : 'Control panel'}
            </a>
          )}
        </aside>
        <div className="account-body" key={tab}>
          {tab === 'tickets' ? (
            <Tickets {...{ fa, title, go, setUnread }} route={ticketRoute || ''} />
          ) : tab === 'orders' ? (
            <Orders {...{ openProposal, title, go, fa }} />
          ) : (
            <>
              <h1>{title}</h1>
              {tab === 'proposals' ? (
                <Proposals initialId={proposalId} {...{ fa, settings, refresh, onAccepted, onCustom }} />
              ) : tab === 'profile' ? (
                <Profile user={user} setUser={setUser} fa={fa} />
              ) : (
                children
              )}
            </>
          )}
        </div>
      </div>
    </main>
  )
}

function Orders({ title, go, fa, openProposal }) {
  const [records, setRecords] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState(null)
  useEffect(() => {
    if (!loading) return
    let cancelled = false
    setError('')
    api('/orders')
      .then((data) => {
        if (!cancelled) setRecords(data.orders)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [loading])

  const refresh = fa ? 'به‌روزرسانی' : 'Refresh'
  return (
    <>
      <div className="account-heading">
        <h1>{title}</h1>
        <button
          className="account-reload"
          aria-label={refresh}
          title={refresh}
          disabled={loading}
          onClick={() => setLoading(true)}
        >
          <RefreshCw size={17} />
        </button>
        <button className="btn" onClick={() => go('new')}>
          <Plus size={17} /> {fa ? 'سفارش جدید' : 'New order'}
        </button>
      </div>
      {error && (
        <p className="account-error" role="alert">
          {fa ? 'اطلاعات بارگذاری نشد. دوباره تلاش کنید.' : error}
        </p>
      )}
      {loading && !records && <p role="status">{fa ? 'در حال بارگذاری…' : 'Loading…'}</p>}
      {records?.length === 0 && (
        <div className="account-card account-empty">
          <span>
            <Files size={30} strokeWidth={1.6} />
          </span>
          <h2>{fa ? 'هنوز سفارشی ندارید' : 'No orders yet'}</h2>
          <p>
            {fa
              ? 'برای شروع، یک سفارش جدید ایجاد و فایل خود را بارگذاری کنید.'
              : 'Start a new order to upload your document and get a quote.'}
          </p>
        </div>
      )}
      <div className="account-records">
        {records?.map((item) => (
          <article className="account-card" key={item.id}>
            <button
              type="button"
              className="account-summary"
              aria-expanded={active === item.id}
              onClick={() => setActive(active === item.id ? null : item.id)}
            >
              <span className="account-doc">
                <FileText size={22} />
              </span>
              <span className="account-name">
                <strong dir="auto">{orderName(item, fa)}</strong>
                <small>
                  <bdi>#{item.id}</bdi> · <DateLabel value={item.createdAt} fa={fa} />
                </small>
              </span>
              <bdi className="account-price">
                {item.paymentCurrency !== item.baseCurrency && item.paymentMinor ? (
                  <LocalAmount item={item} fa={fa} />
                ) : (
                  item.price.toLocaleString('en-US', { style: 'currency', currency: item.baseCurrency })
                )}
              </bdi>
              <Status
                status={
                  item.pausedAt
                    ? 'paused'
                    : item.status === 'submitted' && item.acceptedAt
                      ? 'accepted'
                      : item.status
                }
                fa={fa}
              />
              <ChevronDown className="account-caret" size={18} />
            </button>
            {active === item.id && (
              <div className="account-details">
                <Order item={item} fa={fa} openProposal={openProposal} />
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  )
}

function DateLabel({ value, fa, time = false }) {
  const date = new Date(value).toLocaleString(fa ? 'fa-IR' : 'en-US', {
    dateStyle: 'medium',
    ...(time && { timeStyle: 'short' }),
  })
  return <time dateTime={value}>{date}</time>
}

function Status({ status, fa }) {
  const labels = {
    paused: fa ? 'متوقف شده' : 'Paused',
    accepted: fa ? 'پذیرفته شده' : 'Accepted',
    submitted: fa ? 'ثبت شده' : 'Submitted',
    in_progress: fa ? 'در حال ترجمه' : 'In progress',
    completed: fa ? 'تکمیل شده' : 'Completed',
    cancelled: fa ? 'لغو شده' : 'Cancelled',
  }
  return <span className={'account-status ' + status}>{labels[status]}</span>
}

function Order({ item, fa, openProposal }) {
  return (
    <>
      <dl className="account-specs">
        <div>
          <dt>{fa ? 'زبان ترجمه' : 'Translation'}</dt>
          <dd>{pairLabel(item, fa)}</dd>
        </div>
        <div>
          <dt>{fa ? 'طرح' : 'Plan'}</dt>
          <dd>{planName(item.plan, fa)}</dd>
        </div>
        {item.words > 0 && (
          <div>
            <dt>{fa ? 'تعداد کلمات' : 'Words'}</dt>
            <dd>{item.words.toLocaleString(fa ? 'fa-IR' : 'en-US')}</dd>
          </div>
        )}
      </dl>
      <OrderTerms item={item} fa={fa} openProposal={openProposal} />
      {item.notes && (
        <div className="account-notes">
          <strong>
            {item.proposalId
              ? fa
                ? 'شرح سفارش و شرایط'
                : 'Scope and terms'
              : fa
                ? 'یادداشت شما'
                : 'Your notes'}
          </strong>
          <p dir="auto">{item.notes}</p>
        </div>
      )}
      {item.paymentCurrency !== item.baseCurrency && (
        <p>
          {fa ? 'قیمت پایه' : 'Base price'} ·{' '}
          <bdi dir="ltr">
            {item.price.toFixed(2)} {item.baseCurrency}
          </bdi>{' '}
          ·{' '}
          {item.paymentMinor ? (
            <LocalAmount item={item} fa={fa} />
          ) : (
            <>
              {fa ? 'ارز پرداخت' : 'Payment currency'} <bdi>{item.paymentCurrency}</bdi>
            </>
          )}
        </p>
      )}
      <div className="account-payment">
        <span>
          <PaymentStatus item={item} fa={fa} />
        </span>
        <a className="link" href={'#account/payment/' + item.id}>
          {fa ? 'جزئیات پرداخت' : 'Payment details'}
        </a>
        <a className="link" href={'#account/tickets/new/' + item.id}>
          <MessageSquareText size={16} /> {fa ? 'پشتیبانی سفارش' : 'Get order support'}
        </a>
      </div>
      <div className="account-actions">
        {!!item.hasSource && (
          <a className="btn secondary" href={'/api/orders/' + item.id + '/file'} download>
            <Download size={17} /> {fa ? 'دانلود فایل اصلی' : 'Download original'}
          </a>
        )}
        {!item.purgedAt && item.deliveryName && (
          <a className="btn" href={'/api/orders/' + item.id + '/delivery'} download>
            <Download size={17} /> {fa ? 'دانلود ترجمه' : 'Download translation'}
          </a>
        )}
      </div>
    </>
  )
}

function Profile({ user, setUser, fa }) {
  const [name, setName] = useState(user.name)
  const [mailLanguage, setMailLanguage] = useState(user.mailLanguage)
  const [emailAlerts, setEmailAlerts] = useState(!!user.emailAlerts)
  const [phone, setPhone] = useState(user.phone)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      const response = await api('/me', { name, phone, mailLanguage, emailAlerts }, 'PATCH')
      setUser(response.user)
      setName(response.user.name)
      setPhone(response.user.phone)
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="account-card account-profile account-form"
      onSubmit={save}
      onChange={() => setSaved(false)}
    >
      <label className="field">
        {fa ? 'نام و نام خانوادگی' : 'Full name'}
        <input
          dir="auto"
          required
          disabled={busy}
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
        />
      </label>
      <label className="field">
        {fa ? 'ایمیل' : 'Email address'}
        <input dir="ltr" readOnly type="email" autoComplete="email" value={user.email} />
      </label>
      <label className="field">
        {fa ? 'شماره تماس (اختیاری)' : 'Phone number (optional)'}
        <input
          dir="ltr"
          type="tel"
          disabled={busy}
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          maxLength={40}
        />
      </label>
      <label className="field">
        {fa ? 'زبان ایمیل' : 'Email language'}
        <select
          name="mailLanguage"
          disabled={busy}
          value={mailLanguage}
          onChange={(e) => setMailLanguage(e.target.value)}
        >
          <option value="en">English</option>
          <option value="fa">فارسی</option>
        </select>
      </label>
      <label className="account-alerts">
        <input
          name="emailAlerts"
          type="checkbox"
          disabled={busy}
          checked={emailAlerts}
          onChange={(e) => setEmailAlerts(e.target.checked)}
        />
        {fa
          ? 'در صورت فعال بودن سرویس ایمیل، تغییرات سفارش، پرداخت، درخواست سفارشی و تیکت را به من اطلاع دهید.'
          : 'Email me about orders, payments, proposals and tickets when email notifications are available.'}
      </label>
      {error && (
        <p className="account-error" role="alert">
          {fa ? 'ذخیره تغییرات انجام نشد. دوباره تلاش کنید.' : error}
        </p>
      )}
      <div className="account-actions">
        <button className="btn" disabled={busy || !name.trim()}>
          {busy ? (fa ? 'در حال ذخیره…' : 'Saving…') : fa ? 'ذخیره تغییرات' : 'Save changes'}
        </button>
        {saved && (
          <span role="status">
            <Check size={17} /> {fa ? 'تغییرات ذخیره شد' : 'Changes saved'}
          </span>
        )}
      </div>
    </form>
  )
}
