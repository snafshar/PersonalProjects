import { siteLanguages, localeTag } from '../shared/locale'
import { useSite } from './Locale'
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
  const ui = useSite()
  const [unread, setUnread] = useTicketCount(tab)
  const [proposalId, setProposalId] = useState(null)
  function openProposal(id) {
    setProposalId(id)
    go('proposals')
  }
  const selected = tabs.find(([key]) => key === tab)
  const title = selected && ui.t(selected[2], selected[3])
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
          <nav aria-label={ui.t('Account', 'حساب کاربری')}>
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
                      : ui.expanded
                        ? ui.t('Unread') + ' ' + unread.toLocaleString(ui.format)
                        : unread + ' unread'
                    : undefined
                }
              >
                <Icon size={19} />
                {key === 'tickets' && unread > 0 && (
                  <b className="account-unread" aria-hidden="true">
                    {unread > 99
                      ? (99).toLocaleString(ui.format) + '+'
                      : unread.toLocaleString(ui.format)}
                  </b>
                )}
                <span>{ui.t(en, ir)}</span>
                <span>{ui.t(shortEn, shortFa)}</span>
              </button>
            ))}
          </nav>
          {Boolean(user.admin) && (
            <a className="admin-access" href="#account/admin">
              <Settings2 size={18} />
              {ui.t('Control panel', 'پنل مدیریت')}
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
  const ui = useSite()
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
        if (!cancelled) setError(ui.error(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [loading])

  const refresh = ui.t('Refresh', 'به‌روزرسانی')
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
          <Plus size={17} /> {ui.t('New order', 'سفارش جدید')}
        </button>
      </div>
      {error && (
        <p className="account-error" role="alert">
          {fa ? 'اطلاعات بارگذاری نشد. دوباره تلاش کنید.' : error}
        </p>
      )}
      {loading && !records && <p role="status">{ui.t('Loading…', 'در حال بارگذاری…')}</p>}
      {records?.length === 0 && (
        <div className="account-card account-empty">
          <span>
            <Files size={30} strokeWidth={1.6} />
          </span>
          <h2>{ui.t('No orders yet', 'هنوز سفارشی ندارید')}</h2>
          <p>
            {ui.t(
              'Start a new order to upload your document and get a quote.',
              'برای شروع، یک سفارش جدید ایجاد و فایل خود را بارگذاری کنید.',
            )}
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
                <strong dir="auto">{orderName(item, fa, ui)}</strong>
                <small>
                  <bdi>#{item.id}</bdi> · <DateLabel value={item.createdAt} fa={fa} />
                </small>
              </span>
              <bdi className="account-price">
                {item.paymentCurrency !== item.baseCurrency && item.paymentMinor ? (
                  <LocalAmount item={item} fa={fa} />
                ) : (
                  ui.money(item.price, item.baseCurrency)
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
  const ui = useSite()
  const date = new Date(value).toLocaleString(ui.format, {
    dateStyle: 'medium',
    ...(time && { timeStyle: 'short' }),
  })
  return <time dateTime={value}>{date}</time>
}

function Status({ status, fa }) {
  const ui = useSite()
  const labels = {
    paused: ui.t('Paused', 'متوقف شده'),
    accepted: ui.t('Accepted', 'پذیرفته شده'),
    submitted: ui.t('Submitted', 'ثبت شده'),
    in_progress: ui.t('In progress', 'در حال ترجمه'),
    completed: ui.t('Completed', 'تکمیل شده'),
    cancelled: ui.t('Cancelled', 'لغو شده'),
  }
  return <span className={'account-status ' + status}>{labels[status]}</span>
}

function Order({ item, fa, openProposal }) {
  const ui = useSite()
  return (
    <>
      <dl className="account-specs">
        <div>
          <dt>{ui.t('Translation', 'زبان ترجمه')}</dt>
          <dd>{ui.pair(item)}</dd>
        </div>
        <div>
          <dt>{ui.t('Plan', 'طرح')}</dt>
          <dd>{ui.plan(item.plan)}</dd>
        </div>
        {item.words > 0 && (
          <div>
            <dt>{ui.t('Words', 'تعداد کلمات')}</dt>
            <dd>{item.words.toLocaleString(ui.format)}</dd>
          </div>
        )}
      </dl>
      <OrderTerms item={item} fa={fa} openProposal={openProposal} />
      {item.notes && (
        <div className="account-notes">
          <strong>
            {item.proposalId
              ? ui.t('Scope and terms', 'شرح سفارش و شرایط')
              : ui.t('Your notes', 'یادداشت شما')}
          </strong>
          <p dir="auto">{item.notes}</p>
        </div>
      )}
      {item.paymentCurrency !== item.baseCurrency && (
        <p>
          {ui.t('Base price', 'قیمت پایه')} ·{' '}
          <bdi dir="ltr">
            {item.price.toLocaleString(ui.expanded ? ui.format : 'en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
              useGrouping: false,
            })}{' '}
            {item.baseCurrency}
          </bdi>{' '}
          ·{' '}
          {item.paymentMinor ? (
            <LocalAmount item={item} fa={fa} />
          ) : (
            <>
              {ui.t('Payment currency', 'ارز پرداخت')} <bdi>{item.paymentCurrency}</bdi>
            </>
          )}
        </p>
      )}
      <div className="account-payment">
        <span>
          <PaymentStatus item={item} fa={fa} />
        </span>
        <a className="link" href={'#account/payment/' + item.id}>
          {ui.t('Payment details', 'جزئیات پرداخت')}
        </a>
        <a className="link" href={'#account/tickets/new/' + item.id}>
          <MessageSquareText size={16} /> {ui.t('Get order support', 'پشتیبانی سفارش')}
        </a>
      </div>
      <div className="account-actions">
        {!!item.hasSource && (
          <a className="btn secondary" href={'/api/orders/' + item.id + '/file'} download>
            <Download size={17} /> {ui.t('Download original', 'دانلود فایل اصلی')}
          </a>
        )}
        {!item.purgedAt && item.deliveryName && (
          <a className="btn" href={'/api/orders/' + item.id + '/delivery'} download>
            <Download size={17} /> {ui.t('Download translation', 'دانلود ترجمه')}
          </a>
        )}
      </div>
    </>
  )
}

function Profile({ user, setUser, fa }) {
  const ui = useSite()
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
      setError(ui.error(err))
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
        {ui.t('Full name', 'نام و نام خانوادگی')}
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
        {ui.t('Email address', 'ایمیل')}
        <input dir="ltr" readOnly type="email" autoComplete="email" value={user.email} />
      </label>
      <label className="field">
        {ui.t('Phone number (optional)', 'شماره تماس (اختیاری)')}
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
        {ui.t('Email language', 'زبان ایمیل')}
        <select
          name="mailLanguage"
          disabled={busy}
          value={mailLanguage}
          onChange={(e) => setMailLanguage(e.target.value)}
        >
          {Object.entries(siteLanguages).map(([code, label]) => (
            <option key={code} value={code} lang={localeTag(code)} dir="auto">
              {label}
            </option>
          ))}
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
        {ui.t(
          'Email me about orders, payments, proposals and tickets when email notifications are available.',
          'در صورت فعال بودن سرویس ایمیل، تغییرات سفارش، پرداخت، درخواست سفارشی و تیکت را به من اطلاع دهید.',
        )}
      </label>
      {error && (
        <p className="account-error" role="alert">
          {fa ? 'ذخیره تغییرات انجام نشد. دوباره تلاش کنید.' : error}
        </p>
      )}
      <div className="account-actions">
        <button className="btn" disabled={busy || !name.trim()}>
          {busy ? ui.t('Saving…', 'در حال ذخیره…') : ui.t('Save changes', 'ذخیره تغییرات')}
        </button>
        {saved && (
          <span role="status">
            <Check size={17} /> {ui.t('Changes saved', 'تغییرات ذخیره شد')}
          </span>
        )}
      </div>
    </form>
  )
}
