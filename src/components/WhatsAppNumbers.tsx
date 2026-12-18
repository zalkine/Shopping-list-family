import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { errorText, supabase, type Member } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { formatPhone, normalizePhone } from '../lib/phone'
import { Avatar } from './ui'

type Phone = { phone: string; display_name: string; user_id: string | null }

const BOT_NUMBER = (import.meta.env.VITE_WHATSAPP_BOT_NUMBER as string | undefined)?.replace(/\D/g, '')

type Props = { familyId: string; userId: string; isAdmin: boolean; myName: string; members: Member[] }

export function WhatsAppNumbers({ familyId, userId, isAdmin, myName, members }: Props) {
  const { t } = useI18n()
  const [phones, setPhones] = useState<Phone[]>([])
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('family_phones')
      .select('phone, display_name, user_id')
      .eq('family_id', familyId)
      .order('created_at')
    // Table not created yet (database step 0002 not run): hide this section.
    if (error && (error.code === 'PGRST205' || error.code === '42P01')) setMissing(true)
    else if (error) setError(errorText(error))
    else setPhones(data as Phone[])
  }, [familyId])

  useEffect(() => {
    load()
  }, [load])

  async function add(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const normalized = normalizePhone(phone)
    if (!normalized) {
      setError(t('phoneInvalid'))
      return
    }
    // Non-admins can only add their own number; admins can add anyone's.
    const displayName = isAdmin ? name.trim() || myName : myName
    const member = isAdmin ? members.find((m) => m.display_name === displayName) : undefined
    const { error } = await supabase.from('family_phones').insert({
      phone: normalized,
      family_id: familyId,
      display_name: displayName,
      user_id: isAdmin ? (member?.user_id ?? null) : userId,
    })
    if (error) setError(error.code === '23505' ? t('phoneTaken') : errorText(error))
    else {
      setPhone('')
      setName('')
      load()
    }
  }

  async function remove(p: string) {
    setError(null)
    const { error } = await supabase.from('family_phones').delete().eq('phone', p)
    if (error) setError(errorText(error))
    else load()
  }

  if (missing) return null

  return (
    <section className="card">
      <h3>{t('whatsappNumbers')}</h3>
      <p className="muted">{t('whatsappHelp')}</p>
      {BOT_NUMBER && (
        <p>
          <a className="wa-link" href={`https://wa.me/${BOT_NUMBER}`} target="_blank" rel="noreferrer">
            {t('whatsappOpen')} <span dir="ltr">{formatPhone(BOT_NUMBER)}</span>
          </a>
        </p>
      )}
      {phones.length === 0 ? (
        <p className="muted">{t('noPhones')}</p>
      ) : (
        <ul className="people">
          {phones.map((p) => (
            <li key={p.phone} className="invite">
              <Avatar name={p.display_name} size={32} />
              <span className="person-name">
                {p.display_name}
                <span className="muted phone-number" dir="ltr">
                  {formatPhone(p.phone)}
                </span>
              </span>
              {(isAdmin || p.user_id === userId) && (
                <button
                  type="button"
                  aria-label={t('removePhone', { name: p.display_name })}
                  onClick={() => remove(p.phone)}
                >
                  {t('remove')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="row">
        <label htmlFor="wa-phone">{isAdmin ? t('phoneLabel') : t('myPhoneLabel')}</label>
        <input
          id="wa-phone"
          type="tel"
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
          placeholder="050-123-4567"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
        />
        {isAdmin && (
          <>
            <label htmlFor="wa-name">{t('phoneNameLabel')}</label>
            <input
              id="wa-name"
              list="member-names"
              value={name}
              placeholder={myName}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
            />
            <datalist id="member-names">
              {members.map((m) => (
                <option key={m.user_id} value={m.display_name} />
              ))}
            </datalist>
          </>
        )}
        <button type="submit" className="primary">
          {t('addPhone')}
        </button>
      </form>
      {error && <p role="alert">{t('error', { msg: error })}</p>}
    </section>
  )
}
