import { localIntro } from '../shared/locale'
import { useSite, LocalPolicy, useReference } from './Locale'
import React from 'react'
import { ArrowRight, ArrowUpRight, ArrowLeft, Rss, BookOpen, CalendarDays } from 'lucide-react'
import { pages, coverIndex } from '../shared/routes'
import { Socials, PolicyParagraph } from './Policies'
import { Estimator } from './Estimate'

export function Footer({ fa, settings, route }) {
  const ui = useSite()
  const to = (path) => ui.href(path)
  return (
    <footer className="public-footer">
      <div className="footer-main">
        <a className="brand" dir="ltr" href={to('/') + '#top'}>
          <img src="/nava.svg" alt="" width="34" height="30" />
          <span>{settings.brand}</span>
        </a>
        <div className="footer-links">
          <a href={to('/blog')}>{ui.t('Blog', 'وبلاگ')}</a>
          <a href={to('/about')}>{ui.t('About us', 'درباره ما')}</a>
          <a href={to('/contact')}>{ui.t('Contact us', 'تماس با ما')}</a>
          <a href={to('/rules')}>{ui.t('Website rules', 'قوانین وب‌سایت')}</a>
        </div>
        {route !== '/contact' && <Socials fa={fa} settings={settings} />}
      </div>
      <div className="footer-low">
        <span>
          © {new Date().getUTCFullYear()} {settings.brand}
        </span>
        <a href={to('/') + '#how'}>{ui.t('How it works', 'مراحل سفارش')}</a>
        <a href={to('/') + '#faq'}>{ui.t('FAQ', 'پرسش‌های متداول')}</a>
        <a href={to('/') + '#estimate'}>{ui.t('Estimate price and time', 'برآورد هزینه و زمان')}</a>
      </div>
    </footer>
  )
}

function serviceTitle(ui, path) {
  return ui.expanded
    ? ui.t(
        path === '/english-to-persian'
          ? 'English to Persian translation'
          : 'Persian to English translation',
      )
    : pages[path][ui.lang === 'fa' ? 1 : 0]
}
function ServiceLinks({ fa, article }) {
  const ui = useSite()
  return (
    <div className="service-links">
      {(article ? [article] : ['/english-to-persian', '/persian-to-english']).map((path) => (
        <a key={path} href={ui.href(path)}>
          {serviceTitle(ui, path)} <ArrowUpRight size={17} />
        </a>
      ))}
    </div>
  )
}

function Cover({ slug }) {
  const index = coverIndex(slug)
  return (
    <div className={'post-art art-' + index} dir="ltr" aria-hidden="true">
      <i className="halo" />
      <i className="orbit" />
      <div className="paper paper-back">
        <span>{['A', '”', '۱۲۳', 'A'][index]}</span>
        <i />
        <i />
        <i />
      </div>
      <div className="paper paper-front">
        <span lang="fa">{['آ', 'گفت‌وگو', '٪', 'راست'][index]}</span>
        <i />
        <i />
        <i />
      </div>
      <div className="post-seal">
        <img src="/nava.svg" width="36" height="30" loading="lazy" alt="" />
      </div>
    </div>
  )
}
function DateLine({ post, fa }) {
  const ui = useSite()
  return (
    <time dateTime={post.publishedAt}>
      {new Date(post.publishedAt).toLocaleDateString(ui.format, {
        dateStyle: 'long',
        timeZone: 'UTC',
      })}
    </time>
  )
}
function PostCard({ post, fa, feature = false }) {
  const ui = useSite()
  const lang = fa ? 'Fa' : 'En'
  const Heading = feature ? 'h2' : 'h3'
  return (
    <a className={'post-card' + (feature ? ' feature' : '')} href={ui.href('/blog/' + post.slug)}>
      <Cover slug={post.slug} />
      <div className="post-summary" lang={lang.toLowerCase()} dir={fa ? 'rtl' : 'ltr'}>
        <small>{post['topic' + lang]}</small>
        <Heading>{post['title' + lang]}</Heading>
        <p>{post['description' + lang]}</p>
        <div className="post-end" lang={ui.lang} dir={ui.rtl ? 'rtl' : 'ltr'}>
          <DateLine post={post} fa={fa} />
          <span>
            {ui.t('Read article', 'ادامه مطلب')} <ArrowRight className="next-arrow" size={16} />
          </span>
        </div>
      </div>
    </a>
  )
}

function Related({ posts, fa }) {
  const ui = useSite()
  if (!posts.length) return null
  return (
    <section className="post-strip">
      <div className="post-section-head">
        <h2>{ui.t('More to read', 'مقالات مرتبط')}</h2>
        <a href={ui.href('/blog')} className="link">
          {ui.t('All articles', 'همه مقاله‌ها')} <ArrowRight size={17} className="next-arrow" />
        </a>
      </div>
      <div className="post-grid">
        {posts.slice(0, 3).map((post) => (
          <PostCard key={post.slug} {...{ post, fa }} />
        ))}
      </div>
    </section>
  )
}

function Blog({ posts, fa }) {
  const ui = useSite()
  return (
    <main className="journal">
      <div className="post-strip">
        <div className="journal-lead">
          <h1>
            {ui.t('Translation ', 'وبلاگ ')}
            <em>{ui.t('blog', 'ترجمه')}</em>
          </h1>
          <p>
            {ui.t(
              'Practical guides to document translation, AI quality checks, certification and multilingual publishing.',
              'راهنماهای کاربردی ترجمه اسناد، ارزیابی ترجمه با هوش مصنوعی، گواهی ترجمه و انتشار محتوای چندزبانه',
            )}
          </p>
        </div>
        {ui.expanded && <h2>{ui.t('Articles in English')}</h2>}
        {posts.length > 0 ? (
          <PostCard fa={fa} post={posts[0]} feature />
        ) : (
          <p className="journal-lead">
            {ui.t('No articles published yet.', 'هنوز مقاله‌ای منتشر نشده است.')}
          </p>
        )}
        {posts.length > 1 && (
          <>
            <div className="post-section-head">
              <h2>{ui.t('More articles', 'مقالات بیشتر')}</h2>
              <a href={fa ? '/fa/feed.xml' : '/feed.xml'} className="link">
                <Rss size={15} /> RSS
              </a>
            </div>
            <div className="post-grid">
              {posts.slice(1).map((post) => (
                <PostCard key={post.slug} {...{ post, fa }} />
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  )
}

function Copy({ text, outline = false, fa, translated = false, rules = false, prefix = '' }) {
  const ui = useSite()
  const parts = text.trim().split(/\r?\n\s*\r?\n/)
  const headings = parts.flatMap((part, i) => (part.startsWith('## ') ? [[i, part.slice(3)]] : []))
  return (
    <div
      className="read-copy"
      lang={ui.expanded && !translated ? 'en' : undefined}
      dir={ui.expanded && !translated ? 'ltr' : undefined}
    >
      {outline && headings.length >= 3 && (
        <details className="article-outline">
          <summary>{ui.t('In this article', 'فهرست مطالب')}</summary>
          <ol>
            {headings.map(([id, label]) => (
              <li key={id}>
                <a href={'#section-' + id}>{label}</a>
              </li>
            ))}
          </ol>
        </details>
      )}
      {parts.map((part, i) =>
        part.startsWith('## ') ? (
          <h2 id={prefix + 'section-' + i} key={i}>
            {part.slice(3)}
          </h2>
        ) : (
          <PolicyParagraph key={i} text={part} highlight={rules && translated && i === 1} />
        ),
      )}
    </div>
  )
}
function CTA({ fa }) {
  const ui = useSite()
  return (
    <aside className="read-cta">
      <div>
        <h2>{ui.t('Ready to translate your document?', 'سند شما آماده است؟')}</h2>
        <a className="link" href={ui.href('/contact')}>
          {ui.t('Contact us', 'تماس با ما')}
        </a>
      </div>
      <a className="btn" href={ui.href('/') + '#estimate'}>
        {ui.t('Estimate price and time', 'برآورد هزینه و زمان')}
        <ArrowRight className="next-arrow" size={16} />
      </a>
    </aside>
  )
}
function Article({ post, posts, fa, settings }) {
  const ui = useSite()
  const lang = fa ? 'Fa' : 'En'
  const text = post['body' + lang]
  const minutes = Math.max(1, Math.ceil(text.split(/\s+/).length / 210))
  return (
    <main className="journal">
      <article className="reading">
        <a className="back-blog" href={ui.href('/blog')}>
          <ArrowLeft className="next-arrow" size={17} />
          {ui.t('Translation blog', 'وبلاگ ترجمه')}
        </a>
        {ui.expanded && <p>{ui.t('This content is available in English.')}</p>}
        <h1 lang={lang.toLowerCase()} dir="auto">
          {post['title' + lang]}
        </h1>
        <p className="standfirst" lang={lang.toLowerCase()} dir="auto">
          {post['description' + lang]}
        </p>
        <div className="article-info">
          <b>{settings.brand}</b>
          <span>
            <CalendarDays size={15} />
            <DateLine {...{ fa, post }} />
          </span>
          <span>
            <BookOpen size={15} />
            {minutes.toLocaleString(ui.format)} {ui.t('min read', 'دقیقه مطالعه')}
          </span>
        </div>
        <Copy text={text} outline fa={fa} />
        {post.slug === 'prepare-persian-documents-for-english-translation' && (
          <ServiceLinks fa={fa} article="/persian-to-english" />
        )}
        {['english-to-persian-tone', 'persian-rtl-document-formatting'].includes(post.slug) && (
          <ServiceLinks fa={fa} article="/english-to-persian" />
        )}
        <CTA fa={fa} />
      </article>
      <Related posts={posts} fa={fa} />
    </main>
  )
}
const guidance = {
  '/english-to-persian': [
    `## Who will read the Persian text?

A product manual for engineers and a welcome email for new customers need different levels of formality. Include a sentence about your readers in the order notes. If your organization already uses Persian terms for products, include those spellings as well.

## Plan for a right-to-left document

Keep the source file editable where possible. Identify product codes, units, links and email addresses that must remain in Latin script. Flag tables and captions that need a layout check. A DOCX file is usually easier to review than a scan.

## Choose a review level

For routine correspondence, start with Standard. For technical papers or business documents, Professional adds independent review. Express prioritizes delivery. Premium adds a glossary for consistent terminology. For urgent or organizational work, select Custom and include the deadline and time zone. Confirm firm deadlines with the team.`,
    `## مخاطب متن فارسی کیست؟

لحن راهنمای مهندسی با پیام خوشامدگویی به مشتریان فرق دارد. در یادداشت سفارش بنویسید چه کسانی متن را می‌خوانند و چه لحنی مناسب است. اگر برای محصول یا اصطلاحی معادل مشخصی دارید، آن را هم بنویسید.

## چیدمان راست‌به‌چپ

در صورت امکان فایل قابل ویرایش بفرستید. کد محصول، واحد، نشانی ایمیل و پیوندهایی را که باید به خط لاتین باقی بمانند مشخص کنید. اگر جدول یا زیرنویس به بررسی چیدمان نیاز دارد، توضیح دهید. بررسی فایل ورد معمولاً آسان‌تر از تصویر اسکن‌شده است.

## انتخاب سطح بازبینی

برای مکاتبه‌های معمولی طرح استاندارد مناسب است. برای مقاله تخصصی یا متن تجاری، طرح حرفه‌ای بازبینی مستقل دارد. طرح فوری در اولویت تحویل است. طرح ویژه واژه‌نامه تخصصی هم دارد. برای نیاز فوری یا سازمانی، در طرح سفارشی مهلت و منطقه زمانی را وارد کنید. مهلت قطعی را با تیم هماهنگ کنید.`,
  ],
  '/persian-to-english': [
    `## Prepare names and dates

For letters, research papers or personal documents, supply the English spelling of each name exactly as it should appear. Specify the calendar used in the original and whether you need converted dates, the originals or both. Spell out ambiguous dates in your instructions.

## Check the text before uploading

Try selecting a line from the PDF and pasting it into a text editor. If words come out in reverse order, send the original DOCX or a corrected text file. For an image-only document, run text recognition first and check the names and numbers.

## Confirm the destination’s requirements

Let the translator know if the reader expects British or American English. For official use, ask the receiving institution about certified or sworn translations before ordering. The Nava Certificate of Translation records our service and has no sworn or notarial status.`,
    `## نام‌ها و تاریخ‌ها را آماده کنید

املای انگلیسی هر نام را دقیقاً به شکلی که باید در نامه، مقاله یا سند درج شود بنویسید. نوع تقویم متن اصلی را مشخص کنید و بگویید تاریخ تبدیل‌شده، تاریخ اصلی یا هر دو لازم است. تاریخ مبهم را در توضیحات به حروف بنویسید.

## متن را پیش از بارگذاری بررسی کنید

یک خط از فایل پی‌دی‌اف را کپی و در ویرایشگر متن جای‌گذاری کنید. اگر ترتیب واژه‌ها به هم می‌ریزد، نسخه اصلی ورد یا متن اصلاح‌شده را بفرستید. برای فایل تصویری ابتدا از تشخیص متن استفاده کنید و نام‌ها و اعداد را بازبینی کنید.

## الزامات مقصد را بپرسید

اگر مخاطب انگلیسی بریتانیایی یا آمریکایی را ترجیح می‌دهد، به مترجم اطلاع دهید. برای کاربردهای رسمی پیش از سفارش از نهاد دریافت‌کننده درباره نیاز به ترجمه رسمی یا تأییدشده بپرسید. گواهی ترجمه نوا خدمات ترجمه را ثبت می‌کند و اعتبار رسمی یا محضری ندارد.`,
  ],
}
function PublishedCopy({ kind, text }) {
  const ui = useSite()
  const reference = useReference(kind, text)
  const rules = kind === 'rules'
  if (!ui.expanded) return <Copy text={text} />
  if (!reference)
    return (
      <>
        {!rules && <p className="standfirst">{ui.t(localIntro)}</p>}
        <LocalPolicy />
        <Copy text={text} />
      </>
    )
  return (
    <>
      {rules && <LocalPolicy translated={reference} />}
      <Copy text={reference} translated rules={rules} />
      {rules && (
        <details className="policy-source">
          <summary>{ui.t('Full terms in English')}</summary>
          <Copy text={text} prefix="en-" />
        </details>
      )}
    </>
  )
}
export function PublicPage({ route, fa, post, posts, settings, estimateProps }) {
  const ui = useSite()
  if (post) return <Article {...{ post, posts, fa, settings }} />
  if (route === '/blog') return <Blog {...{ posts, fa }} />
  const info = pages[route]
  const service = guidance[route]
  return (
    <main className="journal">
      <article className="reading">
        <a className="back-blog" href={ui.href('/')}>
          <ArrowLeft className="next-arrow" size={17} />
          {ui.t('Home', 'صفحه اصلی')}
        </a>
        <h1>
          {ui.expanded && route === '/about'
            ? ui.t('About us')
            : ui.expanded && route === '/rules'
              ? ui.t('Website rules and disclaimer')
              : service
                ? serviceTitle(ui, route)
                : info
                  ? info[fa ? 1 : 0]
                  : ui.t('Page not found', 'صفحه پیدا نشد')}
        </h1>
        {service ? (
          <>
            <p className="standfirst" dir="auto" lang={fa ? 'fa' : 'en'}>
              {info[fa ? 3 : 2]}
            </p>
            <Estimator {...estimateProps} />
            <Copy text={service[fa ? 1 : 0]} />
            <ServiceLinks fa={fa} />
          </>
        ) : (
          info && (
            <>
              {route === '/rules' && (
                <small className="policy-version">
                  {ui.t('Version ', 'نسخه ')}
                  {settings.rulesVersion.toLocaleString(ui.format)}
                </small>
              )}
              <PublishedCopy
                kind={route.slice(1)}
                text={settings[route.slice(1) + (fa ? 'Fa' : 'En')]}
              />
              <CTA fa={fa} />
            </>
          )
        )}
      </article>
      {service && <Related {...{ fa, posts }} />}
    </main>
  )
}
