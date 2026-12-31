import React, { useEffect, useState } from 'react'
import { api } from './api'
import { PaymentHistory, PaymentStatus } from './Payment'

export function paymentChange(item, body, fa) {
  const change = { revision: item.revision }
  const { status, paymentStatus, paymentUrl, reference, verified, total, paymentNote } = body
  if (status && status !== item.status) change.status = status
  if (paymentStatus === 'reject') return { ...change, rejectReport: true, paymentNote }
  if (paymentStatus && paymentStatus !== item.paymentStatus) {
    const refund = paymentStatus === 'refunded'
    const text = total
      .trim()
      .replace(/[۰-۹٠-٩]/g, (n) => String(n.charCodeAt(0) % 16))
      .replace('٫', '.')
    const cents = Math.round(Number(text) * 100)
    if (!/^\d+(?:\.\d{1,2})?$/.test(text) || cents !== Math.round(item.price * 100) || !verified)
      throw Error(
        fa
          ? 'مبلغ تأییدشده باید دقیقاً با مبلغ سفارش یکسان باشد.'
          : 'Enter the exact order total you verified with the provider.',
      )
    const title = refund
      ? fa
        ? 'ثبت بازپرداخت کامل'
        : 'Record the verified full refund'
      : fa
        ? 'ثبت پرداخت'
        : 'Record the verified payment'
    const note = fa
      ? 'این تغییر برگشت‌پذیر نیست و وجهی منتقل نمی‌کند.'
      : 'This permanent entry records a transaction you already verified. It cannot move funds.'
    if (!confirm(title + ' · #' + item.id + ' · $' + item.price.toFixed(2) + ' USD?\n' + note))
      return null
    return {
      ...change,
      paymentStatus,
      verified: true,
      verifiedCents: cents,
      [refund ? 'refundReference' : 'paymentReference']: reference,
    }
  }
  if (paymentUrl !== undefined && paymentUrl.trim() !== (item.paymentUrl || ''))
    change.paymentUrl = paymentUrl.trim()
  return change
}

export default function PaymentEditor({ item, fa, groups, label }) {
  const t = (en, ir) => (fa ? ir : en)
  const [action, setAction] = useState(item.paymentStatus)
  const [state, setState] = useState(item.status)
  const [link, setLink] = useState(item.paymentUrl || '')
  const changedLink = link.trim() !== (item.paymentUrl || '')
  const [events, setEvents] = useState([])
  const [error, setError] = useState(false)
  const pending = !!item.paymentReportedAt
  const cancelled = item.status === 'cancelled'
  const paid = item.paymentStatus === 'paid'
  const refunded = item.paymentStatus === 'refunded'
  const verify = action !== item.paymentStatus && action !== 'reject'
  const canEdit = !cancelled && !pending && !paid && !refunded && state !== 'cancelled' && !verify
  useEffect(() => {
    let active = true
    api('/admin/orders/' + item.id + '/payment')
      .then((data) => {
        if (active) setEvents(data.events)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [item.id, item.revision])
  return (
    <div className="admin-payment">
      {pending && (
        <div className="payment-admin-record review">
          <strong>{t('Payment under review', 'پرداخت در حال بررسی')}</strong>
          <p>
            {t('Customer reference', 'شناسه اعلام‌شده مشتری')} · <bdi>{item.paymentReport}</bdi>
          </p>
          <small>{new Date(item.paymentReportedAt).toLocaleString(fa ? 'fa-IR' : 'en-US')}</small>
          <p>
            {t(
              'Check the transaction in your provider dashboard before confirming.',
              'پیش از تأیید، تراکنش را در پنل درگاه پرداخت بررسی کنید.',
            )}
          </p>
        </div>
      )}
      {item.paymentNote && (
        <p className="ctl-note" dir="auto">
          {item.paymentNote}
        </p>
      )}
      {(paid || refunded) && (
        <div className="payment-admin-record">
          <b>
            <PaymentStatus item={item} fa={fa} />
          </b>
          {item.paymentReference && (
            <span>
              {t('Payment', 'پرداخت')} · <bdi>{item.paymentReference}</bdi> ·{' '}
              {new Date(item.paidAt).toLocaleString(fa ? 'fa-IR' : 'en-US')}
            </span>
          )}
          {item.refundReference && (
            <span>
              {t('Refund', 'بازپرداخت')} · <bdi>{item.refundReference}</bdi> ·{' '}
              {new Date(item.refundedAt).toLocaleString(fa ? 'fa-IR' : 'en-US')}
            </span>
          )}
        </div>
      )}
      <div className="ctl-pair">
        <label className="field">
          {t('Order status', 'وضعیت سفارش')}
          <select
            name="status"
            value={state}
            onChange={(e) => setState(e.target.value)}
            disabled={!!item.deliveryName || pending || refunded || verify}
          >
            {groups.orders
              .filter(
                (s) =>
                  s === item.status ||
                  s === 'submitted' ||
                  (s === 'in_progress' && paid) ||
                  (s === 'cancelled' && !paid),
              )
              .map((s) => (
                <option key={s} value={s}>
                  {label(s, fa)}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          {t('Payment status', 'وضعیت پرداخت')}
          <select
            name="paymentStatus"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            disabled={
              changedLink ||
              refunded ||
              (!paid && (!item.paymentUrl || cancelled || state === 'cancelled'))
            }
          >
            <option value={item.paymentStatus}>
              {pending ? t('Under review', 'در حال بررسی') : label(item.paymentStatus, fa)}
            </option>
            {!paid && !refunded && item.paymentUrl && (
              <option value="paid">{t('Confirm payment', 'تأیید پرداخت')}</option>
            )}
            {pending && <option value="reject">{t('Unable to verify', 'قابل تأیید نیست')}</option>}
            {paid && <option value="refunded">{t('Record full refund', 'ثبت بازپرداخت کامل')}</option>}
          </select>
        </label>
      </div>
      {canEdit && (
        <>
          <label className="field">
            {t('Payment link', 'لینک پرداخت')}
            <input
              type="url"
              pattern="https://.+"
              dir="ltr"
              name="paymentUrl"
              maxLength="2048"
              placeholder="https://…"
              value={link}
              onChange={(event) => setLink(event.target.value)}
            />
          </label>
          <small>
            {t(
              'Use a single-use provider link for this order, in USD. Verify the amount and payee. Disable replaced or cancelled links at the provider. Clear the field to remove a link.',
              'لینک یک‌بارمصرف همین سفارش به دلار آمریکا را وارد و مبلغ و گیرنده را بررسی کنید. لینک‌های قبلی یا لغوشده را در درگاه غیرفعال کنید. برای حذف لینک، فیلد را خالی کنید.',
            )}
          </small>
        </>
      )}
      {state === 'cancelled' && !cancelled && (
        <small>
          {t(
            'Cancel the payment link at the provider as well.',
            'لینک پرداخت را در درگاه هم غیرفعال کنید.',
          )}
        </small>
      )}
      {verify && (
        <div className="verify-amount">
          <strong>
            {paid
              ? t('Record a completed refund', 'ثبت بازپرداخت انجام‌شده')
              : t('Verify the payment', 'بررسی پرداخت')}
          </strong>
          <div className="ctl-pair">
            <label className="field">
              {t('Verified amount (USD)', 'مبلغ تأییدشده به دلار')}
              <input name="total" dir="ltr" autoComplete="off" inputMode="decimal" required />
            </label>
            <label className="field">
              {paid
                ? t('Refund reference', 'شناسه بازپرداخت')
                : t('Provider transaction ID', 'شناسه تراکنش درگاه')}
              <input dir="ltr" name="reference" required maxLength={100} autoComplete="off" />
            </label>
          </div>
          {paid && !item.deliveryName && (
            <small>
              {t(
                'Recording a full refund will cancel this undelivered order.',
                'ثبت بازپرداخت کامل، این سفارش تحویل‌نشده را لغو می‌کند.',
              )}
            </small>
          )}
          <label className="verify-check">
            <input name="verified" type="checkbox" required />
            {t(
              'I verified the amount, currency, payer and completed transaction at the provider. This only records the result in Nava.',
              'مبلغ، ارز، پرداخت‌کننده و انجام تراکنش را در درگاه تأیید کردم. این کار فقط نتیجه را در نوا ثبت می‌کند.',
            )}
          </label>
        </div>
      )}
      {action === 'reject' && (
        <>
          <label className="field">
            {t('Explanation for the customer', 'توضیح برای مشتری')}
            <textarea name="paymentNote" required maxLength={500} rows={3} dir="auto" />
          </label>
          <small>
            {t(
              'Check for a pending or settled payment first. This makes the payment link available again.',
              'ابتدا از نبود تراکنش موفق یا در انتظار اطمینان حاصل کنید. این کار لینک پرداخت را دوباره فعال می‌کند.',
            )}
          </small>
        </>
      )}
      {error && (
        <p className="error">
          {t('Refresh to load payment history.', 'برای مشاهده سوابق پرداخت، صفحه را به‌روز کنید.')}
        </p>
      )}
      <PaymentHistory {...{ events, fa }} />
    </div>
  )
}
