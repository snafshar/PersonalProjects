export const publicPaths = [
  '/',
  '/english-to-persian',
  '/persian-to-english',
  '/blog',
  '/contact',
  '/about',
  '/rules',
]
export const localized = (path, fa) => (fa ? (path === '/' ? '/fa' : '/fa' + path) : path)
export const isFarsi = (path) => path === '/fa' || path.startsWith('/fa/')
export const englishPath = (path) => (isFarsi(path) ? path.slice(3) || '/' : path)
export const pages = {
  '/': [
    'English to Persian & Persian to English Translation',
    'ترجمه انگلیسی به فارسی و فارسی به انگلیسی',
    'Estimate English–Persian translation costs and delivery times. Compare five plans, request a custom quote and download a Nava certificate on eligible orders.',
    'هزینه و زمان ترجمه فارسی به انگلیسی و انگلیسی به فارسی را برآورد کنید، پنج طرح را مقایسه کنید و برای کار فوری یا سازمانی پیشنهاد قیمت بگیرید.',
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
    'Request human translation from Persian to English. Prepare names, dates, scans and terminology and estimate the price and delivery time for your document.',
    'ترجمه انسانی فارسی به انگلیسی برای نامه، مقاله و سند. نکات نگارش نام‌ها، تاریخ و آماده‌سازی فایل را بخوانید و هزینه و زمان تحویل را بر اساس تعداد کلمات ببینید.',
  ],
  '/contact': [
    'Contact us',
    'تماس با ما',
    'Ask about an English or Persian translation, a file format or a deadline. Send a message or open an order support ticket.',
    'برای پرسش درباره ترجمه فارسی یا انگلیسی، نوع فایل یا زمان تحویل پیام بفرستید یا سفارش خود را از طریق تیکت پیگیری کنید.',
  ],
  '/about': [
    'About us',
    'درباره ما',
    'Learn about our human translation service for English and Persian documents and how orders move from word count to delivery.',
    'درباره خدمات ترجمه انسانی فارسی و انگلیسی و مراحل سفارش از شمارش کلمات تا تحویل فایل ترجمه بیشتر بخوانید.',
  ],
  '/rules': [
    'Website rules and disclaimer',
    'قوانین وب‌سایت و سلب مسئولیت',
    'Review terms for translation orders, estimates, custom quotes, Nava certificates, document privacy, payments, delivery and cancellations.',
    'شرایط سفارش ترجمه، برآورد زمان، پیشنهاد سفارشی، گواهی نوا، حریم خصوصی، پرداخت، تحویل و لغو سفارش را بخوانید.',
  ],
  '/blog': [
    'Translation blog',
    'وبلاگ ترجمه',
    'Practical guides to translating between English and Persian, from preparing documents and checking word counts to choosing the right tone.',
    'راهنماهای کاربردی ترجمه فارسی و انگلیسی، از آماده‌سازی سند و شمارش کلمات تا انتخاب لحن مناسب و صفحه‌آرایی.',
  ],
}

// Used by the public HTML head and by both editorial previews.
export function searchSnippet({ fa, route, post, settings }) {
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
