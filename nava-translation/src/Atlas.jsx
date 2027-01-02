import React from 'react'
import { useSite } from './Locale'
import { languages } from '../shared/languages'
const landmarks = [
  'en en_gb',
  'fa fa_ir',
  'fr fr_fr',
  'ja',
  'de de_de',
  'es es_es ca',
  'ar ar_eg arz',
  'zh zh_hans zh_hant zh_cn',
  'hi',
  'tr',
  'it',
  'ru',
  'pt pt_pt',
  'ko',
  'nl nl_nl',
  'el grc',
  'en_us',
  'en_au',
  'pt_br',
  'es_mx',
  'th',
  'he',
  'pl',
  'sv',
  'vi',
  'id jv',
  'cs',
  'uk',
  'fr_ca en_ca',
  'ur pa_arab',
  'ar_ae',
  'sw sw_ke sw_tz',
]
const native = new Map(languages.map((l) => [l.code, l.native]))
function BookGlobe({ code, name }) {
  const sample = native.get(code) || name
  const character = Array.from(sample)[0]
  return (
    <svg className="book-globe" viewBox="0 0 220 205" aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <circle cx="110" cy="102" r="85" strokeWidth="2" />
        {[28, 52, 71, 81, 89].map((r) => (
          <ellipse key={r} cx="110" cy="102" rx={r} ry="85" />
        ))}
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <path
            key={n}
            d={`M${110 - Math.sqrt(85 ** 2 - ((n - 3) * 20) ** 2)} ${42 + n * 20} q${Math.sqrt(85 ** 2 - ((n - 3) * 20) ** 2)} ${(3 - n) * 9} ${Math.sqrt(85 ** 2 - ((n - 3) * 20) ** 2) * 2} 0`}
          />
        ))}
        <ellipse cx="110" cy="102" rx="114" ry="35" transform="rotate(-29,110,102)" strokeWidth="2" />
        <circle cx="110" cy="102" r="53" fill="#fffdf7" />
      </g>
      <text
        x="110"
        y="126"
        fontSize="76"
        fontFamily="var(--serif),serif"
        textAnchor="middle"
        fill="currentColor"
      >
        {character}
      </text>
      <circle cx="205" cy="49" r="8" fill="#e67650" />
    </svg>
  )
}
function Stamp({ source, code, custom, fa }) {
  const index = landmarks.findIndex((row) => row.split(' ').includes(code))
  const title = useSite().language(code, custom)
  const caption = native.get(code) || title
  return (
    <div className={'postage ' + (source ? 'origin' : 'destination')} data-banner={code}>
      <div className="stamp-paper">
        <div className="stamp-frame">
          <div className="stamp-top">
            <span>NAVA</span>
            <i>✦</i>
            <b>{code === 'other' ? '◎' : code.replace('_', '·').toUpperCase()}</b>
          </div>
          {index >= 0 ? (
            <div
              className="landmark"
              style={{
                backgroundImage: 'url(' + (index < 16 ? '/atlas.webp' : '/atlas-world.webp') + ')',
                backgroundPosition:
                  ((index % 4) * 100) / 3 + '% ' + (Math.floor((index % 16) / 4) * 100) / 3 + '%',
              }}
            />
          ) : (
            <BookGlobe code={code} name={title} />
          )}
          <div className="stamp-title">
            <bdi>{caption}</bdi>
          </div>
        </div>
      </div>
      <svg className="postmark" viewBox="0 0 160 85" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="42" cy="42" r="38" />
        <circle cx="42" cy="42" r="32" />
        <path d="M24 42 60 26 48 58 41 45ZM41 45 60 26" strokeWidth="2" />
        {[0, 1, 2, 3].map((n) => (
          <path d={`M65 ${26 + n * 10} c32 -17 54 18 92 0`} key={n} />
        ))}
      </svg>
    </div>
  )
}
export function Atlas({ draft, fa }) {
  const [from, to] = draft.direction.split('-')
  return (
    <div className="atlas" aria-hidden="true">
      <Stamp key={'source' + from} source code={from} custom={draft.sourceName} fa={fa} />
      <Stamp key={'target' + to} code={to} custom={draft.targetName} fa={fa} />
    </div>
  )
}
