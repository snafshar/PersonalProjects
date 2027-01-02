export const siteLanguages = Object.freeze({
  en: 'English',
  fr: 'Français',
  it: 'Italiano',
  es: 'Español',
  ar: 'العربية',
  ru: 'Русский',
  zh: '简体中文',
  ja: '日本語',
  hi: 'हिन्दी',
  fa: 'فارسی',
  de: 'Deutsch',
})
export const siteCodes = Object.keys(siteLanguages)
export const languageCode = (code) => (Object.hasOwn(siteLanguages, code) ? code : 'en')
export const isRtl = (code) => code === 'fa' || code === 'ar'
export const localePath = (path) => languageCode(path.split('/')[1])
export const localeTag = (lang) => (lang === 'zh' ? 'zh-Hans' : lang)
export const codeOf = (value) => (value === true ? 'fa' : languageCode(value))
export const localeNumber = (lang) =>
  ({ fa: 'fa-IR', en: 'en-US', ar: 'ar-EG', zh: 'zh-CN' })[lang] || lang
// CLDR names supplement the curated catalogue. Some historical codes and
// dialect identifiers are outside the runtime's set of language tags.
export function languageNames(lang) {
  const names =
    typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames([localeNumber(lang)], { type: 'language', fallback: 'none' })
      : null
  const cache = new Map()
  return (id) => {
    if (!cache.has(id)) {
      let name
      try {
        name = names?.of(id.replaceAll('_', '-'))
      } catch {}
      cache.set(id, name)
    }
    return cache.get(id)
  }
}
