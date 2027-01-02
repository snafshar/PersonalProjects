import { siteUi, localeTag } from '../shared/locale'
import { useSite, LocaleContext } from './Locale'
import React, { useState, useEffect, useLayoutEffect } from 'react'
import { localized, searchSnippet } from '../shared/routes'
import { Footer, PublicPage } from './PublicPages'
import Contact from './Contact'
import SiteLanguage from './SiteLanguage'
import { Menu, X, LogOut, LogIn, UserRound } from 'lucide-react'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/source-serif-4/standard.css'
import '@fontsource-variable/source-serif-4/standard-italic.css'
import '@fontsource-variable/vazirmatn'
import './styles.css'
import { api } from './api'
import { emptyDraft, Estimator, Pricing } from './Estimate'
import Home from './Home'
import Auth from './Auth'

import './extras.css'
import './public.css'
import { initialPair } from './Languages'
import './World.css'
const Account = React.lazy(() => import('./Account'))
const Payment = React.lazy(() => import('./Payment'))
const Control = React.lazy(() => import('./Control'))

function Header({ fa, toggle, user, dashboard, open, signout, settings, route }) {
  const ui = useSite()
  const [menu, setMenu] = useState(false)
  const home = ui.href('/')
  const links = [
    [home + '#how', ui.t('How it works', 'نحوه سفارش')],
    ...(settings.showPrices ? [[home + '#pricing', ui.t('Pricing', 'تعرفه‌ها')]] : []),
    [ui.href('/blog'), ui.t('Blog', 'وبلاگ')],
    [ui.href('/about'), ui.t('About us', 'درباره ما')],
    [ui.href('/contact'), ui.t('Contact us', 'تماس با ما')],
  ]
  return (
    <header id="top">
      <div className={ui.expanded ? 'nav-wrap international' : 'nav-wrap'}>
        <a className="brand" dir="ltr" href={home + '#top'} onClick={() => setMenu(false)}>
          <img src="/nava.svg" alt="" width="42" />
          <span dir="auto">{settings.brand}</span>
        </a>
        {!dashboard && (
          <nav className={menu ? 'visible' : ''} onClick={() => setMenu(false)}>
            {links.map(([href, label]) => (
              <a href={href} key={href} aria-current={href === ui.href(route) ? 'page' : undefined}>
                {label}
              </a>
            ))}
          </nav>
        )}
        <div className="actions">
          <SiteLanguage
            locale={ui.lang}
            onChange={(code) => {
              setMenu(false)
              toggle(code)
            }}
          />
          {dashboard ? (
            <button className="logout" onClick={signout}>
              <LogOut size={18} />
              {ui.t('Sign out', 'خروج')}
            </button>
          ) : user ? (
            <button
              className="btn compact"
              onClick={() => {
                setMenu(false)
                open('orders')
              }}
            >
              <UserRound size={17} />
              {ui.t('My account', 'حساب من')}
            </button>
          ) : (
            <>
              <button
                className="access-signin"
                aria-label={ui.t('Sign in', 'ورود')}
                onClick={() => {
                  setMenu(false)
                  open('orders')
                }}
              >
                <LogIn size={19} aria-hidden="true" />
                <span>{ui.t('Sign in', 'ورود')}</span>
              </button>
              <button
                className="btn compact"
                onClick={() => {
                  setMenu(false)
                  open('orders', 'signup')
                }}
              >
                {ui.t('Sign up', 'ثبت نام')}
              </button>
            </>
          )}
          {!dashboard && (
            <button
              className="menu-toggle"
              onClick={() => setMenu(!menu)}
              aria-label={ui.t('Menu', 'منو')}
              aria-expanded={menu}
            >
              {menu ? <X /> : <Menu />}
            </button>
          )}
        </div>
      </div>
    </header>
  )
}

const current = () => location.hash.slice(1)
export default function App({ initial }) {
  const { route, posts, post } = initial
  const [lang, setLang] = useState(initial.lang || (initial.fa ? 'fa' : 'en'))
  const fa = lang === 'fa'
  const ui = React.useMemo(
    () => ({ ...siteUi(lang), reference: initial.lang === lang ? initial.reference : null }),
    [lang, initial],
  )
  const [page, setPage] = useState('')
  const [auth, setAuth] = useState(null)
  const [user, setUser] = useState(undefined)
  const [draft, setDraft] = useState(() => ({
    ...emptyDraft,
    direction: initialPair(initial.settings || {}, route),
  }))
  const [settings, setSettings] = useState(initial.settings)
  function resetDraft() {
    setDraft({ ...emptyDraft, direction: initialPair(settings, route) })
  }
  const [loadError, setLoadError] = useState(false)
  async function refresh() {
    try {
      const data = await api('/settings')
      setSettings(data.settings)
      setLoadError(false)
    } catch {
      setLoadError(true)
    }
  }
  useEffect(() => {
    document.documentElement.style.setProperty('--blue', settings.accent)
  }, [settings])
  const [notice, setNotice] = useState('')
  const ticketMatch = /^account\/tickets(?:\/(new(?:\/\d+)?|\d+))?$/.exec(page)
  const tab = ticketMatch
    ? 'tickets'
    : /^account\/(orders|new|profile|pricing|admin|proposals|payment\/\d+)$/.exec(page)?.[1]
  function go(tab) {
    location.hash = 'account/' + tab
  }
  function open(target, mode = 'signin') {
    if (user) go(target)
    else setAuth({ target, mode })
  }
  useEffect(() => {
    function navigate() {
      setPage(current())
      setAuth(null)
      if (!current().startsWith('account/payment/') && current() !== 'account/proposals') setNotice('')
    }
    function expired() {
      setUser(null)
      resetDraft()
    }
    navigate()
    window.addEventListener('hashchange', navigate)
    window.addEventListener('sessionexpired', expired)
    api('/me')
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('sessionexpired', expired)
    }
  }, [])
  useLayoutEffect(() => {
    document.documentElement.lang = localeTag(lang)
    document.documentElement.dir = ui.rtl ? 'rtl' : 'ltr'
    if (settings) {
      const snippet = searchSnippet({ fa, lang, route, post, settings })
      document.title = snippet.title
      document.querySelector('meta[name="description"]')?.setAttribute('content', snippet.description)
    }
  }, [lang, settings, route, post])
  useEffect(() => {
    if (tab && user === null) setAuth({ target: page.slice('account/'.length), mode: 'signin' })
    if (tab || page === 'top') window.scrollTo(0, 0)
    else document.getElementById(page)?.scrollIntoView()
  }, [page, !!tab, user === null])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(''), 4500)
      return () => clearTimeout(timer)
    }
  }, [notice])
  async function signout() {
    try {
      await api('/signout', {})
      setUser(null)
      resetDraft()
      setNotice('')
      location.hash = 'top'
    } catch {
      setNotice(ui.t('Could not sign out. Please try again.', 'خروج ناموفق بود. دوباره تلاش کنید.'))
    }
  }
  function choose(plan) {
    setDraft((old) => ({ ...old, plan, chosen: true }))
    if (tab) go('new')
    else {
      location.hash = 'estimate'
      requestAnimationFrame(() =>
        document
          .getElementById('estimate')
          ?.scrollIntoView({ block: plan === 'custom' ? 'start' : 'center' }),
      )
    }
  }
  const estimateProps = {
    fa,
    draft,
    settings,
    refresh,
    setDraft,
    onContinue: () => open('new'),
    onProposal: (proposal) => {
      resetDraft()
      go('proposals')
      setNotice(
        ui.expanded
          ? ui.t('Proposal submitted') + ' #' + proposal.id
          : fa
            ? 'درخواست سفارشی ثبت شد'
            : 'Proposal #' + proposal.id + ' submitted',
      )
    },
    onSubmit: (order) => {
      resetDraft()
      go('payment/' + order.id)
      setNotice(
        ui.expanded
          ? ui.t('Order submitted') + ' #' + order.id
          : fa
            ? 'سفارش ثبت شد'
            : 'Order #' + order.id + ' submitted',
      )
    },
  }
  if (!settings)
    return (
      <main className="app-load">
        {loadError ? (
          <button className="btn" onClick={refresh}>
            {ui.t('Retry connection', 'تلاش مجدد')}
          </button>
        ) : (
          <img src="/nava.svg" width="56" alt="Nava" />
        )}
      </main>
    )
  const banner = fa ? settings.bannerFa : settings.bannerEn
  return (
    <LocaleContext.Provider value={ui}>
      {banner && !tab && (
        <p className="site-banner" lang={fa ? 'fa' : 'en'} dir="auto">
          {banner}
        </p>
      )}
      <Header
        settings={settings}
        route={route}
        {...{ fa, user, open, signout }}
        dashboard={user && tab}
        toggle={(code) => {
          setNotice('')
          const dest = localized(route, code) + location.search + location.hash
          if (
            tab ||
            auth ||
            route === '/contact' ||
            document.querySelector('#estimate fieldset:disabled') ||
            (draft.paymentCurrency && draft.paymentCurrency !== 'EUR') ||
            draft.doc ||
            draft.chosen ||
            draft.custom ||
            draft.direction !== initialPair(settings, route)
          ) {
            history.replaceState(null, '', dest)
            setLang(code)
          } else location.assign(dest)
        }}
      />
      <React.Suspense fallback={<div className="app-load">…</div>}>
        {user && tab === 'admin' ? (
          user.admin ? (
            <Control {...{ fa, user, setUser, settings, setSettings }} />
          ) : (
            <main className="app-load">
              <a href="#account/orders">
                {ui.t('Administrator access required · My account', 'بازگشت به حساب کاربری')}
              </a>
            </main>
          )
        ) : user && tab?.startsWith('payment/') ? (
          <Payment settings={settings} refresh={refresh} key={tab} fa={fa} id={tab.split('/')[1]} />
        ) : user && tab ? (
          <Account
            ticketRoute={ticketMatch?.[1] || ''}
            {...{ user, setUser, tab, go, signout, fa, settings, refresh }}
            onCustom={() => choose('custom')}
            onAccepted={(order) => {
              go('payment/' + order.id)
              setNotice(
                ui.expanded
                  ? ui.t('Quote accepted') + ' #' + order.id
                  : fa
                    ? 'پیشنهاد پذیرفته شد'
                    : 'Quote accepted · Order #' + order.id,
              )
            }}
          >
            {tab === 'pricing' ? (
              <Pricing estimator={estimateProps} settings={settings} fa={fa} choose={choose} />
            ) : tab === 'new' ? (
              <Estimator {...estimateProps} checkout />
            ) : null}
          </Account>
        ) : (
          <>
            {route === '/' ? (
              <Home {...estimateProps} choose={choose} support={() => open('tickets')} />
            ) : route === '/contact' ? (
              <Contact fa={fa} settings={settings} support={() => open('tickets')} />
            ) : (
              <PublicPage {...{ route, fa, post, posts, settings, estimateProps }} />
            )}
            <Footer {...{ fa, settings, route }} />
          </>
        )}
      </React.Suspense>
      {auth && (
        <Auth
          settings={settings}
          refresh={refresh}
          mode={auth.mode}
          fa={fa}
          close={() => {
            setAuth(null)
            if (tab) location.hash = 'top'
          }}
          success={(u) => {
            setUser(u)
            setAuth(null)
            go(auth.target)
          }}
        />
      )}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </LocaleContext.Provider>
  )
}
