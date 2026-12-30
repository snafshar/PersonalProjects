import { posts } from '../shared/posts.js'
import { HttpError, field, readJson } from './api.mjs'
import { currentUser } from './auth.mjs'
import { audit, write } from './db.mjs'

const limits = { title: 160, topic: 60, description: 320, body: 40000 }

// Only these fields can enter a public document. Publishing requires both languages.
function content(input, publishing) {
  const clean = {}
  for (const lang of ['En', 'Fa']) {
    for (const [name, max] of Object.entries(limits)) {
      const key = name + lang
      const value = field(input[key], (lang === 'En' ? 'English ' : 'Persian ') + name, max, publishing)
      if (/<\/?[a-z][^>]*>/i.test(value)) throw new HttpError(400, 'Use plain text without HTML tags.')
      clean[key] = value.replace(/\r\n?/g, '\n')
    }
  }
  if (!clean.titleEn && !clean.titleFa)
    throw new HttpError(400, 'Enter at least one title for the draft.')
  return JSON.stringify(clean)
}

function validateSlug(value) {
  const slug = field(value, 'the article URL slug', 100)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new HttpError(400, 'Use lowercase letters, numbers and single hyphens for the article URL.')
  }
  return slug
}

export function setupBlog(db) {
  // Seed exactly once, even if an administrator later removes every article.
  const init = () => {
    if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='blogPosts'").get()) return
    db.exec(`
      CREATE TABLE blogPosts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        revision INTEGER NOT NULL DEFAULT 1,
        draft TEXT NOT NULL,
        live TEXT,
        publishedAt TEXT,
        updatedAt TEXT,
        editedAt TEXT NOT NULL
      ) STRICT;
      CREATE INDEX blogPublication ON blogPosts(publishedAt DESC,id DESC) WHERE live IS NOT NULL;
    `)
    const insert = db.prepare(
      'INSERT INTO blogPosts (slug,draft,live,publishedAt,updatedAt,editedAt) VALUES (?,?,?,?,?,?)',
    )
    const time = new Date().toISOString()
    for (const entry of [...posts].reverse()) {
      const data = content(entry, true)
      insert.run(validateSlug(entry.slug), data, data, time, time, time)
    }
  }
  if (db.isTransaction) init()
  else write(db, init)
}

export function getPublished(db) {
  return db
    .prepare(
      `SELECT slug, live, publishedAt, updatedAt FROM blogPosts
    WHERE live IS NOT NULL ORDER BY publishedAt DESC,id DESC`,
    )
    .all()
    .map(({ live, ...row }) => ({ ...row, ...JSON.parse(live) }))
}

function editable({ draft, live, ...row }) {
  return {
    ...row,
    ...JSON.parse(draft),
    published: live !== null,
    hasDraft: live !== null && live !== draft,
  }
}

function save(db, id, input, actorId) {
  const current = id ? db.prepare('SELECT * FROM blogPosts WHERE id=?').get(id) : null
  if (id && !current) throw new HttpError(404, 'Article not found.')
  if (current && current.revision !== input.revision) {
    throw new HttpError(409, 'This article has changed. Save a copy of your edits and refresh the list.')
  }
  const action = input.action
  const now = new Date().toISOString()
  const target = 'Article #' + id
  if (current && action === 'delete') {
    if (current.live !== null) throw new HttpError(409, 'Unpublish the article before deleting it.')
    db.prepare('DELETE FROM blogPosts WHERE id=?').run(id)
    audit(db, actorId, 'Blog article deleted', target)
    return { deleted: true }
  }
  if (current && action === 'unpublish') {
    if (current.live === null) throw new HttpError(409, 'The article is already private.')
    const row = db
      .prepare('UPDATE blogPosts SET live=NULL, editedAt=?, revision=revision+1 WHERE id=? RETURNING *')
      .get(now, id)
    audit(db, actorId, 'Blog article unpublished', target)
    return { post: editable(row) }
  }
  if (action !== 'publish' && action !== 'draft') throw new HttpError(400, 'Choose a valid blog action.')
  const publishing = action === 'publish'
  const slug = validateSlug(input.slug)
  if (current?.publishedAt && current.slug !== slug)
    throw new HttpError(409, 'A previously published URL cannot be changed.')
  if (db.prepare('SELECT 1 FROM blogPosts WHERE slug=? AND id<>?').get(slug, id ?? 0)) {
    throw new HttpError(409, 'Another article already uses this URL.')
  }
  const draft = content(input, publishing)
  const live = publishing ? draft : (current?.live ?? null)
  const publishedAt = current?.publishedAt ?? (publishing ? now : null)
  const updatedAt = publishing && draft !== current?.live ? now : (current?.updatedAt ?? null)
  const fields = [slug, draft, live, publishedAt, updatedAt, now]
  const row = current
    ? db
        .prepare(
          `UPDATE blogPosts SET slug=?,draft=?,live=?,publishedAt=?,updatedAt=?,editedAt=?,
         revision=revision+1 WHERE id=? RETURNING *`,
        )
        .get(...fields, id)
    : db
        .prepare(
          `INSERT INTO blogPosts (slug,draft,live,publishedAt,updatedAt,editedAt)
         VALUES (?,?,?,?,?,?) RETURNING *`,
        )
        .get(...fields)
  audit(db, actorId, publishing ? 'Blog article published' : 'Blog draft saved', 'Article #' + row.id)
  return { post: editable(row) }
}

export async function blogAdmin(db, req, path, user) {
  if (!user?.admin) throw new HttpError(403, 'Administrator access required.')
  if (req.method === 'GET' && path === '/api/admin/blog') {
    return {
      posts: db.prepare('SELECT * FROM blogPosts ORDER BY editedAt DESC,id DESC').all().map(editable),
    }
  }
  const create = req.method === 'POST' && path === '/api/admin/blog'
  const match = req.method === 'PATCH' && path.match(/^\/api\/admin\/blog\/([1-9]\d*)$/)
  if (!create && !match) throw new HttpError(404, 'Blog endpoint not found.')
  const input = await readJson(req, 512 * 1024)
  return write(db, () => {
    const actor = currentUser(db, req)
    if (!actor?.admin || actor.id !== user.id) throw new HttpError(403, 'Administrator access required.')
    return save(db, create ? null : match[1], input, user.id)
  })
}
