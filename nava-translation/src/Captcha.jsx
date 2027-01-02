import { useSite } from './Locale'
import React, { useEffect, useRef, useState } from 'react'
import { RefreshCw, Square, Volume2 } from 'lucide-react'
import { api } from './api'
import './Captcha.css'

export default function Captcha({ fa }) {
  const ui = useSite()
  const id = React.useId()
  const [challenge, setChallenge] = useState(null)
  const [request, setRequest] = useState(0)
  const [problem, setProblem] = useState('')
  const [playing, setPlaying] = useState(false)
  const field = useRef(null)
  const player = useRef(null)
  const label = ui.t('Enter the five digits', 'کد پنج رقمی را وارد کنید')
  const refresh = ui.t('Get a new code', 'دریافت کد جدید')
  const sound = playing
    ? ui.t('Stop audio', 'توقف صدا')
    : ui.t('Hear digits in English', 'پخش کد به انگلیسی')

  useEffect(() => {
    let active = true
    const input = field.current
    setChallenge(null)
    setProblem('')
    setPlaying(false)
    input.value = ''
    input.setCustomValidity(ui.t('Please wait or refresh the code.', 'کد جدید دریافت کنید.'))
    api('/captcha')
      .then((data) => {
        if (!active) return
        setChallenge(data)
        input.setCustomValidity('')
      })
      .catch(() => {
        if (active) setProblem('load')
      })
    return () => {
      active = false
    }
  }, [request, ui.lang])

  async function toggleAudio() {
    const audio = player.current
    if (!audio) return
    if (playing) {
      audio.pause()
      return
    }
    setProblem('')
    audio.currentTime = 0
    try {
      await audio.play()
    } catch {
      setProblem('audio')
    }
  }

  return (
    <div className="nava-captcha field">
      <div className="captcha-toolbar">
        <label htmlFor={id}>{label}</label>
        <button
          type="button"
          disabled={!challenge}
          title={sound}
          aria-label={sound}
          onClick={toggleAudio}
        >
          {playing ? <Square size={16} /> : <Volume2 size={18} />}
        </button>
        <button
          type="button"
          title={refresh}
          aria-label={refresh}
          disabled={!challenge && !problem}
          onClick={() => {
            setRequest((n) => n + 1)
            field.current.focus()
          }}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      <div className="captcha-entry" dir="ltr">
        {challenge ? (
          <img src={challenge.image} alt={ui.t('Security code', 'کد امنیتی')} />
        ) : (
          <span role="status">{problem ? '—' : ui.t('Loading…', 'در حال بارگیری…')}</span>
        )}
        <input
          id={id}
          ref={field}
          name="captchaAnswer"
          autoComplete="off"
          required
          aria-label={label}
          inputMode="numeric"
          pattern="[0-9۰-۹٠-٩]{5}"
          maxLength={5}
          placeholder="• • • • •"
        />
        <input hidden type="hidden" name="captchaId" value={challenge?.id || ''} />
      </div>
      {challenge && (
        <audio
          ref={player}
          src={challenge.audio}
          preload="none"
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
      )}
      {problem && (
        <span className="error" role="alert">
          {problem === 'audio'
            ? ui.t('Could not play audio. Try again.', 'پخش صدا ممکن نیست. دوباره تلاش کنید.')
            : ui.t(
                'Could not load a code. Refresh to try again.',
                'کد دریافت نشد. کد جدید درخواست کنید.',
              )}
        </span>
      )}
    </div>
  )
}
