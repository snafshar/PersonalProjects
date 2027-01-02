import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createMailService } from './mail-queue.mjs'
import { createApi, HttpError } from './api.mjs'
import { openDatabase } from './db.mjs'
import { createPublicPages } from './seo.mjs'
import { createGzip } from 'node:zlib'
import { pipeline } from 'node:stream'

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
}

async function serveApp(req, res, dist, path, publicPages) {
  if (!['GET', 'HEAD'].includes(req.method)) throw new HttpError(405, 'Method not allowed.')
  if (/^\/\/|[\\\x00-\x1f\x7f]/.test(path)) throw new HttpError(400, 'Invalid URL.')
  const clean = path.replace(/\/+$/, '').replace(/^\/index\.html$/, '/') || '/'
  if (clean !== path) {
    const target = new URL(req.url, 'http://localhost')
    target.pathname = clean
    res.writeHead(308, { Location: target.pathname + target.search })
    return res.end()
  }
  if (!extname(path) || ['/robots.txt', '/sitemap.xml', '/feed.xml', '/fa/feed.xml'].includes(path)) {
    return publicPages(req, res, path)
  }
  const file = resolve(dist, '.' + path)
  if (!file.startsWith(dist + sep) || extname(file) === '.html') throw new HttpError(404, 'Not found.')
  const info = await stat(file).catch(() => null)
  // The client may navigate away while the filesystem lookup is pending.
  if (res.destroyed || res.writableEnded || req.aborted) return
  if (!info?.isFile()) throw new HttpError(404, 'Not found.')
  const extension = extname(file)
  const compress = ['.js', '.css', '.svg', '.json'].includes(extension) && info.size > 1024
  res.setHeader('Content-Type', mime[extension] || 'application/octet-stream')
  res.setHeader(
    'Cache-Control',
    path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  )
  if (compress) res.setHeader('Vary', 'Accept-Encoding')
  const gzip = compress && /(?:^|,)\s*gzip\s*(?:,|$)/.test(req.headers['accept-encoding'] || '')
  if (gzip) res.setHeader('Content-Encoding', 'gzip')
  else res.setHeader('Content-Length', info.size)
  if (req.method === 'HEAD') return res.end()
  pipeline(createReadStream(file), ...(gzip ? [createGzip()] : []), res, (error) => {
    if (error) res.destroy()
  })
}

export function createApp({
  directory,
  captcha,
  mailOptions,
  dist = fileURLToPath(new URL('../dist', import.meta.url)),
} = {}) {
  const db = openDatabase(directory)
  const mail = createMailService(db, mailOptions)
  const api = createApi(db, captcha, mail)
  const publicPages = createPublicPages(db, dist)
  const server = createServer({ requestTimeout: 90_000, headersTimeout: 15_000 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'same-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'",
    )
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    try {
      let path
      try {
        path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      } catch {
        throw new HttpError(400, 'Invalid URL.')
      }
      if (!path.startsWith('/api/')) return await serveApp(req, res, resolve(dist), path, publicPages)
      res.setHeader('X-Robots-Tag', 'noindex, nofollow')
      const result = await api(req, res, path)
      if (!res.writableEnded) res.end(JSON.stringify(result))
    } catch (error) {
      if (res.headersSent) return res.destroy()
      if (!(error instanceof HttpError)) {
        console.error('Server error:', error.code || error.name)
        error = new HttpError(500, 'An unexpected error occurred. Please try again.')
      }
      res.setHeader('X-Robots-Tag', 'noindex, nofollow')
      res.statusCode = error.status
      res.end(JSON.stringify({ error: error.message }))
    }
  })
  server.once('listening', mail.start)
  server.on('close', () => mail.stop().finally(() => db.close()))
  return server
}

if (import.meta.main) {
  const server = createApp()
  const host = process.env.HOST || '0.0.0.0'
  server.listen(Number(process.env.PORT || 3000), host, () => {
    console.log(`Listening on http://${host}:${server.address().port}`)
  })
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close())
  }
}
