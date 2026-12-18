import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { errorText, supabase, type Invite, type Member } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { Avatar } from './ui'
import { WhatsAppNumbers } from './WhatsAppNumbers'

export function FamilyPage({ familyId, userId }: { familyId: string; userId: string }) {
  const { t } = useI18n()
  const [familyName, setFamilyName] = useState('')
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [email, setEmail] = useState('')
  const [myName, setMyName] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)

  const me = members.find((m) => m.user_id === userId)
  const isAdmin = me?.role === 'admin'

  const load = useCallback(async () => {
    const [fam, mem, inv] = await Promise.all([
      supabase.from('families').select('name').eq('id', familyId).single(),
      supabase.from('family_members').select('user_id, display_name, role').eq('family_id', familyId).order('joined_at'),
      supabase.from('family_invites').select('email, invited_at').eq('family_id', familyId).order('invited_at'),
    ])
    const err = fam.error ?? mem.error ?? inv.error
    if (err) setError(errorText(err))
    if (fam.data) setFamilyName(fam.data.name as string)
    if (mem.data) {
      setMembers(mem.data as Member[])
      const mine = (mem.data as Member[]).find((m) => m.user_id === userId)
      if (mine) setMyName((n) => n || mine.display_name)
    }
    if (inv.data) setInvites(inv.data as Invite[])
  }, [familyId, userId])

  useEffect(() => {
    load()
  }, [load])

  async function addInvite(e: FormEvent) {
    e.preventDefault()
    const v = email.trim().toLowerCase()
    if (!v) return
    setError(null)
    const { error } = await supabase.from('family_invites').insert({ family_id: familyId, email: v })
    if (error) setError(errorText(error))
    else {
      setEmail('')
      setStatus(t('saved'))
      load()
    }
  }

  async function removeInvite(v: string) {
    setError(null)
    const { error } = await supabase.from('family_invites').delete().eq('email', v)
    if (error) setError(errorText(error))
    else load()
  }

  async function saveName(e: FormEvent) {
    e.preventDefault()
    if (!myName.trim()) return
    setError(null)
    const { error } = await supabase
      .from('family_members')
      .update({ display_name: myName.trim() })
      .eq('user_id', userId)
    if (error) setError(errorText(error))
    else {
      setStatus(t('saved'))
      load()
    }
  }

  return (
    <>
      <section className="card">
        <h2>
          {t('family')}: {familyName}
        </h2>
        <h3>{t('members')}</h3>
        <ul className="people">
          {members.map((m) => (
            <li key={m.user_id}>
              <Avatar name={m.display_name} size={32} />
              <span className="person-name">{m.display_name}</span>
              {m.role === 'admin' && <span className="tag">{t('admin')}</span>}
              {m.user_id === userId && <span className="tag muted-tag">{t('you')}</span>}
            </li>
          ))}
        </ul>
        <form onSubmit={saveName} className="row">
          <label htmlFor="my-name">{t('yourName')}</label>
          <input id="my-name" value={myName} onChange={(e) => setMyName(e.target.value)} maxLength={50} required />
          <button type="submit">{t('save')}</button>
        </form>
      </section>

      <section className="card">
        <h3>{t('invites')}</h3>
        <p className="muted">{t('invitesHelp')}</p>
        {invites.length === 0 ? (
          <p className="muted">{t('noInvites')}</p>
        ) : (
          <ul className="people">
            {invites.map((i) => (
              <li key={i.email} className="invite">
                <Avatar name={i.email} size={32} />
                <span dir="ltr" className="person-name">{i.email}</span>
                {isAdmin && (
                  <button type="button" aria-label={t('removeInvite', { email: i.email })} onClick={() => removeInvite(i.email)}>
                    {t('remove')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {isAdmin && (
          <form onSubmit={addInvite} className="row">
            <label htmlFor="invite-email">{t('emailLabel')}</label>
            <input
              id="invite-email"
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="off"
            />
            <button type="submit" className="primary">
              {t('invite')}
            </button>
          </form>
        )}
      </section>

      <WhatsAppNumbers
        familyId={familyId}
        userId={userId}
        isAdmin={isAdmin}
        myName={me?.display_name ?? myName}
        members={members}
      />

      <div className="signout-row">
        <button type="button" onClick={() => supabase.auth.signOut()}>
          {t('signOut')}
        </button>
      </div>

      <p role="status" aria-live="polite" className="status">
        {status}
      </p>
      {error && <p role="alert">{t('error', { msg: error })}</p>}
    </>
  )
}
