import React, { createContext, useContext } from 'react'
import * as defaults from '../shared/content'
import { siteUi } from '../shared/locale'
export const LocaleContext = createContext(siteUi('en'))
export function useSite() {
  return useContext(LocaleContext)
}

// Only the currently published English wording can use the supplied reading
// copy. An edit immediately falls back to the new source text.
const loaders = import.meta.glob('../shared/policies/*.js')
export function useReference(kind, source) {
  const ui = useSite()
  const [loaded, setLoaded] = React.useState(null)
  const current =
    ui.reference?.kind === kind ? ui.reference.text : loaded?.lang === ui.lang ? loaded.data[kind] : null
  React.useEffect(() => {
    let active = true
    if (ui.expanded && !current) {
      const load = loaders['../shared/policies/' + ui.lang + '.js']
      load?.()
        .then((data) => {
          if (active) setLoaded({ lang: ui.lang, data })
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [ui.lang, kind, current])
  return ui.expanded && source === defaults[kind + 'En'] && current ? current : null
}
export function LocalPolicy({ translated }) {
  const ui = useSite()
  if (!ui.expanded) return null
  return (
    <section className="policy-summary">
      {translated ? (
        <p>{ui.t('Reference translation. The full English text is included below.')}</p>
      ) : (
        <p>{ui.t('This content is available in English.')}</p>
      )}
    </section>
  )
}
