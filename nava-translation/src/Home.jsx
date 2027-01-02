import { customerFaq } from '../shared/home'
import React from 'react'
import { FileUp, ListChecks, Download, Plus, LockKeyhole } from 'lucide-react'
import { Atlas } from './Atlas'
import { Estimator, Pricing } from './Estimate'

function HowItWorks({ fa, settings }) {
  const steps = (fa ? settings.stepsFa : settings.stepsEn).map((pair, i) => [
    [FileUp, ListChecks, Download][i],
    ...pair,
  ])
  return (
    <section className="section" id="how">
      <h2>{fa ? 'مراحل سفارش' : 'How it works'}</h2>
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
  const items = customerFaq(settings, fa, currency)
  return (
    <section className="section faq" id="faq">
      <h2>{fa ? 'پرسش‌های متداول' : 'Frequently asked questions'}</h2>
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
        {fa ? 'هنوز سؤال دارید؟' : 'Still have questions?'}{' '}
        <button className="link" onClick={support}>
          {fa ? 'ارتباط با پشتیبانی' : 'Contact support'}
        </button>
      </p>
    </section>
  )
}

export default function Home({ fa, choose, support, settings, ...estimator }) {
  return (
    <>
      <main>
        <section className="hero">
          <h1>
            {fa ? 'واژه‌های شما،' : 'Your words,'} <em>{fa ? 'به هر زبانی' : 'in any language.'}</em>
          </h1>
          <p className="tagline">{fa ? settings.taglineFa : settings.taglineEn}</p>
          <div className="airmail">
            <Atlas draft={estimator.draft} fa={fa} />
            <Estimator settings={settings} fa={fa} {...estimator} />
          </div>
          <div className="privacy">
            <LockKeyhole size={15} />
            {fa
              ? 'بارگذاری محرمانه · برآورد بدون ثبت‌نام'
              : 'Private uploads · No account needed for an estimate'}
          </div>
        </section>
        <HowItWorks settings={settings} fa={fa} />
        {settings.showPrices && (
          <div className="wash">
            <section className="section" id="pricing">
              <h2>{fa ? 'طرح‌های ترجمه' : 'Translation plans'}</h2>
              <Pricing estimator={estimator} settings={settings} fa={fa} choose={choose} />
            </section>
          </div>
        )}
        <FAQ currency={estimator.draft.paymentCurrency} settings={settings} fa={fa} support={support} />
      </main>
    </>
  )
}
