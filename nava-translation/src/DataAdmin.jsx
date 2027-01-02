import { siteLanguages, localeTag } from '../shared/locale'
import { useSite } from './Locale'
import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Archive,
  ChevronDown,
  Database,
  Download,
  FileKey,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { api } from './api'
import { initialPair } from './Languages'
import { languages } from '../shared/languages'
import './DataAdmin.css'

const endpoint = '/admin/data'
const labels = {
  users: ['Accounts', 'حساب‌ها'],
  orders: ['Orders & files', 'سفارش و فایل‌ها'],
  proposals: ['Custom proposals', 'درخواست‌های سفارشی'],
  tickets: ['Tickets', 'تیکت‌ها'],
  messages: ['Ticket messages', 'پیام‌های تیکت'],
  inquiries: ['Contact inbox', 'پیام‌های تماس'],
  blogPosts: ['Blog articles', 'مقاله‌های وبلاگ'],
  sessions: ['Sign-in sessions', 'نشست‌های ورود'],
  paymentEvents: ['Payment history', 'سوابق پرداخت'],
  paymentLinks: ['Assigned link history', 'سوابق لینک پرداخت'],
  priceOffers: ['Price changes', 'تغییرات قیمت'],
  ticketRequests: ['Ticket requests', 'درخواست‌های تیکت'],
  mailQueue: ['Email log', 'گزارش ایمیل'],
  mailSettings: ['Email settings', 'تنظیمات ایمیل'],
  settings: ['Site settings', 'تنظیمات سایت'],
  rulesHistory: ['Rules history', 'سوابق قوانین'],
  audit: ['Activity log', 'گزارش فعالیت'],
}
const destinations = {
  users: 'customers',
  tickets: 'tickets',
  orders: 'orders',
  messages: 'tickets',
  ticketRequests: 'tickets',
  proposals: 'proposals',
  inquiries: 'inbox',
  blogPosts: 'blog',
  paymentEvents: 'payments',
  paymentLinks: 'payments',
  priceOffers: 'payments',
  mailQueue: 'mail',
  mailSettings: 'mail',
  settings: 'settings',
  rulesHistory: 'settings',
}
const actions = {
  backup: ['Encrypted backup', 'نسخه پشتیبان رمزگذاری‌شده'],
  export: ['Export CSV', 'دریافت CSV'],
  purge: ['Remove files & notes', 'حذف فایل‌ها و یادداشت‌ها'],
  delete: ['Delete record', 'حذف رکورد'],
  cancel: ['Cancel delivery', 'لغو ارسال'],
  edit: ['Edit inquiry', 'ویرایش پیام'],
  revoke: ['End session', 'پایان نشست'],
}
const additions = {
  users: ['Add customer', 'افزودن مشتری'],
  proposals: ['Offer a quote', 'پیشنهاد قیمت'],
  tickets: ['New ticket', 'تیکت جدید'],
  inquiries: ['Add inquiry', 'افزودن پیام'],
}
const title = (row, table, fa, ui) => {
  if (table === 'blogPosts') {
    const post = JSON.parse(row.draft)
    return (fa ? post.titleFa : post.titleEn) || post.titleFa || post.titleEn
  }
  return (
    row.name ||
    row.subject ||
    row.fileName ||
    row.scope ||
    row.body ||
    row.action ||
    row.kind ||
    (row.userId
      ? ui.t('Account #', 'حساب شماره ') + row.userId
      : row.orderId
        ? ui.t('Order #', 'سفارش شماره ') + row.orderId
        : ui.t(...labels[table]))
  )
}

const translations = {
  id: 'شناسه',
  name: 'نام',
  email: 'ایمیل',
  phone: 'تلفن',
  admin: 'مدیر',
  suspended: 'مسدود',
  mailLanguage: 'زبان ایمیل',
  emailAlerts: 'اعلان ایمیل',
  consentVersion: 'نسخه رضایت',
  consentAt: 'زمان رضایت',
  userId: 'شناسه مشتری',
  fileName: 'نام فایل',
  direction: 'زبان ترجمه',
  sourceName: 'زبان مبدأ',
  targetName: 'زبان مقصد',
  plan: 'طرح',
  status: 'وضعیت',
  createdAt: 'تاریخ ثبت',
  words: 'کلمات',
  price: 'قیمت پایه',
  baseCurrency: 'ارز پایه',
  pricingSnapshot: 'نرخ‌ها در زمان ثبت',
  estimatedHours: 'زمان تقریبی به ساعت',
  notes: 'یادداشت‌ها',
  paymentCurrency: 'ارز پرداخت',
  priorPaymentCurrency: 'ارز پرداخت قبلی',
  paymentMethod: 'روش پرداخت',
  paymentMinor: 'مبلغ به کوچک‌ترین واحد ارز',
  paymentRate: 'نرخ',
  paymentStatus: 'وضعیت پرداخت',
  paymentReference: 'شناسه پرداخت',
  paidAt: 'تاریخ پرداخت',
  refundedAt: 'تاریخ بازپرداخت',
  refundReference: 'شناسه بازپرداخت',
  paymentReportedAt: 'زمان گزارش پرداخت',
  paymentNote: 'یادداشت پرداخت',
  proposalId: 'شناسه درخواست',
  certificate: 'گواهی',
  certificateId: 'شناسه گواهی',
  certificateAt: 'تاریخ گواهی',
  hasSource: 'اصل سند موجود است',
  deliveryName: 'فایل تحویل',
  acceptedAt: 'تاریخ پذیرش',
  pausedAt: 'زمان توقف',
  purgedAt: 'تاریخ حذف فایل',
  revision: 'نسخه',
  requestType: 'نوع درخواست',
  organization: 'سازمان',
  scope: 'شرح کار',
  deadline: 'مهلت',
  timeZone: 'منطقه زمانی',
  budgetCents: 'بودجه به سنت',
  budgetRials: 'بودجه به ریال',
  referencePrice: 'قیمت مرجع',
  referenceHours: 'ساعات مرجع',
  quoteCents: 'قیمت پیشنهادی به سنت',
  quoteHours: 'ساعت پیشنهادی',
  quoteCertificate: 'گواهی پیشنهادی',
  quoteNotes: 'توضیحات پیشنهاد',
  reviewerId: 'بررسی‌کننده',
  reviewedAt: 'تاریخ بررسی',
  staffOrigin: 'ثبت توسط مدیر',
  subject: 'موضوع',
  orderId: 'شناسه سفارش',
  priority: 'اولویت',
  category: 'دسته',
  language: 'زبان',
  updatedAt: 'تاریخ تغییر',
  customerUnread: 'خوانده نشده توسط مشتری',
  adminUnread: 'خوانده نشده توسط مدیر',
  ticketId: 'تیکت',
  role: 'نقش',
  body: 'متن',
  message: 'پیام',
  slug: 'نامک',
  publishedAt: 'تاریخ انتشار',
  editedAt: 'تاریخ ویرایش',
  draft: 'پیش‌نویس',
  live: 'منتشر شده',
  expiresUtc: 'انقضا به وقت جهانی',
  kind: 'نوع',
  actorId: 'کاربر',
  currency: 'ارز',
  amountMinor: 'مبلغ به کوچک‌ترین واحد ارز',
  rate: 'نرخ',
  method: 'روش',
  amountCents: 'مبلغ به سنت',
  baseCents: 'قیمت پایه به سنت',
  cents: 'سنت',
  hours: 'ساعت',
  reason: 'دلیل',
  answeredAt: 'زمان پاسخ',
  recipient: 'گیرنده',
  recipientId: 'شناسه گیرنده',
  ref: 'ارجاع',
  sentAt: 'زمان ارسال',
  attempts: 'تلاش‌ها',
  error: 'خطا',
  enabled: 'فعال',
  categories: 'دسته‌ها',
  data: 'داده‌ها',
  rulesEn: 'قوانین انگلیسی',
  rulesFa: 'قوانین فارسی',
  action: 'اقدام',
  target: 'هدف',
}

function recordActions(table, row) {
  switch (table) {
    case 'users':
      return !row.admin && row.suspended ? ['delete'] : []
    case 'orders':
      return ['cancelled', 'completed'].includes(row.status)
        ? [
            ...(!row.purgedAt ? ['purge'] : []),
            ...(row.status === 'cancelled' && row.paymentStatus === 'unpaid' && !row.proposalId
              ? ['delete']
              : []),
          ]
        : []
    case 'proposals':
      return row.status === 'declined' ? ['delete'] : []
    case 'tickets':
      return row.status === 'closed' ? ['delete'] : []
    case 'messages':
      return ['delete']
    case 'sessions':
      return ['revoke']
    case 'inquiries':
      return row.status === 'resolved' ? ['edit', 'delete'] : ['edit']
    case 'mailQueue':
      return row.status === 'queued' ? ['cancel'] : row.status === 'sending' ? [] : ['delete']
    case 'blogPosts':
      return row.live === null ? ['delete'] : []
    default:
      return []
  }
}

function OfferFields({ fa, t, settings }) {
  const ui = useSite()

  const disabled = new Set(settings.disabledLanguages)
  const enabled = languages.filter((lang) => !disabled.has(lang.code))
  const [pair, setPair] = useState(() => initialPair(settings).split('-'))
  return (
    <>
      <p>
        {t(
          'Send a Custom quote for the customer to review. Only the customer can accept the terms and create the order.',
          'پیشنهاد سفارشی برای بررسی مشتری ارسال می‌شود. فقط مشتری می‌تواند شرایط را بپذیرد و سفارش ثبت کند.',
        )}
      </p>
      <div className="db-pair">
        {['source', 'target'].map((side, i) => (
          <div key={side}>
            <label className="field">
              {i ? t('Target language', 'زبان مقصد') : t('Source language', 'زبان مبدأ')}
              <select
                name={side}
                value={pair[i]}
                onChange={(e) => setPair(pair.map((v, k) => (k === i ? e.target.value : v)))}
              >
                {enabled.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {ui.language(lang.code)}
                  </option>
                ))}
                {settings.allowUnlisted !== false && (
                  <option value="other">{t('Other', 'زبان دیگر')}</option>
                )}
              </select>
            </label>
            {pair[i] === 'other' && (
              <label className="field">
                {t('Specify language', 'نام زبان')}
                <input name={side + 'Name'} required maxLength={40} dir="auto" />
              </label>
            )}
          </div>
        ))}
      </div>
      <label className="field">
        {t('Scope and instructions', 'دامنه کار و دستورالعمل‌ها')}
        <textarea name="scope" rows={3} dir="auto" required maxLength={3000} />
      </label>
      <div className="db-pair">
        <label className="field">
          {t('Price in EUR', 'قیمت به یورو')}
          <input name="quotePrice" dir="ltr" inputMode="decimal" maxLength={16} required />
        </label>
        <label className="field">
          {t('Turnaround (hours)', 'مدت کار (ساعت)')}
          <input name="quoteHours" type="number" min="1" max="43800" required />
        </label>
        <label className="field">
          {t('Target date (your local time)', 'مهلت (به وقت محلی شما)')}
          <input name="deadline" type="datetime-local" required />
        </label>
        <label className="field">
          {t('Payment currency', 'ارز پرداخت')}
          <select name="paymentCurrency" defaultValue="EUR">
            <option value="EUR">{t('Euro (EUR)', 'یورو (EUR)')}</option>
            <option value="IRR">{t('Iranian rial (IRR)', 'ریال ایران (IRR)')}</option>
          </select>
        </label>
      </div>
      {settings.certificates?.custom && (
        <label className="db-check">
          <input name="quoteCertificate" type="checkbox" />
          {t('Include the Nava certificate', 'شامل گواهی نوا')}
        </label>
      )}
    </>
  )
}
function Fields({ table, operation, row, fa, t, customers, settings }) {
  const ui = useSite()

  if (operation === 'backup')
    return (
      <>
        <p>
          {t(
            'This recovery file contains all private records and files. Save it and a separate passphrase securely. Lost passphrases cannot be recovered.',
            'این فایل بازیابی شامل همه رکوردها و فایل‌های خصوصی است. فایل و گذرواژه را جداگانه و امن نگه دارید. گذرواژه قابل بازیابی نیست.',
          )}
        </p>
        <label className="field">
          {t('Backup passphrase · 20 or more characters', 'گذرواژه پشتیبان · حداقل ۲۰ نویسه')}
          <input
            name="passphrase"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            minLength={20}
            maxLength={512}
            required
          />
        </label>
        <label className="field">
          {t('Repeat passphrase', 'تکرار گذرواژه')}
          <input
            name="again"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            minLength={20}
            maxLength={512}
            required
          />
        </label>
      </>
    )
  if (operation === 'edit')
    return (
      <>
        <label className="field">
          {t('Subject', 'موضوع')}
          <input name="subject" required defaultValue={row.subject} dir="auto" maxLength={160} />
        </label>
        <label className="field">
          {t('Status', 'وضعیت')}
          <select name="status" defaultValue={row.status}>
            <option value="new">{t('New', 'جدید')}</option>
            <option value="read">{t('Read', 'خوانده شده')}</option>
            <option value="resolved">{t('Resolved', 'حل شده')}</option>
          </select>
        </label>
      </>
    )
  if (operation !== 'add') return null
  return (
    <>
      {['users', 'inquiries'].includes(table) ? (
        <>
          <label className="field">
            {t('Full name', 'نام کامل')}
            <input name="name" required maxLength={100} dir="auto" />
          </label>
          <label className="field">
            {t('Email', 'ایمیل')}
            <input name="email" type="email" dir="ltr" required maxLength={254} />
          </label>
        </>
      ) : (
        <label className="field">
          {t('Customer', 'مشتری')}
          <select name="userId" required defaultValue="">
            <option value="">{t('Choose a customer', 'انتخاب مشتری')}</option>
            {customers
              .filter((c) => !c.suspended)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.id} · {c.name} · {c.email}
                </option>
              ))}
          </select>
        </label>
      )}
      {table === 'users' ? (
        <>
          <label className="field">
            {t('Customer password · 12 or more characters', 'رمز مشتری · حداقل ۱۲ نویسه')}
            <input
              name="newPassword"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
          </label>
          <label className="field">
            {t('Email language', 'زبان ایمیل')}
            <select name="language" defaultValue={ui.lang}>
              {Object.entries(siteLanguages).map(([code, name]) => (
                <option key={code} value={code} lang={localeTag(code)} dir="auto">
                  {name}
                </option>
              ))}
            </select>
          </label>
          <p>
            {t(
              'Verify the address first. Use a unique password and hand it over privately. No administrator access or consent is granted.',
              'ابتدا نشانی را تأیید کنید. رمز یکتا را محرمانه تحویل دهید. دسترسی مدیریت یا پذیرش قوانین ثبت نمی‌شود.',
            )}
          </p>
        </>
      ) : table === 'proposals' ? (
        <OfferFields {...{ fa, t, settings }} />
      ) : (
        <>
          {table === 'tickets' && (
            <label className="field">
              {t('Order ID (optional)', 'شناسه سفارش (اختیاری)')}
              <input name="orderId" type="number" min="1" />
            </label>
          )}
          <label className="field">
            {t('Subject', 'موضوع')}
            <input name="subject" required maxLength={160} dir="auto" />
          </label>
          <label className="field">
            {t('Message', 'پیام')}
            <textarea name="message" rows={4} required maxLength={4000} dir="auto" />
          </label>
          {table === 'tickets' && (
            <p>
              {t(
                'This support message will appear in the customer’s account and may trigger an email alert.',
                'پیام پشتیبانی در حساب مشتری نمایش داده می‌شود و ممکن است اعلان ایمیلی ارسال شود.',
              )}
            </p>
          )}
        </>
      )}
    </>
  )
}

async function download(path, body, name) {
  const res = await fetch('/api' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event('sessionexpired'))
    const message = (await res.json()).error
    throw Object.assign(new Error(message), { status: res.status })
  }
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(await res.blob())
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 60000)
}

function ActionDialog({
  table,
  operation,
  entry,
  close,
  complete,
  fa,
  t,
  q,
  total,
  customers,
  settings,
}) {
  const ui = useSite()

  const dialog = useRef(null)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const row = entry?.row
  const destructive = ['revoke', 'delete', 'purge', 'cancel'].includes(operation)
  const name = ui.t(...(operation === 'add' ? additions[table] : actions[operation]))
  const confirm = operation === 'backup' ? 'BACKUP' : row ? operation + ' ' + row.id : ''
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  const guidance = {
    export: t(
      'Download all matching records. Contact details and document metadata may be private. Uploaded files, login secrets and provider links are excluded.',
      'همه رکوردهای منطبق دریافت می‌شوند. اطلاعات تماس و مشخصات اسناد ممکن است خصوصی باشند. فایل‌ها، اطلاعات محرمانه ورود و لینک درگاه در این خروجی نیستند.',
    ),
    purge: t(
      'Permanently erase the original, translation, certificate PDF, filenames, quote explanations and order notes. The receipt, consent and linked quote history remain. Delivery can no longer be changed.',
      'اصل سند، ترجمه، فایل گواهی، نام فایل‌ها، توضیح تغییر قیمت و یادداشت سفارش برای همیشه حذف می‌شوند. رسید، رضایت و سابقه پیشنهاد می‌ماند. تغییر تحویل دیگر ممکن نیست.',
    ),
    delete:
      table === 'tickets'
        ? t(
            'Permanently delete this ticket and every message in it.',
            'این تیکت و همه پیام‌های آن برای همیشه حذف می‌شوند.',
          )
        : t(
            'Permanently delete this record. Linked records may prevent deletion.',
            'این رکورد برای همیشه حذف می‌شود. سوابق وابسته ممکن است مانع حذف شوند.',
          ),
    revoke: t(
      'The affected device will need to sign in again.',
      'ورود مجدد در این دستگاه لازم خواهد بود.',
    ),
    cancel: t(
      'The selected email will be removed from the sending queue.',
      'ارسال ایمیل انتخاب‌شده لغو می‌شود.',
    ),
  }
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form))
    setError('')
    if (operation === 'backup' && body.passphrase !== body.again)
      return setError(t('The passphrases differ.', 'گذرواژه‌ها یکسان نیستند.'))
    if (body.confirm !== confirm && confirm)
      return setError(t('Copy the exact confirmation text.', 'متن تأیید را دقیق وارد کنید.'))
    delete body.again
    if (row) Object.assign(body, { id: row.id, version: entry.version })
    if (body.userId) body.userId = Number(body.userId)
    if ('orderId' in body) body.orderId = body.orderId ? Number(body.orderId) : null
    if (operation === 'add' && table === 'proposals') {
      if (!Number.isFinite(Date.parse(body.deadline)))
        return setError(t('Check the target date.', 'مهلت را بررسی کنید.'))
      Object.assign(body, {
        direction: body.source + '-' + body.target,
        baseCurrency: 'EUR',
        quoteHours: Number(body.quoteHours),
        quoteCertificate: !!body.quoteCertificate,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        deadline: new Date(body.deadline).toISOString(),
      })
    }
    setBusy(true)
    try {
      const path = endpoint + '/' + table + '/' + operation
      let result
      if (operation === 'backup')
        await download(
          endpoint + '/backup',
          body,
          'nava-' + new Date().toISOString().slice(0, 10) + '.nava',
        )
      else if (operation === 'export') await download(path, { ...body, q }, 'nava-' + table + '.csv')
      else result = await api(path, body)
      complete(result?.id)
    } catch (e) {
      form.elements.password.value = ''
      setError(
        !fa
          ? e.message
          : e.status === 403
            ? 'رمز یا دسترسی مدیریت را بررسی کنید.'
            : e.status === 429
              ? 'لطفاً کمی بعد دوباره تلاش کنید.'
              : e.status === 409
                ? 'رکورد تغییر کرده یا به سوابق دیگری وابسته است. پس از بررسی وضعیت دوباره تلاش کنید.'
                : 'اطلاعات و شرایط درخواست را بررسی کنید.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      className="db-dialog"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form onSubmit={submit} autoComplete="off">
        <div className="db-between">
          <h2>{name}</h2>
          <button type="button" aria-label={t('Close', 'بستن')} disabled={busy} onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="db-selected">
          {ui.t(...labels[table])}{' '}
          {row && (
            <>
              · #{row.id} · <bdi>{title(row, table, fa, ui)}</bdi>
            </>
          )}
          {operation === 'export' && (
            <>
              {' '}
              · {total} {q && <bdi> · {q}</bdi>}
            </>
          )}
        </div>
        <fieldset disabled={busy}>
          {guidance[operation] && <p>{guidance[operation]}</p>}
          <Fields {...{ table, operation, row, fa, t, customers, settings }} />
          <label className="field">
            {t('Your administrator password', 'رمز عبور مدیریت شما')}
            <input
              type="password"
              name="password"
              dir="ltr"
              autoComplete="current-password"
              maxLength={128}
              required
            />
          </label>
          {confirm && operation !== 'edit' ? (
            <label className="field">
              <span>
                {t('Type the following text to confirm', 'برای تأیید عبارت زیر را وارد کنید')}{' '}
                <code dir="ltr">{confirm}</code>
              </span>
              <input name="confirm" required dir="ltr" autoComplete="off" />
            </label>
          ) : confirm ? (
            <input type="hidden" name="confirm" value={confirm} />
          ) : null}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="db-tools">
            <button type="button" className="btn compact secondary" onClick={close}>
              {t('Cancel', 'انصراف')}
            </button>
            <button type="submit" className={'btn compact' + (destructive ? ' danger' : '')}>
              {busy ? t('Working…', 'در حال انجام…') : name}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  )
}
function Entry({ table, entry, open, act, fa, t }) {
  const ui = useSite()

  const { row } = entry
  const id = row.id
  const dest = destinations[table]
  const linked =
    dest === 'payments'
      ? row.orderId
      : dest === 'tickets'
        ? (row.ticketId ?? id)
        : ['blog', 'settings', 'inbox', 'mail'].includes(dest)
          ? null
          : id
  const tools = recordActions(table, row)
  const secondary = [
    row.email,
    row.direction && ui.pair(row),
    row.recipient,
    row.status,
    row.publishedAt || row.createdAt || row.expiresUtc,
  ]
    .filter(Boolean)
    .join(' · ')
  const file = '/api/admin/' + table + '/' + id + '/'
  return (
    <details className="db-record">
      <summary>
        <bdi dir="ltr">#{id}</bdi>
        <span>
          <strong dir="auto">{title(row, table, fa, ui)}</strong>
          {secondary && <small dir="auto">{secondary}</small>}
        </span>
        <ChevronDown size={18} />
      </summary>
      <div className="db-tools">
        {dest && (
          <button type="button" className="btn compact secondary" onClick={() => open(dest, linked)}>
            <ArrowUpRight size={16} />
            {t('Manage', 'مدیریت')}
          </button>
        )}
        {((table === 'orders' && !!row.hasSource) || (table === 'proposals' && row.fileName)) && (
          <a href={file + 'file'} download>
            <Download size={15} />
            {t('Original', 'اصل سند')}
          </a>
        )}
        {row.deliveryName && (
          <a href={file + 'delivery'} download>
            <Download size={15} />
            {t('Translation', 'ترجمه')}
          </a>
        )}
        {row.certificateId && !row.purgedAt && (
          <a href={file + 'certificate'} download>
            <Download size={15} />
            {t('Certificate', 'گواهی')}
          </a>
        )}
        {tools.map((action) => (
          <button
            type="button"
            key={action}
            className={action === 'edit' ? 'link' : 'db-danger'}
            onClick={() => act(action, entry)}
          >
            {ui.t(...actions[action])}
          </button>
        ))}
      </div>
      <dl>
        {Object.entries(row)
          .filter(([, value]) => value !== null && value !== '')
          .map(([key, value]) => {
            let shown = String(value)
            if (key === 'direction') shown = ui.pair(row)
            if (['data', 'draft', 'live', 'categories'].includes(key)) {
              try {
                shown = JSON.stringify(JSON.parse(value), null, 2)
              } catch {
                /* Preserve the original value. */
              }
            }
            const label =
              (fa && translations[key]) ||
              key.replace(/([A-Z])/g, ' $1').replace(/^./, (first) => first.toUpperCase())
            return (
              <div key={key}>
                <dt>{ui.t(label)}</dt>
                <dd dir="auto">{shown}</dd>
              </div>
            )
          })}
      </dl>
    </details>
  )
}

export default function DataAdmin({ fa, refresh, open, customers = [], settings = {} }) {
  const ui = useSite()

  const t = ui.t
  const [table, setTable] = useState('users'),
    [counts, setCounts] = useState({})
  const [page, setPage] = useState(1),
    [q, setQuery] = useState(''),
    [search, setSearch] = useState('')
  const [data, setData] = useState(null),
    [error, setError] = useState(false),
    [revision, setRevision] = useState(0)
  const [dialog, setDialog] = useState(null),
    [notice, setNotice] = useState('')
  useEffect(() => {
    let stale = false
    setData(null)
    setError(false)
    Promise.all([api(endpoint), api(endpoint + '/' + table + '/list', { q, page })])
      .then(([catalog, result]) => {
        if (!stale) {
          setCounts(catalog.counts)
          setData(result)
        }
      })
      .catch(() => {
        if (!stale) setError(true)
      })
    return () => {
      stale = true
    }
  }, [table, page, q, revision])
  function load(name) {
    setTable(name)
    setQuery('')
    setSearch('')
    setPage(1)
    setNotice('')
    setRevision((v) => v + 1)
  }
  function act(operation, entry) {
    setDialog({ operation, entry })
  }
  function complete(id) {
    const download = ['export', 'backup'].includes(dialog.operation)
    const add = dialog.operation === 'add'
    setDialog(null)
    setNotice(
      download
        ? t('Download prepared. Store the file privately.', 'فایل آماده شد. آن را محرمانه نگه دارید.')
        : t('Saved', 'ذخیره شد') + (id ? ' · #' + id : ''),
    )
    if (add) {
      setQuery('')
      setSearch('')
      setPage(1)
    }
    if (!download) {
      setRevision((v) => v + 1)
      refresh()
    }
  }
  const hints = {
    users: t(
      'Manage access in Accounts. Suspend a customer before deleting. Accounts with linked history must be retained.',
      'دسترسی را از بخش حساب‌ها مدیریت کنید. پیش از حذف، مشتری را مسدود کنید. حساب‌های دارای سابقه وابسته باید حفظ شوند.',
    ),
    orders: t(
      'Customers create orders by submitting files or accepting a quote. Only closed orders can have their files cleared.',
      'مشتری با ارسال سند یا پذیرش پیشنهاد سفارش می‌دهد. حذف فایل تنها برای سفارش بسته‌شده ممکن است.',
    ),
    proposals: t(
      'Send an offer or review existing requests. A customer must accept the terms before payment.',
      'پیشنهاد ارسال کنید یا درخواست‌های موجود را بررسی کنید. پرداخت پس از پذیرش شرایط توسط مشتری انجام می‌شود.',
    ),
    tickets: t(
      'Start a conversation or manage replies. Close a thread before deleting it.',
      'گفت‌وگو ایجاد و پاسخ‌ها را مدیریت کنید. پیش از حذف، تیکت را ببندید.',
    ),
    messages: t(
      'Only messages in closed conversations can be deleted. At least one message must remain in a ticket.',
      'حذف پیام فقط در گفت‌وگوی بسته‌شده مجاز است. دست‌کم یک پیام باید در تیکت باقی بماند.',
    ),
    inquiries: t(
      'Record an inquiry, edit its subject or status, or delete a resolved inquiry.',
      'پیام جدید ثبت کنید، موضوع یا وضعیت را ویرایش یا پیام حل‌شده را حذف کنید.',
    ),
    sessions: t(
      'End sessions for other users. Sign out from the header to end your own session.',
      'نشست‌های کاربران دیگر را پایان دهید. برای پایان نشست خود، از گزینه خروج استفاده کنید.',
    ),
    blogPosts: t(
      'Create and edit in Blog. Unpublish an article before deleting it.',
      'ایجاد و ویرایش در بخش وبلاگ انجام می‌شود. پیش از حذف، انتشار را متوقف کنید.',
    ),
    paymentLinks: t(
      'The link history contains only order IDs. Manage the current link in Payments.',
      'فقط شماره سفارش در سوابق لینک‌ها نمایش داده می‌شود. لینک فعلی را در پرداخت‌ها مدیریت کنید.',
    ),
    mailQueue: t(
      'Cancel queued messages or delete a finished record. Review failed messages in Email notifications.',
      'ارسال پیام در صف را لغو یا سابقه نهایی را حذف کنید. پیام ناموفق را در اعلان‌های ایمیلی بررسی کنید.',
    ),
  }
  const heading = ui.t(...labels[table])
  return (
    <section className="ctl-box db-browser">
      <div className="db-between">
        <div className="db-label">
          <span className="ctl-glyph">
            <Database size={21} />
          </span>
          <div>
            <h2>{t('Records & backups', 'رکوردها و پشتیبان‌گیری')}</h2>
            <small>{t('Administrator access only', 'فقط برای مدیران')}</small>
          </div>
        </div>
        <button type="button" className="btn secondary compact" onClick={() => act('backup')}>
          <FileKey size={16} />
          {ui.t(...actions.backup)}
        </button>
      </div>
      <div className="db-fields">
        <label className="field">
          {t('Collection', 'مجموعه')}
          <select name="collection" value={table} onChange={(e) => load(e.target.value)}>
            {(Object.keys(counts).length ? Object.keys(counts) : [table]).map((key) => (
              <option key={key} value={key}>
                {labels[key] ? ui.t(...labels[key]) : key}{' '}
                {counts[key] != null ? ' · ' + counts[key] : ''}
              </option>
            ))}
          </select>
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            setQuery(search.trim())
            setNotice('')
            setRevision((v) => v + 1)
          }}
        >
          <label className="field">
            {t('Search records', 'جستجوی رکوردها')}
            <input
              type="search"
              dir="auto"
              name="query"
              maxLength={120}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button type="submit" className="btn compact" aria-label={t('Search', 'جستجو')}>
            <Search size={18} />
          </button>
        </form>
      </div>
      <div className="db-between">
        <strong>
          {heading} {data && '· ' + data.total.toLocaleString(ui.format)}
        </strong>
        <div className="db-tools">
          <button
            type="button"
            className="link"
            aria-label={t('Refresh records', 'به‌روزرسانی رکوردها')}
            onClick={() => setRevision((v) => v + 1)}
          >
            <RefreshCw size={17} />
          </button>
          {additions[table] && (
            <button type="button" className="link" onClick={() => act('add')}>
              <Plus size={16} />
              {ui.t(...additions[table])}
            </button>
          )}
          {table === 'orders' && (
            <button type="button" className="link" onClick={() => load('proposals')}>
              {t('Offer a quote', 'پیشنهاد قیمت')}
            </button>
          )}
          {['settings', 'mailSettings', 'blogPosts'].includes(table) && (
            <button type="button" className="link" onClick={() => open(destinations[table])}>
              {t('Manage', 'مدیریت')}
            </button>
          )}
          <button type="button" className="link" disabled={!data?.total} onClick={() => act('export')}>
            <Download size={16} />
            {ui.t(...actions.export)}
          </button>
        </div>
      </div>
      <p>
        {hints[table] ||
          t(
            'History is retained for accountability. Use the linked controls for changes.',
            'سوابق برای پیگیری حفظ می‌شوند. تغییرات را از پنل مربوط به آن انجام دهید.',
          )}
      </p>
      {q && (
        <button className="link" type="button" onClick={() => load(table)}>
          {t('Clear filter', 'پاک کردن فیلتر')} · <bdi>{q}</bdi> ×
        </button>
      )}
      {notice && (
        <p role="status" className="ctl-success">
          {notice}
        </p>
      )}
      {error ? (
        <p role="alert" className="error">
          {t(
            'Unable to load records. Refresh and try again.',
            'بارگیری رکوردها انجام نشد. دوباره تلاش کنید.',
          )}
        </p>
      ) : !data ? (
        <p role="status">{t('Loading…', 'در حال بارگیری…')}</p>
      ) : data.total === 0 ? (
        <p className="ctl-empty">
          <Archive size={24} /> {t('No matching records', 'رکوردی یافت نشد')}
        </p>
      ) : (
        <>
          <div>
            {data.rows.map((entry) => (
              <Entry
                key={table + entry.row.id + entry.version}
                {...{ entry, open, act, table, fa, t }}
              />
            ))}
          </div>
          {data.pages > 1 && (
            <div className="db-between">
              <button
                type="button"
                className="link"
                disabled={data.page <= 1}
                onClick={() => setPage(data.page - 1)}
              >
                <ArrowLeft size={16} className="next-arrow" />
                {t('Previous', 'قبلی')}
              </button>
              <bdi>
                {data.page} / {data.pages}
              </bdi>
              <button
                type="button"
                className="link"
                disabled={data.page >= data.pages}
                onClick={() => setPage(data.page + 1)}
              >
                {t('Next', 'بعدی')}
                <ArrowRight size={16} className="next-arrow" />
              </button>
            </div>
          )}
        </>
      )}
      {dialog && (
        <ActionDialog
          {...{ ...dialog, table, fa, t, q, total: data?.total, complete, customers, settings }}
          close={() => setDialog(null)}
        />
      )}
    </section>
  )
}
