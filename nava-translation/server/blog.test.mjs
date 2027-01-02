import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { posts } from '../shared/posts.js'
import { openDatabase } from './db.mjs'
import { blogAdmin, getPublished, setupBlog } from './blog.mjs'
import { currentUser, setSession } from './auth.mjs'

const article = {
  slug: 'translation-notes',
  titleEn: 'Translation notes',
  titleFa: 'یادداشت‌های ترجمه',
  topicEn: 'Tips',
  topicFa: 'نکته‌ها',
  descriptionEn: 'An introductory guide',
  descriptionFa: 'راهنمای مقدماتی',
  bodyEn: '## A heading\n\nSome advice.',
  bodyFa: '## یک عنوان\n\nچند نکته.',
}

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'nava-blog-'))
  const db = openDatabase(directory)
  t.after(() => {
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  setupBlog(db)
  const id = db
    .prepare(
      "INSERT INTO users (name,email,salt,passwordHash,admin) VALUES ('Editor','editor@example.org',X'00',X'00',1)",
    )
    .run().lastInsertRowid
  const headers = {}
  setSession(
    db,
    { headers, socket: {} },
    {
      setHeader: (_, value) => {
        headers.cookie = value.split(';')[0]
      },
    },
    id,
  )
  const user = currentUser(db, { headers })
  function call(body, postId, actor = user) {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : [])
    req.headers = headers
    req.method = postId ? 'PATCH' : body ? 'POST' : 'GET'
    return blogAdmin(db, req, '/api/admin/blog' + (postId ? '/' + postId : ''), actor)
  }
  return { db, call }
}

test('published articles keep a stable URL and private revisions are invisible until published', async (t) => {
  const { db, call } = fixture(t)
  const initial = getPublished(db)
  assert.equal(initial.length, posts.length)
  const { post } = await call({ action: 'draft', slug: article.slug, titleEn: article.titleEn })
  assert.equal(post.published, false)
  assert.deepEqual(getPublished(db), initial)
  await assert.rejects(
    call({ action: 'publish', ...article, bodyFa: ' ', revision: post.revision }, post.id),
    { status: 400 },
  )
  const published = (await call({ action: 'publish', ...article, revision: 1 }, post.id)).post
  assert.ok(published.published)
  const publicCopy = getPublished(db)
  const row = publicCopy.find((p) => p.slug === article.slug)
  assert.deepEqual(row, {
    ...article,
    publishedAt: published.publishedAt,
    updatedAt: published.updatedAt,
  })
  await assert.rejects(call({ action: 'delete', revision: 2 }, post.id), { status: 409 })
  await assert.rejects(call({ ...article, action: 'publish', revision: 2, slug: 'changed' }, post.id), {
    status: 409,
  })
  const edited = { ...article, bodyEn: 'A private draft!', action: 'draft', revision: 2 }
  const draft = (await call(edited, post.id)).post
  assert.equal(draft.hasDraft, true)
  assert.deepEqual(getPublished(db), publicCopy)
  assert.equal((await call()).posts.find((p) => p.id === post.id).bodyEn, edited.bodyEn)
  await assert.rejects(call(edited, post.id), { status: 409 })
  await call({ ...edited, action: 'publish', revision: 3 }, post.id)
  assert.equal(getPublished(db).find((p) => p.slug === article.slug).bodyEn, edited.bodyEn)
  await call({ action: 'unpublish', revision: 4 }, post.id)
  assert.deepEqual(getPublished(db), initial)
  await call({ action: 'delete', revision: 5 }, post.id)
  assert.ok(!(await call()).posts.some((p) => p.id === post.id))
  assert.equal(db.prepare('SELECT count(*) AS n FROM audit WHERE actorId=1').get().n, 6)
})

test('blog access checks survive a revocation and validate URL, content and duplicate inputs', async (t) => {
  const { call, db } = fixture(t)
  await assert.rejects(call(null, null, { id: 2, admin: 0 }), { status: 403 })
  for (const invalid of [
    { slug: '../x' },
    { slug: 'a/b' },
    { slug: 'a--b' },
    { titleEn: '<script>test</script>' },
    { bodyFa: 'آ'.repeat(40001) },
    { topicFa: 45 },
  ]) {
    await assert.rejects(call({ ...article, action: 'publish', ...invalid }), { status: 400 })
  }
  await call({ ...article, action: 'publish' })
  await assert.rejects(call({ ...article, action: 'draft' }), { status: 409 })
  db.prepare('DELETE FROM sessions').run()
  await assert.rejects(call({ ...article, slug: 'fresh-item', action: 'publish' }), { status: 403 })
})

test('a blog emptied by its owner stays empty after startup', async (t) => {
  const { db, call } = fixture(t)
  for (const entry of (await call()).posts) {
    await call({ action: 'unpublish', revision: entry.revision }, entry.id)
    await call({ action: 'delete', revision: entry.revision + 1 }, entry.id)
  }
  setupBlog(db)
  assert.equal((await call()).posts.length, 0)
  assert.deepEqual(getPublished(db), [])
})

test('the guide edition adds public content once, preserves edited and unpublished work, and respects deletion', (t) => {
  const { db } = fixture(t)
  const guides = posts.slice(0, 10)
  assert.equal(new Set(guides.map((p) => p.slug)).size, 10)
  for (const post of guides) {
    for (const lang of ['En', 'Fa']) {
      const body = post['body' + lang]
      assert.ok(body.split(/\s+/).length > 300)
      assert.ok(body.split('## ').length >= 4)
    }
  }
  // Simulate an existing blog with a privately edited slug that coincides
  // with a new guide. New material must never publish an editor's draft.
  db.exec('DROP TABLE blogEditions')
  for (const post of guides.slice(1)) db.prepare('DELETE FROM blogPosts WHERE slug=?').run(post.slug)
  db.prepare('UPDATE blogPosts SET live=NULL, draft=?,revision=5 WHERE slug=?').run(
    JSON.stringify(article),
    guides[0].slug,
  )
  const rows = () => db.prepare('SELECT * FROM blogPosts ORDER BY id').all()
  const prior = rows()
  setupBlog(db)
  assert.deepEqual(rows().slice(0, prior.length), prior)
  assert.equal(rows().length, prior.length + 9)
  assert.equal(
    getPublished(db).some((p) => p.slug === guides[0].slug),
    false,
  )
  db.prepare('DELETE FROM blogPosts WHERE slug=?').run(guides[1].slug)
  const edited = rows()
  setupBlog(db)
  assert.deepEqual(rows(), edited)
})
