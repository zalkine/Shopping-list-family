import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ingredientToItem } from '../../src/lib/ingredients.js'

test('recipe lines become shopping items', () => {
  const cases: [string, string, string | null][] = [
    ['2 כוסות קמח', 'קמח', '2 כוסות'],
    ['3 ביצים', 'ביצים', '3'],
    ['1/2 כפית מלח', 'מלח', '1/2 כפית'],
    ['½ כוס שמן', 'שמן', '½ כוס'],
    ['200 גרם שוקולד מריר', 'שוקולד מריר', '200 גרם'],
    ['2-3 עגבניות', 'עגבניות', '2-3'],
    ['- 1 צרור פטרוזיליה', 'פטרוזיליה', '1 צרור'],
    ['מלח ופלפל', 'מלח ופלפל', null],
    ['1 קופסת רסק עגבניות', 'רסק עגבניות', '1 קופסת'],
    ['2 cups flour', 'flour', '2 cups'],
    ['', '', null],
  ]
  for (const [line, name, quantity] of cases) assert.deepEqual(ingredientToItem(line), { name, quantity }, line)
})
