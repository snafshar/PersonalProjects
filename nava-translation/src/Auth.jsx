import { useSite } from './Locale'
import React, { useEffect, useRef, useState } from 'react'
import { X, Eye, EyeOff } from 'lucide-react'
import Captcha from './Captcha'
import PasswordRecovery from './PasswordRecovery'
import { Consent } from './Policies'
import { api } from './api'

export default function Auth({ fa, mode, close, success, settings, refresh }) {
  const ui = useSite()
  const dialog = useRef()
  const [recover, setRecover] = useState(false)
  const [resetDone, setResetDone] = useState(false)
  const [initialEmail, setInitialEmail] = useState('')
  const [signup, setSignup] = useState(mode === 'signup')
  const [challenge, setChallenge] = useState(0)
  const [accepted, setAccepted] = useState(false)
  useEffect(() => setAccepted(false), [settings.rulesVersion, signup])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [show, setShow] = useState(false)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setResetDone(false)
    setError('')
    try {
      const data = Object.fromEntries(new FormData(e.currentTarget))
      if (signup) {
        data.acceptedRules = accepted
        data.mailLanguage = ui.lang
        data.consentVersion = settings.rulesVersion
      }
      const { user } = await api(signup ? '/signup' : '/signin', data)
      success(user)
    } catch (e) {
      setChallenge((n) => n + 1)
      if (e.status === 409) refresh()
      const messages = {
        'The security code is incorrect or expired.': 'کد امنیتی اشتباه است یا منقضی شده است.',
        'The rules have changed. Please review them again.': 'قوانین تغییر کرده است. دوباره بررسی کنید.',
        'Incorrect email or password.': 'ایمیل یا رمز عبور اشتباه است.',
        'An account already exists for this email. Please sign in.':
          'این ایمیل قبلاً ثبت شده است. لطفاً وارد شوید.',
        'Enter a valid email address.': 'ایمیل معتبر وارد کنید.',
        'Use a password with 8 to 128 characters.': 'رمز عبور باید ۸ تا ۱۲۸ کاراکتر باشد.',
      }
      setError(fa ? messages[e.message] || 'خطایی رخ داد. لطفاً دوباره تلاش کنید.' : ui.error(e))
      setBusy(false)
    }
  }
  const login = ui.t('Sign in', 'ورود')
  const register = ui.t('Sign up', 'ثبت نام')
  return (
    <dialog
      className="auth"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === dialog.current && !busy) close()
      }}
    >
      <div>
        <button className="close" disabled={busy} onClick={close} aria-label={ui.t('Close', 'بستن')}>
          <X size={21} />
        </button>
        <img src="/nava.svg" width="48" alt={settings.brand} />
        {recover ? (
          <PasswordRecovery
            {...{ fa, initialEmail, busy, setBusy }}
            back={(done) => {
              setError('')
              setRecover(false)
              setResetDone(done)
              setChallenge((n) => n + 1)
            }}
          />
        ) : (
          <>
            <h2 id="modal-title">
              {signup
                ? ui.t('Create your account', 'ساخت حساب کاربری')
                : ui.t('Welcome back', 'خوش آمدید')}
            </h2>
            {resetDone && (
              <p role="status">
                {ui.t(
                  'Password updated. Sign in with your new password.',
                  'رمز عبور تغییر کرد. با رمز عبور جدید وارد شوید.',
                )}
              </p>
            )}
            <form onSubmit={submit}>
              {signup && (
                <label className="field">
                  {ui.t('Full name', 'نام و نام خانوادگی')}
                  <input name="name" autoComplete="name" maxLength={100} required dir="auto" />
                </label>
              )}
              <label className="field">
                {ui.t('Email address', 'ایمیل')}
                <input
                  name="email"
                  autoComplete="email"
                  type="email"
                  maxLength={254}
                  required
                  dir="ltr"
                />
              </label>
              <label className="field">
                {ui.t('Password', 'رمز عبور')}
                <div className="password">
                  <input
                    name="password"
                    dir="ltr"
                    minLength={8}
                    maxLength={128}
                    required
                    type={show ? 'text' : 'password'}
                    placeholder={signup ? ui.t('At least 8 characters', 'حداقل ۸ کاراکتر') : ''}
                    autoComplete={signup ? 'new-password' : 'current-password'}
                  />
                  <button
                    type="button"
                    onClick={() => setShow(!show)}
                    aria-label={
                      show ? ui.t('Hide password', 'مخفی کردن') : ui.t('Show password', 'نمایش')
                    }
                  >
                    {show ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>
              {!signup && (
                <button
                  type="button"
                  className="link forgot-password"
                  disabled={busy}
                  onClick={(e) => {
                    setInitialEmail(e.currentTarget.form.elements.namedItem('email').value)
                    setShow(false)
                    setRecover(true)
                  }}
                >
                  {ui.t('Forgot password?', 'رمز عبور را فراموش کرده‌اید؟')}
                </button>
              )}
              <Captcha fa={fa} key={signup + '-' + challenge} />
              {signup && (
                <Consent fa={fa} settings={settings} checked={accepted} onChange={setAccepted} />
              )}
              {signup && !settings.signupOpen && (
                <p>{ui.t('Registration is paused.', 'ثبت نام موقتاً بسته است')}</p>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="btn" disabled={busy || (signup && !settings.signupOpen)}>
                {busy ? '…' : signup ? register : login}
              </button>
            </form>
            <p>
              {signup
                ? ui.t('Already have an account?', 'حساب دارید؟')
                : ui.t('New to Nava?', 'حساب ندارید؟')}{' '}
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  setShow(false)
                  setSignup(!signup)
                  setResetDone(false)
                  setError('')
                }}
              >
                {signup ? login : register}
              </button>
            </p>
          </>
        )}
      </div>
    </dialog>
  )
}
