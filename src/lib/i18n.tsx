import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'en' | 'he'

const en = {
  appTitle: 'Zalkniyot - the Zalkin family shopping list',
  appName: 'זלקניות',
  appTagline: 'The Zalkin family shopping list',
  language: 'Language',
  switchLang: 'עברית',
  switchLangLabel: 'Switch to Hebrew',
  loading: 'Loading…',
  notConfigured: 'The app is not configured yet: Supabase URL and key are missing.',
  signInIntro: 'Sign in to see the list.',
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
    'Anyone whose email is on this list joins the family automatically the first time they sign in (with Google or with an email code).',
  noInvites: 'No pending invites.',
  emailLabel: 'Email',
  invite: 'Invite',
  remove: 'Remove',
  removeInvite: 'Remove invite for {email}',
  yourName: 'Your name in the app',
  save: 'Save',
  saved: 'Saved',
  error: 'Error: {msg}',
  itemsCount: '{n}',
  cat_produce: 'Fruit & veg',
  cat_bakery: 'Bread & bakery',
  cat_dairy: 'Dairy & eggs',
  cat_meat: 'Meat & fish',
  cat_dry: 'Pantry',
  cat_snacks: 'Snacks & sweets',
  cat_drinks: 'Drinks',
  cat_frozen: 'Frozen',
  cat_household: 'Paper & cleaning',
  cat_other: 'General',
  cat_pharm: 'Pharmacy',
  storeAll: 'All',
  storeSuper: 'Supermarket',
  storePharm: 'Pharmacy',
  storeFilter: 'Show',
  categoryLabel: 'Category',
  categoryAuto: 'Auto: {cat}',
  categoryAutoEmpty: 'Auto category',
  changeCategory: 'Change category',
  offlineNote: 'No connection. Changes are saved on this phone and will sync automatically.',
  syncingNote: 'Syncing {n} change(s)…',
  pendingSync: 'Waiting to sync',
  categoryHint: 'Wrong section? Tap the ▾ button next to an item to move it.',
  categoryFor: 'Category for {name}',
  movedTo: '{name} moved to {cat}',
  categoriesUnavailable: 'Saving categories needs a database update (see README, step 0003).',
  itemPlaceholder: 'Item, e.g. Milk',
  qtyPlaceholder: 'Qty',
  emptyTitle: 'Nothing to buy',
  emptyText: 'Add the first item above.',
  justNow: 'just now',
  signInFooter: 'Only family members you invite can see the list.',
  orEmail: 'or with an email code',
  emailLabelLogin: 'Email',
  sendCode: 'Send code',
  codeSent: 'We sent a code to {email}. It may take a minute; check spam too.',
  codeLabel: 'Code from the email',
  signInWithCode: 'Sign in',
  differentEmail: 'Use a different email',
  whatsappNumbers: 'WhatsApp numbers',
  whatsappHelp:
    'Messages to the family WhatsApp bot from these numbers go to our list, e.g. "add 2 cottage cheese". The name is shown as "added by".',
  whatsappOpen: 'Message the bot',
  noPhones: 'No numbers yet.',
  phoneLabel: 'Phone number',
  myPhoneLabel: 'My phone number',
  phoneNameLabel: 'Name',
  addPhone: 'Add number',
  removePhone: 'Remove the number of {name}',
  phoneInvalid: 'That phone number doesn’t look right.',
  phoneTaken: 'This number is already connected.',
  installTitle: 'Install the app',
  installText: 'Add it to your phone’s home screen.',
  install: 'Install',
  notNow: 'Not now',
  iosStep1: 'Tap the Share button at the bottom of Safari',
  iosStep2: 'Scroll down and tap “Add to Home Screen”',
  iosStep3: 'Tap “Add”. The app will appear with your other apps.',
}

type Dict = typeof en

const he: Dict = {
  appTitle: 'זלקניות - רשימת הקניות המשפחתית של זלקין',
  appName: 'זלקניות',
  appTagline: 'רשימת הקניות המשפחתית של זלקין',
  language: 'שפה',
  switchLang: 'English',
  switchLangLabel: 'Switch to English',
  loading: 'טוען…',
  notConfigured: 'האפליקציה עדיין לא מוגדרת: חסרים כתובת ומפתח של Supabase.',
  signInIntro: 'כדי לראות את הרשימה יש להתחבר.',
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
  invitesHelp: 'כל מי שכתובת המייל שלו ברשימה הזו מצטרף למשפחה אוטומטית בפעם הראשונה שהוא מתחבר (עם Google או עם קוד במייל).',
  noInvites: 'אין הזמנות ממתינות.',
  emailLabel: 'כתובת אימייל',
  invite: 'הזמנה',
  remove: 'הסרה',
  removeInvite: 'הסרת ההזמנה של {email}',
  yourName: 'השם שלך באפליקציה',
  save: 'שמירה',
  saved: 'נשמר',
  error: 'שגיאה: {msg}',
  itemsCount: '{n}',
  cat_produce: 'פירות וירקות',
  cat_bakery: 'לחם ומאפים',
  cat_dairy: 'חלב וביצים',
  cat_meat: 'בשר ודגים',
  cat_dry: 'מוצרים יבשים',
  cat_snacks: 'חטיפים ומתוקים',
  cat_drinks: 'משקאות',
  cat_frozen: 'קפואים',
  cat_household: 'טואלטיקה וניקיון',
  cat_other: 'כללי',
  cat_pharm: 'פארם',
  storeAll: 'הכל',
  storeSuper: 'סופר',
  storePharm: 'פארם',
  storeFilter: 'הצגה',
  categoryLabel: 'קטגוריה',
  categoryAuto: 'אוטומטי: {cat}',
  categoryAutoEmpty: 'קטגוריה אוטומטית',
  changeCategory: 'שינוי קטגוריה',
  offlineNote: 'אין חיבור. השינויים נשמרים בטלפון ויסונכרנו אוטומטית.',
  syncingNote: 'מסנכרן {n} שינויים…',
  pendingSync: 'ממתין לסנכרון',
  categoryHint: 'פריט בקטגוריה לא נכונה? לוחצים על כפתור ה-▾ ליד הפריט ובוחרים אחרת.',
  categoryFor: 'קטגוריה עבור {name}',
  movedTo: '{name} הועבר ל{cat}',
  categoriesUnavailable: 'כדי לשמור קטגוריות צריך לעדכן את מסד הנתונים (ראו README, שלב 0003).',
  itemPlaceholder: 'פריט, למשל חלב',
  qtyPlaceholder: 'כמות',
  emptyTitle: 'אין מה לקנות',
  emptyText: 'הוסיפו את הפריט הראשון למעלה.',
  justNow: 'עכשיו',
  signInFooter: 'רק בני משפחה שהוזמנו יכולים לראות את הרשימה.',
  orEmail: 'או עם קוד במייל',
  emailLabelLogin: 'אימייל',
  sendCode: 'שליחת קוד',
  codeSent: 'שלחנו קוד ל-{email}. זה יכול לקחת דקה, כדאי לבדוק גם בספאם.',
  codeLabel: 'הקוד מהמייל',
  signInWithCode: 'כניסה',
  differentEmail: 'אימייל אחר',
  whatsappNumbers: 'מספרי וואטסאפ',
  whatsappHelp:
    'הודעות מהמספרים האלה לבוט הוואטסאפ של המשפחה נכנסות לרשימה שלנו, למשל "תוסיף 2 קוטג\'". השם יופיע כ"נוסף ע״י".',
  whatsappOpen: 'שליחת הודעה לבוט',
  noPhones: 'עדיין אין מספרים.',
  phoneLabel: 'מספר טלפון',
  myPhoneLabel: 'מספר הטלפון שלי',
  phoneNameLabel: 'שם',
  addPhone: 'הוספת מספר',
  removePhone: 'הסרת המספר של {name}',
  phoneInvalid: 'מספר הטלפון לא נראה תקין.',
  phoneTaken: 'המספר הזה כבר מחובר.',
  installTitle: 'התקנת האפליקציה',
  installText: 'הוסיפו אותה למסך הבית בטלפון.',
  install: 'התקנה',
  notNow: 'לא עכשיו',
  iosStep1: 'לחצו על כפתור השיתוף בתחתית Safari',
  iosStep2: 'גללו למטה ולחצו על "הוספה למסך הבית"',
  iosStep3: 'לחצו "הוסף". האפליקציה תופיע עם שאר האפליקציות.',
}

const dicts: Record<Lang, Dict> = { en, he }
export type TKey = keyof Dict

type Ctx = {
  lang: Lang
  setLang: (l: Lang) => void
  t: (k: TKey, vars?: Record<string, string | number>) => string
  ago: (iso: string) => string
}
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

  const ago = useCallback(
    (iso: string) => {
      const secs = (new Date(iso).getTime() - Date.now()) / 1000
      if (secs > -60) return dicts[lang].justNow
      const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' })
      const steps: [Intl.RelativeTimeFormatUnit, number][] = [['minute', 60], ['hour', 3600], ['day', 86400], ['week', 604800]]
      let unit: Intl.RelativeTimeFormatUnit = 'minute'
      let size = 60
      for (const [u, s] of steps) if (Math.abs(secs) >= s) [unit, size] = [u, s]
      return rtf.format(Math.round(secs / size), unit)
    },
    [lang],
  )

  const value = useMemo(() => ({ lang, setLang, t, ago }), [lang, setLang, t, ago])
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
