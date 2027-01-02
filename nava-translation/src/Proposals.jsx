import { useSite } from './Locale'
import { parseMinor, decimalMinor, orderBaseCents, ratesForOrder } from '../shared/currency.js'
import React, { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, ClipboardList, Download, Plus, RefreshCw } from 'lucide-react'
import { api } from './api'
import { Consent } from './Policies'
import { CurrencyEstimate, MethodName, LocalAmount } from './Currency'
import { timingNote } from './OrderTerms'
import './Proposals.css'

const money = (ui, cents, currency) => <bdi dir="ltr">{ui.money(cents / 100, currency)}</bdi>
const when = (value, ui, timeZone) => (
  <time dateTime={value}>
    {new Date(value).toLocaleString(ui.format, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    })}
  </time>
)
const proposalBase = (admin) => (admin ? '/admin' : '') + '/proposals'
const quoteError = (err, ui) => {
  if (ui.lang !== 'fa')
    return ui.error(
      err,
      err.status === 409
        ? 'The terms changed. Review the latest estimate and rules.'
        : err.status === 403
          ? 'New orders are paused.'
          : undefined,
    )
  if (err.status === 409)
    return 'اطلاعات تغییر کرده است. درخواست‌ها را به‌روز و شرایط جدید را بررسی کنید.'
  if (err.status === 400) return 'اطلاعات درخواست را بررسی کنید.'
  if (err.status === 403) return 'در حال حاضر امکان ثبت سفارش وجود ندارد.'
  return 'درخواست انجام نشد. دوباره تلاش کنید.'
}

function Review({ proposal: p, fa, save, settings, busy }) {
  const ui = useSite()
  const t = ui.t
  const quoted = p.status === 'quoted'
  const certificateAvailable = !!(settings.certificates.custom || p.certificate || p.quoteCertificate)
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const quoteNotes = form.get('quoteNotes').trim()
    if (event.nativeEvent.submitter?.value === 'decline') {
      if (
        confirm(
          t('Decline this request and close any open quote?', 'این درخواست رد و پیشنهاد فعلی بسته شود؟'),
        )
      )
        save({ action: 'decline', quoteNotes })
      return
    }
    let quoteCents
    try {
      quoteCents = parseMinor(form.get('quotePrice'), p.baseCurrency)
      if (quoteCents > 100000000) throw new RangeError()
    } catch {
      const price = event.currentTarget.elements.namedItem('quotePrice')
      price.setCustomValidity(
        t(
          'Enter 0.01 to 1,000,000 ' + p.baseCurrency + ' with up to two decimal places.',
          'مبلغی بین ۰٫۰۱ و ۱٬۰۰۰٬۰۰۰ ' + p.baseCurrency + ' با حداکثر دو رقم اعشار وارد کنید.',
        ),
      )
      price.reportValidity()
      return
    }
    save({
      action: 'quote',
      baseCurrency: p.baseCurrency,
      paymentCurrency: p.paymentCurrency,
      quoteCents,
      quoteHours: Number(form.get('quoteHours')),
      quoteCertificate: form.has('quoteCertificate'),
      quoteNotes,
    })
  }
  return (
    <form className="proposal-review" onSubmit={submit}>
      <fieldset disabled={busy}>
        <h3>{t('Quote for the customer', 'پیشنهاد به مشتری')}</h3>
        <div className="proposal-numbers">
          <label className="field">
            {t('Total price', 'مبلغ کل')} (<bdi>{p.baseCurrency}</bdi>)
            <input
              name="quotePrice"
              type="text"
              dir="ltr"
              inputMode="decimal"
              maxLength={24}
              onInput={(e) => e.currentTarget.setCustomValidity('')}
              required
              defaultValue={quoted ? decimalMinor(p.quoteCents, p.baseCurrency) : ''}
            />
          </label>
          <label className="field">
            {t('Turnaround (hours)', 'زمان تحویل (ساعت)')}
            <input
              name="quoteHours"
              type="number"
              dir="ltr"
              inputMode="numeric"
              min="1"
              max="43800"
              step="1"
              required
              defaultValue={p.quoteHours ?? ''}
            />
          </label>
        </div>
        <label className="proposal-check">
          <input
            name="quoteCertificate"
            type="checkbox"
            disabled={!certificateAvailable}
            defaultChecked={quoted ? !!p.quoteCertificate : !!p.certificate}
          />
          {t('Include a Nava Certificate of Translation', 'ارائه گواهی ترجمه نوا')}
        </label>
        <label className="field">
          {t('Terms or message for the customer', 'شرایط یا پیام برای مشتری')}
          <textarea
            name="quoteNotes"
            dir="auto"
            maxLength={4000}
            rows="3"
            defaultValue={p.quoteNotes || ''}
          />
        </label>
        <small>
          {t(
            'After acceptance, assign a payment link to the new order.',
            'پس از پذیرش پیشنهاد، برای سفارش جدید لینک پرداخت ثبت کنید.',
          )}
        </small>
        <div className="proposal-actions">
          <button type="submit" className="btn">
            {quoted ? t('Update quote', 'به‌روزرسانی پیشنهاد') : t('Send quote', 'ارسال پیشنهاد')}
          </button>
          <button type="submit" value="decline" formNoValidate className="proposal-decline">
            {t('Decline request', 'رد درخواست')}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

function Quote({ proposal: p, fa, admin, settings, busy, save, openOrder }) {
  const ui = useSite()
  const t = ui.t
  const [accepted, setAccepted] = useState(false)
  return (
    <div className="proposal-quote">
      <h3>{t('Custom quote', 'پیشنهاد سفارشی')}</h3>
      <dl>
        <div>
          <dt>
            {t('Total', 'مبلغ کل')} (<bdi>{p.baseCurrency}</bdi>)
          </dt>
          <dd>{money(ui, p.quoteCents, p.baseCurrency)}</dd>
        </div>
        <div>
          <dt>{t('Estimated turnaround', 'زمان تقریبی تحویل')}</dt>
          <dd>{ui.time(p.quoteHours)}</dd>
        </div>
        <div>
          <dt>{t('Nava Certificate of Translation', 'گواهی ترجمه نوا')}</dt>
          <dd>{p.quoteCertificate ? t('Included', 'دارد') : t('Not included', 'ندارد')}</dd>
        </div>
      </dl>
      {p.status === 'quoted' && (
        <CurrencyEstimate
          currency={p.paymentCurrency}
          currencies={ratesForOrder(settings, p)}
          baseCurrency={p.baseCurrency}
          baseCents={p.quoteCents}
          fa={fa}
        />
      )}
      {p.quoteNotes && <p dir="auto">{p.quoteNotes}</p>}
      {!!p.certificate && !p.quoteCertificate && (
        <strong className="proposal-warning">
          {t('This quote excludes the requested certificate.', 'این پیشنهاد شامل گواهی درخواستی نیست.')}
        </strong>
      )}
      <small>{timingNote(fa, ui)}</small>
      {!!p.acceptedAt && (
        <small>
          {t('Accepted on', 'تاریخ پذیرش')} {when(p.acceptedAt, ui)}
        </small>
      )}
      {p.status === 'accepted' ? (
        admin ? (
          <button className="link" onClick={() => openOrder(p.orderId)}>
            {t('Open order #', 'مشاهده سفارش شماره ')}
            {p.orderId}
            <ArrowRight size={15} className="next-arrow" />
          </button>
        ) : (
          <a href={'#account/payment/' + p.orderId} className="link">
            {t('Payment details for order #', 'جزئیات پرداخت سفارش شماره ')}
            {p.orderId}
            <ArrowRight size={15} className="next-arrow" />
          </a>
        )
      ) : (
        !admin &&
        (settings.ordersOpen ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (accepted)
                save({
                  acceptedRules: true,
                  consentVersion: settings.rulesVersion,
                  baseCurrency: p.baseCurrency,
                  paymentCurrency: p.paymentCurrency,
                })
            }}
          >
            <small>
              {t(
                'Accepting creates an order. You can pay when the team adds your payment link.',
                'با پذیرش پیشنهاد سفارش ثبت می‌شود. پس از دریافت لینک، می‌توانید مبلغ را پرداخت کنید.',
              )}
            </small>
            <Consent fa={fa} settings={settings} checked={accepted} onChange={setAccepted} />
            <button type="submit" className="btn" disabled={!accepted || busy}>
              {t('Accept quote', 'پذیرش پیشنهاد')}
            </button>
          </form>
        ) : (
          <small>{t('New orders are paused.', 'ثبت سفارش جدید متوقف است.')}</small>
        ))
      )}
    </div>
  )
}

function ProposalDetails({ proposal: p, fa, admin, customers, settings, busy, save, openOrder }) {
  const ui = useSite()
  const t = ui.t
  const user = customers?.[p.userId]
  return (
    <div className="proposal-details">
      {!!p.staffOrigin && (
        <p className="ai-note">
          {t(
            'Prepared by Nava. Review the scope, AI instructions and quote before accepting. If you need changes, please contact support first.',
            'این پیشنهاد را نوا آماده کرده است. پیش از پذیرش، شرح کار، شرایط استفاده از هوش مصنوعی و مبلغ را بررسی کنید. برای تغییرات ابتدا با پشتیبانی تماس بگیرید.',
          )}
        </p>
      )}
      <dl>
        {admin && (
          <div>
            <dt>{t('Customer', 'مشتری')}</dt>
            <dd>
              {user ? (
                <>
                  <bdi>{user.name}</bdi> · <bdi>{user.email}</bdi>
                </>
              ) : (
                <bdi>#{p.userId}</bdi>
              )}
            </dd>
          </div>
        )}
        {p.organization && (
          <div>
            <dt>{t('Organization', 'سازمان')}</dt>
            <dd dir="auto">{p.organization}</dd>
          </div>
        )}
        <div>
          <dt>{t('Translation', 'ترجمه')}</dt>
          <dd>
            <bdi>{ui.pair(p)}</bdi>
          </dd>
        </div>
        <div>
          <dt>{t('Requested deadline', 'مهلت درخواستی')}</dt>
          <dd>
            {when(p.deadline, ui, p.timeZone)} · <bdi>{p.timeZone}</bdi>
          </dd>
        </div>
        <div>
          <dt>
            {t('Proposed budget', 'بودجه پیشنهادی')} (
            <bdi>{p.budgetRials ? 'IRR' : p.budgetCents ? p.baseCurrency : p.paymentCurrency}</bdi>)
          </dt>
          <dd>
            {p.budgetRials ? (
              <LocalAmount item={{ paymentCurrency: 'IRR', paymentMinor: p.budgetRials }} fa={fa} />
            ) : p.budgetCents ? (
              money(ui, p.budgetCents, p.baseCurrency)
            ) : (
              t('Unspecified', 'مشخص نشده')
            )}
          </dd>
        </div>
        <div>
          <dt>{t('Payment currency', 'ارز پرداخت')}</dt>
          <dd>
            <bdi>{p.paymentCurrency}</bdi> · <MethodName currency={p.paymentCurrency} fa={fa} />
          </dd>
        </div>
        <div>
          <dt>{t('Certificate requested', 'درخواست گواهی')}</dt>
          <dd>{p.certificate ? t('Yes', 'بله') : t('No', 'خیر')}</dd>
        </div>
        {p.referencePrice != null && (
          <div>
            <dt>{t('Standard estimate at submission', 'برآورد استاندارد هنگام ثبت')}</dt>
            <dd>
              {money(ui, orderBaseCents(p.referencePrice, p.baseCurrency), p.baseCurrency)} ·{' '}
              {ui.time(p.referenceHours)}
            </dd>
          </div>
        )}
        {p.fileName && (
          <div>
            <dt>
              {t('Source document', 'فایل اصلی')} · {p.words.toLocaleString(ui.format)}{' '}
              {t('words', 'کلمه')}
            </dt>
            <dd>
              <a className="link" download href={'/api' + proposalBase(admin) + '/' + p.id + '/file'}>
                <Download size={15} />
                <bdi>{p.fileName}</bdi>
              </a>
            </dd>
          </div>
        )}
        {admin && (
          <div>
            <dt>{t('Rules accepted', 'پذیرش قوانین')}</dt>
            <dd>
              {p.consentAt ? (
                <>
                  <bdi>v{p.consentVersion}</bdi> · {when(p.consentAt, ui)}
                </>
              ) : p.acceptedAt ? (
                t('See the accepted order', 'سفارش پذیرفته‌شده را ببینید')
              ) : (
                t('Awaiting customer consent', 'در انتظار پذیرش مشتری')
              )}
            </dd>
          </div>
        )}
      </dl>
      <div>
        <h3>{t('Scope', 'شرح کار')}</h3>
        <p dir="auto">{p.scope}</p>
      </div>
      {p.notes && (
        <div>
          <h3>{t('Special instructions', 'توضیحات تکمیلی')}</h3>
          <p dir="auto">{p.notes}</p>
        </div>
      )}
      {p.status === 'pending' && !admin && (
        <small>
          {t(
            'Your request is awaiting review. Check here for a quote before placing your order.',
            'درخواست در انتظار بررسی است. پیش از ثبت سفارش، پیشنهاد را در این بخش ببینید.',
          )}
        </small>
      )}
      {p.status === 'declined' && (
        <div>
          <h3>{t('Request declined', 'درخواست رد شد')}</h3>
          {p.quoteNotes && <p dir="auto">{p.quoteNotes}</p>}
          {!admin && (
            <a className="link" href="#account/tickets">
              {t('Contact support', 'ارتباط با پشتیبانی')}
            </a>
          )}
        </div>
      )}
      {['quoted', 'accepted'].includes(p.status) && (
        <Quote
          key={settings.rulesVersion}
          {...{ fa, admin, settings, busy, save, openOrder }}
          proposal={p}
        />
      )}
      {admin && ['pending', 'quoted'].includes(p.status) && (
        <Review {...{ fa, settings, busy, save }} proposal={p} />
      )}
    </div>
  )
}

export default function Proposals({
  fa,
  settings,
  admin = false,
  customers,
  initialId = null,
  refresh,
  onAccepted,
  onCustom,
  openOrder,
}) {
  const ui = useSite()
  const [items, setItems] = useState([])
  const [active, setActive] = useState(initialId)
  const initialRow = useRef(null)
  const scrollToRequest = useRef(!!initialId)
  useEffect(() => {
    if (scrollToRequest.current && initialRow.current) {
      initialRow.current.scrollIntoView({ block: 'start' })
      scrollToRequest.current = false
    }
  }, [items])
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const t = ui.t
  const statuses = {
    pending: t('Pending review', 'در انتظار بررسی'),
    quoted: t('Quoted', 'پیشنهاد ارسال شد'),
    accepted: t('Accepted', 'پذیرفته شده'),
    declined: t('Declined', 'رد شده'),
  }
  const types = {
    urgent: t('Urgent translation', 'ترجمه فوری'),
    organization: t('Organization', 'همکاری سازمانی'),
    other: t('Custom translation', 'ترجمه سفارشی'),
  }
  const endpoint = proposalBase(admin)
  useEffect(() => {
    if (!loading) return
    let current = true
    api(endpoint)
      .then((data) => {
        if (current) setItems(data.proposals)
      })
      .catch((err) => {
        if (current) setError(quoteError(err, ui))
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [endpoint, loading, ui.lang])

  async function save(p, payload) {
    if (busy || loading) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await api(
        endpoint + '/' + p.id + (admin ? '' : '/accept'),
        { ...payload, revision: p.revision },
        admin ? 'PATCH' : 'POST',
      )
      if (admin) {
        setItems((list) => list.map((item) => (item.id === p.id ? result.proposal : item)))
        setFilter('')
        setNotice(
          payload.action === 'decline'
            ? t('Request declined', 'درخواست رد شد')
            : t('Quote sent', 'پیشنهاد ارسال شد'),
        )
      } else onAccepted(result.order)
    } catch (err) {
      setError(quoteError(err, ui))
      if (!admin && err.status === 409) refresh()
    } finally {
      setBusy(false)
    }
  }
  function reset() {
    setError('')
    setNotice('')
  }
  const visible = items.filter((p) => !filter || p.status === filter)
  return (
    <section className="proposals">
      <div className="proposal-toolbar">
        <select
          aria-label={t('Proposal status', 'وضعیت درخواست')}
          value={filter}
          disabled={busy}
          onChange={(e) => {
            setFilter(e.target.value)
            reset()
          }}
        >
          <option value="">{t('All proposals', 'همه درخواست‌ها')}</option>
          {Object.entries(statuses).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <button
          className="btn secondary compact"
          disabled={loading || busy}
          onClick={() => {
            reset()
            setLoading(true)
            refresh?.()
          }}
        >
          <RefreshCw size={16} />
          {t('Refresh proposals', 'به‌روزرسانی درخواست‌ها')}
        </button>
        {!admin && settings.ordersOpen && (
          <button className="btn compact" onClick={onCustom} disabled={busy}>
            <Plus size={16} />
            {t('Request a custom quote', 'درخواست پیشنهاد سفارشی')}
          </button>
        )}
      </div>
      {!visible.some((p) => p.id === active) && error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading && <small role="status">{t('Loading proposals…', 'در حال دریافت درخواست‌ها…')}</small>}
      {!loading && !error && !visible.length && (
        <div className="proposal-empty">
          <ClipboardList size={30} />
          <p>
            {filter
              ? t('No matching proposals.', 'درخواستی با این وضعیت پیدا نشد.')
              : t('No custom requests yet.', 'هنوز درخواست سفارشی ثبت نشده است.')}
          </p>
        </div>
      )}
      {visible.map((p) => {
        const open = active === p.id
        const who = admin ? customers[p.userId]?.name : null
        return (
          <article key={p.id} ref={initialId === p.id ? initialRow : null}>
            <button
              className="proposal-summary"
              aria-expanded={open}
              disabled={busy}
              onClick={() => {
                reset()
                setActive(open ? null : p.id)
              }}
            >
              <span>
                <strong>
                  <bdi>#{p.id}</bdi> · {types[p.requestType]}
                </strong>
                <small>
                  <bdi>{who || p.organization || p.fileName}</bdi>
                  {(who || p.organization || p.fileName) && ' · '}
                  {when(p.createdAt, ui)}
                </small>
              </span>
              <span className={'proposal-state ' + p.status}>{statuses[p.status]}</span>
              <ChevronDown size={18} />
            </button>
            {open && (
              <>
                <ProposalDetails
                  key={p.revision}
                  {...{ fa, admin, customers, settings, openOrder }}
                  proposal={p}
                  busy={busy || loading}
                  save={(payload) => save(p, payload)}
                />
                {notice && (
                  <p className="proposal-feedback" role="status">
                    {notice}
                  </p>
                )}
                {error && (
                  <p className="proposal-feedback error" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
          </article>
        )
      })}
    </section>
  )
}
