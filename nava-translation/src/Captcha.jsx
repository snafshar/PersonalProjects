import React, { useEffect, useRef, useState } from 'react'
import { RefreshCw, Square, Volume2 } from 'lucide-react'
import { api } from './api'
import './Captcha.css'

export default function Captcha({ fa }) {
  const id = React.useId()
  const [challenge, setChallenge] = useState(null)
  const [request, setRequest] = useState(0)
  const [problem, setProblem] = useState('')
  const [playing, setPlaying] = useState(false)
  const field = useRef(null)
  const player = useRef(null)
  const label = fa ? 'کد پنج رقمی را وارد کنید' : 'Enter the five digits'
  const refresh = fa ? 'دریافت کد جدید' : 'Get a new code'
  const sound = playing
    ? fa
      ? 'توقف صدا'
      : 'Stop audio'
    : fa
      ? 'پخش کد به انگلیسی'
      : 'Hear digits in English'

  useEffect(() => {
    let active = true
    const input = field.current
    setChallenge(null)
    setProblem('')
    setPlaying(false)
    input.value = ''
    input.setCustomValidity(fa ? 'کد جدید دریافت کنید.' : 'Please wait or refresh the code.')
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
  }, [request, fa])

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
          <img src={challenge.image} alt={fa ? 'کد امنیتی' : 'Security code'} />
        ) : (
          <span role="status">{problem ? '—' : fa ? 'در حال بارگیری…' : 'Loading…'}</span>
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
            ? fa
              ? 'پخش صدا ممکن نیست. دوباره تلاش کنید.'
              : 'Could not play audio. Try again.'
            : fa
              ? 'کد دریافت نشد. کد جدید درخواست کنید.'
              : 'Could not load a code. Refresh to try again.'}
        </span>
      )}
    </div>
  )
}
