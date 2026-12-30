import React, { useState, useEffect, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Globe, Menu, X, LogOut, UserRound } from 'lucide-react'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/source-serif-4/standard.css'
import '@fontsource-variable/source-serif-4/standard-italic.css'
import '@fontsource-variable/vazirmatn'
import './styles.css'
import { api } from './api'
import { emptyDraft, Estimator, Pricing } from './Estimate'
import Home from './Home'
import Auth from './Auth'
import Account from './Account'
import Payment from './Payment'
import { Policy } from './Policies'
import './extras.css'
const Control = React.lazy(() => import('./Control'))

function Header({ fa, toggle, user, dashboard, open, signout, settings, policy }) {
  const [menu, setMenu] = useState(false)
  const links = [
    ['#how', fa ? 'نحوه سفارش' : 'How it works'],
    ...(settings.showPrices ? [['#pricing', fa ? 'تعرفه‌ها' : 'Pricing']] : []),
    ['#faq', fa ? 'سؤالات متداول' : 'FAQ'],
  ]
  return (
    <header id="top">
      <div className="nav-wrap">
        <a
          className="brand"
          dir="ltr"
          href="/"
          onClick={(e) => {
            e.preventDefault()
            location.hash = 'top'
            setMenu(false)
          }}
        >
          <img src="/nava.svg" alt="" width="42" />
          <span dir="auto">{settings.brand}</span>
        </a>
        {!dashboard && (
          <nav className={menu ? 'visible' : ''} onClick={() => setMenu(false)}>
            {links.map(([href, label]) => (
              <a href={href} key={href}>
                {label}
              </a>
            ))}
            <button onClick={() => policy('about')}>{fa ? 'درباره ما' : 'About us'}</button>
            <button onClick={() => open('tickets')}>{fa ? 'پشتیبانی' : 'Support'}</button>
          </nav>
        )}
        <div className="actions">
          <button
            className="locale"
            aria-label={fa ? 'Switch to English' : 'تغییر زبان به فارسی'}
            lang={fa ? 'en' : 'fa'}
            onClick={toggle}
          >
            <Globe size={18} />
            {fa ? 'English' : 'فارسی'}
          </button>
          {dashboard ? (
            <button className="logout" onClick={signout}>
              <LogOut size={18} />
              {fa ? 'خروج' : 'Sign out'}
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
              {fa ? 'حساب من' : 'My account'}
            </button>
          ) : (
            <>
              <button
                onClick={() => {
                  setMenu(false)
                  open('orders')
                }}
              >
                {fa ? 'ورود' : 'Sign in'}
              </button>
              <button
                className="btn compact"
                onClick={() => {
                  setMenu(false)
                  open('orders', 'signup')
                }}
              >
                {fa ? 'ثبت نام' : 'Sign up'}
              </button>
            </>
          )}
          {!dashboard && (
            <button
              className="menu-toggle"
              onClick={() => setMenu(!menu)}
              aria-label={fa ? 'منو' : 'Menu'}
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
function App() {
  const [fa, setFa] = useState(() => localStorage.getItem('lang') === 'fa')
  const [page, setPage] = useState(current)
  const [auth, setAuth] = useState(null)
  const [user, setUser] = useState(undefined)
  const [draft, setDraft] = useState(emptyDraft)
  const [settings, setSettings] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [policy, setPolicy] = useState(null)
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
    refresh()
  }, [])
  useEffect(() => {
    if (settings) {
      document.title =
        settings.brand + ' — ' + (fa ? 'ترجمه انگلیسی و فارسی' : 'English & Persian Translation')
      document.documentElement.style.setProperty('--blue', settings.accent)
    }
  }, [settings, fa])
  const [notice, setNotice] = useState('')
  const tab = /^account\/(orders|new|profile|tickets|pricing|admin|payment\/\d+)$/.exec(page)?.[1]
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
      if (!current().startsWith('account/payment/')) setNotice('')
    }
    function expired() {
      setUser(null)
      setDraft(emptyDraft)
    }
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
    document.documentElement.lang = fa ? 'fa' : 'en'
    document.documentElement.dir = fa ? 'rtl' : 'ltr'
    localStorage.setItem('lang', fa ? 'fa' : 'en')
  }, [fa])
  useEffect(() => {
    if (tab && user === null) setAuth({ target: tab, mode: 'signin' })
    if (tab || !page || page === 'top') window.scrollTo(0, 0)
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
      setDraft(emptyDraft)
      setNotice('')
      location.hash = 'top'
    } catch {
      setNotice(fa ? 'خروج ناموفق بود. دوباره تلاش کنید.' : 'Could not sign out. Please try again.')
    }
  }
  function choose(plan) {
    setDraft((old) => ({ ...old, plan, chosen: true }))
    if (tab) go('new')
    else {
      location.hash = 'estimate'
      document.getElementById('estimate').scrollIntoView({ block: 'center' })
    }
  }
  const estimateProps = {
    fa,
    draft,
    settings,
    refresh,
    setDraft,
    onContinue: () => open('new'),
    onSubmit: (order) => {
      setDraft(emptyDraft)
      go('payment/' + order.id)
      setNotice(fa ? 'سفارش ثبت شد' : 'Order #' + order.id + ' submitted')
    },
  }
  if (!settings)
    return (
      <main className="app-load">
        {loadError ? (
          <button className="btn" onClick={refresh}>
            {fa ? 'تلاش مجدد' : 'Retry connection'}
          </button>
        ) : (
          <img src="/nava.svg" width="56" alt="Nava" />
        )}
      </main>
    )
  const banner = fa ? settings.bannerFa : settings.bannerEn
  return (
    <>
      {banner && !tab && <p className="site-banner">{banner}</p>}
      <Header
        settings={settings}
        policy={setPolicy}
        {...{ fa, user, open, signout }}
        dashboard={user && tab}
        toggle={() => setFa(!fa)}
      />
      {user && tab === 'admin' ? (
        user.admin ? (
          <React.Suspense fallback={<div className="app-load">…</div>}>
            <Control {...{ fa, user, setUser, settings, setSettings }} />
          </React.Suspense>
        ) : (
          <main className="app-load">
            <a href="#account/orders">
              {fa ? 'بازگشت به حساب کاربری' : 'Administrator access required · My account'}
            </a>
          </main>
        )
      ) : user && tab?.startsWith('payment/') ? (
        <Payment fa={fa} id={tab.split('/')[1]} />
      ) : user && tab ? (
        <Account {...{ user, setUser, tab, go, signout, fa }}>
          {tab === 'pricing' ? (
            <Pricing settings={settings} fa={fa} choose={choose} />
          ) : tab === 'new' ? (
            <Estimator {...estimateProps} checkout />
          ) : null}
        </Account>
      ) : (
        <Home policy={setPolicy} {...estimateProps} choose={choose} support={() => open('tickets')} />
      )}
      {policy && <Policy kind={policy} settings={settings} fa={fa} close={() => setPolicy(null)} />}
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
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
