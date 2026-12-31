import React, { useEffect, useState } from 'react'
import { CheckCircle2, CreditCard, ExternalLink, RefreshCw, Ticket } from 'lucide-react'
import { planName } from '../shared/rates'
import OrderTerms, { orderName } from './OrderTerms'
import { api } from './api'

export function PaymentStatus({ item, fa }) {
  if (item.paymentStatus === 'paid') return fa ? 'پرداخت شده' : 'Paid'
  if (item.paymentStatus === 'refunded') return fa ? 'بازپرداخت شده' : 'Refunded'
  if (item.status === 'cancelled') return fa ? 'لغو شده' : 'Cancelled'
  return item.paymentUrl
    ? fa
      ? 'در انتظار پرداخت'
      : 'Awaiting payment'
    : fa
      ? 'در انتظار لینک'
      : 'Awaiting link'
}
export default function Payment({ id, fa }) {
  const [item, setItem] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const t = (en, ir) => (fa ? ir : en)
  async function load() {
    setBusy(true)
    setError('')
    try {
      const data = await api('/orders')
      const order = data.orders.find((o) => o.id === Number(id))
      if (!order) throw Error(t('Order not found.', 'سفارش یافت نشد.'))
      setItem(order)
    } catch (e) {
      setError(e.message)
      setItem(null)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    load()
  }, [id])
  async function request() {
    setBusy(true)
    try {
      await api('/tickets', {
        subject: t('Payment link for order #', 'لینک پرداخت سفارش ') + id,
        body:
          t(
            'Please send the payment link for order #',
            'لطفاً لینک پرداخت سفارش زیر را ارسال کنید. شماره سفارش ',
          ) + id,
      })
      setSent(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const payable = item?.status !== 'cancelled' && item?.paymentStatus === 'unpaid'
  return (
    <main className="pay-page">
      <article className="pay-card">
        <div className="pay-icon">{payable ? <CreditCard /> : <CheckCircle2 />}</div>
        <h1>{t('Payment details', 'جزئیات پرداخت')}</h1>
        <p>
          {t('Order #', 'شماره سفارش ')}
          {id}
        </p>
        {item && (
          <>
            <div className="pay-summary">
              <b dir="auto">{orderName(item, fa)}</b>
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
              <div>
                {t('Payment status', 'وضعیت پرداخت')}
                <b>
                  <PaymentStatus item={item} fa={fa} />
                </b>
              </div>
            </div>
            <OrderTerms item={item} fa={fa} />
            {payable &&
              (item.paymentUrl ? (
                <>
                  <a className="btn" target="_blank" rel="noopener noreferrer" href={item.paymentUrl}>
                    {t('Pay now', 'پرداخت')}
                    <ExternalLink size={17} />
                  </a>
                  <p>
                    {t('Opens a payment page on ', 'ورود به صفحه پرداخت در ')}
                    <bdi>{new URL(item.paymentUrl).host}</bdi>.{' '}
                    {t(
                      'Check the amount and payee. If you already paid, wait for confirmation before trying again.',
                      'مبلغ و گیرنده را بررسی کنید. اگر قبلاً پرداخت کرده‌اید منتظر تأیید بمانید.',
                    )}
                  </p>
                </>
              ) : (
                <>
                  <p>
                    {t(
                      'Your order is saved. Your payment link will appear here once it’s assigned.',
                      'سفارش ثبت شد. پس از تخصیص، لینک پرداخت اینجا نمایش داده می‌شود.',
                    )}
                  </p>
                  {sent ? (
                    <a className="link" href="#account/tickets">
                      {t('Request sent · View tickets', 'درخواست ارسال شد · مشاهده تیکت‌ها')}
                    </a>
                  ) : (
                    <button className="btn" disabled={busy} onClick={request}>
                      <Ticket size={17} />
                      {t('Request payment link', 'درخواست لینک پرداخت')}
                    </button>
                  )}
                </>
              ))}
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="pay-foot">
          <a href="#account/orders" className="link">
            {t('My orders', 'سفارش‌های من')}
          </a>
          <button onClick={load} disabled={busy}>
            <RefreshCw size={15} />
            {t('Refresh', 'به‌روزرسانی')}
          </button>
        </div>
      </article>
    </main>
  )
}
