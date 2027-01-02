import { useSite } from './Locale'
import SearchPreview from './SearchPreview'
import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FilePenLine,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { api } from './api'
import './BlogEditor.css'

const fields = [
  ['title', 'Article title', 'عنوان مقاله', 160],
  ['topic', 'Topic', 'موضوع', 60],
  ['description', 'Search description', 'توضیحات جستجو', 320],
  ['body', 'Article', 'متن مقاله', 40000],
]
const languages = ['En', 'Fa']
const keys = ['slug', ...languages.flatMap((lang) => fields.map(([name]) => name + lang))]
const blank = Object.fromEntries(keys.map((key) => [key, '']))
const pathFor = (lang, slug) => (lang === 'Fa' ? '/fa/blog/' : '/blog/') + slug

function Badge({ post, fa }) {
  const ui = useSite()

  const t = ui.t
  return (
    <span className={'post-badge' + (post.published ? ' online' : '')}>
      {!post.published
        ? t('Draft', 'پیش‌نویس')
        : post.hasDraft
          ? t('Live with draft', 'منتشر شده با پیش‌نویس')
          : t('Published', 'منتشر شده')}
    </span>
  )
}

function Preview({ article, lang, fa, close }) {
  const ui = useSite()

  const dialog = useRef(null)
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  const title = article['title' + lang] || (lang === 'Fa' ? 'بدون عنوان' : 'Untitled')
  return (
    <dialog
      className="post-preview"
      ref={dialog}
      onCancel={close}
      aria-label={ui.t('Article preview', 'پیش‌نمایش مقاله')}
    >
      <button className="post-close" aria-label={ui.t('Close', 'بستن')} onClick={close}>
        <X size={20} />
      </button>
      <article lang={lang.toLowerCase()} dir={lang === 'Fa' ? 'rtl' : 'ltr'}>
        <span>{article['topic' + lang]}</span>
        <h2>{title}</h2>
        <p>{article['description' + lang]}</p>
        {article['body' + lang]
          .trim()
          .split(/\r?\n\s*\r?\n/)
          .map((part, i) =>
            part.startsWith('## ') ? <h3 key={i}>{part.slice(3)}</h3> : <p key={i}>{part}</p>,
          )}
      </article>
    </dialog>
  )
}

export default function BlogEditor({ fa, settings }) {
  const ui = useSite()

  const t = ui.t
  const [posts, setPosts] = useState([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [item, setItem] = useState(null)
  const [lang, setLang] = useState(fa ? 'Fa' : 'En')
  const [preview, setPreview] = useState(false)
  const original = posts.find((post) => post.id === item?.id) || blank
  const dirty = !!item && keys.some((key) => original[key] !== item[key])
  const discard = t('Discard the changes you haven’t saved?', 'تغییرات ذخیره نشده کنار گذاشته شود؟')
  const refresh = t('Refresh articles', 'به‌روزرسانی مقالات')

  async function load() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      setPosts((await api('/admin/blog')).posts)
    } catch (e) {
      setError(fa ? 'دریافت مقالات ممکن نیست. دوباره تلاش کنید.' : ui.error(e))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    load()
  }, [])
  useEffect(() => {
    if (!dirty) return
    function warn(e) {
      e.preventDefault()
      e.returnValue = ''
    }
    function leave(e) {
      if (
        e.target.closest(
          '.control-sidebar button, .control-sidebar a, header button:not(.locale), header a',
        ) &&
        !window.confirm(discard)
      ) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', leave, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', leave, true)
    }
  }, [dirty, discard])

  function navigate(article) {
    if (dirty && !window.confirm(discard)) return
    setItem(article)
    setLang(fa ? 'Fa' : 'En')
    setError('')
    setNotice('')
    window.scrollTo(0, 0)
  }
  function update(key, value) {
    setError('')
    setNotice('')
    setItem((old) => ({ ...old, [key]: value }))
  }
  async function save(action) {
    if (busy) return
    setError('')
    setNotice('')
    if (action === 'draft' || action === 'publish') {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)) {
        setError(
          t(
            'Use lowercase English letters, numbers and single hyphens for the article URL.',
            'برای نشانی مقاله فقط از حروف کوچک انگلیسی، اعداد و خط تیره استفاده کنید.',
          ),
        )
        return
      }
      if (!item.titleEn.trim() && !item.titleFa.trim()) {
        setError(
          t(
            'Enter an article title in at least one language.',
            'عنوان مقاله را حداقل به یک زبان وارد کنید.',
          ),
        )
        return
      }
      if (action === 'publish') {
        for (const code of languages) {
          if (fields.some(([key]) => !item[key + code].trim())) {
            setLang(code)
            setError(
              t(
                'Complete every field in both languages before publishing.',
                'پیش از انتشار، تمام فیلدهای هر دو زبان را تکمیل کنید.',
              ),
            )
            return
          }
        }
      }
    }
    const confirmation = {
      publish: t(
        'Publish both versions of this article on the website?',
        'هر دو نسخه مقاله در وب‌سایت منتشر شوند؟',
      ),
      unpublish: t(
        'Remove this article from the public blog? A private draft will remain.',
        'این مقاله از وبلاگ عمومی برداشته شود؟ پیش‌نویس خصوصی حفظ می‌شود.',
      ),
      delete: t(
        'Permanently delete this private article? This cannot be undone.',
        'این مقاله خصوصی برای همیشه حذف شود؟ این کار قابل بازگشت نیست.',
      ),
    }
    if (confirmation[action] && !window.confirm(confirmation[action])) return
    setBusy(true)
    try {
      const payload = { action, revision: item.revision }
      if (action === 'draft' || action === 'publish') for (const key of keys) payload[key] = item[key]
      const { post } = await api(
        '/admin/blog' + (item.id ? '/' + item.id : ''),
        payload,
        item.id ? 'PATCH' : 'POST',
      )
      setPosts((old) => [post, ...old.filter((p) => p.id !== item.id)].filter(Boolean))
      setItem(post || null)
      setNotice(
        {
          draft: t('Draft saved', 'پیش‌نویس ذخیره شد'),
          publish: t('Article published', 'مقاله منتشر شد'),
          unpublish: t('Article unpublished', 'انتشار مقاله لغو شد'),
          delete: t('Article deleted', 'مقاله حذف شد'),
        }[action],
      )
    } catch (e) {
      setError(
        fa
          ? e.status === 409
            ? 'نشانی تکراری یا نسخه قدیمی است. پس از کپی متن، فهرست را به‌روز کنید.'
            : 'ذخیره انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.'
          : ui.error(
              e,
              e.status === 409
                ? 'The list has changed. Reload and review the current version.'
                : undefined,
            ),
      )
    } finally {
      setBusy(false)
    }
  }
  const feedback = error ? (
    <p role="alert" className="error">
      {error}
    </p>
  ) : notice ? (
    <p role="status" className="post-ok">
      {notice}
    </p>
  ) : null

  if (!item) {
    const results = posts.filter((p) =>
      [p.titleEn, p.titleFa, p.slug, p.topicEn, p.topicFa]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    return (
      <section className="post-admin">
        <div className="post-tools">
          <label>
            <Search size={17} />
            <input
              aria-label={t('Search articles', 'جستجوی مقالات')}
              placeholder={t('Search articles', 'جستجوی مقالات')}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button
            className="post-reload"
            disabled={busy}
            onClick={load}
            title={refresh}
            aria-label={refresh}
          >
            <RefreshCw size={17} />
          </button>
          <button className="btn compact" disabled={busy} onClick={() => navigate(blank)}>
            <Plus size={17} />
            {t('New article', 'مقاله جدید')}
          </button>
        </div>
        {feedback}
        <div className="post-list">
          {busy ? (
            <p>{t('Loading articles…', 'در حال دریافت مقالات…')}</p>
          ) : !results.length ? (
            <p>{t('No articles to show.', 'مقاله‌ای برای نمایش نیست.')}</p>
          ) : (
            results.map((post) => (
              <button key={post.id} onClick={() => navigate(post)}>
                <FilePenLine size={20} />
                <span className="post-name">
                  <b dir="auto">{(fa ? post.titleFa : post.titleEn) || post.titleFa || post.titleEn}</b>
                  <small>
                    <bdi dir="ltr">{post.slug}</bdi> ·{' '}
                    {new Date(post.editedAt).toLocaleDateString(ui.format, {
                      dateStyle: 'medium',
                    })}
                  </small>
                </span>
                <Badge post={post} fa={fa} />
                <ChevronRight className="next-arrow" size={17} />
              </button>
            ))
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="post-admin">
      <div className="post-tools">
        <button className="link" disabled={busy} onClick={() => navigate(null)}>
          <ArrowLeft size={17} className="next-arrow" />
          {t('All articles', 'همه مقالات')}
        </button>
        <Badge post={item} fa={fa} />
        {original.published &&
          languages.map((code) => (
            <a
              target="_blank"
              rel="noopener noreferrer"
              key={code}
              href={pathFor(code, original.slug)}
              className="link"
            >
              {code === 'Fa' ? 'فارسی' : 'English'} <ExternalLink size={14} />
            </a>
          ))}
      </div>
      <fieldset className="post-form" disabled={busy}>
        <div className="post-tools">
          <div className="post-languages">
            {languages.map((code) => (
              <button
                key={code}
                onClick={() => setLang(code)}
                lang={code.toLowerCase()}
                aria-pressed={lang === code}
              >
                {code === 'Fa' ? 'فارسی' : 'English'}
              </button>
            ))}
          </div>
          <button className="link" onClick={() => setPreview(true)}>
            <Eye size={16} />
            {t('Preview', 'پیش‌نمایش')}
          </button>
        </div>
        <label className="field">
          {t('Article URL', 'نشانی مقاله')}
          <input
            type="text"
            name="slug"
            value={item.slug}
            readOnly={!!item.publishedAt}
            maxLength={100}
            dir="ltr"
            spellCheck="false"
            placeholder="my-article"
            onChange={(e) => update('slug', e.target.value)}
          />
          <small dir="ltr">{pathFor(lang, item.slug)}</small>
          <small>
            {t(
              'The URL becomes permanent on first publication.',
              'نشانی پس از اولین انتشار ثابت می‌ماند.',
            )}
          </small>
        </label>
        {fields.map(([key, en, ir, maxLength]) => {
          const name = key + lang
          const value = item[name]
          const props = {
            name,
            lang: lang.toLowerCase(),
            dir: lang === 'Fa' ? 'rtl' : 'ltr',
            value,
            maxLength,
            onChange: (e) => update(name, e.target.value),
          }
          return (
            <label className="field" key={name}>
              <span>
                {t(en, ir)}{' '}
                <small dir="ltr">
                  {value.length} / {maxLength}
                </small>
              </span>
              {key === 'body' || key === 'description' ? (
                <textarea {...props} rows={key === 'body' ? 14 : 3} />
              ) : (
                <input {...props} />
              )}
              {key === 'body' && (
                <small>
                  {t(
                    'Separate paragraphs with a blank line. Start a heading with ## followed by a space.',
                    'بین بندها یک سطر خالی بگذارید. برای تیتر از دو علامت # و یک فاصله در ابتدای سطر استفاده کنید.',
                  )}
                </small>
              )}
            </label>
          )
        })}
        <small>
          {item.published
            ? t(
                'Saving a draft keeps the currently published article online.',
                'با ذخیره پیش‌نویس، نسخه فعلی روی سایت باقی می‌ماند.',
              )
            : t(
                'Drafts stay private. Complete both languages to publish.',
                'پیش‌نویس خصوصی است. برای انتشار هر دو زبان را تکمیل کنید.',
              )}
        </small>
        {feedback}
        <SearchPreview fa={fa} settings={settings} post={item} language={lang} />
        <div className="post-actions">
          {item.id && (
            <button
              className="post-danger"
              disabled={dirty}
              onClick={() => save(item.published ? 'unpublish' : 'delete')}
            >
              {item.published ? (
                t('Unpublish', 'لغو انتشار')
              ) : (
                <>
                  <Trash2 size={16} />
                  {t('Delete draft', 'حذف پیش‌نویس')}
                </>
              )}
            </button>
          )}
          <button className="btn secondary" disabled={!dirty} onClick={() => save('draft')}>
            {t('Save draft', 'ذخیره پیش‌نویس')}
          </button>
          <button
            className="btn"
            disabled={item.published && !item.hasDraft && !dirty}
            onClick={() => save('publish')}
          >
            {t('Publish', 'انتشار')}
          </button>
        </div>
      </fieldset>
      {preview && <Preview article={item} {...{ lang, fa }} close={() => setPreview(false)} />}
    </section>
  )
}
