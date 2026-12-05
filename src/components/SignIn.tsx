import { useState } from 'react'
import { errorText, supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { GoogleIcon, Logo } from './ui'

export function SignIn() {
  const { t } = useI18n()
  const [error, setError] = useState<string | null>(null)

  async function signIn() {
    setError(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // Login only: Supabase asks Google for openid + email + profile. No Gmail/Drive access.
      options: { redirectTo: window.location.origin + window.location.pathname },
    })
    if (error) setError(errorText(error))
  }

  return (
    <section className="card hero">
      <Logo size={88} />
      <h2>{t('appName')}</h2>
      <p className="tagline">{t('appTagline')}</p>
      <p className="muted">{t('signInIntro')}</p>
      <button type="button" className="google-button" onClick={signIn}>
        <GoogleIcon />
        <span>{t('signInWithGoogle')}</span>
      </button>
      {error && <p role="alert">{t('error', { msg: error })}</p>}
      <p className="fine-print">{t('signInFooter')}</p>
    </section>
  )
}
