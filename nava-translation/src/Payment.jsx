import { RespondToOffer, awaitingQuote } from './Requote'
import { pairLabel } from '../shared/languages'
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
import { orderUsdCents, paymentRoute } from '../shared/currency'
import { CurrencyPreference, LocalAmount, MethodName, RateTerms } from './Currency'
import OrderTerms, { orderName } from './OrderTerms'
import { api } from './api'
import './Payment.css'

const copy = {
  requested: ['Payment requested', 'درخواست پرداخت ثبت شد'],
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
        {events.map(({ kind, createdAt, currency, amountMinor, rate }, i) => (
          <li key={i}>
            <span>{copy[kind]?.[fa ? 1 : 0] || kind}</span>
            <time dateTime={createdAt}>
              {new Date(createdAt).toLocaleString(fa ? 'fa-IR' : 'en-US', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>
            {currency && (
              <div className="event-terms">
                {amountMinor ? (
                  <LocalAmount item={{ paymentCurrency: currency, paymentMinor: amountMinor }} fa={fa} />
                ) : (
                  <bdi>{currency}</bdi>
                )}
                {' · '}
                <MethodName currency={currency} fa={fa} />
                {!!amountMinor && currency !== 'USD' && (
                  <div>
                    <RateTerms {...{ currency, rate, fa }} />
                  </div>
                )}
              </div>
            )}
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
  if (item.offerStatus === 'pending')
    return fa ? 'در انتظار تأیید برآورد جدید' : 'Estimate needs approval'
  if (item.offerStatus === 'declined') return fa ? 'برآورد رد شد' : 'Estimate declined'
  if (item.paymentReportedAt) return fa ? 'در حال بررسی پرداخت' : 'Payment under review'
  if (item.paymentNote) return fa ? 'نیاز به پیگیری' : 'Action required'
  if (!item.paymentHost && !item.paymentUrl && item.paymentCurrency && item.paymentCurrency !== 'USD')
    return fa ? 'در انتظار اعلام مبلغ' : 'Awaiting local quote'
  return item.paymentHost || item.paymentUrl
    ? fa
      ? 'در انتظار پرداخت'
      : 'Awaiting payment'
    : fa
      ? 'در انتظار لینک'
      : 'Awaiting link'
}

function LockedTerms({ item, fa }) {
  const currency = item.paymentCurrency || 'USD'
  return (
    <>
      <LocalAmount item={item} fa={fa} />
      <span>
        <MethodName {...{ currency, fa }} />
      </span>
      {currency !== 'USD' && (
        <small>
          <RateTerms currency={currency} rate={item.paymentRate} fa={fa} />
        </small>
      )}
    </>
  )
}

function RequestPayment({ data, fa, busy, run, ticket }) {
  const { order: item, currencies, ticketId } = data
  const t = (en, ir) => (fa ? ir : en)
  const current = item.paymentCurrency || 'USD'
  const [currency, setCurrency] = useState(current)
  const changed = currency !== current
  function request() {
    run(() =>
      api('/orders/' + item.id + '/currency', {
        currency,
        revision: item.revision,
        language: fa ? 'fa' : 'en',
      }),
    )
  }

  return (
    <>
      <CurrencyPreference
        value={currency}
        onChange={setCurrency}
        fa={fa}
        currencies={currencies}
        usdCents={orderUsdCents(item.price)}
        disabled={busy}
      />
      {changed ? (
        <small>
          {t('Send your request to change your preferred currency from', 'برای تغییر ارز پرداخت از')}{' '}
          <bdi>{current}</bdi> {t('to', 'به')} <bdi>{currency}</bdi>
          {fa ? ' درخواست را ارسال کنید.' : '.'}
        </small>
      ) : (
        <small>
          {ticket
            ? t(
                'Your request is with support. Any payment link will appear here after review.',
                'درخواست شما برای پشتیبانی ارسال شد. لینک پرداخت در صورت تأیید اینجا نمایش داده می‌شود.',
              )
            : t(
                'Your order is saved. You can pay here once Nava assigns a link to this order.',
                'سفارش ثبت شد. پس از ثبت لینک توسط نوا می‌توانید از اینجا پرداخت کنید.',
              )}
        </small>
      )}
      {(!ticket || changed) && (
        <button className="btn" disabled={busy} onClick={request}>
          <Ticket size={17} />
          {currency === 'USD'
            ? t('Request payment link', 'درخواست لینک پرداخت')
            : t('Request local quote', 'درخواست قیمت به ارز انتخابی')}
        </button>
      )}
      {ticket && (
        <a className="btn secondary" href={ticket}>
          <Ticket size={17} />
          {t('View request #', 'مشاهده درخواست شماره ')}
          {ticketId}
        </a>
      )}
    </>
  )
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
  const currency = item.paymentCurrency || 'USD'
  const paused =
    item.paymentHost &&
    (!item.paymentMinor ||
      item.paymentMethod !== paymentRoute(currency) ||
      !Object.hasOwn(data.currencies || { USD: '1' }, currency))
  return (
    <>
      <div className={'pay-icon ' + (settled ? 'settled' : '')}>
        <Icon size={26} />
      </div>
      <h2 role="status">
        {paused ? t('Payment paused', 'پرداخت متوقف شده است') : <PaymentStatus item={item} fa={fa} />}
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
            <LockedTerms {...{ item, fa }} />
            {!paid && item.paymentReference && (
              <span>
                {t('Original payment', 'شناسه پرداخت اولیه')} · <bdi>{item.paymentReference}</bdi>
              </span>
            )}
            {providerRef && (
              <span>
                {paid ? t('Reference', 'شناسه') : t('Refund reference', 'شناسه بازپرداخت')} ·{' '}
                <bdi>{providerRef}</bdi>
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
            <LockedTerms {...{ item, fa }} />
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
              <div className="pay-record">
                <b>{t('Quoted amount', 'مبلغ اعلام‌شده برای پرداخت')}</b>
                <LockedTerms {...{ item, fa }} />
              </div>
              {!report && (
                <>
                  {paused ? (
                    <p>
                      {t(
                        'This checkout is unavailable. Contact support for another payment option.',
                        'این روش در دسترس نیست. برای تغییر روش پرداخت با پشتیبانی تماس بگیرید.',
                      )}
                    </p>
                  ) : (
                    <>
                      <p>
                        {t(
                          'Verify the payee, currency and exact amount on',
                          'نام دریافت‌کننده، ارز و مبلغ دقیق را در این درگاه بررسی کنید',
                        )}{' '}
                        <bdi dir="ltr">{item.paymentHost}</bdi>
                      </p>
                      {currency === 'IRR' && (
                        <small>
                          {t(
                            'Domestic checkout uses rials. The toman amount is for reference only.',
                            'درگاه داخلی بر حسب ریال است. مبلغ به تومان فقط برای مقایسه است.',
                          )}
                        </small>
                      )}
                      <a
                        className="btn"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={'/api' + path + '/pay/' + item.revision}
                      >
                        {t('Pay now', 'پرداخت')}
                        <ExternalLink size={17} />
                      </a>
                    </>
                  )}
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
            <RequestPayment {...{ data, fa, busy, run, ticket }} />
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

export default function Payment({ id, fa, settings, refresh }) {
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
              ? item?.paymentHost
                ? 'فقط شناسه معتبر تراکنش را از روی رسید وارد کنید. اطلاعات کارت و رمز را ارسال نکنید.'
                : 'ارز انتخابی را بررسی و دوباره تلاش کنید.'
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
                  {t('Languages', 'زبان‌ها')}
                  <b>
                    <bdi>{pairLabel(item, fa)}</bdi>
                  </b>
                </div>
                <div>
                  {t('Plan', 'طرح')}
                  <b>{planName(item.plan, fa)}</b>
                </div>
                <div>
                  {t('Base price', 'مبلغ پایه سفارش')}
                  <strong dir="ltr">
                    <span>${item.price.toFixed(2)}</span> USD
                  </strong>
                </div>
              </div>
              <OrderTerms item={item} fa={fa} />
              {item.notes && (
                <details className="payment-history">
                  <summary>{t('Instructions', 'دستورالعمل‌ها')}</summary>
                  <p dir="auto" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    {item.notes}
                  </p>
                </details>
              )}
            </section>
            <section className="pay-card pay-action">
              {awaitingQuote(data.offer) && item.status !== 'cancelled' ? (
                <RespondToOffer key={data.offer.id} {...{ data, fa, busy, run, settings, refresh }} />
              ) : (
                <PaymentActions key={item.id + '-' + item.revision} {...{ data, fa, busy, run }} />
              )}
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
