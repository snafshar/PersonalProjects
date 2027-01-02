import React from 'react'
import { Globe } from 'lucide-react'
import './SiteLanguage.css'

import { siteLanguages, message, localeTag } from '../shared/locale'
export default function SiteLanguage({ locale, onChange }) {
  return (
    <label className="locale">
      <Globe size={18} aria-hidden="true" />
      <span dir="ltr">{locale.toUpperCase()}</span>
      <select
        aria-label={message(locale, 'Site language', 'زبان سایت')}
        name="siteLanguage"
        value={locale}
        onChange={(event) => onChange(event.target.value)}
      >
        {Object.entries(siteLanguages).map(([code, label]) => (
          <option key={code} value={code} lang={localeTag(code)} dir="auto">
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}
