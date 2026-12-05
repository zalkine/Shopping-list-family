import { useState, type FormEvent } from 'react'
import { errorText, supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'

type Props = { email: string; onCreated: (familyId: string) => void; onReload: () => void }

export function Setup({ email, onCreated, onReload }: Props) {
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.rpc('create_family', { p_family_name: name })
    setBusy(false)
    if (error) setError(errorText(error))
    else onCreated(data as string)
  }

  return (
    <section className="card">
      <h2>{t('notInFamilyTitle')}</h2>
      <p>{t('notInFamilyText')}</p>
      <p>
        <strong dir="ltr" className="email-chip">{email}</strong>
      </p>
      <button type="button" onClick={onReload}>
        {t('reload')}
      </button>
      <hr />
      <p>{t('orCreate')}</p>
      <form onSubmit={create} className="row">
        <label htmlFor="family-name">{t('familyName')}</label>
        <input id="family-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
        <button type="submit" className="primary" disabled={busy}>
          {t('createFamily')}
        </button>
      </form>
      {error && <p role="alert">{t('error', { msg: error })}</p>}
    </section>
  )
}
