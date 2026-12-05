import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'en' | 'he'

const en = {
  appTitle: 'Family Shopping List',
  language: 'Language',
  switchLang: 'עברית',
  switchLangLabel: 'Switch to Hebrew',
  loading: 'Loading…',
  notConfigured: 'The app is not configured yet: Supabase URL and key are missing.',
  signInIntro: 'A shared shopping list for the family. Sign in with your Google account.',
  signInWithGoogle: 'Sign in with Google',
  signOut: 'Sign out',
  notInFamilyTitle: 'You are not in a family yet',
  notInFamilyText:
    'If someone in your family already set up the list, ask them to invite this email address, then reload this page:',
  reload: 'Reload',
  orCreate: 'Or create a new family (only the first person does this):',
  familyName: 'Family name',
  createFamily: 'Create family',
  itemLabel: 'Item',
  quantityLabel: 'Quantity (optional)',
  add: 'Add',
  addItemForm: 'Add item',
  toBuy: 'To buy',
  nothingToBuy: 'The list is empty.',
  boughtRecently: 'Bought recently',
  bought: 'Bought',
  delete: 'Delete',
  deleteItem: 'Delete {name}',
  addedBy: 'added by {name}',
  boughtBy: 'bought by {name}',
  added: 'Added: {name}',
  alreadyOnList: '{name} is already on the list',
  markedBought: 'Marked as bought: {name}',
  markedNotBought: 'Back on the list: {name}',
  deleted: 'Deleted: {name}',
  family: 'Family',
  backToList: 'Back to list',
  members: 'Members',
  admin: 'admin',
  you: 'you',
  invites: 'Invited emails',
  invitesHelp:
    'Anyone whose Google email is on this list joins the family automatically the first time they sign in.',
  noInvites: 'No pending invites.',
  emailLabel: 'Google email',
  invite: 'Invite',
  remove: 'Remove',
  removeInvite: 'Remove invite for {email}',
  yourName: 'Your name in the app',
  save: 'Save',
  saved: 'Saved',
  error: 'Error: {msg}',
  itemsCount: '{n}',
}

type Dict = typeof en

const he: Dict = {
  appTitle: 'רשימת קניות משפחתית',
  language: 'שפה',
  switchLang: 'English',
  switchLangLabel: 'Switch to English',
  loading: 'טוען…',
  notConfigured: 'האפליקציה עדיין לא מוגדרת: חסרים כתובת ומפתח של Supabase.',
  signInIntro: 'רשימת קניות משותפת למשפחה. יש להתחבר עם חשבון Google.',
  signInWithGoogle: 'התחברות עם Google',
  signOut: 'התנתקות',
  notInFamilyTitle: 'עדיין לא הצטרפת למשפחה',
  notInFamilyText: 'אם מישהו במשפחה כבר הקים את הרשימה, בקשו ממנו להזמין את כתובת המייל הזו, ואז טענו את הדף מחדש:',
  reload: 'טעינה מחדש',
  orCreate: 'או הקימו משפחה חדשה (רק האדם הראשון עושה זאת):',
  familyName: 'שם המשפחה',
  createFamily: 'יצירת משפחה',
  itemLabel: 'פריט',
  quantityLabel: 'כמות (לא חובה)',
  add: 'הוספה',
  addItemForm: 'הוספת פריט',
  toBuy: 'לקנות',
  nothingToBuy: 'הרשימה ריקה.',
  boughtRecently: 'נקנו לאחרונה',
  bought: 'נקנה',
  delete: 'מחיקה',
  deleteItem: 'מחיקת {name}',
  addedBy: 'נוסף ע״י {name}',
  boughtBy: 'נקנה ע״י {name}',
  added: 'נוסף: {name}',
  alreadyOnList: '{name} כבר ברשימה',
  markedBought: 'סומן כנקנה: {name}',
  markedNotBought: 'חזר לרשימה: {name}',
  deleted: 'נמחק: {name}',
  family: 'משפחה',
  backToList: 'חזרה לרשימה',
  members: 'בני המשפחה',
  admin: 'מנהל/ת',
  you: 'את/ה',
  invites: 'כתובות מוזמנות',
  invitesHelp: 'כל מי שכתובת ה-Google שלו ברשימה הזו מצטרף למשפחה אוטומטית בפעם הראשונה שהוא מתחבר.',
  noInvites: 'אין הזמנות ממתינות.',
  emailLabel: 'כתובת Google',
  invite: 'הזמנה',
  remove: 'הסרה',
  removeInvite: 'הסרת ההזמנה של {email}',
  yourName: 'השם שלך באפליקציה',
  save: 'שמירה',
  saved: 'נשמר',
  error: 'שגיאה: {msg}',
  itemsCount: '{n}',
}

const dicts: Record<Lang, Dict> = { en, he }
export type TKey = keyof Dict

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: TKey, vars?: Record<string, string | number>) => string }
const I18nContext = createContext<Ctx | null>(null)

function initialLang(): Lang {
  const saved = localStorage.getItem('lang')
  if (saved === 'en' || saved === 'he') return saved
  return navigator.language?.toLowerCase().startsWith('he') ? 'he' : 'en'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'
    document.title = dicts[lang].appTitle
  }, [lang])

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem('lang', l)
    setLangState(l)
  }, [])

  const t = useCallback(
    (k: TKey, vars?: Record<string, string | number>) =>
      dicts[lang][k].replace(/\{(\w+)\}/g, (_, v: string) => String(vars?.[v] ?? '')),
    [lang],
  )

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n outside provider')
  return ctx
}

export function LangToggle() {
  const { lang, setLang, t } = useI18n()
  return (
    <button
      type="button"
      className="link-button"
      aria-label={t('switchLangLabel')}
      lang={lang === 'he' ? 'en' : 'he'}
      onClick={() => setLang(lang === 'he' ? 'en' : 'he')}
    >
      {t('switchLang')}
    </button>
  )
}
