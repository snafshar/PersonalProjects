import { useSite } from './Locale'
import React, { useEffect, useState } from 'react'
import { Clock, Tag } from 'lucide-react'
import { decimalMinor, formatMinor, parseMinor } from '../shared/currency'
import { api } from './api'
import { Consent } from './Policies'
import { CurrencyEstimate } from './Currency'

export function awaitingQuote(offer) {
  return offer?.status === 'pending' || offer?.status === 'declined'
}

function Offer({ fa, offer, baseCurrency }) {
  const ui = useSite()
  const t = ui.t
  return (
    <div className="offer-terms">
      <strong>
        <Tag size={17} />
        {t('Revised estimate', 'برآورد جدید')}
      </strong>
      <div dir="ltr">
        <s>{formatMinor(offer.baseCents, baseCurrency, ui.format)}</s> →{' '}
        <b>{formatMinor(offer.cents, baseCurrency, ui.format)}</b>
      </div>
      <div>
        <Clock size={16} /> {ui.time(offer.hours)}
      </div>
      <p dir="auto">{offer.reason}</p>
      {offer.status === 'accepted' && <b>{t('Accepted', 'پذیرفته شده')}</b>}
      {offer.status === 'declined' && <b>{t('Declined', 'رد شده')}</b>}
    </div>
  )
}

export function RespondToOffer({ fa, data, run, busy, settings, refresh }) {
  const ui = useSite()
  const { order, offer } = data
  const [accepted, set] = useState(false)
  const t = ui.t
  useEffect(() => {
    set(false)
    if (data.rulesVersion !== settings.rulesVersion) refresh()
  }, [data.rulesVersion, settings.rulesVersion])
  async function answer(choice) {
    await run(async () => {
      try {
        return await api('/orders/' + order.id + '/offer', {
          offerId: offer.id,
          baseCurrency: order.baseCurrency,
          paymentCurrency: order.paymentCurrency,
          revision: order.revision,
          answer: choice,
          acceptedRules: accepted,
          consentVersion: settings.rulesVersion,
        })
      } catch (error) {
        set(false)
        if (error.status === 409) await refresh()
        throw error
      }
    })
  }
  return (
    <>
      <Offer {...{ fa, offer }} baseCurrency={order.baseCurrency} />
      {offer.status === 'pending' ? (
        <>
          <CurrencyEstimate
            currency={order.paymentCurrency}
            currencies={data.currencies}
            baseCents={offer.cents}
            baseCurrency={order.baseCurrency}
            fa={fa}
          />
          <p>
            {t(
              'Check the new price, timing and your instructions before accepting. No charge is made here.',
              'پیش از پذیرش، قیمت جدید، زمان تحویل و دستورالعمل‌ها را بررسی کنید. در این مرحله وجهی برداشت نمی‌شود.',
            )}
          </p>
          <Consent fa={fa} settings={settings} checked={accepted} onChange={set} />
          <button
            className="btn"
            disabled={busy || !accepted || data.rulesVersion !== settings.rulesVersion}
            onClick={() => answer('accept')}
          >
            {t('Accept revised estimate', 'پذیرش برآورد جدید')}
          </button>
          <button className="link" disabled={busy} onClick={() => answer('decline')}>
            {t('Decline estimate', 'رد برآورد')}
          </button>
        </>
      ) : (
        <p>
          {t(
            'Payment is paused. Contact support to discuss other options.',
            'پرداخت متوقف شده است. برای بررسی گزینه‌های دیگر با پشتیبانی تماس بگیرید.',
          )}
        </p>
      )}
      <a className="link" href={'#account/tickets/new/' + order.id}>
        {t('Contact support', 'تماس با پشتیبانی')}
      </a>
    </>
  )
}

export function StaffOffer({ item, fa, offer, busy, save }) {
  const ui = useSite()
  const t = ui.t
  const [amount, price] = useState('')
  const [hours, time] = useState(String(item.estimatedHours ?? ''))
  const [reason, explain] = useState('')
  const [error, warn] = useState('')
  const ready =
    item.status === 'submitted' &&
    item.plan !== 'custom' &&
    !item.paymentUrl &&
    !item.paymentReportedAt &&
    item.paymentStatus === 'unpaid'
  if (!ready && !offer) return null
  function send() {
    let cents
    try {
      cents = parseMinor(amount, item.baseCurrency)
      if (
        cents > 100000000 ||
        !Number.isInteger(+hours) ||
        +hours < 1 ||
        +hours > 43800 ||
        !reason.trim()
      )
        throw Error()
    } catch {
      return warn(t('Check the amount, hours and explanation.', 'مبلغ، ساعت و توضیح را بررسی کنید.'))
    }
    warn('')
    save(
      'orders/' + item.id,
      {
        revision: item.revision,
        offer: { cents, hours: +hours, reason, baseCurrency: item.baseCurrency },
      },
      'PATCH',
    )
  }
  return (
    <div className="staff-offer">
      {offer && <Offer {...{ fa, offer }} baseCurrency={item.baseCurrency} />}
      {offer?.status === 'pending' && (
        <small>
          {t(
            'Waiting for customer approval. Checkout is paused.',
            'در انتظار تأیید مشتری. پرداخت متوقف شده است.',
          )}
        </small>
      )}
      {ready && (
        <details>
          <summary>
            {t('Propose a different price or delivery time', 'پیشنهاد مبلغ یا زمان تحویل جدید')}
          </summary>
          <div
            className="offer-fields"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault()
            }}
          >
            <small>
              {t(
                'Review the language pair and any AI limits. The customer must agree to a revision before payment.',
                'زبان‌ها و محدودیت‌های هوش مصنوعی را بررسی کنید. پیش از پرداخت، مشتری باید تغییرات را تأیید کند.',
              )}
            </small>
            <div className="ctl-pair">
              <label className="field">
                {t('Revised total', 'مبلغ جدید')} (<bdi>{item.baseCurrency}</bdi>)
                <input
                  name="offerPrice"
                  dir="ltr"
                  inputMode="decimal"
                  placeholder={
                    offer ? decimalMinor(offer.cents, item.baseCurrency) : item.price.toFixed(2)
                  }
                  value={amount}
                  onChange={(e) => price(e.target.value)}
                />
              </label>
              <label className="field">
                {t('Turnaround in hours', 'زمان تحویل به ساعت')}
                <input
                  name="offerHours"
                  dir="ltr"
                  inputMode="numeric"
                  value={hours}
                  onChange={(e) =>
                    time(e.target.value.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16)))
                  }
                />
              </label>
            </div>
            <label className="field">
              {t('Reason and terms for the customer', 'توضیحات و شرایط برای مشتری')}
              <textarea
                name="offerReason"
                dir="auto"
                maxLength={1200}
                value={reason}
                onChange={(e) => explain(e.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button type="button" className="btn compact" disabled={busy} onClick={send}>
              {t('Send revised estimate', 'ارسال برآورد جدید')}
            </button>
          </div>
        </details>
      )}
    </div>
  )
}
