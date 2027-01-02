import { useSite } from './Locale'
import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  Globe2,
  Languages as Translate,
  Search,
  X,
} from 'lucide-react'
import { languages, parsePair, nameLimit } from '../shared/languages'

const byCode = new Map(languages.map((item) => [item.code, item]))
const featured = ['en', 'fa', 'es', 'fr', 'de', 'ar', 'zh', 'ja', 'hi', 'pt', 'it', 'tr', 'ko', 'ru']
const normalize = (value) =>
  value
    .replaceAll('_', '-')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .toLowerCase()
    .trim()
function matches(item, query, ui) {
  return [item.code, item.native, item.en, item.fa, ui.language(item.code)].some((label) =>
    normalize(label).includes(query),
  )
}
function available(settings) {
  const disabled = new Set(settings.disabledLanguages)
  return languages.filter((item) => !disabled.has(item.code))
}
export { initialPair } from '../shared/languages'

function LanguagePicker({ fa, source, draft, settings, setPair, close }) {
  const ui = useSite()
  const panel = useRef(null)
  const [query, search] = useState('')
  const [other, custom] = useState('')
  const [error, setError] = useState('')
  const t = ui.t
  const [from, to] = draft.direction.split('-')
  const current = source ? from : to
  const otherSide = source ? to : from
  const q = normalize(query)
  const enabled = available(settings)
  const filtered = enabled
    .filter((item) => matches(item, q, ui))
    .sort((a, b) => {
      const score = (item) =>
        [item.code, item.native, item.en, item.fa, ui.language(item.code)].some(
          (v) => normalize(v) === q,
        )
          ? -2
          : [item.en, item.fa, item.native, ui.language(item.code)].some((v) =>
                normalize(v).startsWith(q),
              )
            ? -1
            : 0
      return score(a) - score(b)
    })
  const common = featured.map((code) => byCode.get(code)).filter((item) => enabled.includes(item))
  const results = q ? filtered : [...common, ...enabled.filter((item) => !common.includes(item))]
  useEffect(() => {
    const dialog = panel.current
    dialog.showModal()
    dialog.querySelector('input').focus()
    return () => dialog.close()
  }, [])
  function select(code, name = '') {
    const pair = {
      direction: source ? code + '-' + to : from + '-' + code,
      sourceName: source ? name : draft.sourceName,
      targetName: source ? draft.targetName : name,
    }
    if (code === otherSide && code !== 'other') {
      pair.direction = to + '-' + from
      pair.sourceName = draft.targetName
      pair.targetName = draft.sourceName
    }
    try {
      setPair(parsePair(pair, settings))
      close()
    } catch (err) {
      const message = {
        'Choose this language from the list for its correct price.':
          'برای دریافت قیمت درست، این زبان را از فهرست انتخاب کنید.',
        'This language is unavailable.': 'در حال حاضر امکان سفارش این زبان وجود ندارد.',
        'Choose an available language.': 'از میان زبان‌های موجود انتخاب کنید.',
        'Choose two different languages.': 'دو زبان متفاوت انتخاب کنید.',
        'Enter a language name without links, line breaks or symbols.':
          'نام زبان را بدون لینک، علامت یا سطر جدید وارد کنید.',
      }
      setError(
        fa
          ? message[err.message] || 'نام معتبر حداکثر ۴۰ نویسه‌ای وارد کنید.'
          : ui.error(err, 'Enter a name without links, line breaks or symbols.'),
      )
    }
  }
  return (
    <dialog
      className="lang-dialog"
      ref={panel}
      onCancel={close}
      onClick={(e) => {
        if (e.target === panel.current) close()
      }}
      aria-labelledby="pick-title"
    >
      <div className="lang-inside">
        <div className="lang-head">
          <h2 id="pick-title">
            {source ? t('Source language', 'زبان مبدأ') : t('Target language', 'زبان مقصد')}
          </h2>
          <button type="button" onClick={close} aria-label={t('Close', 'بستن')}>
            <X size={21} />
          </button>
        </div>
        <label className="lang-search">
          <Search size={19} />
          <input
            type="search"
            dir="auto"
            name="findLanguage"
            placeholder={t('Search by name or language code', 'جست‌وجوی نام یا کد زبان')}
            aria-label={t('Search languages', 'جست‌وجوی زبان‌ها')}
            value={query}
            onChange={(e) => {
              search(e.target.value)
              custom(e.target.value)
              setError('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (results[0]) select(results[0].code)
                else if (settings.allowUnlisted) select('other', other)
              }
            }}
          />
        </label>
        <div className="lang-options" key={q}>
          {!q && <small>{t('Popular languages', 'زبان‌های پرکاربرد')}</small>}
          {results.map(({ code, native }, index) => (
            <React.Fragment key={code}>
              {!q && index === common.length && <small>{t('More languages', 'زبان‌های دیگر')}</small>}
              <button
                type="button"
                data-language={code}
                aria-pressed={current === code}
                onClick={() => select(code)}
              >
                <bdi>{ui.language(code)}</bdi>
                {native !== ui.language(code) && <bdi>{native}</bdi>}
                {current === code ? (
                  <Check size={17} />
                ) : code === otherSide ? (
                  <ArrowLeftRight size={16} />
                ) : (
                  <small dir="ltr">{code.replace('_', '-').toUpperCase()}</small>
                )}
              </button>
            </React.Fragment>
          ))}
          {!results.length && <p>{t('No matching languages.', 'زبانی یافت نشد.')}</p>}
        </div>
        {settings.allowUnlisted && (
          <div className="other-choice">
            <label htmlFor="custom-language">
              {t('Language or dialect not listed?', 'زبان یا گویش مورد نظر در فهرست نیست؟')}
            </label>
            <div>
              <input
                id="custom-language"
                name="customLanguage"
                placeholder={t('Enter its name', 'نام را وارد کنید')}
                dir="auto"
                maxLength={nameLimit}
                value={other}
                onChange={(e) => {
                  custom(e.target.value)
                  setError('')
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    select('other', other)
                  }
                }}
              />
              <button
                type="button"
                className="btn compact"
                disabled={!other.trim()}
                onClick={() => select('other', other)}
              >
                {t('Use name', 'انتخاب')}
              </button>
            </div>
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </dialog>
  )
}

export function LanguagePair({ draft, fa, settings, busy, onChange }) {
  const ui = useSite()
  const [picker, setPicker] = useState('')
  const [from, to] = draft.direction.split('-')
  const t = ui.t
  function control(source) {
    const code = source ? from : to
    const name = ui.language(code, source ? draft.sourceName : draft.targetName)
    const label = source ? t('Source language', 'زبان مبدأ') : t('Target language', 'زبان مقصد')
    return (
      <button
        type="button"
        className="choose-lang"
        name={source ? 'sourceLanguage' : 'targetLanguage'}
        value={code}
        aria-label={label}
        aria-haspopup="dialog"
        aria-description={name}
        onClick={() => setPicker(source ? 'source' : 'target')}
      >
        <small>{source ? t('Translate from', 'از زبان') : t('Translate to', 'به زبان')}</small>
        <span>
          <bdi>{name}</bdi> <ChevronDown size={17} />
        </span>
      </button>
    )
  }
  return (
    <fieldset disabled={busy} className="language-row">
      {control(true)}
      <button
        className="swap"
        type="button"
        aria-label={t('Swap languages', 'جابه‌جایی زبان‌ها')}
        onClick={() =>
          onChange({
            direction: to + '-' + from,
            sourceName: draft.targetName || '',
            targetName: draft.sourceName || '',
          })
        }
      >
        <ArrowLeftRight size={19} />
      </button>
      {control(false)}
      {picker && (
        <LanguagePicker
          {...{ fa, draft, settings }}
          source={picker === 'source'}
          close={() => setPicker('')}
          setPair={onChange}
        />
      )}
    </fieldset>
  )
}

export function LanguageSettings({ fa, draft, update }) {
  const ui = useSite()
  const t = ui.t
  const [search, query] = useState('')
  const off = new Set(draft.disabledLanguages)
  const options = languages.filter((item) => matches(item, normalize(search), ui))
  return (
    <section className="lang-admin">
      <h2>
        <Translate size={22} /> {t('Translation languages', 'زبان‌های ترجمه')}
      </h2>
      <p>
        {t(
          'Every enabled language can be used as the source or destination. Existing orders keep their languages. Confirm availability and any special pricing before assigning a link.',
          'هر زبان فعال را می‌توان برای مبدأ یا مقصد انتخاب کرد. زبان سفارش‌های قبلی تغییری نمی‌کند. پیش از ایجاد لینک، امکان انجام ترجمه و هزینه را بررسی کنید.',
        )}
      </p>
      <label className="site-switch">
        {t(
          'Allow requests for unlisted languages and dialects',
          'پذیرش زبان‌ها و گویش‌های خارج از فهرست',
        )}
        <input
          type="checkbox"
          name="allowUnlisted"
          checked={draft.allowUnlisted}
          onChange={(e) => update('allowUnlisted', e.target.checked)}
        />
      </label>
      <label className="lang-search">
        <Search size={18} />
        <input
          type="search"
          name="filterLanguages"
          aria-label={t('Filter languages', 'فیلتر زبان‌ها')}
          placeholder={t('Filter languages', 'فیلتر زبان‌ها')}
          value={search}
          onChange={(e) => query(e.target.value)}
        />
      </label>
      <div className="lang-tools">
        <Globe2 size={16} />{' '}
        <span>
          {languages.length - off.size} / {languages.length} {t('enabled', 'فعال')}
        </span>
        <button type="button" className="link" onClick={() => update('disabledLanguages', [])}>
          {t('Enable all', 'فعال‌سازی همه')}
        </button>
      </div>
      <div className="lang-checks">
        {options.map(({ code }) => (
          <label key={code}>
            <input
              type="checkbox"
              name={'enableLanguage-' + code}
              checked={!off.has(code)}
              disabled={!off.has(code) && languages.length - off.size <= 2}
              onChange={(e) => {
                if (e.target.checked) off.delete(code)
                else off.add(code)
                update('disabledLanguages', [...off].sort())
              }}
            />
            <bdi>{ui.language(code)}</bdi>
            <small>{code}</small>
          </label>
        ))}
      </div>
    </section>
  )
}
