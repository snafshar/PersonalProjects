import { chatUrl } from '../shared/chats'
import React, { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, ArrowUpRight } from 'lucide-react'
import * as defaults from '../shared/content'
import './Policies.css'

// Only style the disclosure if it belongs to the displayed version.
// Older consent records must show the exact wording that applied then.
export function PolicyParagraph({ text }) {
  const important = text === defaults.aiDisclaimerEn || text === defaults.aiDisclaimerFa
  return (
    <p className={important ? 'ai-disclosure' : undefined}>
      {important ? <strong>{text}</strong> : text}
    </p>
  )
}

export function Policy({ kind, fa, settings, close }) {
  const panel = useRef(null)
  const copy = useRef(null)
  const titleId = useId()
  const rules = kind === 'rules'
  const title = rules ? (fa ? 'قوانین وب‌سایت' : 'Rules of the website') : fa ? 'درباره ما' : 'About us'
  const key = kind + (fa ? 'Fa' : 'En')
  const text = settings?.[key] || defaults[key]
  const sections = text.trim().split(/\r?\n\s*\r?\n/)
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
      lang={fa ? 'fa' : 'en'}
      dir={fa ? 'rtl' : 'ltr'}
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
                {fa ? 'نسخه ' : 'Version '}
                {Number(settings?.rulesVersion ?? 1).toLocaleString(fa ? 'fa' : 'en')}
              </span>
            )}
          </div>
          <h2 id={titleId}>{title}</h2>
        </div>
        <button type="button" onClick={close} aria-label={fa ? 'بستن' : 'Close'}>
          <X size={21} />
        </button>
      </div>
      {headings.length > 4 && (
        <div className="policy-jump">
          <select onChange={jump} aria-label={fa ? 'رفتن به بخش' : 'Jump to section'} defaultValue="">
            <option value="" disabled>
              {fa ? 'رفتن به بخش…' : 'Jump to section…'}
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
        {sections.map((section, i) =>
          section.startsWith('## ') ? (
            <h3 key={i} tabIndex={-1}>
              {section.slice(3)}
            </h3>
          ) : (
            <PolicyParagraph key={i} text={section} />
          ),
        )}
      </div>
    </dialog>,
    document.body,
  )
}

export function Consent({ fa, settings, checked, onChange }) {
  const [reading, setReading] = useState(false)
  const id = useId()
  const link = fa ? 'قوانین وب‌سایت و سلب مسئولیت' : 'website rules and disclaimer'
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
        {!fa && <label htmlFor={id}>I agree to the </label>}
        <button type="button" onClick={() => setReading(true)} aria-haspopup="dialog">
          {link}
        </button>
        {fa && <label htmlFor={id}> را می‌پذیرم.</label>}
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
  const links = [
    ['whatsapp', fa ? 'گفت‌وگو در واتس‌اپ' : 'Chat on WhatsApp', chatUrl('whatsapp', settings.whatsapp)],
    ['telegram', fa ? 'گفت‌وگو در تلگرام' : 'Chat on Telegram', chatUrl('telegram', settings.telegram)],
    ['instagram', fa ? 'اینستاگرام' : 'Instagram', settings.instagram || 'https://www.instagram.com/'],
  ].filter(([, , url]) => url)
  return (
    <nav className="nava-socials" aria-label={fa ? 'شبکه‌های اجتماعی' : 'Social links'}>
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
