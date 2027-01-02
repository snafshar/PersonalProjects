import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buffer } from 'node:stream/consumers'
import { gunzipSync } from 'node:zlib'
import { posts } from '../shared/posts.js'
import { setSession } from './auth.mjs'
import { openDatabase } from './db.mjs'
import { createApp } from './index.mjs'

const host = 'translations.example.org'
const origin = 'https://' + host
const pages = [
  '/',
  '/blog',
  '/contact',
  '/about',
  '/rules',
  '/english-to-persian',
  '/persian-to-english',
]
const paths = [...pages, ...posts.map((post) => '/blog/' + post.slug)]
const faPath = (path) => (path === '/' ? '/fa' : '/fa' + path)
const interfaces = ['en', 'fr', 'it', 'es', 'ar', 'ru', 'zh', 'ja', 'hi', 'fa', 'de']
const translated = ['/', '/contact', '/about']
const variants = (path) => (translated.includes(path) ? interfaces : ['en', 'fa'])
const translatedPath = (path, code) =>
  code === 'en' || code === 'x-default' ? path : '/' + code + (path === '/' ? '' : path)
const tag = (code) => (code === 'zh' ? 'zh-Hans' : code)

async function setup(t, configure = true) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-seo-'))
  const db = openDatabase(directory)
  const server = createApp({ directory })
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const id = db
    .prepare(
      "INSERT INTO users (name,email,salt,passwordHash,admin) VALUES ('Editor','private-editor@example.org',X'00',X'00',1)",
    )
    .run().lastInsertRowid
  let cookie
  setSession(
    db,
    { headers: {}, socket: {} },
    {
      setHeader: (_, value) => {
        cookie = value.split(';')[0]
      },
    },
    id,
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')

  // Send production and preview Host headers without DNS or outside network access.
  async function get(path, { headers, status = 200, method = 'GET', body } = {}) {
    const req = request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path,
      method,
      headers: { host, ...headers },
    })
    req.end(body)
    const [res] = await once(req, 'response')
    const bytes = await buffer(res)
    assert.equal(res.statusCode, status, method + ' ' + path + ' returned ' + res.statusCode)
    const data = bytes.length && res.headers['content-encoding'] === 'gzip' ? gunzipSync(bytes) : bytes
    return { headers: res.headers, text: data.toString() }
  }
  async function admin(path, input, status = 200) {
    const res = await get('/api/admin/' + path, {
      method: path === 'blog' ? 'POST' : 'PATCH',
      status,
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(input),
    })
    assert.match(res.headers['x-robots-tag'], /noindex/)
    return JSON.parse(res.text)
  }
  if (configure) await admin('settings', { siteUrl: origin })
  return { get, admin, cookie }
}

function structured(html) {
  const data = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)
  assert.ok(data, 'Missing JSON-LD script')
  const schema = JSON.parse(data[1])
  assert.equal(schema['@context'], 'https://schema.org')
  return (type) => schema['@graph'].find((item) => item['@type'] === type)
}

test('indexing requires an explicit public domain and a matching host, even with cached pages', async (t) => {
  const { get, admin } = await setup(t, false)
  const privateSite = async (headers) => {
    const page = await get('/', { headers })
    assert.match(page.headers['x-robots-tag'], /noindex/)
    assert.ok(page.text.includes('name="robots" content="noindex'))
    assert.ok(!page.text.includes('name="google-site-verification"'))
    assert.ok(!page.text.includes('spoof.example.org'))
    const robots = await get('/robots.txt', { headers })
    assert.equal(robots.text.trim(), 'User-agent: *\nDisallow: /')
    assert.match((await get('/sitemap.xml', { headers })).headers['x-robots-tag'], /noindex/)
  }
  await privateSite({ host: 'spoof.example.org' })
  for (const siteUrl of [
    'http://' + host,
    origin + '/subdir',
    origin + '?a=1',
    origin + '#test',
    'https://localhost',
    'https://127.0.0.1',
    'https://nava--preview.chatgpt.site',
  ]) {
    await admin('settings', { siteUrl }, 400)
  }
  await admin('settings', { searchVerification: '<meta name="invalid">' }, 400)
  await admin('settings', { siteUrl: origin + '/', searchVerification: 'example_test-123' })
  const live = await get('/')
  assert.equal(live.headers['x-robots-tag'], undefined)
  assert.ok(live.text.includes('name="google-site-verification" content="example_test-123"'))
  const robots = await get('/robots.txt')
  assert.match(robots.headers['content-type'], /^text\/plain/)
  assert.ok(robots.text.includes('Allow: /\n'))
  assert.ok(robots.text.includes('Disallow: /api/'))
  assert.ok(robots.text.includes('Sitemap: ' + origin + '/sitemap.xml'))
  for (const alias of [
    'localhost:3000',
    '127.0.0.1',
    'nava--preview.chatgpt.site',
    'spoof.example.org',
  ]) {
    await privateSite({ host: alias, 'x-forwarded-host': host })
  }
  assert.equal((await get('/')).headers.etag, live.headers.etag)
  await admin('settings', { siteUrl: '' })
  await privateSite({ host })
})

test('public URLs render unique bilingual HTML, canonical links, social metadata and JSON-LD', async (t) => {
  const { get } = await setup(t)
  const types = { '/blog': 'CollectionPage', '/contact': 'ContactPage', '/about': 'AboutPage' }
  const titles = new Set()
  const descriptions = new Set()
  for (const path of paths) {
    const post = posts.find((p) => '/blog/' + p.slug === path)
    for (const fa of [false, true]) {
      const lang = fa ? 'fa' : 'en'
      const key = fa ? 'Fa' : 'En'
      const local = fa ? faPath(path) : path
      const url = origin + local
      const { headers, text } = await get(local + '?utm_source=test')
      assert.equal(headers['content-language'], lang)
      assert.match(headers['content-type'], /^text\/html/)
      assert.ok(text.includes('<html lang="' + lang + '" dir="' + (fa ? 'rtl' : 'ltr') + '"'))
      assert.equal(text.match(/<h1\b/g)?.length, 1, local)
      assert.equal(text.match(/<title>/g)?.length, 1, local)
      assert.ok(!text.includes('utm_source'))
      assert.ok(!text.includes('<!--page-'))
      const head = text.split('</head>')[0]
      titles.add(head.match(/<title>(.+?)<\/title>/)[1])
      descriptions.add(head.match(/name="description" content="([^"]+)"/)[1])
      for (const tag of [
        'name="robots" content="index,follow',
        'rel="canonical" href="' + url + '"',
        'hreflang="en" href="' + origin + path + '"',
        'hreflang="x-default" href="' + origin + path + '"',
        'hreflang="fa" href="' + origin + faPath(path) + '"',
        ...(post || path === '/blog'
          ? ['type="application/rss+xml"', 'href="' + origin + (fa ? '/fa' : '') + '/feed.xml"']
          : []),
        'property="og:locale" content="' + (fa ? 'fa_IR' : 'en_US') + '"',
        'property="og:url" content="' + url + '"',
        'property="og:image" content="' + origin + '/',
        'property="og:type" content="' + (post ? 'article' : 'website') + '"',
        'name="twitter:card" content="summary_large_image"',
      ])
        assert.ok(head.includes(tag), local + ' missing ' + tag)

      const card = new URL(head.match(/property="og:image" content="([^"]+)"/)[1])
      const asset = await get(card.pathname, { method: 'HEAD' })
      assert.equal(asset.headers['content-type'], 'image/jpeg')
      assert.ok(Number(asset.headers['content-length']) > 10000)
      const find = structured(head)
      const page = find(types[path] || 'WebPage')
      assert.equal(page.inLanguage, lang)
      assert.equal(page.url, url)
      assert.equal(find('Organization').contactPoint.url, origin + (fa ? '/fa/contact' : '/contact'))
      assert.equal(page.isPartOf['@id'], find('WebSite')['@id'])
      if (path !== '/') assert.equal(find('BreadcrumbList').itemListElement.at(-1).item, url)
      if (path === '/' || (path.includes('-to-') && !post))
        assert.equal(page.mainEntity['@type'], 'Service')
      if (path === '/blog') {
        const links = page.mainEntity.itemListElement.map((item) => item.url)
        assert.deepEqual(
          links,
          posts.map((p) => url + '/' + p.slug),
        )
        for (const link of links) assert.ok(text.includes('href="' + new URL(link).pathname + '"'))
      }
      if (post) {
        const article = find('BlogPosting')
        assert.equal(article.headline, post['title' + key])
        assert.ok(article.wordCount > 0)
        assert.equal(article.isAccessibleForFree, true)
        assert.equal(article.isPartOf.url, origin + (fa ? '/fa/blog' : '/blog'))
        assert.ok(article.hasPart.length >= 1)
        for (const section of article.hasPart)
          assert.ok(text.includes('id="' + new URL(section.url).hash.slice(1) + '"'))
        assert.equal(article.description, post['description' + key])
        assert.equal(article.mainEntityOfPage['@id'], page['@id'])
        assert.ok(Date.parse(article.datePublished) <= Date.parse(article.dateModified))
        assert.ok(text.includes('<article') && text.includes('<h2 id="section-'))
      }
    }
  }
  assert.equal(titles.size, paths.length * 2)
  assert.equal(descriptions.size, paths.length * 2)
})

test('each translated page renders localized HTML, metadata and matching reciprocal links', async (t) => {
  const { get } = await setup(t)
  const titles = new Set()
  const descriptions = new Set()
  for (const lang of interfaces) {
    const dir = lang === 'ar' || lang === 'fa' ? 'rtl' : 'ltr'
    for (const path of translated) {
      const local = translatedPath(path, lang)
      const { headers, text } = await get(local)
      assert.equal(headers['content-language'], tag(lang))
      assert.equal(headers['x-robots-tag'], undefined)
      assert.ok(text.includes('<html lang="' + tag(lang) + '" dir="' + dir + '"'))
      const head = text.split('</head>')[0]
      assert.ok(head.includes('rel="canonical" href="' + origin + local + '"'))
      assert.equal(head.match(/hreflang=/g).length, interfaces.length + 1)
      assert.equal(head.match(/property="og:locale:alternate"/g).length, interfaces.length - 1)
      for (const code of [...interfaces, 'x-default']) {
        assert.ok(
          head.includes(
            'hreflang="' + tag(code) + '" href="' + origin + translatedPath(path, code) + '"',
          ),
        )
      }
      const find = structured(head)
      const page = find({ '/': 'WebPage', '/contact': 'ContactPage', '/about': 'AboutPage' }[path])
      titles.add(page.name)
      descriptions.add(page.description)
      assert.equal(page.inLanguage, tag(lang))
      assert.equal(page.url, origin + local)
      assert.deepEqual(find('WebSite').inLanguage, interfaces.map(tag))
      assert.equal(find('Organization').contactPoint.url, origin + translatedPath('/contact', lang))
      const state = JSON.parse(
        text.match(/<script id="page-data" type="application\/json">([^<]+)<\/script>/)[1],
      )
      assert.equal(state.lang, lang)
      assert.equal(state.fa, lang === 'fa')
      assert.equal(state.route, path)
      const content = text.split('</head>')[1].split('<script id="page-data"')[0]
      if (path === '/') {
        assert.doesNotMatch(content, /post-strip|\/blog\//)
        assert.equal(page.mainEntity.offers.length, 5)
        assert.equal(page.mainEntity.offers[0].priceSpecification.priceCurrency, 'EUR')
        for (const entry of find('FAQPage').mainEntity) {
          assert.ok(content.includes(entry.name), entry.name)
        }
      }
    }
    const preview = await get(translatedPath('/', lang), {
      headers: { host: 'nava--preview.chatgpt.site' },
    })
    assert.match(preview.headers['x-robots-tag'], /noindex/)
  }
  assert.equal(titles.size, translated.length * interfaces.length)
  assert.equal(descriptions.size, translated.length * interfaces.length)
})

test('untranslated articles and full policy text keep the English canonical and stay out of search', async (t) => {
  const { get } = await setup(t)
  for (const path of ['/blog', '/blog/' + posts[0].slug, '/rules', '/persian-to-english']) {
    const { headers, text } = await get('/ar' + path)
    assert.match(headers['x-robots-tag'], /noindex/)
    assert.ok(text.includes('name="robots" content="noindex'))
    assert.ok(text.includes('rel="canonical" href="' + origin + path + '"'))
    assert.equal(text.match(/hreflang=/g).length, 3)
    assert.equal(text.includes('hreflang="ar"'), false)
    if (path.startsWith('/blog/')) {
      const article = structured(text)('BlogPosting')
      assert.equal(article.inLanguage, 'en')
      assert.equal(article.headline, posts[0].titleEn)
    }
  }
  for (const path of ['/en', '/fra', '/ru/de', '/no/contact']) await get(path, { status: 404 })
})

test('sitemap and RSS expose only public pages with reciprocal translations and localized entries', async (t) => {
  const { get } = await setup(t)
  const sitemap = await get('/sitemap.xml')
  assert.match(sitemap.headers['content-type'], /^application\/xml/)
  const entries = Array.from(sitemap.text.matchAll(/<url><loc>([^<]+)<\/loc>(.*?)<\/url>/gs))
  const urls = paths.flatMap((path) => variants(path).map((code) => origin + translatedPath(path, code)))
  assert.deepEqual(entries.map((row) => row[1]).sort(), urls.sort())
  for (const [, url, links] of entries) {
    const path = url.slice(origin.length).replace(/^\/[a-z]{2}(?=\/|$)/, '') || '/'
    const languages = [...variants(path), 'x-default']
    assert.equal(links.match(/hreflang=/g).length, languages.length)
    for (const lang of languages) {
      const target = origin + translatedPath(path, lang)
      assert.ok(links.includes('hreflang="' + tag(lang) + '" href="' + target + '"'))
    }
    if (path.startsWith('/blog/')) assert.ok(Date.parse(links.match(/<lastmod>([^<]+)/)[1]))
  }
  for (const fa of [true, false]) {
    const prefix = fa ? '/fa' : ''
    const feed = await get(prefix + '/feed.xml')
    assert.match(feed.headers['content-type'], /^application\/rss\+xml/)
    assert.ok(feed.text.includes('<language>' + (fa ? 'fa' : 'en') + '</language>'))
    const items = Array.from(feed.text.matchAll(/<item>(.*?)<\/item>/gs))
    assert.equal(items.length, posts.length)
    for (const [index, [, item]] of items.entries()) {
      const post = posts[index]
      const href = origin + prefix + '/blog/' + post.slug
      assert.ok(item.includes('<link>' + href + '</link>'))
      assert.ok(item.includes('<guid>' + href + '</guid>'))
      assert.ok(item.includes(post[fa ? 'titleFa' : 'titleEn'].split(' ')[0]))
      assert.ok(Date.parse(item.match(/<pubDate>([^<]+)/)[1]))
    }
  }
})

test('saving settings updates cached home metadata, schema and safe hydration data', async (t) => {
  const { get, admin, cookie } = await setup(t)
  const initial = await get('/')
  const offers = structured(initial.text)('WebPage').mainEntity.offers
  assert.deepEqual(
    offers.map((o) => o.name),
    ['Standard', 'Professional', 'Express', 'Premium', 'Custom'],
  )
  assert.equal(offers[3].priceSpecification.price, '0.16')
  assert.equal(offers[3].priceSpecification.priceCurrency, 'EUR')
  await admin('settings', { languagePricing: { source: {}, target: {}, pairs: { 'it-es': 125 } } })
  const rates = structured((await get('/')).text)('WebPage').mainEntity.offers
  assert.equal(rates[0].priceSpecification.price, '0.0625')
  assert.equal(rates[3].priceSpecification.price, '0.20')
  assert.equal(offers[4].priceSpecification, undefined)
  const unsafe = '</script><script>window.injected=true</script><!--page-data-->'
  const input = {
    siteTitleEn: 'Translate "A & B"',
    siteDescriptionEn: unsafe,
    siteTitleFa: 'راهنمای ترجمه',
    siteDescriptionFa: 'خدمات ترجمه فارسی',
    faqEn: [['My new question?', unsafe]],
    contactEmail: 'support@example.org',
    showPrices: false,
  }
  await admin('settings', input)
  const { headers, text } = await get('/', {
    headers: { cookie, 'if-none-match': initial.headers.etag },
  })
  assert.notEqual(headers.etag, initial.headers.etag)
  assert.ok(!text.includes('private-editor@example.org'))
  assert.ok(!text.includes('<script>window.injected'))
  assert.ok(text.includes('<title>Translate &quot;A &amp; B&quot;</title>'))
  assert.ok(text.includes('name="description" content="&lt;/script&gt;'))
  const data = JSON.parse(
    text.match(/<script id="page-data" type="application\/json">([^<]+)<\/script>/)[1],
  )
  assert.equal(data.settings.siteDescriptionEn, unsafe)
  const find = structured(text)
  assert.equal(find('WebPage').mainEntity.offers, undefined)
  assert.equal(find('Organization').contactPoint.email, input.contactEmail)
  assert.equal(find('FAQPage').mainEntity[0].acceptedAnswer.text, unsafe)
  const fa = await get('/fa')
  assert.ok(fa.text.includes('<title>' + input.siteTitleFa + '</title>'))
  assert.ok(fa.text.includes('name="description" content="' + input.siteDescriptionFa + '"'))
})

test('publish, private revision, update and unpublish invalidate the correct public articles, feeds and lists', async (t) => {
  const { get, admin } = await setup(t)
  const article = {
    ...posts[0],
    slug: 'price-notes',
    titleEn: 'Proofs & "quotes"',
    bodyEn: '## A heading\n\nBody copy.',
    descriptionEn: '5 < 10 & 12 > 6',
    titleFa: 'قیمت ویژه',
  }
  const path = '/blog/' + article.slug
  const lists = ['/', '/fa', '/blog', '/fa/blog', '/feed.xml', '/fa/feed.xml', '/sitemap.xml']
  const listed = async (expected) => {
    for (const route of lists) {
      const { text } = await get(route)
      assert.equal(text.includes(path), expected && route !== '/' && route !== '/fa', route)
      assert.ok(!text.includes('Private changes'), route)
    }
  }
  const created = (await admin('blog', { ...article, action: 'draft' })).post
  await listed(false)
  await get(path, { status: 404 })
  const save = async (action, revision, input = {}) =>
    (await admin('blog/' + created.id, { ...article, ...input, revision, action })).post
  const live = await save('publish', created.revision)
  await listed(true)
  const first = await get(path)
  assert.ok(first.text.includes('<h2 id="section-0">A heading</h2>'))
  assert.ok(first.text.includes('<p>Body copy.</p>'))
  const feed = await get('/feed.xml')
  assert.ok(feed.text.includes('<title>Proofs &amp; &quot;quotes&quot;</title>'))
  assert.ok(feed.text.includes('5 &lt; 10 &amp; 12 &gt; 6'))
  assert.ok((await get('/fa/feed.xml')).text.includes(article.titleFa))
  const draft = await save('draft', live.revision, { titleEn: 'Private changes' })
  await listed(true)
  assert.equal((await get(path)).headers.etag, first.headers.etag)
  const edited = await save('publish', draft.revision, { titleEn: 'Revised article' })
  const result = await get(path, { headers: { 'if-none-match': first.headers.etag } })
  assert.match(result.text, /<h1[^>]*>Revised article<\/h1>/)
  assert.equal(structured(result.text)('BlogPosting').datePublished, live.publishedAt)
  assert.ok((await get('/feed.xml')).text.includes('Revised article'))
  assert.ok((await get('/sitemap.xml')).text.includes('<lastmod>' + edited.updatedAt + '</lastmod>'))
  await save('unpublish', edited.revision)
  await listed(false)
  await get(path, { status: 404 })
  await get(faPath(path), { status: 404 })
})

test('redirects preserve queries, invalid paths stay private, and API routes never render public HTML', async (t) => {
  const { get } = await setup(t)
  for (const [path, target] of [
    ['/index.html', '/'],
    ['/fa/', '/fa'],
    ['/blog///?q=1', '/blog?q=1'],
  ]) {
    assert.equal((await get(path, { status: 308 })).headers.location, target)
  }
  for (const path of ['/missing', '/fa/blog/no-such-article', '/account', '/admin']) {
    const { text, headers } = await get(path, { status: 404 })
    assert.match(headers['x-robots-tag'], /noindex/)
    assert.ok(text.includes('name="robots" content="noindex'))
    assert.ok(!text.includes('rel="canonical"'))
    assert.ok(!text.includes('application/ld+json'))
  }
  for (const path of ['/%2Foutside.example.org/', '/%5Coutside.example.org/', '/%00', '/%ZZ']) {
    assert.equal((await get(path, { status: 400 })).headers.location, undefined)
  }
  for (const [path, status] of [
    ['/api/me', 200],
    ['/api/admin/blog', 401],
    ['/missing.css', 404],
  ]) {
    const { headers } = await get(path, { status })
    assert.match(headers['x-robots-tag'], /noindex/)
    assert.match(headers['content-type'], /^application\/json/)
  }
  await get('/blog', { method: 'POST', status: 405 })
})

test('GET, HEAD, gzip and conditional responses share a validator without duplicate response bodies', async (t) => {
  const { get } = await setup(t)
  for (const path of ['/blog', '/fa/contact', '/sitemap.xml', '/fa/feed.xml']) {
    const { headers, text } = await get(path)
    assert.ok(headers.etag)
    assert.match(headers.vary, /Accept-Encoding/i)
    assert.match(headers['cache-control'], /must-revalidate/)
    const gz = await get(path, { headers: { 'accept-encoding': 'gzip' } })
    assert.equal(gz.headers['content-encoding'], 'gzip')
    assert.equal(gz.headers.etag, headers.etag)
    assert.equal(gz.text, text)
    const head = await get(path, { method: 'HEAD' })
    assert.equal(head.text, '')
    assert.equal(Number(head.headers['content-length']), Buffer.byteLength(text))
    const cached = await get(path, { headers: { 'if-none-match': headers.etag }, status: 304 })
    assert.equal(cached.text, '')
    assert.equal(cached.headers.etag, headers.etag)
  }
})

test('homepages exclude articles and RSS, with multilingual service descriptions and explicit AI rules', async (t) => {
  const { get } = await setup(t)
  for (const fa of [false, true]) {
    const prefix = fa ? '/fa' : ''
    const home = await get(prefix || '/')
    const state = JSON.parse(
      home.text.match(/<script id="page-data" type="application\/json">([^<]+)<\/script>/)[1],
    )
    assert.deepEqual(state.posts, [])
    assert.equal(state.post, null)
    assert.doesNotMatch(
      home.text,
      /Latest from the blog|تازه‌های وبلاگ|application\/rss\+xml|post-strip|BlogPosting|\/blog\//,
    )
    for (const post of posts) assert.equal(home.text.includes(post.slug), false)
    const page = structured(home.text)('WebPage')
    assert.match(page.name, fa ? /هر زبان/ : /Any Language/)
    assert.equal(page.mainEntity['@type'], 'Service')
    const rules = await get(prefix + '/rules')
    assert.match(
      rules.text,
      fa
        ? /تا ۱۰۰٪ ترجمه با هوش مصنوعی/
        : /the translations may use AI up to 100% unless it is denied or limited by the customer in the notes section which may affect the price/,
    )
    assert.match(rules.text, /class="ai-disclosure"/)
    const about = await get(prefix + '/about')
    assert.match(about.text, fa ? /هوش مصنوعی/ : /AI may produce up to 100%/)
  }
})

test('policy translations stay paired to the source and retire on a content edit', async (t) => {
  const { admin, get } = await setup(t)
  const { rulesEn, aboutEn } = await import('../shared/content.js')
  const { policyCopies } = await import('./policies.mjs')
  for (const [lang, version] of Object.entries(policyCopies)) {
    for (const kind of ['rules', 'about']) {
      const original = kind === 'rules' ? rulesEn : aboutEn
      assert.deepEqual(
        version[kind].split('\n\n').map((x) => x.startsWith('## ')),
        original.split('\n\n').map((x) => x.startsWith('## ')),
      )
      const page = await get('/' + lang + '/' + kind)
      const body = page.text.split('<script id="page-data"')[0]
      // A heading can be shorter than a Latin-script word. Check the whole
      // reading copy block by block, excluding markup and the hydration data.
      const displayed = body
        .replace(/<[^>]*>/g, '\n')
        .replaceAll('&#x27;', "'")
        .replaceAll('&quot;', '"')
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&amp;', '&')
      for (const part of version[kind].split('\n\n')) {
        assert.ok(
          displayed.includes(part.replace(/^## /, '')),
          lang + ' ' + kind + ' ' + part.slice(0, 24),
        )
      }
      if (kind === 'rules') {
        assert.match(body, /class="policy-source"/)
        assert.match(body, /the translations may use AI up to 100%/)
      }
    }
  }
  await admin('settings', { aboutEn: aboutEn + '\n\nNew published material.' })
  const updated = (await get('/fr/about')).text
  assert.match(updated, /New published material/)
  assert.ok(!updated.includes(policyCopies.fr.about.split('\n')[0].slice(0, 34)))
})
