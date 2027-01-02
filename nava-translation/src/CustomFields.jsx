import { useSite } from './Locale'
import { parseMinor } from '../shared/currency.js'
import React, { useState } from 'react'

// Resolve the *chosen zone's* wall time, independently of the device zone.
// Sample both offsets on either side of a possible clock change. Gaps are
// invalid. For a repeated time we show the earlier instant explicitly in UTC.
function deadlineUTC(wall, timeZone) {
  if (!wall || !timeZone) return null
  const stamp = Date.parse(wall + 'Z')
  if (!Number.isFinite(stamp)) return null
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  })
  function localAt(utc) {
    const parts = Object.fromEntries(
      formatter.formatToParts(utc).map(({ type, value }) => [type, Number(value)]),
    )
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute)
  }
  const day = 86400000
  for (const sample of [stamp - day, stamp + day]) {
    const utc = stamp + sample - localAt(sample)
    if (localAt(utc) === stamp) return new Date(utc).toISOString()
  }
  return null
}

function budgetCents(text) {
  if (!text.trim()) return undefined
  try {
    const cents = parseMinor(text, 'EUR')
    return cents <= 100000000 ? cents : null
  } catch {
    return null
  }
}

export function proposalInput(draft, fa, available, ui) {
  const form = draft.custom || defaultFields
  const deadline = deadlineUTC(form.deadline, form.timeZone)
  const max = new Date()
  max.setUTCFullYear(max.getUTCFullYear() + 5)
  if (!deadline || Date.parse(deadline) <= Date.now() || Date.parse(deadline) > max.getTime())
    throw new Error(
      ui.t(
        'Choose a valid time within the next five years.',
        'یک تاریخ و ساعت معتبر در پنج سال آینده انتخاب کنید.',
      ),
    )
  if (!form.scope.trim())
    throw new Error(ui.t('Describe the scope of your project.', 'شرح پروژه را بنویسید.'))
  const domestic = draft.paymentCurrency === 'IRR'
  const cents = domestic
    ? undefined
    : budgetCents(/^\s*\d+,\d{1,2}\s*$/.test(form.budget) ? form.budget.replace(',', '.') : form.budget)
  let rials
  if (domestic && form.budgetRials?.trim()) {
    try {
      rials = parseMinor(form.budgetRials, 'IRR')
    } catch {
      throw new Error(
        ui.t('Enter a positive budget in whole rials.', 'بودجه را به ریال و بدون اعشار وارد کنید.'),
      )
    }
  }
  if (cents === null)
    throw new Error(
      ui.t(
        'Enter a budget from €0.01 to €1,000,000 with up to two decimal places.',
        'بودجه‌ای بین ۰٫۰۱ و ۱٬۰۰۰٬۰۰۰ یورو با حداکثر دو رقم اعشار وارد کنید.',
      ),
    )
  return {
    requestType: form.requestType,
    organization: form.organization.trim(),
    scope: form.scope.trim(),
    deadline,
    timeZone: form.timeZone,
    budgetCents: cents,
    budgetRials: rials,
    certificate: available && form.certificate,
  }
}

function localZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}
const defaultFields = {
  requestType: 'urgent',
  organization: '',
  scope: '',
  deadline: '',
  budget: '',
  budgetRials: '',
  certificate: false,
}

export default function CustomFields({ fa, draft, change, available }) {
  const ui = useSite()
  const [zones] = useState(() => {
    const device = localZone()
    const list = Intl.supportedValuesOf?.('timeZone') || [
      'Asia/Tehran',
      'Asia/Dubai',
      'Europe/London',
      'Europe/Paris',
      'America/New_York',
      'America/Toronto',
      'America/Los_Angeles',
      'Australia/Sydney',
    ]
    return [...new Set([device, 'UTC', ...list])]
  })
  const form = draft.custom || { ...defaultFields, timeZone: zones[0] }
  const update = (name, value) => change({ custom: { ...form, [name]: value } })
  const bind = (name) => ({
    name,
    value: form[name] ?? '',
    onChange: (e) => update(name, e.target.value),
  })
  const utc = React.useMemo(
    () => deadlineUTC(form.deadline, form.timeZone),
    [form.deadline, form.timeZone],
  )
  const zoneOptions = React.useMemo(
    () =>
      zones.map((zone) => (
        <option key={zone} value={zone}>
          {zone.replaceAll('_', ' ')}
        </option>
      )),
    [zones],
  )
  return (
    <>
      <div className="proposal-pair">
        <label className="field">
          {ui.t('Request type', 'نوع درخواست')}
          <select {...bind('requestType')}>
            <option value="urgent">{ui.t('Urgent translation', 'ترجمه فوری')}</option>
            <option value="organization">{ui.t('Organization', 'همکاری سازمانی')}</option>
            <option value="other">{ui.t('Other project', 'سایر درخواست‌ها')}</option>
          </select>
        </label>
        <label className="field">
          {ui.t('Organization (optional)', 'نام سازمان (اختیاری)')}
          <input {...bind('organization')} autoComplete="organization" maxLength={160} dir="auto" />
        </label>
      </div>
      <label className="field">
        {ui.t('Project scope', 'شرح پروژه')}
        <textarea
          {...bind('scope')}
          dir="auto"
          rows={3}
          required
          maxLength={3000}
          placeholder={ui.t(
            'Describe the documents, approximate length and output format.',
            'نوع سند، حجم تقریبی کار و قالب مورد نیاز را بنویسید.',
          )}
        />
      </label>
      <div className="proposal-pair">
        <label className="field">
          {ui.t('Requested deadline', 'مهلت درخواستی (میلادی)')}
          <input type="datetime-local" required dir="ltr" {...bind('deadline')} />
        </label>
        <label className="field">
          {ui.t('Time zone', 'منطقه زمانی')}
          <select {...bind('timeZone')} dir="ltr" required>
            {zoneOptions}
          </select>
        </label>
      </div>
      {form.deadline && (
        <small className="proposal-zone" role="status">
          {utc ? (
            <>
              {ui.t('Equivalent to', 'معادل')}{' '}
              <bdi dir="ltr">{utc.slice(0, 16).replace('T', ' ')} UTC</bdi>
            </>
          ) : fa ? (
            'این ساعت در منطقه زمانی انتخابی معتبر نیست.'
          ) : ui.expanded ? (
            ui.t('The selected time does not exist in this time zone.')
          ) : (
            'This local time does not exist in the selected time zone.'
          )}
        </small>
      )}
      <div className="proposal-pair">
        <label className="field">
          {draft.paymentCurrency === 'IRR' ? (
            <>
              {ui.t('Budget in IRR (optional)', 'بودجه پیشنهادی به ریال (اختیاری)')}
              <input
                dir="ltr"
                {...bind('budgetRials')}
                inputMode="numeric"
                maxLength={16}
                placeholder="0"
              />
            </>
          ) : (
            <>
              {ui.t('Budget in EUR (optional)', 'بودجه پیشنهادی به یورو (اختیاری)')}
              <input
                dir="ltr"
                {...bind('budget')}
                inputMode="decimal"
                maxLength={10}
                placeholder="0.00"
              />
            </>
          )}
        </label>
        {available && (
          <label className="proposal-certificate-request">
            <input
              type="checkbox"
              name="certificate"
              checked={form.certificate}
              onChange={(e) => update('certificate', e.target.checked)}
            />
            {ui.t('Request a Nava Certificate of Translation', 'گواهی ترجمه نوا می‌خواهم')}
          </label>
        )}
      </div>
      {draft.paymentCurrency === 'IRR' && (
        <small className="proposal-zone">
          {ui.t(
            'Enter your budget in whole rials. Check the final amount before paying',
            'بودجه را به ریال بنویسید. پیش از پرداخت، مبلغ نهایی به ریال اعلام می‌شود',
          )}{' '}
          (<bdi>{draft.paymentCurrency}</bdi>).
        </small>
      )}
      <label className="field">
        {ui.t('Special instructions (optional)', 'توضیحات تکمیلی (اختیاری)')}
        <textarea
          rows={2}
          name="notes"
          maxLength={4000}
          dir="auto"
          value={draft.notes}
          onChange={(e) => change({ notes: e.target.value })}
        />
      </label>
    </>
  )
}
