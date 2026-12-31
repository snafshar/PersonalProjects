import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  CircleX,
  Clock3,
  CreditCard,
  ExternalLink,
  FileText,
  History,
  Printer,
  RefreshCw,
  ShieldCheck,
  Ticket,
} from 'lucide-react'
import { planName } from '../shared/rates'
import OrderTerms, { orderName } from './OrderTerms'
import { api } from './api'
import './Payment.css'

const copy = {
  assigned: ['Payment link assigned', 'لینک پرداخت ثبت شد'],
  replaced: ['Payment link replaced', 'لینک پرداخت تغییر کرد'],
  removed: ['Payment link removed', 'لینک پرداخت حذف شد'],
  reported: ['Payment reported for review', 'پرداخت برای بررسی اعلام شد'],
  rejected: ['Payment could not be verified', 'پرداخت تأیید نشد'],
  paid: ['Payment confirmed', 'پرداخت تأیید شد'],
  refunded: ['Full refund confirmed', 'بازپرداخت کامل تأیید شد'],
  cancelled: ['Order cancelled', 'سفارش لغو شد'],
  reopened: ['Order reopened', 'سفارش دوباره باز شد'],
}
export function PaymentHistory({ events, fa }) {
  if (!events?.length) return null
  return (
    <details className="payment-history">
      <summary>
        <History size={17} />
        {fa ? 'سوابق پرداخت' : 'Payment history'}
      </summary>
      <ol>
        {events.map(({ kind, createdAt }, i) => (
          <li key={i}>
            <span>{copy[kind]?.[fa ? 1 : 0] || kind}</span>
            <time dateTime={createdAt}>
              {new Date(createdAt).toLocaleString(fa ? 'fa-IR' : 'en-US', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>
          </li>
        ))}
      </ol>
    </details>
  )
}
export function PaymentStatus({ item, fa }) {
  if (item.paymentStatus === 'paid') return fa ? 'پرداخت شده' : 'Paid'
  if (item.paymentStatus === 'refunded') return fa ? 'بازپرداخت شده' : 'Refunded'
  if (item.status === 'cancelled') return fa ? 'لغو شده' : 'Cancelled'
  if (item.paymentReportedAt) return fa ? 'در حال بررسی پرداخت' : 'Payment under review'
  if (item.paymentNote) return fa ? 'نیاز به پیگیری' : 'Action required'
  return item.paymentHost || item.paymentUrl
    ? fa
      ? 'در انتظار پرداخت'
      : 'Awaiting payment'
    : fa
      ? 'در انتظار لینک'
      : 'Awaiting link'
}

function PaymentActions({ data, fa, busy, run }) {
  const { order: item, ticketId } = data
  const t = (en, ir) => (fa ? ir : en)
  const [reference, setReference] = useState('')
  const [report, setReport] = useState(false)
  const settled = item.paymentStatus !== 'unpaid'
  const cancelled = item.status === 'cancelled'
  const paid = item.paymentStatus === 'paid'
  const pending = !!item.paymentReportedAt
  const Icon = settled ? BadgeCheck : cancelled ? CircleX : pending ? Clock3 : CreditCard
  const path = '/orders/' + item.id
  const providerRef = paid ? item.paymentReference : item.refundReference
  const date = paid ? item.paidAt : item.refundedAt
  const ticket = ticketId && '#account/tickets/' + ticketId
  return (
    <>
      <div className={'pay-icon ' + (settled ? 'settled' : '')}>
        <Icon size={26} />
      </div>
      <h2 role="status">
        <PaymentStatus item={item} fa={fa} />
      </h2>
      {settled ? (
        <>
          <p>
            {paid
              ? t(
                  'Nava has confirmed your payment. Keep this record for your order.',
                  'پرداخت شما توسط نوا تأیید شد. این رسید را نگه دارید.',
                )
              : t(
                  'Nava has confirmed a full refund. Your bank may take time to post it.',
                  'بازپرداخت کامل تأیید شد. واریز توسط بانک ممکن است زمان ببرد.',
                )}
          </p>
          <div className="pay-record">
            <b>{paid ? t('Payment receipt', 'رسید پرداخت') : t('Refund record', 'رسید بازپرداخت')}</b>
            <span dir="ltr">${item.price.toFixed(2)} USD</span>
            {providerRef && (
              <span>
                {t('Reference', 'شناسه')} · <bdi>{providerRef}</bdi>
              </span>
            )}
            {date && (
              <time dateTime={date}>
                {new Date(date).toLocaleString(fa ? 'fa-IR' : 'en-US', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            )}
          </div>
          <button className="btn secondary" onClick={() => window.print()}>
            <Printer size={16} />
            {t('Print receipt', 'چاپ رسید')}
          </button>
        </>
      ) : cancelled ? (
        <p>
          {t(
            'Payment is closed for this order. Contact support if you were charged.',
            'پرداخت این سفارش بسته شده است. در صورت کسر وجه با پشتیبانی تماس بگیرید.',
          )}
        </p>
      ) : pending ? (
        <>
          <p>
            {t(
              'We received your reference and will check it with the payment provider. Please do not pay again.',
              'شناسه پرداخت شما دریافت شد و با درگاه بررسی می‌شود. از پرداخت مجدد خودداری کنید.',
            )}
          </p>
          <div className="pay-record">
            {t('Your reference', 'شناسه شما')}
            <bdi>{item.paymentReport}</bdi>
          </div>
        </>
      ) : (
        <>
          {item.paymentNote && (
            <div className="pay-review-note">
              <b>{t('Message from support', 'پیام پشتیبانی')}</b>
              <p dir="auto">{item.paymentNote}</p>
            </div>
          )}
          {item.paymentHost ? (
            <>
              {!report && (
                <>
                  <p>
                    {t(
                      'Check the payee and amount on',
                      'مبلغ و نام دریافت‌کننده را در این درگاه بررسی کنید',
                    )}{' '}
                    <bdi dir="ltr">{item.paymentHost}</bdi>
                  </p>
                  <a
                    className="btn"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={'/api' + path + '/pay/' + item.revision}
                  >
                    {t('Pay now', 'پرداخت')}
                    <ExternalLink size={17} />
                  </a>
                  <small>
                    {t(
                      'If you already paid, send your transaction reference below and wait for confirmation.',
                      'اگر پرداخت کرده‌اید شناسه تراکنش را ارسال کرده و منتظر تأیید بمانید.',
                    )}
                  </small>
                  <button className="link" onClick={() => setReport(true)}>
                    {t('I already paid', 'پرداخت کرده‌ام')}
                  </button>
                </>
              )}
              {report && (
                <form
                  className="report-form"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (reference.trim() && !busy)
                      await run(() =>
                        api(path + '/report', { revision: item.revision, reference: reference.trim() }),
                      )
                  }}
                >
                  <label className="field">
                    {t('Transaction reference', 'شناسه تراکنش')}
                    <input
                      name="reference"
                      dir="ltr"
                      autoComplete="off"
                      required
                      maxLength={100}
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                    />
                  </label>
                  <small>
                    {t(
                      'Use the reference on your payment receipt. Never enter card numbers, security codes or passwords.',
                      'فقط شناسه درج شده روی رسید را وارد کنید. شماره کارت، رمز یا کد امنیتی وارد نکنید.',
                    )}
                  </small>
                  <button disabled={busy || !reference.trim()} className="btn">
                    <ShieldCheck size={17} />
                    {t('Send for verification', 'ارسال برای تأیید')}
                  </button>
                  <button
                    disabled={busy}
                    className="link"
                    type="button"
                    onClick={() => setReport(false)}
                  >
                    {t('Cancel', 'انصراف')}
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              <p>
                {ticket
                  ? t(
                      'Your request is with support. The payment link will appear here once assigned.',
                      'درخواست شما برای پشتیبانی ارسال شد. لینک پرداخت پس از ثبت اینجا قرار می‌گیرد.',
                    )
                  : t(
                      'Your order is saved. Staff will assign a payment link for this exact amount.',
                      'سفارش ثبت شد. پشتیبانی لینک پرداخت همین مبلغ را اینجا قرار می‌دهد.',
                    )}
              </p>
              {ticket ? (
                <a className="btn secondary" href={ticket}>
                  <Ticket size={17} />
                  {t('View request #', 'مشاهده درخواست شماره ')}
                  {ticketId}
                </a>
              ) : (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const { ticket } = await api('/tickets', {
                        orderId: item.id,
                        category: 'payment_link',
                        language: fa ? 'fa' : 'en',
                      })
                      return { ...data, ticketId: ticket.id }
                    })
                  }
                >
                  <Ticket size={17} />
                  {t('Request payment link', 'درخواست لینک پرداخت')}
                </button>
              )}
            </>
          )}
        </>
      )}
      <PaymentHistory fa={fa} events={data.events} />
      {!ticket && (
        <a className="link pay-support" href={'#account/tickets/new/' + item.id}>
          {t('Contact support about this order', 'پشتیبانی این سفارش')} <ArrowUpRight size={15} />
        </a>
      )}
    </>
  )
}

export default function Payment({ id, fa }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const sequence = useRef(0)
  const t = (en, ir) => (fa ? ir : en)
  const item = data?.order
  const path = '/orders/' + id + '/payment'
  async function run(task, silent = false) {
    if (lock.current) return
    const token = ++sequence.current
    if (!silent) lock.current = true
    if (!silent) {
      setBusy(true)
      setError('')
    }
    try {
      const next = await task()
      if (token !== sequence.current) return
      setData(next)
      if (!silent) setError('')
    } catch (e) {
      if (token !== sequence.current) return
      if (e.status === 409) {
        try {
          setData(await api(path))
        } catch {
          setData(null)
        }
      }
      if (e.status === 404) setData(null)
      if (!silent)
        setError(
          fa
            ? e.status === 400
              ? 'فقط شناسه معتبر تراکنش را از روی رسید وارد کنید. اطلاعات کارت و رمز را ارسال نکنید.'
              : e.status === 409
                ? 'وضعیت سفارش تغییر کرده است. جزئیات را دوباره بررسی کنید.'
                : e.status === 404
                  ? 'سفارش یافت نشد.'
                  : 'درخواست انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.'
            : e.message,
        )
    } finally {
      if (!silent) {
        lock.current = false
        setBusy(false)
      }
    }
  }
  useEffect(() => {
    run(() => api(path))
    const check = () => {
      if (document.visibilityState === 'visible') run(() => api(path), true)
    }
    const timer = setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [id])
  return (
    <main className="pay-page">
      <div className="payment-wrap">
        <div className="payment-head">
          <a className="link" href="#account/orders">
            <ArrowLeft className="next-arrow" size={16} />
            {t('My orders', 'سفارش‌های من')}
          </a>
          <button className="link" disabled={busy} onClick={() => run(() => api(path))}>
            <RefreshCw size={15} />
            {t('Refresh', 'به‌روزرسانی')}
          </button>
        </div>
        <div className="payment-title">
          <h1>{t('Payment details', 'جزئیات پرداخت')}</h1>
          <span>
            {t('Order #', 'شماره سفارش ')}
            {id}
          </span>
        </div>
        {item ? (
          <div className="payment-layout">
            <section className="pay-card pay-info">
              <div className="pay-summary">
                <b>
                  <FileText size={19} />
                  <bdi>{orderName(item, fa)}</bdi>
                </b>
                <div>
                  {t('Plan', 'طرح')}
                  <b>{planName(item.plan, fa)}</b>
                </div>
                <div>
                  {t('Order total', 'مبلغ سفارش')}
                  <strong dir="ltr">
                    <span>${item.price.toFixed(2)}</span> USD
                  </strong>
                </div>
              </div>
              <OrderTerms item={item} fa={fa} />
            </section>
            <section className="pay-card pay-action">
              <PaymentActions key={item.revision} {...{ data, fa, busy, run }} />
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
            </section>
          </div>
        ) : error ? (
          <p role="alert" className="error">
            {error}
          </p>
        ) : (
          <p role="status">{t('Loading…', 'در حال بارگیری…')}</p>
        )}
      </div>
    </main>
  )
}
