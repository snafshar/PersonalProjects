import { useSite } from './Locale'
import { StaffOffer, awaitingQuote } from './Requote'
import {
  convertBase,
  formatMinor,
  minorDigits,
  orderBaseCents,
  parseMinor,
  paymentRoute,
} from '../shared/currency.js'
import { LocalAmount, MethodName, RateTerms } from './Currency'
import './CurrencySettings.css'
import React, { useEffect, useState } from 'react'
import { api } from './api'
import { PaymentHistory, PaymentStatus } from './Payment'

// Keep the displayed quote and the submitted minor units on the same calculation.
// Replacements keep the original amount, including a previously agreed manual quote.
function quoteMinor(item, rate, total) {
  if (item.paymentMinor != null) return item.paymentMinor
  if (rate)
    return convertBase(
      orderBaseCents(item.price, item.baseCurrency),
      item.paymentCurrency,
      rate,
      item.baseCurrency,
    )
  return parseMinor(total, item.paymentCurrency)
}

function amountHelp(code, fa, ui) {
  const digits = minorDigits(code)
  if (!digits) return ui.t('Enter a positive whole amount.', 'مبلغ مثبت و بدون اعشار وارد کنید.')
  if (ui.expanded)
    return ui
      .t('Enter a positive amount with up to {digits} decimal places.')
      .replace('{digits}', digits)
  return fa
    ? `مبلغ مثبت با حداکثر ${digits} رقم اعشار وارد کنید.`
    : `Enter a positive amount with up to ${digits} decimal places.`
}

export function paymentChange(item, body, fa, ui) {
  const change = { revision: item.revision }
  const code = item.paymentCurrency || 'USD'
  const local = code !== item.baseCurrency
  const method = item.paymentMethod || paymentRoute(code)
  const { status, paymentStatus, paymentUrl, reference, verified, total, paymentNote } = body
  if (status && status !== item.status) change.status = status
  if (paymentStatus === 'reject') return { ...change, rejectReport: true, paymentNote }
  if (paymentStatus && paymentStatus !== item.paymentStatus) {
    const refund = paymentStatus === 'refunded'
    let minor
    try {
      minor = parseMinor(total, code)
      const locked = item.paymentMinor
      if (!verified || minor !== locked) throw new Error()
    } catch {
      throw Error(
        ui.t(
          'Enter the exact order total you verified with the provider.',
          'مبلغ تأییدشده باید دقیقاً با مبلغ سفارش یکسان باشد.',
        ),
      )
    }
    const title = refund
      ? ui.t('Record the verified full refund', 'ثبت بازپرداخت کامل')
      : ui.t('Record the verified payment', 'ثبت پرداخت')
    const note = ui.t(
      'This permanent entry records a transaction you already verified. It cannot move funds.',
      'این تغییر برگشت‌پذیر نیست و وجهی منتقل نمی‌کند.',
    )
    const amount = formatMinor(minor, code, fa)
    if (!confirm(title + ' · #' + item.id + ' · ' + amount + '?\n' + note)) return null
    return {
      ...change,
      paymentStatus,
      verified: true,
      verifiedCurrency: code,
      verifiedMinor: minor,
      verifiedMethod: method,
      [refund ? 'refundReference' : 'paymentReference']: reference,
    }
  }
  if (paymentUrl !== undefined && paymentUrl.trim() !== (item.paymentUrl || ''))
    change.paymentUrl = paymentUrl.trim()
  if (change.paymentUrl) {
    if (local && !body.providerConfirmed)
      throw Error(ui.t('Confirm the link and provider details.', 'لینک و مشخصات درگاه را تأیید کنید.'))
    const rate = item.paymentMinor != null ? item.paymentRate : body.paymentRate || null
    let minor
    try {
      minor = quoteMinor(item, rate, body.localTotal)
    } catch {
      throw Error(
        rate
          ? ui.t('Check the rate in Site settings.', 'نرخ این ارز را در تنظیمات سایت بررسی کنید.')
          : amountHelp(code, fa, ui),
      )
    }
    return {
      ...change,
      paymentCurrency: code,
      paymentMethod: method,
      paymentMinor: minor,
      paymentRate: rate,
      ...(local ? { providerConfirmed: true } : {}),
    }
  }
  return change
}

function LocalTerms({ item, fa, rate, total, setTotal, enabled, canEdit, assigning }) {
  const ui = useSite()

  const t = ui.t
  const code = item.paymentCurrency
  const locked = item.paymentMinor != null
  const domestic = code === 'IRR'
  const manual = canEdit && enabled && !locked && !rate
  let minor
  if (locked || (canEdit && enabled && (rate || total))) {
    try {
      minor = quoteMinor(item, rate, total)
    } catch {
      minor = null
    }
  }
  return (
    <section className="admin-local-terms">
      <strong>
        <MethodName currency={code} fa={fa} />
        {' · '}
        <bdi>{code}</bdi>
      </strong>
      {canEdit && !enabled && (
        <small className="error">
          {t(
            'Checkout is disabled for this currency. Enable it in Site settings → Currencies after checking provider support.',
            'پرداخت با این ارز غیرفعال است. پس از بررسی پشتیبانی درگاه، آن را در بخش ارزهای تنظیمات سایت فعال کنید.',
          )}
        </small>
      )}
      {manual && (
        <label className="field">
          {domestic
            ? t('Quote in whole rials (IRR)', 'مبلغ پیشنهادی به ریال (بدون اعشار)')
            : t('Quote for this order', 'مبلغ پیشنهادی این سفارش') + ' (' + code + ')'}
          <input
            name="localTotal"
            dir="ltr"
            value={total}
            onChange={(event) => setTotal(event.target.value)}
            inputMode={minorDigits(code) ? 'decimal' : 'numeric'}
            required={assigning}
            autoComplete="off"
            maxLength={64}
            aria-invalid={minor === null}
          />
          <small className={minor === null ? 'error' : undefined}>{amountHelp(code, fa, ui)}</small>
        </label>
      )}
      {rate && !locked && canEdit && enabled && <input type="hidden" name="paymentRate" value={rate} />}
      {minor === null && rate && (
        <small className="error">
          {t(
            'This rate produces an amount outside payment limits. Check it in Site settings → Currencies.',
            'مبلغ حاصل از این نرخ خارج از محدوده پرداخت است. نرخ را در بخش ارزهای تنظیمات سایت بررسی کنید.',
          )}
        </small>
      )}
      {minor && (
        <div className="admin-local-summary" aria-live="polite">
          <strong>
            <LocalAmount item={{ ...item, paymentMinor: minor }} fa={fa} />
          </strong>
          <small>
            {locked ? t('Locked amount', 'مبلغ ثابت') : t('Link amount', 'مبلغ لینک پرداخت')}
            {code !== item.baseCurrency && (
              <>
                {' '}
                · <RateTerms currency={code} rate={rate} fa={fa} baseCurrency={item.baseCurrency} />
              </>
            )}
          </small>
        </div>
      )}
      {domestic && canEdit && enabled && (
        <small>
          {t(
            'Use a permitted domestic link that accepts Iranian bank cards without Visa or Mastercard. Verify the provider’s unit before issuing the link.',
            'از لینک درگاه داخلی مجاز با امکان پرداخت با کارت بانکی ایران بدون ویزا یا مسترکارت استفاده کنید. پیش از ثبت لینک، واحد پول درگاه را بررسی کنید.',
          )}
        </small>
      )}
    </section>
  )
}

export default function PaymentEditor({ item, fa, groups, label, currencies, save, busy }) {
  const ui = useSite()

  const t = ui.t
  const [action, setAction] = useState(item.paymentStatus)
  const [state, setState] = useState(item.status)
  const [link, setLink] = useState(item.paymentUrl || '')
  const changedLink = link.trim() !== (item.paymentUrl || '')
  const [offer, setOffer] = useState(null)
  const [events, setEvents] = useState([])
  const [currentCurrencies, setCurrentCurrencies] = useState(null)
  const [total, setTotal] = useState('')
  const code = item.paymentCurrency || 'USD'
  const local = code !== item.baseCurrency
  const settings = currentCurrencies ?? (item.baseCurrency === 'USD' ? {} : currencies) ?? {}
  const legacyOnly = code !== 'EUR' && code !== 'IRR'
  const enabled = !legacyOnly && code in settings
  const rate = item.paymentMinor != null ? item.paymentRate : settings[code]
  const assigning = changedLink && !!link.trim()
  const [error, setError] = useState(false)
  const pending = !!item.paymentReportedAt
  const cancelled = item.status === 'cancelled'
  const paid = item.paymentStatus === 'paid'
  const refunded = item.paymentStatus === 'refunded'
  const verify = action !== item.paymentStatus && action !== 'reject'
  const canEdit =
    !awaitingQuote(offer) &&
    !cancelled &&
    !pending &&
    !paid &&
    !refunded &&
    state !== 'cancelled' &&
    !verify
  useEffect(() => {
    let active = true
    api('/admin/orders/' + item.id + '/payment')
      .then((data) => {
        if (active) {
          setOffer(data.offer)
          setEvents(data.events)
          setCurrentCurrencies(data.currencies)
        }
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
      <StaffOffer {...{ item, fa, offer, busy, save }} />
      <LocalTerms
        {...{ item, fa, rate, total, setTotal, enabled, canEdit: canEdit && !legacyOnly, assigning }}
      />
      {canEdit && legacyOnly && (
        <small>
          {t(
            'This earlier link retains its original terms. To switch to EUR, disable the old link at the provider, remove it here and save.',
            'شرایط لینک قبلی محفوظ است. برای تغییر به یورو، ابتدا لینک قبلی را در درگاه غیرفعال کنید، سپس اینجا حذف و ذخیره کنید.',
          )}
        </small>
      )}
      {canEdit && code === 'EUR' && (
        <small>
          {t(
            'Where available, you can use a PayPal invoice or a single-use payment link for the exact EUR total.',
            'در صورت دسترسی می‌توانید از صورتحساب پی‌پال یا لینک پرداخت یک‌بارمصرف با مبلغ دقیق یورویی استفاده کنید.',
          )}
        </small>
      )}
      {pending && (
        <div className="payment-admin-record review">
          <strong>{t('Payment under review', 'پرداخت در حال بررسی')}</strong>
          <p>
            {t('Customer reference', 'شناسه اعلام‌شده مشتری')} · <bdi>{item.paymentReport}</bdi>
          </p>
          <small>{new Date(item.paymentReportedAt).toLocaleString(ui.format)}</small>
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
              {new Date(item.paidAt).toLocaleString(ui.format)}
            </span>
          )}
          {item.refundReference && (
            <span>
              {t('Refund', 'بازپرداخت')} · <bdi>{item.refundReference}</bdi> ·{' '}
              {new Date(item.refundedAt).toLocaleString(ui.format)}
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
                  {s === 'submitted' && (item.status === 'in_progress' || item.pausedAt)
                    ? t('Paused', 'متوقف شده')
                    : s === 'submitted' && item.status === 'submitted' && item.acceptedAt
                      ? t('Accepted', 'پذیرفته شده')
                      : label(s, fa)}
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
      {canEdit && (enabled || item.paymentUrl) && (
        <>
          <label className="field">
            {t('Payment link', 'لینک پرداخت')}
            <input
              type="url"
              pattern="https://.+"
              dir="ltr"
              name="paymentUrl"
              readOnly={!enabled}
              required={enabled && !rate && !!total.trim() && item.paymentMinor == null}
              maxLength="2048"
              placeholder="https://…"
              value={link}
              onChange={(event) => setLink(event.target.value)}
            />
          </label>
          <small>
            {t(
              'Use a single-use link for this order. Verify the amount, currency and payee. Disable old links at the provider. Clear the field and save to remove a link.',
              'لینک یک‌بارمصرف همین سفارش را وارد و مبلغ، ارز و گیرنده را بررسی کنید. لینک‌های قبلی را در درگاه غیرفعال کنید. برای حذف لینک، فیلد را خالی و ذخیره کنید.',
            )}
          </small>
          {!enabled && item.paymentUrl && (
            <button type="button" className="link" onClick={() => setLink(link ? '' : item.paymentUrl)}>
              {link ? t('Clear link', 'پاک کردن لینک') : t('Undo removal', 'لغو حذف')}
            </button>
          )}
          {local && item.paymentUrl && (
            <small>
              {t(
                'Replacing a link keeps the locked amount. To issue a new quote, remove the link and save first.',
                'با جایگزینی لینک، مبلغ ثابت می‌ماند. برای پیشنهاد مبلغ جدید، ابتدا لینک را حذف و ذخیره کنید.',
              )}
            </small>
          )}
          {local && assigning && enabled && (
            <label className="verify-check" key={JSON.stringify([link, rate, total])}>
              <input name="providerConfirmed" type="checkbox" required />
              <span>
                {code === 'IRR'
                  ? t(
                      'I verified this domestic provider accepts Iranian cards and this single-use link charges the exact rial total for this order.',
                      'پذیرش کارت بانکی ایران در این درگاه داخلی و مبلغ دقیق ریالی لینک یک‌بارمصرف همین سفارش را تأیید کرده‌ام.',
                    )
                  : t(
                      'I verified this provider accepts the selected currency and this single-use link charges the exact amount for this order in ',
                      'پشتیبانی درگاه از ارز انتخابی و مبلغ دقیق لینک یک‌بارمصرف همین سفارش را با این ارز تأیید کرده‌ام ',
                    )}
                {code !== 'IRR' && <bdi>{code}</bdi>}
              </span>
            </label>
          )}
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
              {t('Verified amount', 'مبلغ تأییدشده')} ({code})
              <input
                name="total"
                dir="ltr"
                autoComplete="off"
                inputMode={minorDigits(code) ? 'decimal' : 'numeric'}
                required
              />
              {code === 'IRR' && (
                <small>{t('Enter whole rials.', 'مبلغ را به ریال و بدون اعشار وارد کنید.')}</small>
              )}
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
              'Check for a pending or settled payment first. The link can be used again if the currency is enabled.',
              'ابتدا از نبود تراکنش موفق یا در انتظار اطمینان حاصل کنید. اگر ارز فعال باشد، لینک پرداخت دوباره در دسترس قرار می‌گیرد.',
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
