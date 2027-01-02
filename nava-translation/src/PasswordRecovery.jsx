import { useSite } from './Locale'
import React, { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import Captcha from './Captcha'
import { api } from './api'
import './PasswordRecovery.css'

export default function PasswordRecovery({ fa, initialEmail, busy, setBusy, back }) {
  const ui = useSite()
  const [reset, setReset] = useState(false)
  const [email, setEmail] = useState(initialEmail)
  const [challenge, setChallenge] = useState(0)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [visible, setVisible] = useState(false)
  const t = ui.t
  function switchStep(next) {
    setReset(next)
    setVisible(false)
    setError('')
    setOffline(false)
  }
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const input = Object.fromEntries(new FormData(event.currentTarget))
    if (reset && input.password !== input.repeatPassword) {
      setError(t('The passwords do not match.', 'رمزهای عبور یکسان نیستند.'))
      return
    }
    setBusy(true)
    setError('')
    setOffline(false)
    try {
      if (reset) {
        await api('/recovery/reset', { email: input.email, code: input.code, password: input.password })
        back(true)
      } else {
        await api('/recovery/request', input)
        setEmail(input.email)
        switchStep(true)
      }
    } catch (e) {
      setOffline(e.status === 503)
      setChallenge((n) => n + 1)
      const messages = {
        'The security code is incorrect or expired.': 'کد امنیتی اشتباه است یا منقضی شده است.',
        'Enter a valid email address.': 'ایمیل معتبر وارد کنید.',
        'Use a password with 12 to 128 characters.': 'رمز عبور باید ۱۲ تا ۱۲۸ کاراکتر باشد.',
        'This recovery code is invalid or expired.': 'کد بازیابی نامعتبر یا منقضی شده است.',
        'Password recovery is unavailable. Please contact support.':
          'بازیابی رمز عبور در دسترس نیست. لطفاً با پشتیبانی تماس بگیرید.',
        'Too many requests. Please try again in a minute.':
          'تعداد درخواست‌ها زیاد است. یک دقیقه دیگر دوباره تلاش کنید.',
      }
      setError(fa ? messages[e.message] || 'خطایی رخ داد. لطفاً دوباره تلاش کنید.' : ui.error(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="nava-recovery">
      <h2 id="modal-title">
        {reset
          ? t('Choose a new password', 'انتخاب رمز عبور جدید')
          : t('Forgot your password?', 'رمزتان را فراموش کرده‌اید؟')}
      </h2>
      <p role="status">
        {reset
          ? t(
              'If the account is eligible, check your inbox for a one-time code. Use the latest code within 10 minutes.',
              'اگر امکان بازیابی حساب شما وجود داشته باشد، کد یک‌بارمصرف به ایمیل شما ارسال می‌شود. آخرین کد را تا ۱۰ دقیقه وارد کنید.',
            )
          : t(
              'Enter the email address you use to sign in. We’ll send you a recovery code.',
              'ایمیل حساب خود را وارد کنید تا کد بازیابی برای شما ارسال شود.',
            )}
      </p>
      <form onSubmit={submit} key={reset ? 'reset' : 'request'}>
        <label className="field">
          {t('Email address', 'ایمیل')}
          <input
            name="email"
            type="email"
            autoComplete="email"
            dir="ltr"
            maxLength={254}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {reset ? (
          <>
            <label className="field">
              {t('Recovery code', 'کد بازیابی')}
              <input
                name="code"
                dir="ltr"
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                required
                maxLength={64}
                placeholder="XXXX XXXX XXXX XXXX"
              />
            </label>
            <label className="field">
              {t('New password', 'رمز عبور جدید')}
              <div className="password">
                <input
                  name="password"
                  dir="ltr"
                  type={visible ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  placeholder={t('At least 12 characters', 'حداقل ۱۲ کاراکتر')}
                />
                <button
                  type="button"
                  aria-label={
                    visible
                      ? t('Hide password', 'مخفی کردن رمز عبور')
                      : t('Show password', 'نمایش رمز عبور')
                  }
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            <label className="field">
              {t('Confirm new password', 'تکرار رمز عبور جدید')}
              <input
                name="repeatPassword"
                dir="ltr"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </label>
          </>
        ) : (
          <Captcha fa={fa} key={challenge} />
        )}
        {error && (
          <p role="alert" className="error">
            {error}{' '}
            {offline && (
              <a className="link" href={ui.href('/contact')}>
                {t('Contact us', 'تماس با ما')}
              </a>
            )}
          </p>
        )}
        <button className="btn" disabled={busy}>
          {busy
            ? '…'
            : reset
              ? t('Reset password', 'بازنشانی رمز عبور')
              : t('Send recovery code', 'ارسال کد بازیابی')}
        </button>
      </form>
      <p className="recovery-links">
        <button className="link" disabled={busy} onClick={() => switchStep(!reset)}>
          {reset
            ? t('Request a new code', 'درخواست کد جدید')
            : t('I already have a code', 'کد را دریافت کرده‌ام')}
        </button>
        <button className="link" disabled={busy} onClick={() => back(false)}>
          {t('Back to sign in', 'بازگشت به ورود')}
        </button>
      </p>
    </section>
  )
}
