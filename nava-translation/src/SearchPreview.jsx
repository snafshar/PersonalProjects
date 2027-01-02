import { useSite } from './Locale'
import React from 'react'
import { localized, searchSnippet } from '../shared/routes'

export default function SearchPreview({ settings, post, language, fa }) {
  const ui = useSite()

  const persian = language === 'Fa'
  const route = post ? '/blog/' + post.slug : '/'
  const { title, description } = searchSnippet({ settings, post, fa: persian, route })
  return (
    <section className="search-preview">
      <strong>{ui.t('Search result preview', 'پیش‌نمایش نتیجه جستجو')}</strong>
      <div lang={language.toLowerCase()} dir={persian ? 'rtl' : 'ltr'}>
        <div>
          <img src="/nava.svg" width="24" height="22" alt="" />
          <bdi dir="ltr">
            {(settings.siteUrl?.replace(/\/+$/, '') || 'https://example.com') +
              localized(route, persian)}
          </bdi>
        </div>
        <span>{title}</span>
        <p>{description}</p>
      </div>
      <small>
        {ui.t(
          'Search engines may choose a different title or description.',
          'موتور جستجو ممکن است عنوان یا توضیحات دیگری نشان دهد.',
        )}
      </small>
    </section>
  )
}
