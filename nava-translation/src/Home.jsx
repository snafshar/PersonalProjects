import { localTagline, localFaq } from '../shared/locale'
import { stepsEn } from '../shared/home'
import { useSite } from './Locale'
import { customerFaq } from '../shared/home'
import React from 'react'
import { FileUp, ListChecks, Download, Plus, LockKeyhole } from 'lucide-react'
import { Atlas } from './Atlas'
import { Estimator, Pricing } from './Estimate'

function HowItWorks({ fa, settings }) {
  const ui = useSite()
  const translated = [
    [
      ui.t('Upload your file'),
      ui.t('Select the languages and upload a document to estimate price and turnaround.'),
    ],
    [
      ui.t('Choose a plan'),
      ui.t('Compare four plans or request a custom quote for urgent or organizational work.'),
    ],
    [
      ui.t('Get your translation'),
      ui.t('After payment, track progress and download your translation and any included certificate.'),
    ],
  ]
  const steps = (
    fa
      ? settings.stepsFa
      : settings.stepsEn.map((pair, i) =>
          ui.expanded && pair.every((part, j) => part === stepsEn[i]?.[j]) ? translated[i] : pair,
        )
  ).map((pair, i) => [[FileUp, ListChecks, Download][i], ...pair])
  return (
    <section className="section" id="how">
      <h2>{ui.t('How it works', 'مراحل سفارش')}</h2>
      <div className="steps">
        {steps.map(([Icon, title, body], index) => (
          <article key={index}>
            <div className="step-icon">
              <Icon size={28} />
            </div>
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function FAQ({ fa, support, settings, currency }) {
  const ui = useSite()
  const items = ui.expanded ? localFaq(ui.t, currency) : customerFaq(settings, fa, currency)
  return (
    <section className="section faq" id="faq">
      <h2>{ui.t('Frequently asked questions', 'پرسش‌های متداول')}</h2>
      {items.map(([question, answer], index) => (
        <details key={index}>
          <summary>
            {question}
            <Plus size={20} />
          </summary>
          <p>{answer}</p>
        </details>
      ))}
      <p>
        {ui.t('Still have questions?', 'هنوز سؤال دارید؟')}{' '}
        <button className="link" onClick={support}>
          {ui.t('Contact support', 'ارتباط با پشتیبانی')}
        </button>
      </p>
    </section>
  )
}

export default function Home({ fa, choose, support, settings, ...estimator }) {
  const ui = useSite()
  return (
    <>
      <main>
        <section className="hero">
          <h1>
            {ui.t('Your words,', 'واژه‌های شما،')} <em>{ui.t('in any language.', 'به هر زبانی')}</em>
          </h1>
          <p className="tagline">
            {fa
              ? settings.taglineFa
              : settings.taglineEn === localTagline
                ? ui.t(localTagline)
                : settings.taglineEn}
          </p>
          <div className="airmail">
            <Atlas draft={estimator.draft} fa={fa} />
            <Estimator settings={settings} fa={fa} {...estimator} />
          </div>
          <div className="privacy">
            <LockKeyhole size={15} />
            {ui.t(
              'Private uploads · No account needed for an estimate',
              'بارگذاری محرمانه · برآورد بدون ثبت‌نام',
            )}
          </div>
        </section>
        <HowItWorks settings={settings} fa={fa} />
        {settings.showPrices && (
          <div className="wash">
            <section className="section" id="pricing">
              <h2>{ui.t('Translation plans', 'طرح‌های ترجمه')}</h2>
              <Pricing estimator={estimator} settings={settings} fa={fa} choose={choose} />
            </section>
          </div>
        )}
        <FAQ currency={estimator.draft.paymentCurrency} settings={settings} fa={fa} support={support} />
      </main>
    </>
  )
}
