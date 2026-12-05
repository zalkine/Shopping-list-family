import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { errorText, isConfigured, supabase } from './lib/supabase'
import { LangToggle, useI18n } from './lib/i18n'
import { SignIn } from './components/SignIn'
import { Setup } from './components/Setup'
import { ShoppingList } from './components/ShoppingList'
import { FamilyPage } from './components/FamilyPage'

type View = 'list' | 'family'

export default function App() {
  const { t } = useI18n()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [familyId, setFamilyId] = useState<string | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>(() => (location.hash === '#family' ? 'family' : 'list'))

  useEffect(() => {
    if (!isConfigured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const loadMembership = useCallback(async () => {
    setError(null)
    const { data, error } = await supabase.rpc('ensure_membership')
    if (error) {
      setError(errorText(error))
      return
    }
    setFamilyId((data as string | null) ?? null)
  }, [])

  useEffect(() => {
    if (!userId) {
      setFamilyId(undefined)
      return
    }
    loadMembership()
  }, [userId, loadMembership])

  useEffect(() => {
    const onHash = () => setView(location.hash === '#family' ? 'family' : 'list')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (v: View) => {
    location.hash = v === 'family' ? 'family' : ''
    setView(v)
  }

  let body
  if (!isConfigured) body = <p role="alert">{t('notConfigured')}</p>
  else if (session === undefined) body = <p>{t('loading')}</p>
  else if (!session) body = <SignIn />
  else if (error) body = <p role="alert">{t('error', { msg: error })}</p>
  else if (familyId === undefined) body = <p>{t('loading')}</p>
  else if (familyId === null)
    body = <Setup email={session.user.email ?? ''} onCreated={setFamilyId} onReload={loadMembership} />
  else if (view === 'family') body = <FamilyPage familyId={familyId} userId={session.user.id} />
  else body = <ShoppingList familyId={familyId} />

  return (
    <>
      <header className="topbar">
        <h1>{t('appTitle')}</h1>
        <nav aria-label="Main">
          {session && familyId && view === 'list' && (
            <button type="button" className="link-button" onClick={() => go('family')}>
              {t('family')}
            </button>
          )}
          {session && familyId && view === 'family' && (
            <button type="button" className="link-button" onClick={() => go('list')}>
              {t('backToList')}
            </button>
          )}
          <LangToggle />
          {session && (
            <button type="button" className="link-button" onClick={() => supabase.auth.signOut()}>
              {t('signOut')}
            </button>
          )}
        </nav>
      </header>
      <main>{body}</main>
    </>
  )
}
