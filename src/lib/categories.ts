// Sorts shopping items into store sections by their name (Hebrew or English).
// Pure functions with no imports, shared by the web app and the WhatsApp bot.

export type Store = 'super' | 'pharm'

export type CategoryId =
  | 'produce'
  | 'bakery'
  | 'dairy'
  | 'meat'
  | 'dry'
  | 'snacks'
  | 'drinks'
  | 'frozen'
  | 'household'
  | 'other'
  | 'pharm'

export type Category = { id: CategoryId; store: Store; emoji: string }

/** In the order you'd walk through the store; pharmacy last. */
export const CATEGORIES: readonly Category[] = [
  { id: 'produce', store: 'super', emoji: '🥬' },
  { id: 'bakery', store: 'super', emoji: '🥖' },
  { id: 'dairy', store: 'super', emoji: '🧀' },
  { id: 'meat', store: 'super', emoji: '🥩' },
  { id: 'dry', store: 'super', emoji: '🥫' },
  { id: 'snacks', store: 'super', emoji: '🍫' },
  { id: 'drinks', store: 'super', emoji: '🥤' },
  { id: 'frozen', store: 'super', emoji: '🧊' },
  { id: 'household', store: 'super', emoji: '🧻' },
  { id: 'other', store: 'super', emoji: '🛒' },
  { id: 'pharm', store: 'pharm', emoji: '💊' },
]

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]))
export const categoryById = (id: string): Category | undefined => BY_ID.get(id as CategoryId)
export const isCategoryId = (id: string): id is CategoryId => BY_ID.has(id as CategoryId)

// Keywords per category. Multi-word keywords win over single words, so
// "סבון כלים" (dish soap) goes to household while "סבון" (soap) goes to pharm.
const KEYWORDS: Record<Exclude<CategoryId, 'other'>, string[]> = {
  produce: [
    'ירקות', 'ירק', 'פירות', 'פרי', 'עגבניה', 'עגבנייה', 'עגבניות', 'שרי', 'מלפפון', 'מלפפונים', 'גזר', 'בצל', 'בצל ירוק',
    'שום', 'תפוח אדמה', 'תפוחי אדמה', 'תפוא', 'בטטה', 'בטטות', 'קישוא', 'קישואים', 'חציל', 'חצילים', 'פלפל', 'פלפלים',
    'פלפל אדום', 'פלפל צהוב', 'חסה', 'כרוב', 'כרובית', 'ברוקולי', 'תרד', 'סלרי', 'פטרוזיליה', 'כוסברה', 'שמיר', 'נענע',
    'בזיליקום', 'עשבי תיבול', 'פטריות', 'פטריה', 'אבוקדו', 'לימון', 'לימונים', 'תפוח', 'תפוחים', 'תפוחי עץ', 'בננה',
    'בננות', 'תפוז', 'תפוזים', 'קלמנטינה', 'קלמנטינות', 'אשכולית', 'ענבים', 'אבטיח', 'מלון', 'אגס', 'אגסים', 'שזיף',
    'שזיפים', 'אפרסק', 'אפרסקים', 'נקטרינה', 'תות', 'תותים', 'אוכמניות', 'מנגו', 'אננס', 'קיווי', 'רימון', 'רימונים',
    'תמר', 'תמרים', 'צנון', 'צנונית', 'סלק', 'לפת', 'דלעת', 'תירס', 'שעועית ירוקה', 'נבטים', 'ג׳ינג׳ר', 'גינגר', 'סלט',
    'vegetables', 'fruit', 'tomato', 'tomatoes', 'cucumber', 'carrot', 'onion', 'garlic', 'potato', 'potatoes',
    'pepper', 'lettuce', 'cabbage', 'broccoli', 'spinach', 'parsley', 'herbs', 'mushroom', 'avocado', 'lemon',
    'apple', 'banana', 'orange', 'grapes', 'watermelon', 'melon', 'strawberry', 'strawberries', 'mango', 'zucchini',
  ],
  bakery: [
    'לחם', 'לחמניה', 'לחמנייה', 'לחמניות', 'פיתה', 'פיתות', 'חלה', 'חלות', 'באגט', 'בגט', 'טורטיה', 'טורטייה',
    'טורטיות', 'לאפה', 'לאפות', 'בייגל', 'קרואסון', 'קרואסונים', 'מאפה', 'מאפים', 'עוגה', 'עוגות', 'פרוסות',
    'לחם קל', 'לחם מלא', 'bread', 'pita', 'rolls', 'buns', 'bagel', 'bagels', 'tortilla', 'tortillas', 'croissant', 'cake',
  ],
  dairy: [
    'חלב', 'חלב סויה', 'חלב שקדים', 'חלב שיבולת שועל', 'גבינה', 'גבינות', 'גבינה צהובה', 'גבינה לבנה', 'קוטג', 'קוטג׳',
    'יוגורט', 'יוגורטים', 'שמנת', 'שמנת מתוקה', 'שמנת חמוצה', 'חמאה', 'מרגרינה', 'לבנה', 'אשל', 'ביצה',
    'ביצים', 'מעדן', 'מעדנים', 'מילקי', 'דנונה', 'פודינג', 'פטה', 'בולגרית', 'מוצרלה', 'פרמזן', 'ריקוטה', 'קשקבל',
    'טופו', 'אקטיביה', 'יופלה', 'שוקו',
    'milk', 'cheese', 'yogurt', 'yoghurt', 'sour cream', 'whipping cream', 'butter', 'eggs', 'egg', 'cottage', 'feta', 'mozzarella', 'tofu',
  ],
  meat: [
    'בשר', 'בשר טחון', 'עוף', 'עופות', 'חזה עוף', 'שניצל', 'שניצלים', 'כרעיים', 'שוקיים', 'כנפיים', 'פרגית', 'פרגיות',
    'הודו', 'סטייק', 'אנטריקוט', 'צלעות', 'קבב', 'המבורגר', 'המבורגרים', 'נקניק', 'נקניקיות', 'נקניקייה', 'פסטרמה',
    'סלמי', 'כבד', 'דג', 'דגים', 'סלמון', 'סלומון', 'אמנון', 'דניס', 'לברק', 'פילה', 'טונה טרייה', 'שרימפס',
    'meat', 'chicken', 'beef', 'steak', 'turkey', 'sausage', 'sausages', 'hot dogs', 'fish', 'salmon', 'ground beef',
    'schnitzel', 'burger', 'burgers',
  ],
  dry: [
    'אורז', 'פסטה', 'ספגטי', 'פתיתים', 'קוסקוס', 'בורגול', 'קינואה', 'עדשים', 'שעועית', 'חומוס', 'גרגירי חומוס',
    'קמח', 'סוכר', 'מלח', 'פלפל שחור', 'תבלינים', 'תבלין', 'פפריקה', 'כמון', 'כורכום', 'קינמון', 'שמן', 'שמן זית',
    'שמן קנולה', 'חומץ', 'קטשופ', 'מיונז', 'חרדל', 'רוטב', 'רסק', 'רסק עגבניות', 'טחינה', 'דבש', 'ריבה', 'ממרח',
    'ממרח שוקולד', 'נוטלה', 'חמאת בוטנים', 'שימורים', 'שימור', 'טונה', 'תירס שימורים', 'זיתים', 'מלפפונים חמוצים',
    'חמוצים', 'קפה', 'נס קפה', 'תה', 'קורנפלקס', 'דגני בוקר', 'גרנולה', 'שיבולת שועל', 'קוואקר', 'אבקת אפייה',
    'שמרים', 'סודה לשתייה', 'וניל', 'אגוזים', 'שקדים', 'צימוקים', 'פירורי לחם', 'פירורים', 'מרק', 'אבקת מרק',
    'rice', 'pasta', 'spaghetti', 'noodles', 'couscous', 'quinoa', 'lentils', 'beans', 'flour', 'sugar', 'salt',
    'spices', 'oil', 'olive oil', 'vinegar', 'ketchup', 'mayo', 'mayonnaise', 'mustard', 'sauce', 'tahini', 'honey',
    'jam', 'peanut butter', 'tuna', 'canned', 'olives', 'pickles', 'coffee', 'tea', 'cereal', 'oats', 'granola',
    'nuts', 'almonds', 'soup',
  ],
  snacks: [
    'במבה', 'ביסלי', 'חטיף', 'חטיפים', 'צ׳יפס', 'ציפס', 'דוריטוס', 'אפרופו', 'תפוצ׳יפס', 'פופקורן', 'בייגלה', 'קרקר',
    'קרקרים', 'עוגיות', 'עוגייה', 'עוגיה', 'ופלים', 'וופלים', 'שוקולד', 'ממתקים', 'סוכריות', 'מסטיק', 'קליק',
    'פסק זמן', 'כיף כף', 'חטיף אנרגיה', 'גרעינים', 'חלבה',
    'snacks', 'snack', 'chips', 'crisps', 'popcorn', 'pretzels', 'crackers', 'cookies', 'biscuits', 'chocolate',
    'candy', 'sweets', 'gum', 'wafers',
  ],
  drinks: [
    'מים', 'מים מינרליים', 'סודה', 'מיץ', 'מיצים', 'קולה', 'קוקה קולה', 'ספרייט', 'פאנטה', 'שוופס', 'פריגת', 'תפוזינה',
    'פטל', 'תרכיז', 'בירה', 'בירות', 'יין', 'יינות', 'וודקה', 'ערק', 'משקה', 'משקאות', 'ספרינג', 'נביעות', 'עין גדי',
    'water', 'sparkling water', 'soda', 'juice', 'cola', 'coke', 'sprite', 'beer', 'wine', 'drinks',
  ],
  frozen: [
    'קפוא', 'קפואים', 'קפואה', 'גלידה', 'גלידות', 'ארטיק', 'ארטיקים', 'אפונה', 'אפונה וגזר', 'ירקות קפואים',
    'בורקס', 'בורקסים', 'פיצה קפואה', 'מלוואח', 'ג׳חנון', 'גחנון', 'בצק עלים', 'קרטיב', 'שניצל תירס', 'ציפס קפוא',
    'frozen', 'ice cream', 'popsicle', 'peas', 'frozen pizza', 'puff pastry',
  ],
  household: [
    'נייר טואלט', 'נייר טואלאט', 'טואלט', 'מגבות נייר', 'מגבונים', 'מגבונים לחים', 'מפיות', 'טישו', 'ממחטות',
    'סבון כלים', 'נוזל כלים', 'פיירי', 'פיניש', 'טבליות למדיח', 'מלח למדיח', 'אבקת כביסה', 'ג׳ל כביסה', 'גל כביסה',
    'מרכך כביסה', 'אריאל', 'פרסיל', 'סנו', 'אקונומיקה', 'כלור', 'מסיר שומנים', 'נוזל רצפות', 'ספוג', 'ספוגים',
    'סקוטש', 'מטליות', 'מטלית', 'שקיות', 'שקיות זבל', 'שקיות אשפה', 'שקיות הקפאה', 'נייר כסף', 'נייר אפייה',
    'ניילון נצמד', 'סוללות', 'נורה', 'נורות', 'מצית', 'גפרורים', 'נרות', 'טואלטיקה', 'חיתולים', 'האגיס', 'פמפרס',
    'כלים חד פעמיים', 'צלחות חד פעמיות', 'כוסות חד פעמיות', 'מזלגות', 'אוכל לחתול', 'אוכל לכלב', 'חול לחתול',
    'toilet paper', 'paper towels', 'tissues', 'napkins', 'wipes', 'dish soap', 'dishwasher tablets',
    'laundry detergent', 'detergent', 'fabric softener', 'bleach', 'sponge', 'sponges', 'trash bags', 'garbage bags',
    'bags', 'aluminum foil', 'foil', 'baking paper', 'plastic wrap', 'batteries', 'light bulb', 'candles', 'diapers',
    'cat food', 'dog food',
  ],
  pharm: [
    'שמפו', 'שמפוים', 'מרכך', 'מרכך שיער', 'מסכה לשיער', 'סבון', 'סבונים', 'סבון גוף', 'סבון ידיים', 'ג׳ל רחצה',
    'גל רחצה', 'תחליב רחצה', 'קרם', 'קרמים', 'קרם ידיים', 'קרם פנים', 'קרם גוף', 'קרם הגנה', 'הגנה מהשמש', 'קרם לחות',
    'תחליב גוף', 'דאודורנט', 'דיאודורנט', 'רול און', 'בושם', 'משחת שיניים', 'מברשת שיניים', 'מברשות שיניים',
    'מי פה', 'חוט דנטלי', 'סכיני גילוח', 'סכין גילוח', 'קצף גילוח', 'ג׳ילט', 'תחבושות', 'טמפונים', 'פדים',
    'מגן תחתון', 'מגני תחתון', 'צמר גפן', 'מקלוני אוזניים', 'פלסטרים', 'פלסטר', 'תחבושת', 'חומר לעדשות',
    'תמיסה לעדשות', 'נוזל לעדשות', 'עדשות', 'עדשה', 'עדשות מגע', 'נזלת', 'ספריי לאף', 'תרסיס לאף',
    'ספריי נגד נזלת', 'ספריי לגרון', 'אינהלציה', 'שיעול', 'כאב גרון', 'חום', 'טיפות', 'אנטיביוטיקה', 'משכך כאבים',
    'משככי כאבים', 'קרם לפצעים', 'יוד', 'פולידין', 'אלכוג׳ל', 'אלכוגל', 'ג׳ל אלכוהול', 'קוטל כינים', 'מסרק כינים',
    'מגבוני פנים', 'מסיר איפור', 'שמן לתינוק', 'אבקת תינוקות', 'נייר לח', 'טיפות עיניים', 'טיפות אף', 'תרופה', 'תרופות', 'כדורים', 'אקמול',
    'אדויל', 'נורופן', 'אופטלגין', 'דקסמול', 'ויטמינים', 'ויטמין', 'סירופ', 'סירופ לשיעול', 'אנטיהיסטמין',
    'מדחום', 'קונדומים', 'ג׳ל לשיער', 'ספריי לשיער', 'צבע לשיער', 'לק', 'מסיר לק', 'איפור', 'מסקרה', 'שפתון',
    'ניבאה', 'דאב', 'קולגייט', 'הד אנד שולדרס', 'פנטן', 'לוריאל', 'וזלין', 'משחה', 'משחת החתלה',
    'shampoo', 'conditioner', 'soap', 'body wash', 'shower gel', 'hand cream', 'face cream', 'lotion', 'sunscreen', 'deodorant',
    'perfume', 'toothpaste', 'toothbrush', 'mouthwash', 'floss', 'razor', 'razors', 'shaving cream', 'tampons',
    'pads', 'cotton', 'cotton swabs', 'band aid', 'band aids', 'plasters', 'contact lens solution', 'lens solution',
    'eye drops', 'medicine', 'pills', 'painkillers', 'tylenol', 'advil', 'ibuprofen', 'paracetamol', 'vitamins',
    'vitamin', 'cough syrup', 'thermometer', 'condoms', 'makeup', 'mascara', 'lipstick', 'nail polish',
  ],
}

/** Lowercase, no niqqud, no quote marks or punctuation, single spaces. Used as the "same item" key. */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0591-\u05C7]/g, '') // Hebrew niqqud and cantillation
    .replace(/[\u0300-\u036f]/g, '') // Latin accents
    .replace(/["'`\u05F3\u05F4\u2018\u2019\u201C\u201D]/g, '') // quotes, geresh, gershayim
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const tokens = (s: string) => (s ? s.split(' ') : [])

// One-letter Hebrew prefixes: "לעדשות" = ל + "עדשות", "ושמפו" = ו + "שמפו".
const PREFIXES = 'לבהומכש'

/** A word in the item matches a keyword word, allowing simple plurals and a Hebrew prefix letter. */
function wordMatches(word: string, kw: string): boolean {
  if (wordMatchesExact(word, kw)) return true
  // Only strip a prefix if at least 3 letters remain, so short words aren't misread.
  return word.length >= 4 && PREFIXES.includes(word[0]) && wordMatchesExact(word.slice(1), kw)
}

/** Exact word, or simple plurals (ים/ות, s/es, ה→ות). */
function wordMatchesExact(word: string, kw: string): boolean {
  if (word === kw) return true
  if (word === kw + 'ים' || word === kw + 'ות' || word === kw + 's' || word === kw + 'es') return true
  if (kw.endsWith('ה') && word === kw.slice(0, -1) + 'ות') return true
  return false
}

type Entry = { words: string[]; category: CategoryId; weight: number }

const ENTRIES: Entry[] = Object.entries(KEYWORDS).flatMap(([category, list]) =>
  list.map((kw) => {
    const words = tokens(nameKey(kw))
    return { words, category: category as CategoryId, weight: words.length * 100 + words.join('').length }
  }),
)

/** Category from the item's name alone; 'other' if nothing matches. */
export function guessCategory(name: string): CategoryId {
  const words = tokens(nameKey(name))
  let best: Entry | null = null
  for (const entry of ENTRIES) {
    if (best && entry.weight <= best.weight) continue
    const n = entry.words.length
    for (let i = 0; i + n <= words.length; i++) {
      if (entry.words.every((kw, j) => wordMatches(words[i + j], kw))) {
        best = entry
        break
      }
    }
  }
  return best?.category ?? 'other'
}

/** The family's own choice for this name if there is one, otherwise the automatic guess. */
export function categoryFor(name: string, overrides?: ReadonlyMap<string, string>): CategoryId {
  const chosen = overrides?.get(nameKey(name))
  return chosen && isCategoryId(chosen) ? chosen : guessCategory(name)
}
