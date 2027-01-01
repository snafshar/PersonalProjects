import React from 'react'
import { Award, Clock3, Download } from 'lucide-react'
import { duration } from '../shared/rates'
import './OrderTerms.css'

export function orderName(item, fa) {
  if (item.proposalId && !item.hasSource) return (fa ? 'سفارش شماره ' : 'Custom order #') + item.id
  return item.fileName
}

export function timingNote(fa) {
  return fa
    ? 'زمان از تأیید پرداخت و دریافت همه مدارک محاسبه می‌شود. برای مهلت قطعی، تأیید تیم را بگیرید.'
    : 'Timing starts after payment is confirmed and all files are received. Check with the team to confirm a deadline.'
}

export default function OrderTerms({ item, fa, admin = false, openProposal }) {
  if (item.purgedAt)
    return (
      <p>
        {fa
          ? 'فایل‌های این سفارش بایگانی‌شده حذف شده‌اند.'
          : 'Files for this archived order have been deleted.'}
      </p>
    )
  const snapshot = item.pricingSnapshot ? JSON.parse(item.pricingSnapshot) : null
  const complete = item.status === 'completed'
  const cancelled = item.status === 'cancelled'
  const showTimingNote = !!item.estimatedHours && !complete && !cancelled
  const t = (en, ir) => (fa ? ir : en)
  if (
    !item.acceptedAt &&
    !item.pausedAt &&
    !item.estimatedHours &&
    !item.certificate &&
    !item.proposalId
  )
    return null
  return (
    <section className="order-terms">
      {snapshot && (
        <div>
          <span>{t('Original rate per source word', 'نرخ اولیه هر واژه مبدأ')}</span>
          <strong dir="ltr">
            {new Intl.NumberFormat(fa ? 'fa-IR' : 'en-US', {
              style: 'currency',
              currency: item.baseCurrency,
              minimumFractionDigits: 2,
              maximumFractionDigits: 6,
            }).format(snapshot.unit)}
          </strong>
        </div>
      )}
      {item.pausedAt && <strong>{t('Translation paused', 'ترجمه متوقف شده است')}</strong>}
      {!admin && item.acceptedAt && !cancelled && (
        <div>
          <span>{t('Order accepted', 'سفارش پذیرفته شد')}</span>
          <bdi>{new Date(item.acceptedAt).toLocaleDateString(fa ? 'fa-IR' : 'en-US')}</bdi>
        </div>
      )}
      {item.proposalId &&
        (openProposal ? (
          <button type="button" className="link" onClick={() => openProposal(item.proposalId)}>
            {t('View proposal #', 'مشاهده درخواست شماره ')}
            {item.proposalId}
          </button>
        ) : (
          <a className="link" href="#account/proposals">
            {t('Custom proposals', 'درخواست‌های سفارشی')} <bdi>#{item.proposalId}</bdi>
          </a>
        ))}
      {!!item.estimatedHours && (
        <div>
          <span>
            <Clock3 size={17} />
            {t('Estimated turnaround', 'زمان تقریبی تحویل')}
          </span>
          <strong>{duration(item.estimatedHours, fa)}</strong>
        </div>
      )}
      {showTimingNote && <small>{timingNote(fa)}</small>}
      {!cancelled && !!item.certificate && (
        <div>
          <span>
            <Award size={17} />
            {t('Nava Certificate of Translation', 'گواهی ترجمه نوا')}
          </span>
          {complete && item.certificateId ? (
            <a
              className="link"
              download
              href={'/api/' + (admin ? 'admin/' : '') + 'orders/' + item.id + '/certificate'}
            >
              <Download size={15} />
              {t('Download certificate', 'دانلود گواهی')}
            </a>
          ) : (
            <strong>{t('Included', 'شامل گواهی')}</strong>
          )}
        </div>
      )}
      {!cancelled && item.plan === 'premium' && (
        <small>
          {t(
            'Includes a dedicated terminology glossary.',
            'واژه‌نامه تخصصی این سفارش نیز ارائه می‌شود.',
          )}
        </small>
      )}
    </section>
  )
}
