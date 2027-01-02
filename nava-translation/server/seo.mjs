import { aboutEn, rulesEn } from '../shared/content.js'
import { policyCopies } from './policies.mjs'
import {
  siteUi,
  siteCodes,
  localeTag,
  localePath,
  routeLanguages,
  isRtl,
  localFaq,
} from '../shared/locale.js'
import { customerFaq } from '../shared/home.js'
import { initialPair } from '../shared/languages.js'
import { allPlans, priceDetails } from '../shared/rates.js'
import {
  englishPath,
  localized,
  pages,
  publicPaths,
  searchSnippet,
  coverIndex,
} from '../shared/routes.js'
import { getSettings } from './admin.mjs'
import { getPublished, relatedArticles } from './blog.mjs'
import { render } from '../ssr-build/render.js'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

const xml = (value) =>
  String(value)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')
    .replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
    )
const json = (value) =>
  JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026')
const socialLocale = {
  en: 'en_US',
  fa: 'fa_IR',
  fr: 'fr_FR',
  it: 'it_IT',
  es: 'es_ES',
  de: 'de_DE',
  ar: 'ar_EG',
  hi: 'hi_IN',
  zh: 'zh_CN',
  ja: 'ja_JP',
  ru: 'ru_RU',
}
const alternatives = (origin, path, tag) =>
  [...routeLanguages(path), 'x-default']
    .map((code) => tag(localeTag(code), origin + localized(path, code)))
    .join('\n')
const postPath = (post) => '/blog/' + post.slug

function sitemap(origin, posts) {
  const paths = [
    ...publicPaths.map((route) => ({ route })),
    ...posts.map((post) => ({ route: postPath(post), modified: post.updatedAt })),
  ]
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    paths
      .flatMap(({ route, modified }) =>
        routeLanguages(route).map(
          (lang) =>
            '<url><loc>' +
            xml(origin + localized(route, lang)) +
            '</loc>' +
            (modified ? '<lastmod>' + xml(modified) + '</lastmod>' : '') +
            alternatives(
              origin,
              route,
              (code, url) =>
                '<xhtml:link rel="alternate" hreflang="' + code + '" href="' + xml(url) + '"/>',
            ) +
            '</url>',
        ),
      )
      .join('\n') +
    '\n</urlset>'
  )
}

function feed(origin, posts, fa, brand) {
  const lang = fa ? 'Fa' : 'En'
  const title = brand + ' — ' + pages['/blog'][fa ? 1 : 0]
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>' +
    xml(title) +
    '</title><link>' +
    xml(origin + localized('/blog', fa)) +
    '</link><language>' +
    lang.toLowerCase() +
    '</language><description>' +
    xml(pages['/blog'][fa ? 3 : 2]) +
    '</description>' +
    posts
      .slice(0, 30)
      .map((p) => {
        const link = xml(origin + localized(postPath(p), fa))
        return (
          '<item><title>' +
          xml(p['title' + lang]) +
          '</title><link>' +
          link +
          '</link><guid>' +
          link +
          '</guid><description>' +
          xml(p['description' + lang]) +
          '</description><pubDate>' +
          new Date(p.publishedAt).toUTCString() +
          '</pubDate></item>'
        )
      })
      .join('') +
    '</channel></rss>'
  )
}

function schema({ settings, route, posts, post }, origin, url, title, description, image, code) {
  const fa = code === 'fa'
  const lang = localeTag(code)
  const ui = siteUi(code)
  const serviceName = ui.expanded ? ui.t('Document translation in any language') : pages['/'][fa ? 1 : 0]
  const key = fa ? 'Fa' : 'En'
  const direction = initialPair(settings)
  const org = { '@id': origin + '/#organization' }
  const site = { '@id': origin + '/#website' }
  const type =
    { '/about': 'AboutPage', '/contact': 'ContactPage', '/blog': 'CollectionPage' }[route] || 'WebPage'
  const organization = {
    '@type': 'Organization',
    ...org,
    name: settings.brand,
    url: origin + '/',
    logo: origin + '/nava.svg',
    sameAs: [settings.instagram, settings.telegram].filter(Boolean),
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      url: origin + ui.href('/contact'),
      email: settings.contactEmail || undefined,
      availableLanguage: ['English', 'Persian'],
    },
  }
  const page = {
    '@type': type,
    '@id': url + '#webpage',
    isPartOf: site,
    name: title,
    url,
    description,
    inLanguage: lang,
  }
  const graph = [
    organization,
    {
      '@type': 'WebSite',
      ...site,
      url: origin + '/',
      name: settings.brand,
      inLanguage: siteCodes.map(localeTag),
      publisher: org,
    },
    page,
  ]
  if (route !== '/') {
    const crumbs = [[settings.brand, '/']]
    if (post) crumbs.push([pages['/blog'][fa ? 1 : 0], '/blog'])
    crumbs.push([post ? post['title' + key] : ui.t(pages[route][0], pages[route][1]), route])
    page.breadcrumb = { '@id': url + '#breadcrumbs' }
    graph.push({
      '@type': 'BreadcrumbList',
      ...page.breadcrumb,
      itemListElement: crumbs.map(([name, path], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name,
        item: origin + ui.href(path),
      })),
    })
  }
  if (post) {
    page.mainEntity = { '@id': url + '#article' }
    if (posts.length) page.relatedLink = posts.map((p) => origin + ui.href(postPath(p)))
    graph.push({
      '@type': 'BlogPosting',
      ...page.mainEntity,
      headline: post['title' + key],
      description,
      url,
      image,
      articleSection: post['topic' + key],
      wordCount: post['body' + key]
        .trim()
        .split(/\s+/u)
        .filter((word) => word !== '##').length,
      isAccessibleForFree: true,
      isPartOf: {
        '@type': 'Blog',
        url: origin + localized('/blog', fa),
        name: pages['/blog'][fa ? 1 : 0],
      },
      hasPart: post['body' + key]
        .trim()
        .split(/\r?\n\s*\r?\n/)
        .flatMap((part, index) =>
          part.startsWith('## ')
            ? [{ '@type': 'WebPageElement', name: part.slice(3), url: url + '#section-' + index }]
            : [],
        ),
      inLanguage: lang,
      mainEntityOfPage: { '@id': page['@id'] },
      author: org,
      publisher: org,
      datePublished: post.publishedAt,
      dateModified: post.updatedAt,
    })
  } else if (route === '/blog') {
    page.mainEntity = {
      '@type': 'ItemList',
      itemListElement: posts.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: origin + localized(postPath(p), fa),
        name: p['title' + key],
      })),
    }
  } else if (route === '/' || route.endsWith('-to-persian') || route.endsWith('-to-english')) {
    page.mainEntity = {
      '@type': 'Service',
      provider: org,
      name: route === '/' ? serviceName : pages[route][fa ? 1 : 0],
      serviceType: ui.expanded ? serviceName : fa ? 'ترجمه اسناد' : 'Document translation',
      url,
      description,
      availableChannel: {
        '@type': 'ServiceChannel',
        serviceUrl: url,
        availableLanguage: siteCodes.map(localeTag),
      },
    }
    if (route === '/' && settings.showPrices)
      page.mainEntity.offers = allPlans.map((name) => ({
        '@type': 'Offer',
        name: ui.plan(name),
        description:
          name === 'custom'
            ? ui.expanded
              ? ui.t('For urgent work or organizations, propose a budget and deadline for your project.')
              : fa
                ? 'پیشنهاد قیمت و زمان برای درخواست فوری یا سازمانی'
                : 'Request a price and turnaround for urgent or organizational work'
            : ui.pair({ direction }),
        url: url + '#pricing',
        priceSpecification:
          name === 'custom'
            ? undefined
            : {
                '@type': 'UnitPriceSpecification',
                priceCurrency: 'EUR',
                price: priceDetails(settings, name, direction)
                  .unit.toFixed(6)
                  .replace(/(\.\d{2}\d*?)0+$/, '$1'),
                unitText: ui.expanded ? ui.t('Source words') : fa ? 'کلمه مبدأ' : 'source word',
              },
      }))
    if (route === '/')
      graph.push({
        '@type': 'FAQPage',
        '@id': url + '#faq',
        inLanguage: lang,
        mainEntity: (ui.expanded ? localFaq(ui.t) : customerFaq(settings, fa)).map(([q, a]) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      })
  }
  return { '@context': 'https://schema.org', '@graph': graph }
}

function headFor(data, origin, indexable) {
  const { fa, route, post, settings } = data
  const key = fa ? 'Fa' : 'En'
  const info = pages[route]
  const brand = settings.brand
  const { title, description } = searchSnippet(data)
  // Never claim translated versions of the original-language articles or full legal text.
  const supported = routeLanguages(route)
  const code = supported.includes(data.lang) ? data.lang : 'en'
  const ui = siteUi(code)
  const url = origin + localized(route, code)
  const journal = post || route === '/blog'
  const image =
    origin +
    (journal
      ? '/cover-' + (post ? coverIndex(post.slug) : 0) + '.jpg'
      : fa
        ? '/translation-fa.jpg'
        : '/translation.jpg')
  const alt = ui.expanded
    ? ui.t('Document translation in any language')
    : journal
      ? fa
        ? 'تصویر دو سند برای ترجمه فارسی و انگلیسی'
        : 'Two documents illustrating English and Persian translation'
      : fa
        ? 'سفارش ترجمه اسناد به هر زبان با نوا'
        : 'Nava document translation in any language'
  const robots = indexable
    ? 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'
    : 'noindex,nofollow'
  const tags = [
    '<title>' + xml(title) + '</title>',
    '<meta name="robots" content="' + robots + '">',
    '<meta name="description" content="' + xml(description) + '">',
  ]
  if (!info && !post) return tags.join('\n')
  tags.push(
    '<link rel="canonical" href="' + xml(url) + '">',
    alternatives(
      origin,
      route,
      (lang, href) => '<link rel="alternate" hreflang="' + lang + '" href="' + xml(href) + '">',
    ),
  )
  if (journal)
    tags.push(
      '<link rel="alternate" type="application/rss+xml" title="' +
        xml(brand + ' — ' + pages['/blog'][fa ? 1 : 0]) +
        '" href="' +
        xml(origin + localized('/feed.xml', fa)) +
        '">',
    )
  if (route === '/') tags.push('<link rel="preload" as="image" href="/atlas.webp" fetchpriority="high">')
  if (route === '/contact')
    tags.push('<link rel="preload" as="image" href="/landscape.webp" fetchpriority="high">')
  if (indexable && settings.searchVerification)
    tags.push(
      '<meta name="google-site-verification" content="' + xml(settings.searchVerification) + '">',
    )
  for (const [name, value] of Object.entries({
    'og:type': post ? 'article' : 'website',
    'og:site_name': brand,
    'og:title': title,
    'og:description': description,
    'og:url': url,
    'og:locale': socialLocale[code],
    'og:image': image,
    'og:image:width': 1200,
    'og:image:height': 630,
    'og:image:type': 'image/jpeg',
    'og:image:alt': alt,
    'twitter:image:alt': alt,
    'article:published_time': post?.publishedAt,
    'article:modified_time': post?.updatedAt,
    'article:section': post?.['topic' + key],
    'twitter:card': 'summary_large_image',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
  }))
    if (value)
      tags.push(
        '<meta ' +
          (name.startsWith('twitter:') ? 'name' : 'property') +
          '="' +
          name +
          '" content="' +
          xml(value) +
          '">',
      )
  for (const altCode of supported) {
    if (altCode !== code)
      tags.push('<meta property="og:locale:alternate" content="' + socialLocale[altCode] + '">')
  }
  tags.push(
    '<script type="application/ld+json">' +
      json(schema(data, origin, url, title, description, image, code)) +
      '</script>',
  )
  return tags.join('\n')
}

function readTemplate(dist) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  const assets = existsSync(join(dist, 'assets')) ? readdirSync(join(dist, 'assets')) : []
  function preload(prefix) {
    const path = assets.find((file) => file.startsWith(prefix + '-') && file.endsWith('.woff2'))
    return path
      ? '<link rel="preload" href="/assets/' + xml(path) + '" as="font" type="font/woff2" crossorigin>'
      : ''
  }
  const en = preload('dm-sans-latin-wght-normal') + preload('source-serif-4-latin-standard-normal')
  const fa = preload('vazirmatn-arabic-wght-normal')
  return { html, en, fa }
}

function pageHtml(template, data, origin, indexable) {
  const parts = {
    'page-head': (isRtl(data.lang) ? template.fa : template.en) + headFor(data, origin, indexable),
    'page-html': render(data),
    'page-data': '<script id="page-data" type="application/json">' + json(data) + '</script>',
  }
  // Replace placeholders in one pass so content can never become another template.
  return template.html
    .replace(
      '<html lang="en" dir="ltr">',
      '<html ' +
        ('lang="' + localeTag(data.lang) + '" dir="' + (isRtl(data.lang) ? 'rtl' : 'ltr') + '"') +
        ' style="--blue:' +
        data.settings.accent +
        '">',
    )
    .replace(/<!--(page-head|page-html|page-data)-->/g, (_, name) => parts[name])
}

function response(body, type, status = 200) {
  const raw = Buffer.from(body)
  return {
    raw,
    compressed: raw.length > 1024 ? gzipSync(raw) : null,
    type,
    status,
    etag: 'W/"' + createHash('sha256').update(raw).digest('base64url') + '"',
  }
}
function send(req, res, result, indexable) {
  const { raw, compressed, type, status, etag } = result
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
  res.setHeader('Vary', 'Accept-Encoding')
  res.setHeader('Content-Type', type + '; charset=utf-8')
  res.setHeader('ETag', etag)
  if (!indexable || status === 404) res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.headers['if-none-match'] === etag && status === 200) {
    res.statusCode = 304
    res.end()
    return
  }
  res.statusCode = status
  const gzip = compressed && /(?:^|,)\s*gzip\s*(?:,|$)/.test(req.headers['accept-encoding'] || '')
  if (gzip) res.setHeader('Content-Encoding', 'gzip')
  const bytes = gzip ? compressed : raw
  res.setHeader('Content-Length', bytes.length)
  res.end(req.method === 'HEAD' ? undefined : bytes)
}

// Only a configured production domain can opt in to crawling. Do not construct
// canonicals from arbitrary Host or forwarded headers.
function siteOrigin(req, settings) {
  const host = String(req.headers.host || '').toLowerCase()
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  const preview = /^[a-z0-9-]+--preview\.chatgpt\.site$/.test(host)
  const origin =
    settings.siteUrl ||
    (local ? 'http://' + host : preview ? 'https://' + host : 'http://localhost:3000')
  return {
    origin,
    indexable: Boolean(settings.siteUrl) && !local && !preview && new URL(origin).host === host,
  }
}

export function createPublicPages(db, dist) {
  let stamp, settings, posts, template
  const cache = new Map()
  const state = db.prepare(
    'SELECT total_changes() AS writes, (SELECT data_version FROM pragma_data_version) AS revision',
  )
  return (req, res, path) => {
    const { writes, revision } = state.get()
    const version = writes + ':' + revision
    if (stamp !== version) {
      settings = getSettings(db)
      posts = getPublished(db)
      cache.clear()
      stamp = version
    }
    const { origin, indexable: production } = siteOrigin(req, settings)
    const lang = localePath(path)
    const fa = lang === 'fa'
    const route = englishPath(path)
    const indexable = production && routeLanguages(route).includes(lang)
    const key = origin + '|' + indexable + '|' + path
    res.setHeader('Content-Language', localeTag(lang))
    if (cache.has(key)) return send(req, res, cache.get(key), indexable)
    let result
    if (path === '/robots.txt') {
      const body = indexable
        ? 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /account/\nSitemap: ' +
          origin +
          '/sitemap.xml\n'
        : 'User-agent: *\nDisallow: /\n'
      result = response(body, 'text/plain')
    } else if (path === '/sitemap.xml') result = response(sitemap(origin, posts), 'application/xml')
    else if (route === '/feed.xml')
      result = response(feed(origin, posts, fa, settings.brand), 'application/rss+xml')
    else {
      const article = route.startsWith('/blog/') ? posts.find((p) => postPath(p) === route) : null
      const exists = publicPaths.includes(route) || !!article
      const list =
        route === '/blog'
          ? posts
          : article || route.includes('-to-')
            ? relatedArticles(posts, article)
            : []
      const data = {
        settings,
        route: exists ? route : '/404',
        lang,
        fa,
        post: article || null,
        posts: list.map(({ bodyFa, bodyEn, ...summary }) => summary),
      }
      if (Object.hasOwn(policyCopies, lang)) {
        if (route === '/about' && settings.aboutEn === aboutEn)
          data.reference = { kind: 'about', text: policyCopies[lang].about }
        if (route === '/rules' && settings.rulesEn === rulesEn)
          data.reference = { kind: 'rules', text: policyCopies[lang].rules }
      }
      template ??= readTemplate(dist)
      result = response(
        pageHtml(template, data, origin, indexable && exists),
        'text/html',
        exists ? 200 : 404,
      )
    }
    if (result.status === 200) {
      if (cache.size >= 80) cache.delete(cache.keys().next().value)
      cache.set(key, result)
    }
    return send(req, res, result, indexable)
  }
}
