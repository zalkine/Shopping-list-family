import { useState, type FormEvent } from 'react'
import { errorText, supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { GoogleIcon, Logo } from './ui'

export function SignIn() {
  const { t } = useI18n()
  const [error, setError] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function signInWithGoogle() {
    setError(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // Login only: Supabase asks Google for openid + email + profile. No Gmail/Drive access.
      options: { redirectTo: window.location.origin + window.location.pathname },
    })
    if (error) setError(errorText(error))
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true },
    })
    setBusy(false)
    if (error) setError(errorText(error))
    else setCodeSent(true)
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.replace(/\s/g, ''),
      type: 'email',
    })
    setBusy(false)
    if (error) setError(errorText(error))
  }

  return (
    <section className="card hero">
      <Logo size={88} />
      <h2>{t('appName')}</h2>
      <p className="tagline">{t('appTagline')}</p>
      <p className="muted">{t('signInIntro')}</p>
      <button type="button" className="google-button" onClick={signInWithGoogle}>
        <GoogleIcon />
        <span>{t('signInWithGoogle')}</span>
      </button>

      <div className="otp-divider">{t('orEmail')}</div>

      {!codeSent ? (
        <form className="otp-form" onSubmit={sendCode}>
          <label htmlFor="login-email">{t('emailLabelLogin')}</label>
          <input
            id="login-email"
            type="email"
            dir="ltr"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <button type="submit" disabled={busy}>
            {t('sendCode')}
          </button>
        </form>
      ) : (
        <form className="otp-form" onSubmit={verifyCode}>
          <p className="muted">{t('codeSent', { email })}</p>
          <label htmlFor="login-code">{t('codeLabel')}</label>
          <input
            id="login-code"
            className="code"
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,12}"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <button type="submit" className="primary" disabled={busy}>
            {t('signInWithCode')}
          </button>
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setCodeSent(false)
              setCode('')
            }}
          >
            {t('differentEmail')}
          </button>
        </form>
      )}

      {error && <p role="alert">{t('error', { msg: error })}</p>}
      <p className="fine-print">{t('signInFooter')}</p>
    </section>
  )
}
