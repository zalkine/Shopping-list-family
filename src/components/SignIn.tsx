import { useState } from 'react'
import { errorText, supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'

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
    <section className="card center">
      <p>{t('signInIntro')}</p>
      <button type="button" className="primary big" onClick={signIn}>
        {t('signInWithGoogle')}
      </button>
      {error && <p role="alert">{t('error', { msg: error })}</p>}
    </section>
  )
}
