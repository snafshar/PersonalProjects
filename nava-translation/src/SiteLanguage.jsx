import React from 'react'
import { Globe } from 'lucide-react'
import './SiteLanguage.css'

// List only interfaces for which the application can render a complete page.
// Translation directions and checkout currency have separate selectors.
const siteLanguages = [
  ['en', 'English'],
  ['fa', 'فارسی'],
]
export default function SiteLanguage({ locale, onChange }) {
  return (
    <label className="locale">
      <Globe size={18} aria-hidden="true" />
      <span dir="ltr">{locale.toUpperCase()}</span>
      <select
        aria-label={locale === 'fa' ? 'زبان سایت' : 'Site language'}
        name="siteLanguage"
        value={locale}
        onChange={(event) => onChange(event.target.value)}
      >
        {siteLanguages.map(([code, label]) => (
          <option key={code} value={code} lang={code} dir="auto">
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}
