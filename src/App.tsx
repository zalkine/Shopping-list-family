import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { errorText, isConfigured, supabase } from './lib/supabase'
import { LangToggle, useI18n } from './lib/i18n'
import { SignIn } from './components/SignIn'
import { Setup } from './components/Setup'
import { ShoppingList } from './components/ShoppingList'
import { FamilyPage } from './components/FamilyPage'
import { CalendarPage } from './components/CalendarPage'
import { RecipesPage } from './components/RecipesPage'
import { PackagesPage } from './components/PackagesPage'
import { Logo } from './components/ui'
import { InstallBanner } from './components/InstallBanner'

type View = 'list' | 'calendar' | 'recipes' | 'packages' | 'family'
const VIEWS: View[] = ['list', 'calendar', 'recipes', 'packages', 'family']
// "#recipes" opens a section; "#recipes/new" (also calendar, packages) opens it with an empty form,
// so a helper bot can go straight to the form from one link.
const viewFromHash = (): View => {
  const h = location.hash.slice(1).split('/')[0] as View
  return VIEWS.includes(h) ? h : 'list'
}
const newFromHash = () => {
  if (!/\/new$/.test(location.hash)) return false
  // Drop "/new" from the address (no hashchange), so opening the same link again opens a fresh form.
  history.replaceState(null, '', location.pathname + location.search + '#' + viewFromHash())
  return true
}
const TABS: { view: View; icon: string; label: 'tabList' | 'tabCalendar' | 'tabRecipes' | 'tabPackages' | 'tabFamily' }[] = [
  { view: 'list', icon: '🛒', label: 'tabList' },
  { view: 'calendar', icon: '🗓️', label: 'tabCalendar' },
  { view: 'recipes', icon: '🍲', label: 'tabRecipes' },
  { view: 'packages', icon: '📦', label: 'tabPackages' },
  { view: 'family', icon: '👪', label: 'tabFamily' },
]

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
  const [view, setView] = useState<View>(viewFromHash)
  const [startNew, setStartNew] = useState(newFromHash)
  const [pageKey, setPageKey] = useState(0)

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
    const onHash = () => {
      setView(viewFromHash())
      if (newFromHash()) {
        setStartNew(true)
        setPageKey((k) => k + 1)
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (v: View) => {
    location.hash = v === 'list' ? '' : v
    setView(v)
    setStartNew(false)
    window.scrollTo(0, 0)
  }

  // Saved family on this device: show it right away while the login is checked in the background.
  const known = session !== null && cached && familyId === cached.familyId && (!userId || userId === cached.userId)
  const signedInUser = userId ?? cached?.userId ?? ''

  function page(fid: string) {
    if (view === 'family') return <FamilyPage familyId={fid} userId={signedInUser} />
    if (view === 'calendar') return <CalendarPage key={pageKey} familyId={fid} startNew={startNew} />
    if (view === 'recipes') return <RecipesPage key={pageKey} familyId={fid} startNew={startNew} onOpenList={() => go('list')} />
    if (view === 'packages') return <PackagesPage key={pageKey} familyId={fid} startNew={startNew} />
    return <ShoppingList familyId={fid} />
  }
  const showTabs = Boolean(isConfigured && (known || (session && familyId)))

  let body
  const loading = <p className="loading">{t('loading')}</p>
  if (!isConfigured) body = <p role="alert">{t('notConfigured')}</p>
  else if (known) body = page(familyId!)
  else if (session === undefined) body = loading
  else if (!session) body = <SignIn />
  else if (error) body = <p role="alert">{t('error', { msg: error })}</p>
  else if (familyId === undefined) body = loading
  else if (familyId === null)
    body = <Setup email={session.user.email ?? ''} onCreated={setFamilyId} onReload={loadMembership} />
  else body = page(familyId)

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
          <LangToggle />
          {session && !familyId && (
            <button type="button" className="link-button subtle" onClick={() => supabase.auth.signOut()}>
              {t('signOut')}
            </button>
          )}
        </nav>
      </header>
      <main className={showTabs ? 'with-tabs' : undefined}>
        <InstallBanner />
        {body}
      </main>
      {showTabs && (
        <nav className="tabbar" aria-label={t('mainNav')}>
          {TABS.map((tab) => (
            <button
              key={tab.view}
              type="button"
              className={view === tab.view ? 'tab active' : 'tab'}
              aria-current={view === tab.view ? 'page' : undefined}
              onClick={() => go(tab.view)}
            >
              <span className="tab-icon" aria-hidden="true">
                {tab.icon}
              </span>
              <span className="tab-label">{t(tab.label)}</span>
            </button>
          ))}
        </nav>
      )}
    </>
  )
}
