import { localTagline, localIntro, localContact, localePath, siteUi } from './locale.js'
export { localized } from './locale.js'
export const publicPaths = [
  '/',
  '/english-to-persian',
  '/persian-to-english',
  '/blog',
  '/contact',
  '/about',
  '/rules',
]
export const isFarsi = (path) => localePath(path) === 'fa'
export function englishPath(path) {
  const code = localePath(path)
  // English lives exclusively at the unprefixed URL.
  return code === 'en' ? path : path.slice(code.length + 1) || '/'
}
export const pages = {
  '/': [
    'Document Translation in Any Language',
    'سفارش ترجمه اسناد به هر زبان',
    'Request a document translation between any two languages. Compare five plans, estimate the price and delivery time or ask for a custom quote.',
    'از هر زبان به زبان دیگر سفارش ترجمه بدهید، هزینه و زمان تحویل را با بارگذاری فایل برآورد کنید و پنج طرح را مقایسه کنید یا پیشنهاد سفارشی بگیرید.',
  ],
  '/english-to-persian': [
    'English to Persian Document Translation',
    'ترجمه متون و اسناد انگلیسی به فارسی',
    'Translate English documents into natural Persian. Learn how to specify tone, terminology and right-to-left formatting before estimating price and delivery time.',
    'راهنمای ترجمه روان اسناد انگلیسی به فارسی با انتخاب لحن و واژه‌های تخصصی و رعایت صفحه‌آرایی راست‌به‌چپ. فایل خود را برای برآورد هزینه و زمان تحویل ارسال کنید.',
  ],
  '/persian-to-english': [
    'Persian to English Document Translation',
    'ترجمه متون و اسناد فارسی به انگلیسی',
    'Order a Persian to English translation. Prepare names, dates, scans and terminology and estimate the price and delivery time for your document.',
    'سفارش ترجمه فارسی به انگلیسی برای نامه، مقاله و سند. نکات نگارش نام‌ها، تاریخ و آماده‌سازی فایل را بخوانید و هزینه و زمان تحویل را بر اساس تعداد کلمات ببینید.',
  ],
  '/contact': [
    'Contact us',
    'تماس با ما',
    'Ask about a language pair, a regional variety, a file format or a deadline. Send a message or open an order support ticket.',
    'برای پرسش درباره زبان‌های ترجمه، گویش، نوع فایل یا زمان تحویل پیام بفرستید یا سفارش خود را از طریق تیکت پیگیری کنید.',
  ],
  '/about': [
    'About us',
    'درباره ما',
    'Learn how to request a translation in any language, specify your AI preferences and follow your document from estimate to delivery.',
    'با خدمات ترجمه به زبان‌های گوناگون، نحوه تعیین محدودیت هوش مصنوعی و مراحل سفارش از برآورد هزینه تا تحویل فایل آشنا شوید.',
  ],
  '/rules': [
    'Website rules and disclaimer',
    'قوانین وب‌سایت و سلب مسئولیت',
    'Review translation terms, AI use and restrictions, language availability, estimates, certificates, privacy, payments, delivery and cancellations.',
    'قوانین سفارش ترجمه، محدودیت هوش مصنوعی، انتخاب زبان، برآورد هزینه، گواهی نوا، حریم خصوصی، پرداخت، تحویل و لغو سفارش را بخوانید.',
  ],
  '/blog': [
    'Translation blog',
    'وبلاگ ترجمه',
    'Use worked examples to check AI translations, prepare transcripts, localize apps and online stores, and choose the right translation certificate.',
    'با مثال‌های کاربردی، ترجمه هوش مصنوعی را ارزیابی کنید، ریزنمرات را آماده کنید، برنامه و فروشگاه اینترنتی را بومی‌سازی کنید و گواهی مناسب را بشناسید.',
  ],
}

// Used by the public HTML head and by both editorial previews.
export function searchSnippet({ fa, lang, route, post, settings }) {
  if (lang && lang !== 'fa' && lang !== 'en') {
    const ui = siteUi(lang)
    const metadata = new Map([
      ['/', ['Document translation in any language', localTagline]],
      ['/about', ['About us', localIntro]],
      ['/contact', ['Contact us', localContact]],
      ['/404', ['Page not found', 'Page not found']],
    ])
    if (metadata.has(route)) {
      const [name, summary] = metadata.get(route)
      return { title: ui.t(name) + ' | ' + settings.brand, description: ui.t(summary) }
    }
  }
  const key = fa ? 'Fa' : 'En'
  const info = pages[route]
  const lead = post
    ? post['title' + key]
    : info
      ? info[fa ? 1 : 0]
      : fa
        ? 'صفحه پیدا نشد'
        : 'Page not found'
  const title =
    (route === '/' && settings['siteTitle' + key]?.trim()) || lead.trim() + ' | ' + settings.brand
  const description =
    (route === '/' && settings['siteDescription' + key]?.trim()) ||
    post?.['description' + key]?.trim() ||
    info?.[fa ? 3 : 2] ||
    lead
  return { title, description }
}

export function coverIndex(slug) {
  const covers = new Map([
    ['prepare-persian-documents-for-english-translation', 0],
    ['english-to-persian-tone', 1],
    ['translation-price-word-count', 2],
    ['persian-rtl-document-formatting', 3],
  ])
  return covers.get(slug) ?? slug.length % 4
}
