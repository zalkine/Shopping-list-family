import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { errorText, isConfigured, supabase } from './lib/supabase'
import { LangToggle, useI18n } from './lib/i18n'
import { SignIn } from './components/SignIn'
import { Setup } from './components/Setup'
import { ShoppingList } from './components/ShoppingList'
import { FamilyPage } from './components/FamilyPage'
import { Logo } from './components/ui'
import { InstallBanner } from './components/InstallBanner'

type View = 'list' | 'family'

// Who's signed in and which family, remembered so the list opens instantly (and offline)
// without waiting for the server. Cleared on sign-out.
type Member = { userId: string; familyId: string }
const MEMBER_KEY = 'zl:member'
function readMember(): Member | null {
  try {
    return JSON.parse(localStorage.getItem(MEMBER_KEY) ?? 'null') as Member | null
  } catch {
    return null
  }
}
function forgetDevice() {
  for (const k of Object.keys(localStorage)) if (k.startsWith('zl:')) localStorage.removeItem(k)
}

export default function App() {
  const { t } = useI18n()
  const [cached, setCached] = useState<Member | null>(readMember)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [familyId, setFamilyId] = useState<string | null | undefined>(() => readMember()?.familyId)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>(() => (location.hash === '#family' ? 'family' : 'list'))

  useEffect(() => {
    if (!isConfigured) return
    supabase.auth.getSession().then(({ data }) => {
      // Offline with an expired login, Supabase can't confirm the session: keep using the saved one.
      if (!data.session && readMember() && !navigator.onLine) return
      setSession(data.session)
    })
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') {
        forgetDevice()
        setCached(null)
        setFamilyId(undefined)
      }
      if (!s && event !== 'SIGNED_OUT' && readMember() && !navigator.onLine) return
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const loadMembership = useCallback(async () => {
    setError(null)
    const { data, error } = await supabase.rpc('ensure_membership')
    if (error) {
      // No connection but we know the family already: just keep going offline.
      if (!readMember()) setError(errorText(error))
      return
    }
    const fid = (data as string | null) ?? null
    setFamilyId(fid)
    const uid = (await supabase.auth.getSession()).data.session?.user.id
    if (fid && uid) {
      const m = { userId: uid, familyId: fid }
      localStorage.setItem(MEMBER_KEY, JSON.stringify(m))
      setCached(m)
    } else if (!fid) {
      localStorage.removeItem(MEMBER_KEY)
      setCached(null)
    }
  }, [])

  useEffect(() => {
    if (!userId) {
      if (session === null) setFamilyId(undefined)
      return
    }
    if (cached && cached.userId !== userId) {
      // A different person signed in on this device.
      forgetDevice()
      setCached(null)
      setFamilyId(undefined)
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

  // Saved family on this device: show it right away while the login is checked in the background.
  const known = session !== null && cached && familyId === cached.familyId && (!userId || userId === cached.userId)
  const signedInUser = userId ?? cached?.userId ?? ''

  let body
  const loading = <p className="loading">{t('loading')}</p>
  if (!isConfigured) body = <p role="alert">{t('notConfigured')}</p>
  else if (known && view === 'family') body = <FamilyPage familyId={familyId!} userId={signedInUser} />
  else if (known) body = <ShoppingList familyId={familyId!} />
  else if (session === undefined) body = loading
  else if (!session) body = <SignIn />
  else if (error) body = <p role="alert">{t('error', { msg: error })}</p>
  else if (familyId === undefined) body = loading
  else if (familyId === null)
    body = <Setup email={session.user.email ?? ''} onCreated={setFamilyId} onReload={loadMembership} />
  else if (view === 'family') body = <FamilyPage familyId={familyId} userId={session.user.id} />
  else body = <ShoppingList familyId={familyId} />

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <Logo size={34} />
          <h1>
            {t('appName')}
            <span className="sr-only"> - {t('appTagline')}</span>
          </h1>
        </div>
        <nav aria-label="Main">
          {(session || known) && familyId && view === 'list' && (
            <button type="button" className="link-button" onClick={() => go('family')}>
              {t('family')}
            </button>
          )}
          {(session || known) && familyId && view === 'family' && (
            <button type="button" className="link-button" onClick={() => go('list')}>
              {t('backToList')}
            </button>
          )}
          <LangToggle />
          {session && !familyId && (
            <button type="button" className="link-button subtle" onClick={() => supabase.auth.signOut()}>
              {t('signOut')}
            </button>
          )}
        </nav>
      </header>
      <main>
        <InstallBanner />
        {body}
      </main>
    </>
  )
}
