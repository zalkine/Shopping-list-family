import { test } from 'node:test'
import assert from 'node:assert/strict'
import { categoryFor, guessCategory, nameKey } from '../../src/lib/categories.js'

test('guesses supermarket sections and pharmacy', () => {
  const cases: [string, string][] = [
    ['חלב', 'dairy'], ["קוטג'", 'dairy'], ['קוטג׳ 5%', 'dairy'], ['ביצים', 'dairy'], ['2 יוגורט', 'dairy'],
    ['עגבניות', 'produce'], ['מלפפונים', 'produce'], ['תפוחי אדמה', 'produce'], ['בננות', 'produce'],
    ['חזה עוף', 'meat'], ['שניצל', 'meat'], ['סלמון', 'meat'],
    ['לחם', 'bakery'], ['פיתות', 'bakery'],
    ['אורז', 'dry'], ['פתיתים', 'dry'], ['שמן זית', 'dry'], ['פלפל שחור', 'dry'], ['קפה', 'dry'],
    ['במבה', 'snacks'], ['שוקולד', 'snacks'], ['חלבה', 'snacks'],
    ['מים מינרליים', 'drinks'], ['בירות', 'drinks'], ['יין לבן', 'drinks'],
    ['גלידה', 'frozen'], ['אפונה וגזר', 'frozen'],
    ['נייר טואלט', 'household'], ['סבון כלים', 'household'], ['מרכך כביסה', 'household'], ['שקיות זבל', 'household'],
    ['שמפו', 'pharm'], ['סבון', 'pharm'], ['סבון ידיים', 'pharm'], ['קרם ידיים', 'pharm'], ['מרכך', 'pharm'],
    ['חומר לעדשות', 'pharm'], ['אקמול', 'pharm'], ['תרופות', 'pharm'], ['משחת שיניים', 'pharm'],
    ['ספריי נגד נזלת', 'pharm'], ['נוזל לעדשות', 'pharm'], ['טיפות לעיניים', 'pharm'], ['ושמפו', 'pharm'],
    ['לחמניות', 'bakery'], ['מלח', 'dry'], ['בשר', 'meat'], ['שמנת', 'dairy'], ['מים', 'drinks'], ['שום', 'produce'],
    ['כבד עוף', 'meat'], ['ביצים', 'dairy'], ['מרק', 'dry'], ['חלה', 'bakery'],
    ['milk', 'dairy'], ['Tomatoes', 'produce'], ['shampoo', 'pharm'], ['dish soap', 'household'], ['soap', 'pharm'],
    ['מתנה לסבתא', 'other'], ['', 'other'], ['xyz', 'other'],
  ]
  for (const [name, want] of cases) assert.equal(guessCategory(name), want, name)
})

test('family choice overrides the guess', () => {
  const overrides = new Map([[nameKey("קוטג'"), 'pharm'], [nameKey('מתנה'), 'household'], [nameKey('x'), 'bogus']])
  assert.equal(categoryFor('קוטג׳', overrides), 'pharm')
  assert.equal(categoryFor('מתנה', overrides), 'household')
  assert.equal(categoryFor('x', overrides), 'other') // unknown stored value is ignored
  assert.equal(categoryFor('חלב', overrides), 'dairy')
})

test('nameKey ignores case, quotes and punctuation', () => {
  assert.equal(nameKey("  Cottage  Cheese! "), 'cottage cheese')
  assert.equal(nameKey('קוטג׳'), nameKey("קוטג'"))
  assert.equal(nameKey('קוטג"'), 'קוטג')
})
