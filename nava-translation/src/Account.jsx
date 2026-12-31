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
}) {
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
              >
                <Icon size={19} />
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
          {tab === 'orders' || tab === 'tickets' ? (
            <Records openProposal={openProposal} type={tab} title={title} go={go} fa={fa} />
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

function Records({ type, title, go, fa, openProposal }) {
  const orders = type === 'orders'
  const [records, setRecords] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [active, setActive] = useState(null)
  useEffect(() => {
    if (!loading) return
    let cancelled = false
    setError('')
    api('/' + type)
      .then((data) => {
        if (!cancelled) setRecords(data[type])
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
  }, [type, loading])

  const EmptyIcon = orders ? Files : MessageSquareText
  const refresh = fa ? 'به‌روزرسانی' : 'Refresh'
  const add = orders ? (fa ? 'سفارش جدید' : 'New order') : fa ? 'تیکت جدید' : 'New ticket'
  function updateTicket(ticket) {
    setLoading(false)
    setError('')
    setCreating(false)
    setRecords((previous) => [ticket, ...previous.filter((item) => item.id !== ticket.id)])
    setActive(ticket.id)
  }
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
        {!creating && (
          <button
            className="btn"
            disabled={!orders && !records}
            onClick={() => (orders ? go('new') : setCreating(true))}
          >
            <Plus size={17} /> {add}
          </button>
        )}
      </div>
      {error && (
        <p className="account-error" role="alert">
          {fa ? 'اطلاعات بارگذاری نشد. دوباره تلاش کنید.' : error}
        </p>
      )}
      {loading && !records && <p role="status">{fa ? 'در حال بارگذاری…' : 'Loading…'}</p>}
      {creating && (
        <div className="account-card account-create">
          <h2>{add}</h2>
          <TicketForm fa={fa} cancel={() => setCreating(false)} save={updateTicket} />
        </div>
      )}
      {!creating && records?.length === 0 && (
        <div className="account-card account-empty">
          <span>
            <EmptyIcon size={30} strokeWidth={1.6} />
          </span>
          <h2>
            {orders
              ? fa
                ? 'هنوز سفارشی ندارید'
                : 'No orders yet'
              : fa
                ? 'هنوز تیکتی ندارید'
                : 'No tickets yet'}
          </h2>
          <p>
            {orders
              ? fa
                ? 'برای شروع، یک سفارش جدید ایجاد و فایل خود را بارگذاری کنید.'
                : 'Start a new order to upload your document and get a quote.'
              : fa
                ? 'اگر سؤالی دارید، یک تیکت برای پشتیبانی ارسال کنید.'
                : 'Open a ticket to ask our team about a translation or your account.'}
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
                {orders ? <FileText size={22} /> : <MessageSquareText size={22} />}
              </span>
              <span className="account-name">
                <strong dir="auto">{orders ? orderName(item, fa) : item.subject}</strong>
                <small>
                  <bdi>#{item.id}</bdi> · <DateLabel value={item.createdAt} fa={fa} />
                </small>
              </span>
              {orders && <bdi className="account-price">${item.price.toFixed(2)}</bdi>}
              <Status status={item.status} fa={fa} />
              <ChevronDown className="account-caret" size={18} />
            </button>
            {active === item.id && (
              <div className="account-details">
                {orders ? (
                  <Order item={item} fa={fa} openProposal={openProposal} />
                ) : (
                  <Thread item={item} fa={fa} save={updateTicket} />
                )}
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
    submitted: fa ? 'ثبت شده' : 'Submitted',
    in_progress: fa ? 'در حال ترجمه' : 'In progress',
    completed: fa ? 'تکمیل شده' : 'Completed',
    cancelled: fa ? 'لغو شده' : 'Cancelled',
    open: fa ? 'باز' : 'Open',
    answered: fa ? 'پاسخ داده شده' : 'Answered',
    closed: fa ? 'بسته شده' : 'Closed',
  }
  return <span className={'account-status ' + status}>{labels[status]}</span>
}

function Order({ item, fa, openProposal }) {
  const enFa = fa ? 'انگلیسی به فارسی' : 'English to Persian'
  const faEn = fa ? 'فارسی به انگلیسی' : 'Persian to English'
  return (
    <>
      <dl className="account-specs">
        <div>
          <dt>{fa ? 'زبان ترجمه' : 'Translation'}</dt>
          <dd>{item.direction === 'en-fa' ? enFa : faEn}</dd>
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
      <div className="account-payment">
        <span>
          <PaymentStatus item={item} fa={fa} />
        </span>
        <a className="link" href={'#account/payment/' + item.id}>
          {fa ? 'جزئیات پرداخت' : 'Payment details'}
        </a>
        {item.paymentStatus === 'unpaid' && item.status !== 'cancelled' && item.paymentUrl && (
          <a href={item.paymentUrl} className="btn" target="_blank" rel="noopener noreferrer">
            {fa ? 'پرداخت' : 'Pay now'}
          </a>
        )}
      </div>
      <div className="account-actions">
        {!!item.hasSource && (
          <a className="btn secondary" href={'/api/orders/' + item.id + '/file'} download>
            <Download size={17} /> {fa ? 'دانلود فایل اصلی' : 'Download original'}
          </a>
        )}
        {item.deliveryName && (
          <a className="btn" href={'/api/orders/' + item.id + '/delivery'} download>
            <Download size={17} /> {fa ? 'دانلود ترجمه' : 'Download translation'}
          </a>
        )}
      </div>
    </>
  )
}

function Thread({ item, fa, save }) {
  return (
    <>
      {item.messages.map((message, index) => (
        <div key={index} className={'account-message ' + message.role}>
          <strong>
            {message.role === 'support' ? (fa ? 'پشتیبانی نوا' : 'Nava support') : fa ? 'شما' : 'You'}
          </strong>
          <DateLabel value={message.createdAt} fa={fa} time />
          <p dir="auto">{message.body}</p>
        </div>
      ))}
      <TicketForm fa={fa} ticket={item} save={save} />
    </>
  )
}

function TicketForm({ fa, ticket, cancel, save }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  async function send(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = ticket
        ? await api('/tickets/' + ticket.id + '/messages', { body })
        : await api('/tickets', { subject, body })
      setBody('')
      save(result.ticket)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  const sendReply =
    ticket?.status === 'closed'
      ? fa
        ? 'بازگشایی و ارسال پاسخ'
        : 'Reopen and reply'
      : fa
        ? 'ارسال پاسخ'
        : 'Send reply'
  return (
    <form className="account-form" onSubmit={send}>
      {!ticket && (
        <label className="field">
          {fa ? 'موضوع' : 'Subject'}
          <input
            dir="auto"
            required
            disabled={busy}
            maxLength={160}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        </label>
      )}
      <label className="field">
        {ticket ? (fa ? 'پاسخ شما' : 'Your reply') : fa ? 'پیام' : 'Message'}
        <textarea
          dir="auto"
          rows={ticket ? 3 : 5}
          required
          disabled={busy}
          maxLength={4000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      </label>
      {error && (
        <p className="account-error" role="alert">
          {fa ? 'پیام ارسال نشد. دوباره تلاش کنید.' : error}
        </p>
      )}
      <div className="account-actions">
        <button className="btn" disabled={busy || !body.trim() || (!ticket && !subject.trim())}>
          {busy
            ? fa
              ? 'در حال ارسال…'
              : 'Sending…'
            : ticket
              ? sendReply
              : fa
                ? 'ارسال تیکت'
                : 'Submit ticket'}
        </button>
        {cancel && (
          <button className="btn secondary" type="button" disabled={busy} onClick={cancel}>
            {fa ? 'انصراف' : 'Cancel'}
          </button>
        )}
      </div>
    </form>
  )
}

function Profile({ user, setUser, fa }) {
  const [name, setName] = useState(user.name)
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
      const response = await api('/me', { name, phone }, 'PATCH')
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
