// Turns a recipe ingredient line into a shopping item: "2 כוסות קמח" → קמח (2 כוסות).
import { parseItem } from '../../api/_lib/parse.js'

const UNITS = [
  'כוסות', 'כוס', 'כפות', 'כף', 'כפיות', 'כפית', 'גרם', 'גר', 'ג', 'קילו', 'ק"ג', 'קג', 'ליטר', 'מ"ל', 'מל',
  'חבילות', 'חבילה', 'קופסאות', 'קופסה', 'קופסת', 'שקיות', 'שקית', 'פחיות', 'פחית', 'יחידות', 'יחידה', 'צרור',
  'צרורות', 'ענף', 'ענפים', 'שן', 'שיני', 'שיניים', 'פרוסות', 'פרוסה', 'קורט', 'קמצוץ',
  'cups', 'cup', 'tbsp', 'tsp', 'tablespoons', 'tablespoon', 'teaspoons', 'teaspoon', 'g', 'gr', 'grams', 'kg',
  'ml', 'l', 'liter', 'liters', 'oz', 'lb', 'lbs', 'packs', 'pack', 'cans', 'can', 'cloves', 'clove', 'slices', 'pinch',
]
const NUM = String.raw`(?:\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?|[½⅓⅔¼¾⅛]|\d+\s*[½⅓⅔¼¾])`
const unitAlt = UNITS.map((u) => u.replace(/[.*+?^${}()|[\]\\"]/g, '\\$&').replace(/\\"/g, '["״]')).join('|')
const LEADING = new RegExp(String.raw`^(${NUM}(?:\s*-\s*${NUM})?)\s*(?:(${unitAlt})(?=\s|$))?\s*(?:של\s+|of\s+)?(.+)$`, 'iu')

export function ingredientToItem(line: string): { name: string; quantity: string | null } {
  const text = line.replace(/^[\s\-•*·▪◦]+/, '').replace(/\s+/g, ' ').trim()
  if (!text) return { name: '', quantity: null }
  const m = LEADING.exec(text)
  if (m && m[3]) {
    const quantity = [m[1].replace(/\s+/g, ''), m[2]].filter(Boolean).join(' ')
    return { name: m[3].trim(), quantity }
  }
  return parseItem(text)
}
