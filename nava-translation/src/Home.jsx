import React from 'react'
import { FileUp, ListChecks, Download, Plus, LockKeyhole } from 'lucide-react'
import { Estimator, Pricing } from './Estimate'

function HowItWorks({ fa }) {
  const steps = fa
    ? [
        [
          FileUp,
          'بارگذاری فایل',
          'زبان مبدأ را انتخاب کنید و برای دریافت برآورد فوری، سند خود را بارگذاری کنید.',
        ],
        [
          ListChecks,
          'انتخاب طرح',
          'طرح ترجمه را انتخاب کنید، توضیحات خود را بنویسید و سفارش را ثبت کنید.',
        ],
        [Download, 'دریافت ترجمه', 'وضعیت سفارش را از حساب خود پیگیری و فایل نهایی را دانلود کنید.'],
      ]
    : [
        [
          FileUp,
          'Upload your file',
          'Choose the source language and upload a document for an instant word count and price.',
        ],
        [
          ListChecks,
          'Choose a plan',
          'Pick a translation plan, add any notes for your translator, and submit your order.',
        ],
        [
          Download,
          'Get your translation',
          'Track progress in your account and download your translated document when it’s ready.',
        ],
      ]
  return (
    <section className="section" id="how">
      <h2>{fa ? 'مراحل سفارش' : 'How it works'}</h2>
      <div className="steps">
        {steps.map(([Icon, title, body]) => (
          <article key={title}>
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

function FAQ({ fa, support }) {
  const items = fa
    ? [
        [
          'چه فایل‌هایی را می‌توانم بارگذاری کنم؟',
          'فایل‌های PDF با متن قابل انتخاب، DOCX و TXT با کدگذاری UTF-8 تا ۱۰ مگابایت پذیرفته می‌شوند. برای فایل‌های اسکن‌شده ابتدا از ابزار تشخیص متن استفاده کنید.',
        ],
        [
          'هزینه ترجمه چگونه محاسبه می‌شود؟',
          'تعداد کلمات متن مبدأ در نرخ هر کلمه ضرب می‌شود. تمام قیمت‌ها به دلار آمریکا هستند و در هر دو جهت یکسان‌اند. در هنگام ثبت سفارش وجهی دریافت نمی‌شود.',
        ],
        [
          'آیا می‌توانم از فارسی به انگلیسی ترجمه کنم؟',
          'بله. برای تغییر جهت ترجمه، دکمه بین دو زبان را بزنید یا زبان مبدأ را از منو انتخاب کنید.',
        ],
        [
          'ترجمه چه مدت طول می‌کشد؟',
          'زمان تحویل به تعداد کلمات و موضوع بستگی دارد. برای مهلت‌های کوتاه، طرح فوری را انتخاب کنید و تاریخ مورد نظر را در توضیحات بنویسید. برای تأیید زمان تحویل تیکت بفرستید.',
        ],
        [
          'چه اتفاقی برای فایل من می‌افتد؟',
          'فایل برای شمارش کلمات به سرور ارسال می‌شود. فایل فقط در صورت ثبت سفارش برای انجام ترجمه و دانلود از حساب شما ذخیره می‌شود.',
        ],
      ]
    : [
        [
          'Which files can I upload?',
          'We accept text-based PDFs, DOCX documents and UTF-8 TXT files up to 10 MB. For scans, use text recognition (OCR) first so the words can be counted.',
        ],
        [
          'How is the price calculated?',
          'The estimate is your source word count multiplied by the per-word rate for your plan. Rates are in US dollars and are the same in both directions. No payment is taken when you submit an order.',
        ],
        [
          'Can I translate from Persian to English?',
          'Yes. Use the arrows between the two languages to switch directions, or choose your source language from the dropdown.',
        ],
        [
          'How long will my translation take?',
          'Timing depends on the word count and subject. For a tight deadline, choose Express and include your preferred delivery date in the order notes. Open a support ticket to confirm availability.',
        ],
        [
          'What happens to my file?',
          'The server reads your file to count words. It only saves the document if you submit an order, so the translator can work on it and you can download it in your account.',
        ],
      ]
  return (
    <section className="section faq" id="faq">
      <h2>{fa ? 'پرسش‌های متداول' : 'Frequently asked questions'}</h2>
      {items.map(([question, answer]) => (
        <details key={question}>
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

export default function Home({ fa, choose, support, ...estimator }) {
  return (
    <>
      <main>
        <section className="hero">
          <div className="scenery" aria-hidden="true" />
          <h1>
            {fa ? 'انگلیسی' : 'English'}
            <svg
              className="arrows"
              viewBox="0 0 70 50"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-label={fa ? 'به و از' : 'to and from'}
            >
              <path d="M6 17h57L50 4M64 33H7l13 13" />
            </svg>
            <em>{fa ? 'فارسی' : 'Persian'}</em>
          </h1>
          <p className="tagline">
            {fa
              ? 'ترجمه تخصصی توسط مترجمان حرفه‌ای در هر دو جهت'
              : 'Professional human translation in both directions.'}
          </p>
          <Estimator fa={fa} {...estimator} />
          <div className="privacy">
            <LockKeyhole size={15} />
            {fa ? 'فایل‌های شما محرمانه می‌مانند' : 'Your files are private and secure'}
          </div>
        </section>
        <HowItWorks fa={fa} />
        <div className="wash">
          <section className="section" id="pricing">
            <h2>{fa ? 'طرح‌های ترجمه' : 'Translation plans'}</h2>
            <Pricing fa={fa} choose={choose} />
          </section>
        </div>
        <FAQ fa={fa} support={support} />
      </main>
      <footer>
        <a className="brand" dir="ltr" href="#top">
          <img src="/nava.svg" alt="" width="34" />
          Nava
        </a>
        <span>© {new Date().getFullYear()} Nava</span>
      </footer>
    </>
  )
}
