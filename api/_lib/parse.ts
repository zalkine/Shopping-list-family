// Turns a WhatsApp message like "תוסיף 2 קוטג'" or "bought milk" into a command.

export type ParsedItem = { name: string; quantity: string | null }

export type Command =
  | { type: 'add'; items: ParsedItem[] }
  | { type: 'list' }
  | { type: 'bought'; names: string[] }
  | { type: 'remove'; names: string[] }
  | { type: 'help' }

export type Lang = 'he' | 'en'

export function detectLang(text: string): Lang {
  return /[\u0590-\u05FF]/.test(text) ? 'he' : 'en'
}

const LIST = new Set<string>([
  'רשימה', 'הרשימה', 'מה ברשימה', 'מה יש ברשימה', 'מה צריך', 'מה צריך לקנות', 'מה חסר',
  'תראה רשימה', 'תראה את הרשימה', 'תראי את הרשימה', 'הצג רשימה', 'קניות',
  'list', 'show', 'show list', 'the list', "what's on the list", 'what do we need', '?',
])
const HELP = new Set([
  'עזרה', 'תפריט', 'היי', 'הי', 'שלום', 'מה אפשר', 'מה אתה יודע',
  'help', 'menu', 'start', 'hi', 'hello', 'hey',
])

// Longest prefixes first so "תוסיפי" wins over "תוסיף".
const ADD = ['תוסיפי', 'תוסיף', 'הוסיפי', 'הוסף', 'להוסיף', 'תכניסי', 'תכניס', 'צריך', 'צריכים', 'חסר', 'חסרים', 'add', 'need', 'we need']
const BOUGHT = ['קניתי', 'קנינו', 'נקנה', 'נקנו', 'יש כבר', 'bought', 'got', 'purchased', '✅', '✔️', '✔']
const REMOVE = ['תמחקי', 'תמחק', 'מחקי', 'מחק', 'תורידי', 'תוריד', 'הורד', 'הסר', 'להסיר', 'למחוק', 'remove', 'delete', 'del']

const HE_NUMBERS: Record<string, string> = {
  אחד: '1', אחת: '1', שני: '2', שתי: '2', שניים: '2', שתיים: '2', זוג: '2',
  שלוש: '3', שלושה: '3', ארבע: '4', ארבעה: '4', חמש: '5', חמישה: '5',
  שש: '6', שישה: '6', שבע: '7', שבעה: '7', שמונה: '8', תשע: '9', תשעה: '9',
  עשר: '10', עשרה: '10',
}
const EN_NUMBERS: Record<string, string> = {
  one: '1', a: '1', an: '1', two: '2', three: '3', four: '4', five: '5',
  six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
}
const UNITS = [
  'ק"ג', 'קג', 'קילו', 'גרם', 'גר', 'ליטר', "ל'", 'מ"ל', "יח'", 'יחידות', 'יחידה',
  'חבילות', 'חבילה', 'בקבוקים', 'בקבוק', 'קרטונים', 'קרטון', 'קופסאות', 'קופסה', 'שקיות', 'שקית',
  'kg', 'g', 'gr', 'grams', 'l', 'liter', 'liters', 'ml', 'pack', 'packs', 'bottles', 'bottle', 'boxes', 'box', 'bags', 'bag',
]

function normalize(text: string): string {
  return text
    .replace(/[״“”]/g, '"')
    .replace(/[׳‘’`]/g, "'")
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n+ */g, '\n')
    .trim()
}

function stripEnd(text: string): string {
  return text.replace(/[\s.!,;:]+$/u, '').trim()
}

function lower(s: string) {
  return s.toLowerCase()
}

/** Removes a command word at the start. Returns the rest, or null if the prefix isn't there. */
function stripPrefix(text: string, prefixes: string[]): string | null {
  const t = lower(text)
  for (const p of prefixes) {
    if (t === p) return ''
    if (t.startsWith(p + ' ') || t.startsWith(p + ':')) return text.slice(p.length + 1).trim()
  }
  return null
}

/** Removes words like "לרשימה" / "to the list" at the end. */
function stripListSuffix(text: string): string {
  return text
    .replace(/\s+(ל|אל |גם |ב)?(ה)?רשימה$/u, '')
    .replace(/\s+(to|on|from|off) (the |my )?list$/i, '')
    .replace(/\s+גם$/u, '')
    .trim()
}

function splitItems(text: string): string[] {
  return text
    .split(/\s*(?:,|\n|;|\s+וגם\s+|\s+and\s+|\s+&\s+)\s*/iu)
    .map((s) => stripEnd(s.replace(/^[-•*·]\s*/u, '')))
    .filter(Boolean)
}

export function parseItem(raw: string): ParsedItem {
  let text = stripEnd(normalize(raw).replace(/\n/g, ' '))
  let quantity: string | null = null

  const words = text.split(' ')
  const first = lower(words[0] ?? '')
  let num: string | null = null
  if (/^\d+([.,]\d+)?$/.test(first)) num = first.replace(',', '.')
  else if (HE_NUMBERS[first] && words.length > 1) num = HE_NUMBERS[first]
  else if (EN_NUMBERS[first] && words.length > 1) num = EN_NUMBERS[first]

  if (num) {
    words.shift()
    const unit = words[0] && UNITS.find((u) => lower(u) === lower(words[0]))
    if (unit && words.length > 1) {
      words.shift()
      quantity = `${num} ${unit}`
    } else {
      quantity = num
    }
    // "2 of milk" / "2 של במבה"
    if (words[0] && ['of', 'של'].includes(lower(words[0])) && words.length > 1) words.shift()
    text = words.join(' ')
  } else {
    // Trailing quantity: "קוטג' 2", "milk x2", "במבה ×3"
    const m = text.match(/^(.+?)\s*(?:[x×*]\s*(\d+)|\s(\d+))$/iu)
    if (m) {
      text = m[1].trim()
      quantity = m[2] ?? m[3]
    }
  }

  if (quantity === '1') quantity = null
  return { name: text.trim(), quantity }
}

export function parseCommand(input: string): Command {
  const text = stripEnd(normalize(input))
  const t = lower(text)
  if (!t || HELP.has(t)) return { type: 'help' }
  if (LIST.has(t) || LIST.has(t.replace(/\?+$/, '').trim())) return { type: 'list' }

  const bought = stripPrefix(text, BOUGHT)
  if (bought !== null) {
    const names = splitItems(stripListSuffix(bought)).map((n) => parseItem(n).name)
    return names.length ? { type: 'bought', names } : { type: 'help' }
  }
  const removed = stripPrefix(text, REMOVE)
  if (removed !== null) {
    const names = splitItems(stripListSuffix(removed)).map((n) => parseItem(n).name)
    return names.length ? { type: 'remove', names } : { type: 'help' }
  }

  const added = stripPrefix(text, ADD)
  const body = stripListSuffix(added ?? text)
  const items = splitItems(body).map(parseItem).filter((i) => i.name)
  return items.length ? { type: 'add', items } : { type: 'help' }
}
