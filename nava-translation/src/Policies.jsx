import { useSite, LocalPolicy, useReference } from './Locale'
import { chatUrl } from '../shared/chats'
import React, { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, ArrowUpRight } from 'lucide-react'
import * as defaults from '../shared/content'
import './Policies.css'

// Only style the disclosure if it belongs to the displayed version.
// Older consent records must show the exact wording that applied then.
export function PolicyParagraph({ text, highlight = false }) {
  const important = highlight || text === defaults.aiDisclaimerEn || text === defaults.aiDisclaimerFa
  return (
    <p className={important ? 'ai-disclosure' : undefined}>
      {important ? <strong>{text}</strong> : text}
    </p>
  )
}

export function Policy({ kind, fa, settings, close }) {
  const ui = useSite()
  const panel = useRef(null)
  const copy = useRef(null)
  const titleId = useId()
  const rules = kind === 'rules'
  const title = rules ? ui.t('Rules of the website', 'قوانین وب‌سایت') : ui.t('About us', 'درباره ما')
  const key = kind + (fa ? 'Fa' : 'En')
  const text = settings?.[key] || defaults[key]
  const reference = useReference(kind, text)
  const sections = (reference || text).trim().split(/\r?\n\s*\r?\n/)
  const headings = sections.filter((section) => section.startsWith('## '))

  useLayoutEffect(() => {
    const dialog = panel.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  function jump(event) {
    const select = event.target
    const heading = copy.current.querySelectorAll('h3')[Number(select.value)]
    if (heading) {
      copy.current.scrollTop = heading.offsetTop - 14
      heading.focus({ preventScroll: true })
    }
    select.value = ''
  }

  // Keep the text outside the calling form so dismissing the dialog preserves the draft.
  return createPortal(
    <dialog
      className="nava-policy"
      ref={panel}
      lang={ui.lang}
      dir={ui.rtl ? 'rtl' : 'ltr'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        close()
      }}
      onClick={(event) => {
        event.stopPropagation()
        if (event.target === panel.current) close()
      }}
    >
      <div className="policy-head">
        <div>
          <div className="policy-label">
            <img src="/nava.svg" alt="" width="24" height="22" />
            {settings.brand || 'Nava'}
            {rules && (
              <span>
                {ui.t('Version ', 'نسخه ')}
                {Number(settings?.rulesVersion ?? 1).toLocaleString(ui.format)}
              </span>
            )}
          </div>
          <h2 id={titleId}>{title}</h2>
        </div>
        <button type="button" onClick={close} aria-label={ui.t('Close', 'بستن')}>
          <X size={21} />
        </button>
      </div>
      {headings.length > 4 && (
        <div className="policy-jump">
          <select onChange={jump} aria-label={ui.t('Jump to section', 'رفتن به بخش')} defaultValue="">
            <option value="" disabled>
              {ui.t('Jump to section…', 'رفتن به بخش…')}
            </option>
            {headings.map((heading, i) => (
              <option value={i} key={i}>
                {heading.slice(3)}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="policy-copy" ref={copy} tabIndex={0} role="region" aria-label={title}>
        {rules && <LocalPolicy translated={reference} />}
        <div
          lang={reference ? ui.lang : fa ? 'fa' : 'en'}
          dir={(reference && ui.rtl) || fa ? 'rtl' : 'ltr'}
        >
          {sections.map((section, i) =>
            section.startsWith('## ') ? (
              <h3 key={i} tabIndex={-1}>
                {section.slice(3)}
              </h3>
            ) : (
              <PolicyParagraph key={i} text={section} highlight={rules && !!reference && i === 1} />
            ),
          )}
        </div>
        {reference && rules && (
          <details className="policy-source">
            <summary>{ui.t('Full terms in English')}</summary>
            <div lang="en" dir="ltr">
              {text
                .trim()
                .split(/\r?\n\s*\r?\n/)
                .map((part, i) =>
                  part.startsWith('## ') ? (
                    <h3 key={i}>{part.slice(3)}</h3>
                  ) : (
                    <PolicyParagraph key={i} text={part} />
                  ),
                )}
            </div>
          </details>
        )}
      </div>
    </dialog>,
    document.body,
  )
}

export function Consent({ fa, settings, checked, onChange }) {
  const ui = useSite()
  const [reading, setReading] = useState(false)
  const id = useId()
  const previous = useRef(ui.lang)
  React.useEffect(() => {
    if (previous.current !== ui.lang) onChange(false)
    previous.current = ui.lang
  }, [ui.lang, onChange])
  const [before, after] = ui.t('I agree to the {rules}.', '{rules} را می‌پذیرم.').split('{rules}')
  const link = ui.t('website rules and disclaimer', 'قوانین وب‌سایت و سلب مسئولیت')
  return (
    <div className="nava-consent">
      <input
        type="checkbox"
        required
        id={id}
        aria-labelledby={id + '-terms'}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span id={id + '-terms'}>
        {before && <label htmlFor={id}>{before}</label>}
        <button type="button" onClick={() => setReading(true)} aria-haspopup="dialog">
          {link}
        </button>
        {after && <label htmlFor={id}>{after}</label>}
      </span>
      {reading && <Policy kind="rules" fa={fa} settings={settings} close={() => setReading(false)} />}
    </div>
  )
}

function SocialIcon({ platform }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      width="20"
      height="20"
      aria-hidden="true"
    >
      {platform === 'instagram' ? (
        <>
          <rect x="3" y="3" width="18" height="18" rx="5.6" />
          <circle cx="12" cy="12" r="4.25" />
          <circle cx="17.5" cy="6.65" r="1.15" fill="currentColor" stroke="none" />
        </>
      ) : platform === 'telegram' ? (
        <path
          fill="currentColor"
          stroke="none"
          d="M2.2 10.7 20 3.6q2.4-1 1.8 1.5l-3.1 14.4q-.4 2-2.2.9l-5.7-4.1-2.8 2.6q-.6.7-.7-.5l-.4-4.1 10-8q.4-.5-.4-.1L5.6 13.1l-3.5-1.2q-1.3-.5.1-1.2Z"
        />
      ) : (
        <>
          <path strokeLinejoin="round" d="M3.9 16.4A9.3 9.3 0 1 1 7.5 20l-5.1 1.4Z" />
          <path
            fill="currentColor"
            stroke="none"
            d="M8.8 6.7q.6-.1 1 .8l.9 2.1q.3.6-.3 1.1l-.7.8q1.2 2.5 3.9 3.4l1.2-1.4q.2-.3.8 0l2 1q.6.2.4 1.2c-.3 1.3-1.9 2.1-3.3 1.7-3.7-.9-7.5-4.4-8-7.9-.1-1.1.9-2.8 2.1-2.8Z"
          />
        </>
      )}
    </svg>
  )
}

export function Socials({ fa, settings }) {
  const ui = useSite()
  const links = [
    ['whatsapp', ui.t('Chat on WhatsApp', 'گفت‌وگو در واتس‌اپ'), chatUrl('whatsapp', settings.whatsapp)],
    ['telegram', ui.t('Chat on Telegram', 'گفت‌وگو در تلگرام'), chatUrl('telegram', settings.telegram)],
    ['instagram', ui.t('Instagram', 'اینستاگرام'), settings.instagram || 'https://www.instagram.com/'],
  ].filter(([, , url]) => url)
  return (
    <nav className="nava-socials" aria-label={ui.t('Social links', 'شبکه‌های اجتماعی')}>
      {links.map(([platform, name, url]) => (
        <a key={platform} href={url} target="_blank" rel="noopener noreferrer">
          <SocialIcon platform={platform} />
          <span>{name}</span>
          <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      ))}
    </nav>
  )
}
