import React from 'react'
import { FileUp, ListChecks, Download, Plus, LockKeyhole } from 'lucide-react'
import { Latest, ServiceLinks } from './PublicPages'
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

function FAQ({ fa, support, settings }) {
  const items = fa ? settings.faqFa : settings.faqEn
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

export default function Home({ fa, choose, support, posts, settings, ...estimator }) {
  return (
    <>
      <main>
        <section className="hero">
          <div className="scenery" aria-hidden="true" />
          <h1>
            <span className="visually-hidden">
              {fa ? 'ترجمه دوطرفه ' : 'Document translation between '}
            </span>
            {fa ? 'انگلیسی' : 'English'}
            <svg
              className="arrows"
              viewBox="0 0 70 50"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 17h57L50 4M64 33H7l13 13" />
            </svg>
            <span className="visually-hidden">{fa ? ' و ' : ' and '}</span>
            <em>{fa ? 'فارسی' : 'Persian'}</em>
          </h1>
          <p className="tagline">{fa ? settings.taglineFa : settings.taglineEn}</p>
          <Estimator settings={settings} fa={fa} {...estimator} />
          <div className="privacy">
            <LockKeyhole size={15} />
            {fa ? 'فایل‌های شما محرمانه می‌مانند' : 'Your files are private and secure'}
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
        <ServiceLinks fa={fa} />
        <Latest posts={posts} fa={fa} />
        <FAQ settings={settings} fa={fa} support={support} />
      </main>
    </>
  )
}
