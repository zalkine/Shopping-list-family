// What the bot does with a message from a family member's phone.
import { detectLang, parseCommand, type Lang } from './parse.js'

export type OpenItem = { id: string; name: string; quantity: string | null }
export type Member = { familyId: string; name: string }

/** Database access the bot needs. The real one uses Supabase (store.ts); tests use a fake. */
export interface Store {
  findMember(phone: string): Promise<Member | null>
  openItems(familyId: string): Promise<OpenItem[]>
  addItem(familyId: string, name: string, quantity: string | null, addedBy: string): Promise<void>
  markBought(itemId: string, boughtBy: string): Promise<void>
  deleteItem(itemId: string): Promise<void>
}

const T = {
  he: {
    unknown:
      'המספר הזה לא מחובר לרשימת הקניות של אף משפחה.\nבקשו ממנהל המשפחה להוסיף אותו באפליקציה: מסך "משפחה" ← "מספרי וואטסאפ".',
    added: '✅ נוסף לרשימה:',
    already: 'ℹ️ כבר ברשימה:',
    bought: '✔️ סומן כנקנה:',
    removed: '🗑️ נמחק מהרשימה:',
    notFound: '🤷 לא מצאתי ברשימה:',
    ambiguous: (q: string, opts: string) => `❓ "${q}" מתאים לכמה פריטים: ${opts}. כתבו את השם המדויק.`,
    empty: 'הרשימה ריקה 🎉',
    listTitle: (n: number) => `🛒 ברשימה (${n}):`,
    textOnly: 'אני מבין כרגע רק הודעות טקסט 🙂',
    help: (url: string) =>
      [
        'היי! אני הבוט של זלקניות 🛒',
        '',
        'מה אפשר לכתוב לי:',
        '• "חלב" או "תוסיף 2 קוטג\'" - הוספה לרשימה',
        '• "חלב, ביצים, לחם" - כמה פריטים ביחד',
        '• "רשימה" - מה צריך לקנות',
        '• "קניתי חלב" - סימון שנקנה',
        '• "תמחק חלב" - מחיקה מהרשימה',
        ...(url ? ['', `האפליקציה: ${url}`] : []),
      ].join('\n'),
  },
  en: {
    unknown:
      "This number isn't connected to a family shopping list.\nAsk your family admin to add it in the app: Family → WhatsApp numbers.",
    added: '✅ Added:',
    already: 'ℹ️ Already on the list:',
    bought: '✔️ Marked as bought:',
    removed: '🗑️ Removed:',
    notFound: '🤷 Not on the list:',
    ambiguous: (q: string, opts: string) => `❓ "${q}" matches several items: ${opts}. Please write the exact name.`,
    empty: 'The list is empty 🎉',
    listTitle: (n: number) => `🛒 On the list (${n}):`,
    textOnly: 'I only understand text messages for now 🙂',
    help: (url: string) =>
      [
        "Hi! I'm the Zalkniyot shopping list bot 🛒",
        '',
        'You can write:',
        '• "milk" or "add 2 cottage cheese" - add to the list',
        '• "milk, eggs, bread" - several items at once',
        '• "list" - what we need to buy',
        '• "bought milk" - mark as bought',
        '• "remove milk" - delete from the list',
        ...(url ? ['', `The app: ${url}`] : []),
      ].join('\n'),
  },
}

const fmt = (i: { name: string; quantity: string | null }) => (i.quantity ? `${i.name} ×${i.quantity}` : i.name)
const key = (s: string) => s.trim().toLowerCase().replace(/["'״׳]/g, '')

/** Finds the open item a name refers to: exact match first, then a single partial match. */
function findItem(items: OpenItem[], query: string): OpenItem | OpenItem[] | null {
  const q = key(query)
  const exact = items.find((i) => key(i.name) === q)
  if (exact) return exact
  const partial = items.filter((i) => key(i.name).includes(q) || q.includes(key(i.name)))
  if (partial.length === 1) return partial[0]
  return partial.length > 1 ? partial : null
}

export function textOnlyReply(lang: Lang = 'he') {
  return T[lang].textOnly
}

export function unknownNumberReply(text: string) {
  return T[detectLang(text)].unknown
}

export async function handleMessage(store: Store, phone: string, text: string, appUrl = ''): Promise<string> {
  const lang = detectLang(text)
  const t = T[lang]
  const member = await store.findMember(phone)
  if (!member) return t.unknown

  const cmd = parseCommand(text)
  if (cmd.type === 'help') return t.help(appUrl)

  const items = await store.openItems(member.familyId)

  if (cmd.type === 'list') {
    if (items.length === 0) return t.empty
    return [t.listTitle(items.length), ...items.map((i) => `• ${fmt(i)}`)].join('\n')
  }

  if (cmd.type === 'add') {
    const added: string[] = []
    const already: string[] = []
    for (const item of cmd.items) {
      const existing = items.find((i) => key(i.name) === key(item.name))
      if (existing) {
        already.push(fmt(existing))
        continue
      }
      await store.addItem(member.familyId, item.name, item.quantity, member.name)
      items.push({ id: '', ...item })
      added.push(fmt(item))
    }
    const lines: string[] = []
    if (added.length) lines.push(`${t.added} ${added.join(', ')}`)
    if (already.length) lines.push(`${t.already} ${already.join(', ')}`)
    return lines.join('\n')
  }

  // bought / remove
  const done: string[] = []
  const missing: string[] = []
  const unclear: string[] = []
  for (const name of cmd.names) {
    const found = findItem(items, name)
    if (!found) missing.push(name)
    else if (Array.isArray(found)) unclear.push(t.ambiguous(name, found.map(fmt).join(', ')))
    else {
      if (cmd.type === 'bought') await store.markBought(found.id, member.name)
      else await store.deleteItem(found.id)
      items.splice(items.indexOf(found), 1)
      done.push(fmt(found))
    }
  }
  const lines: string[] = []
  if (done.length) lines.push(`${cmd.type === 'bought' ? t.bought : t.removed} ${done.join(', ')}`)
  if (missing.length) lines.push(`${t.notFound} ${missing.join(', ')}`)
  lines.push(...unclear)
  return lines.join('\n')
}
