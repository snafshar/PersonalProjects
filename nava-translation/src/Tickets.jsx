import { useSite } from './Locale'
import React, { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Mail,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { api } from './api'
import { orderName } from './OrderTerms'
import './Tickets.css'

const labels = {
  general: ['General', 'عمومی'],
  order: ['Translation order', 'سفارش ترجمه'],
  payment: ['Payment', 'پرداخت'],
  payment_link: ['Payment link', 'لینک پرداخت'],
  normal: ['Normal', 'عادی'],
  urgent: ['Urgent', 'فوری'],
  open: ['Open', 'باز'],
  answered: ['Answered', 'پاسخ داده شده'],
  closed: ['Closed', 'بسته شده'],
}
const label = (key, ui) => (labels[key] ? ui.t(...labels[key]) : key)
const count = (n, ui) => n.toLocaleString(ui.format)
const uniqueId = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const searchText = (s) =>
  s
    .toLowerCase()
    .replace(/[۰-۹٠-٩]/g, (d) => d.charCodeAt(0) % 16)
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .trim()

// While browsing other account tabs fetch only the unread count.
export function useTicketCount(tab) {
  const [unread, setUnread] = useState(0)
  const inboxOpen = tab === 'tickets'
  useEffect(() => {
    if (inboxOpen) return
    let active = true,
      inFlight = false
    async function load() {
      if (document.hidden || inFlight) return
      inFlight = true
      try {
        const data = await api('/tickets/unread')
        if (active) setUnread(data.unread)
      } catch {
        // Keep the last known badge. The inbox displays any connection errors.
      } finally {
        inFlight = false
      }
    }
    load()
    const timer = setInterval(load, 60000)
    document.addEventListener('visibilitychange', load)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [inboxOpen])
  return [unread, setUnread]
}

function useRead(item, staff, onRead) {
  const done = useEffectEvent(onRead)
  useEffect(() => {
    if (!item?.unread) return
    let active = true,
      reading = false
    async function read() {
      if (document.hidden || reading) return
      reading = true
      try {
        await api((staff ? '/admin' : '') + '/tickets/' + item.id + '/read', { revision: item.revision })
        if (active) done(item)
      } catch {
        reading = false // Keep the badge until this revision is acknowledged.
      }
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', read)
    }
  }, [item, staff])
}

function Time({ value, fa }) {
  const ui = useSite()
  return (
    <time dateTime={value}>
      {new Date(value).toLocaleString(ui.format, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })}
    </time>
  )
}
function Status({ item, fa }) {
  const ui = useSite()
  return <span className={'ticket-status ' + item.status}>{label(item.status, ui)}</span>
}

function Inbox({ tickets, fa, go, query, setQuery, filter, setFilter }) {
  const ui = useSite()
  const t = ui.t
  if (!tickets.length)
    return (
      <div className="account-card account-empty">
        <span>
          <MessageSquareText size={30} />
        </span>
        <h2>{t('No tickets yet', 'هنوز تیکتی ندارید')}</h2>
        <p>
          {t(
            'Open a ticket to ask our team about a translation, payment or your account.',
            'برای پرسش درباره ترجمه، پرداخت یا حساب خود یک تیکت ارسال کنید.',
          )}
        </p>
      </div>
    )
  const rows = tickets.filter((ticket) => {
    if (filter && !(filter === 'unread' ? ticket.unread : ticket.status === filter)) return false
    if (!query.trim()) return true
    return [
      '#' + ticket.id,
      ticket.subject,
      ticket.orderId ? '#' + ticket.orderId : '',
      ...ticket.messages.map((m) => m.body),
    ].some((value) => searchText(value).includes(searchText(query)))
  })
  return (
    <>
      <div className="ticket-tools">
        <label>
          <Search size={18} />
          <input
            type="search"
            aria-label={t('Search tickets', 'جستجوی تیکت‌ها')}
            placeholder={t('Search by message, subject or number', 'جستجوی پیام، موضوع یا شماره')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label={t('Filter tickets', 'فیلتر تیکت‌ها')}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">{t('All tickets', 'همه تیکت‌ها')}</option>
          <option value="unread">{t('Unread', 'خوانده نشده')}</option>
          {['open', 'answered', 'closed'].map((status) => (
            <option key={status} value={status}>
              {label(status, ui)}
            </option>
          ))}
        </select>
      </div>
      <div className="account-card ticket-list">
        {rows.map((item) => (
          <button
            type="button"
            className={'ticket-row' + (item.unread ? ' unread' : '')}
            key={item.id}
            onClick={() => go('tickets/' + item.id)}
          >
            <span className="ticket-glyph">
              {item.unread ? <Mail size={21} /> : <MessageSquareText size={21} />}
            </span>
            <span className="ticket-name">
              <small>
                <bdi>#{item.id}</bdi> · {label(item.category, ui)}
                {item.orderId && (
                  <>
                    {' '}
                    · {t('Order', 'سفارش')} <bdi>#{item.orderId}</bdi>
                  </>
                )}
                {item.priority === 'urgent' && (
                  <b className="ticket-priority">{label(item.priority, ui)}</b>
                )}
              </small>
              <strong dir="auto">{item.subject}</strong>
              <span dir="auto">{item.messages.at(-1)?.body}</span>
            </span>
            <span className="ticket-meta">
              <span>
                {item.unread && <b>{t('Unread', 'خوانده نشده')}</b>}
                <Status {...{ item, fa }} />
              </span>
              <Time value={item.updatedAt} fa={fa} />
            </span>
            <ChevronRight className="ticket-next" size={18} />
          </button>
        ))}
        {!rows.length && (
          <div className="ticket-empty">
            <p>{t('No matching tickets.', 'تیکتی یافت نشد.')}</p>
            <button
              className="link"
              onClick={() => {
                setFilter('')
                setQuery('')
              }}
            >
              {t('Clear filters', 'حذف فیلترها')}
            </button>
          </div>
        )}
      </div>
    </>
  )
}

function Summary({ item, fa, person, openOrder }) {
  const ui = useSite()
  const t = ui.t
  return (
    <>
      <div className="ticket-id">
        <bdi>#{item.id}</bdi> · {label(item.category, ui)}
        <Status {...{ item, fa }} />
        {item.priority === 'urgent' && <b className="ticket-priority">{label(item.priority, ui)}</b>}
      </div>
      <h2 dir="auto">{item.subject}</h2>
      {person && (
        <p>
          <bdi>{person.name}</bdi> · <bdi>{person.email}</bdi>
          {person.phone && (
            <>
              {' '}
              · <bdi>{person.phone}</bdi>
            </>
          )}
        </p>
      )}
      <div className="ticket-info">
        <span>
          <Clock3 size={15} />
          <Time value={item.createdAt} fa={fa} />
        </span>
        {item.orderId &&
          (openOrder ? (
            <button className="link" onClick={() => openOrder(item.orderId)}>
              {t('Open order', 'مشاهده سفارش')} <bdi>#{item.orderId}</bdi>
            </button>
          ) : (
            <a className="link" href={'#account/payment/' + item.orderId}>
              {t('Payment details for order', 'جزئیات پرداخت سفارش')} <bdi>#{item.orderId}</bdi>
            </a>
          ))}
      </div>
      <div className="ticket-conversation" role="log" aria-label={t('Conversation', 'گفتگو')}>
        {item.messages.map((m) => (
          <div key={m.id} className={'ticket-message ' + m.role}>
            <div>
              <strong>
                {m.role === 'support'
                  ? t('Nava support', 'پشتیبانی نوا')
                  : person?.name || t('You', 'شما')}
              </strong>
              <Time value={m.createdAt} fa={fa} />
            </div>
            <p dir="auto">{m.body}</p>
          </div>
        ))}
      </div>
    </>
  )
}

function Priority({ fa, value, onChange, disabled }) {
  const ui = useSite()
  return (
    <label className="field">
      {ui.t('Priority', 'اولویت')}
      <select
        name="priority"
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {['normal', 'urgent'].map((key) => (
          <option key={key} value={key}>
            {label(key, ui)}
          </option>
        ))}
      </select>
    </label>
  )
}

function Message({ fa, caption, value, onChange, busy, reply = false, staff = false }) {
  const ui = useSite()
  const t = ui.t
  return (
    <div className="ticket-text">
      <label className="field">
        {caption}
        <textarea
          dir="auto"
          name="body"
          rows={reply ? 3 : 5}
          maxLength={4000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={busy}
          required={!staff}
        />
      </label>
      <div>
        <small>
          <ShieldCheck size={16} />
          {staff
            ? t(
                'Assign payment links only in Payments.',
                'لینک پرداخت را فقط در بخش پرداخت‌ها ثبت کنید.',
              )
            : t(
                'Keep passwords, card details and verification codes private.',
                'رمز عبور، اطلاعات کارت و کدهای تأیید را ارسال نکنید.',
              )}
        </small>
        <small dir="ltr">
          {count(value.length, ui)} / {count(4000, ui)}
        </small>
      </div>
    </div>
  )
}

export function StaffTicket({ item, person, fa, busy, save, openOrder, refresh }) {
  const ui = useSite()
  const t = ui.t
  const [body, setBody] = useState('')
  const [changes, setChanges] = useState({})
  const [requestId, setRequestId] = useState(uniqueId)
  useRead(item, true, () => {
    if (!busy) refresh()
  })
  const status = changes.status ?? (body.trim() ? 'answered' : item.status)
  const priority = changes.priority ?? item.priority
  const canAnswer = Boolean(body.trim()) || item.messages.at(-1)?.role === 'support'
  const valid =
    (status !== 'answered' || canAnswer) &&
    (body.trim() || priority !== item.priority || status !== item.status)
  function change(fields) {
    setChanges({ ...changes, ...fields })
    setRequestId(uniqueId())
  }
  async function submit(event) {
    event.preventDefault()
    if (busy || !valid) return
    const ok = await save(
      'tickets/' + item.id,
      { revision: item.revision, requestId, status, priority, ...(body.trim() && { body }) },
      'POST',
    )
    if (ok) {
      setBody('')
      setChanges({})
      setRequestId(uniqueId())
    }
  }
  return (
    <div className="ctl-box ctl-editor ticket-thread">
      <Summary {...{ item, person, fa, openOrder }} />
      <form onSubmit={submit}>
        <Message
          fa={fa}
          caption={t('Reply', 'پاسخ')}
          value={body}
          onChange={(value) => {
            setBody(value)
            setRequestId(uniqueId())
          }}
          busy={busy}
          staff
          reply
        />
        <div className="ctl-pair">
          <label className="field">
            {t('Ticket status', 'وضعیت تیکت')}
            <select
              name="status"
              value={status}
              onChange={(e) => change({ status: e.target.value })}
              disabled={busy}
            >
              {['open', 'answered', 'closed'].map((key) => (
                <option key={key} value={key} disabled={key === 'answered' && !canAnswer}>
                  {label(key, ui)}
                </option>
              ))}
            </select>
          </label>
          <Priority
            fa={fa}
            value={priority}
            onChange={(value) => change({ priority: value })}
            disabled={busy}
          />
        </div>
        <button className="btn" disabled={busy || !valid}>
          <Check size={17} />
          {t('Save changes', 'ذخیره تغییرات')}
        </button>
      </form>
    </div>
  )
}

function TicketForm({ item, draft, edit, orders, fa, busy, submit, close, cancel }) {
  const ui = useSite()
  const t = ui.t
  const isClosed = item?.status === 'closed'
  const ready =
    draft.body.trim() &&
    (item || (draft.subject.trim() && (draft.category !== 'order' || draft.orderId)))
  return (
    <form
      className="account-form ticket-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) submit()
      }}
    >
      {!item && (
        <>
          <div className="ticket-pair">
            <label className="field">
              {t('Category', 'دسته‌بندی')}
              <select
                name="category"
                value={draft.category}
                onChange={(e) => edit({ category: e.target.value })}
                disabled={busy}
              >
                {['general', 'order', 'payment'].map((key) => (
                  <option key={key} value={key}>
                    {label(key, ui)}
                  </option>
                ))}
              </select>
            </label>
            <Priority
              fa={fa}
              value={draft.priority}
              onChange={(value) => edit({ priority: value })}
              disabled={busy}
            />
          </div>
          <label className="field">
            {t('Related order', 'سفارش مرتبط')}
            <select
              name="orderId"
              disabled={busy}
              value={draft.orderId}
              required={draft.category === 'order'}
              onChange={(e) => edit({ orderId: e.target.value })}
            >
              <option value="">
                {draft.category === 'order'
                  ? t('Choose an order', 'یک سفارش انتخاب کنید')
                  : t('No related order', 'بدون سفارش مرتبط')}
              </option>
              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  #{order.id} · {orderName(order, fa, ui)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t('Subject', 'موضوع')}
            <input
              dir="auto"
              name="subject"
              required
              maxLength={160}
              value={draft.subject}
              onChange={(e) => edit({ subject: e.target.value })}
              disabled={busy}
            />
          </label>
        </>
      )}
      {isClosed && (
        <p className="ticket-closed">
          {t(
            'This ticket is closed. Send a reply to reopen it.',
            'این تیکت بسته شده است. برای بازگشایی، پاسخ خود را ارسال کنید.',
          )}
        </p>
      )}
      <Message
        fa={fa}
        caption={item ? t('Your reply', 'پاسخ شما') : t('Message', 'پیام')}
        value={draft.body}
        onChange={(body) => edit({ body })}
        busy={busy}
        reply={!!item}
      />
      <div className="account-actions">
        <button className="btn" disabled={busy || !ready}>
          <Send size={16} />
          {busy
            ? t('Saving…', 'در حال ذخیره…')
            : !item
              ? t('Submit ticket', 'ارسال تیکت')
              : isClosed
                ? t('Reopen and reply', 'بازگشایی و ارسال پاسخ')
                : t('Send reply', 'ارسال پاسخ')}
        </button>
        {!item && (
          <button type="button" className="btn secondary" onClick={cancel} disabled={busy}>
            {t('Cancel', 'انصراف')}
          </button>
        )}
        {item && !isClosed && (
          <button type="button" className="btn secondary" disabled={busy} onClick={close}>
            <CheckCircle2 size={16} />
            {t('Close ticket', 'بستن تیکت')}
          </button>
        )}
      </div>
    </form>
  )
}

export default function Tickets({ fa, title, go, setUnread, route }) {
  const ui = useSite()
  const t = ui.t
  const [tickets, setTickets] = useState(null)
  const [orders, setOrders] = useState(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [sendError, setSendError] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [drafts, setDrafts] = useState({})
  const sequence = useRef(0)
  const creating = route.startsWith('new')
  const orderId = creating ? route.split('/')[1] || '' : ''
  const item = tickets?.find((ticket) => ticket.id === Number(route))
  const draft = drafts[route] || {
    body: '',
    subject: '',
    category: orderId ? 'order' : 'general',
    priority: 'normal',
    orderId,
  }
  const edit = (fields) => {
    const requestId = uniqueId()
    setDrafts((prev) => ({ ...prev, [route]: { ...draft, ...fields, requestId } }))
    setSendError(null)
  }
  const clearDraft = () =>
    setDrafts((prev) => {
      const next = { ...prev }
      delete next[route]
      return next
    })
  const back = () => go('tickets')

  // A delayed read response must not replace a more recent reply or close.
  async function load() {
    const request = ++sequence.current
    setLoading(true)
    try {
      const [inbox, related] = await Promise.all([api('/tickets'), creating ? api('/orders') : null])
      if (request !== sequence.current) return
      setTickets(inbox.tickets)
      if (related) setOrders(related.orders)
      setLoadError(false)
    } catch {
      if (request === sequence.current) setLoadError(true)
    } finally {
      if (request === sequence.current) setLoading(false)
    }
  }
  const reload = useEffectEvent(() => {
    if (!loading && !busy && !document.hidden) load()
  })
  useEffect(() => {
    load()
    const timer = setInterval(reload, 45000)
    document.addEventListener('visibilitychange', reload)
    return () => {
      ++sequence.current
      clearInterval(timer)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [creating])
  useEffect(() => {
    setSendError(null)
  }, [route])
  useEffect(() => {
    if (tickets) setUnread(tickets.filter((row) => row.unread).length)
  }, [tickets, setUnread])
  useRead(item, false, (seen) => {
    setTickets((prev) =>
      prev.map((row) =>
        row.id === seen.id && row.revision === seen.revision ? { ...row, unread: false } : row,
      ),
    )
  })

  async function send(close = false) {
    if (busy) return
    ++sequence.current
    setLoading(false)
    setBusy(true)
    setSendError(null)
    const source = location.hash
    try {
      const { ticket } = item
        ? await api('/tickets/' + item.id + (close ? '/close' : '/messages'), {
            revision: item.revision,
            ...(!close && { body: draft.body, requestId: draft.requestId }),
          })
        : await api('/tickets', {
            ...draft,
            language: ui.lang,
            orderId: draft.orderId ? Number(draft.orderId) : undefined,
          })
      setTickets((prev) => [ticket, ...prev.filter((row) => row.id !== ticket.id)])
      if (!close) clearDraft()
      if (!item && source === location.hash) {
        setQuery('')
        setFilter('')
        go('tickets/' + ticket.id)
      }
    } catch (e) {
      if (source === location.hash) setSendError(e)
      if (e.status === 409) load()
    } finally {
      setBusy(false)
    }
  }
  const refresh = t('Refresh', 'به‌روزرسانی')
  const newTicket = t('New ticket', 'تیکت جدید')
  const missingOrder = creating && orderId && orders && !orders.some((row) => row.id === Number(orderId))
  const ready = tickets && (!creating || orders)
  return (
    <>
      <div className="account-heading ticket-heading">
        <h1>{title}</h1>
        <button
          className="account-reload"
          aria-label={refresh}
          title={refresh}
          onClick={load}
          disabled={loading || busy}
        >
          <RefreshCw size={17} />
        </button>
        {!route && (
          <button className="btn" onClick={() => go('tickets/new')}>
            <Plus size={17} />
            {newTicket}
          </button>
        )}
      </div>
      {route && (
        <button className="link ticket-back" onClick={back} disabled={busy}>
          <ArrowLeft size={16} />
          {t('Back to tickets', 'بازگشت به تیکت‌ها')}
        </button>
      )}
      {loadError && (
        <p role="alert" className="account-error">
          {t(
            'Could not load the latest changes. Refresh to try again.',
            'دریافت اطلاعات ناموفق بود. دوباره به‌روزرسانی کنید.',
          )}
        </p>
      )}
      {!ready && loading && <p role="status">{t('Loading…', 'در حال بارگذاری…')}</p>}
      {ready &&
        (!route ? (
          <Inbox {...{ tickets, fa, go, query, setQuery, filter, setFilter }} />
        ) : (!item && !creating) || missingOrder ? (
          <p role="alert" className="account-error">
            {missingOrder
              ? t('Order not found.', 'سفارش پیدا نشد.')
              : t('Ticket not found.', 'تیکت پیدا نشد.')}
          </p>
        ) : (
          <article className="account-card account-create ticket-thread">
            {item ? <Summary {...{ item, fa }} /> : <h2>{newTicket}</h2>}
            <TicketForm
              {...{ item, draft, edit, orders, fa, busy }}
              submit={() => send()}
              close={() => send(true)}
              cancel={() => {
                clearDraft()
                back()
              }}
            />
            {sendError && (
              <p role="alert" className="account-error">
                {sendError.status === 409
                  ? t(
                      'The conversation changed. Review the latest replies before trying again. Your draft is saved here.',
                      'گفتگو تغییر کرده است. پیش از تلاش دوباره، پیام‌های جدید را بررسی کنید. متن شما در این صفحه حفظ شده است.',
                    )
                  : fa
                    ? 'ثبت تغییرات انجام نشد. دوباره تلاش کنید.'
                    : ui.error(sendError)}
              </p>
            )}
          </article>
        ))}
    </>
  )
}
