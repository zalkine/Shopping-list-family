import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { parseCommand, parseItem } from './parse.js'
import { handleMessage, type OpenItem, type Store } from './bot.js'
import { extractMessages, validSignature } from './whatsapp.js'

test('parses items and quantities', () => {
  assert.deepEqual(parseItem("2 קוטג'"), { name: "קוטג'", quantity: '2' })
  assert.deepEqual(parseItem('שני קוטג׳'), { name: "קוטג'", quantity: '2' })
  assert.deepEqual(parseItem('1 ק"ג עגבניות'), { name: 'עגבניות', quantity: '1 ק"ג' })
  assert.deepEqual(parseItem('במבה x3'), { name: 'במבה', quantity: '3' })
  assert.deepEqual(parseItem('פיתות 10'), { name: 'פיתות', quantity: '10' })
  assert.deepEqual(parseItem('חלב 3%'), { name: 'חלב 3%', quantity: null })
  assert.deepEqual(parseItem('two milk'), { name: 'milk', quantity: '2' })
  assert.deepEqual(parseItem('1 bread'), { name: 'bread', quantity: null })
})

test('parses commands in Hebrew and English', () => {
  assert.deepEqual(parseCommand("תוסיף 2 קוטג'"), { type: 'add', items: [{ name: "קוטג'", quantity: '2' }] })
  assert.deepEqual(parseCommand('תוסיפי חלב לרשימה'), { type: 'add', items: [{ name: 'חלב', quantity: null }] })
  assert.deepEqual(parseCommand('חלב, ביצים\nלחם'), {
    type: 'add',
    items: [{ name: 'חלב', quantity: null }, { name: 'ביצים', quantity: null }, { name: 'לחם', quantity: null }],
  })
  assert.deepEqual(parseCommand('add 2 milk and eggs'), {
    type: 'add',
    items: [{ name: 'milk', quantity: '2' }, { name: 'eggs', quantity: null }],
  })
  assert.deepEqual(parseCommand('מה ברשימה?'), { type: 'list' })
  assert.deepEqual(parseCommand('רשימה'), { type: 'list' })
  assert.deepEqual(parseCommand('list'), { type: 'list' })
  assert.deepEqual(parseCommand('קניתי חלב וגם ביצים'), { type: 'bought', names: ['חלב', 'ביצים'] })
  assert.deepEqual(parseCommand('bought milk'), { type: 'bought', names: ['milk'] })
  assert.deepEqual(parseCommand('תמחק את במבה'.replace(' את', '')), { type: 'remove', names: ['במבה'] })
  assert.deepEqual(parseCommand('remove milk from the list'), { type: 'remove', names: ['milk'] })
  assert.deepEqual(parseCommand('עזרה'), { type: 'help' })
  assert.deepEqual(parseCommand('היי'), { type: 'help' })
})

class FakeStore implements Store {
  items: (OpenItem & { familyId: string; addedBy?: string; boughtBy?: string })[] = []
  phones: Record<string, { familyId: string; name: string }> = {
    '972501111111': { familyId: 'F', name: 'Elad' },
    '972502222222': { familyId: 'F', name: 'Noa' },
    '972509999999': { familyId: 'OTHER', name: 'Stranger' },
  }
  n = 0
  async findMember(phone: string) { return this.phones[phone] ?? null }
  async openItems(f: string) { return this.items.filter((i) => i.familyId === f && !i.boughtBy).map(({ id, name, quantity }) => ({ id, name, quantity })) }
  async addItem(familyId: string, name: string, quantity: string | null, addedBy: string) { this.items.push({ id: String(++this.n), familyId, name, quantity, addedBy }) }
  async markBought(id: string, by: string) { this.items.find((i) => i.id === id)!.boughtBy = by }
  async deleteItem(id: string) { this.items = this.items.filter((i) => i.id !== id) }
}

test('bot conversation', async () => {
  const s = new FakeStore()
  const elad = '972501111111', noa = '972502222222'
  assert.match(await handleMessage(s, '972500000000', 'חלב'), /לא מחובר/)
  assert.match(await handleMessage(s, '972500000000', 'milk'), /isn't connected/)
  assert.equal(await handleMessage(s, elad, "תוסיף 2 קוטג'"), "✅ נוסף לרשימה: קוטג' ×2")
  assert.equal(s.items[0].addedBy, 'Elad')
  assert.equal(await handleMessage(s, noa, 'חלב 3%, לחם'), '✅ נוסף לרשימה: חלב 3%, לחם')
  assert.equal(await handleMessage(s, noa, 'קוטג׳'), "ℹ️ כבר ברשימה: קוטג' ×2")
  assert.equal(await handleMessage(s, elad, 'רשימה'), "🛒 ברשימה (3):\n• קוטג' ×2\n• חלב 3%\n• לחם")
  assert.equal(await handleMessage(s, noa, 'קניתי חלב'), '✔️ סומן כנקנה: חלב 3%')
  assert.equal(s.items[1].boughtBy, 'Noa')
  assert.equal(await handleMessage(s, elad, 'תמחק לחם, במבה'), '🗑️ נמחק מהרשימה: לחם\n🤷 לא מצאתי ברשימה: במבה')
  assert.equal(await handleMessage(s, elad, 'list'), "🛒 On the list (1):\n• קוטג' ×2")
  // Another family's member can't see our items
  assert.equal(await handleMessage(s, '972509999999', 'רשימה'), 'הרשימה ריקה 🎉')
  assert.match(await handleMessage(s, elad, 'עזרה', 'https://x.app'), /https:\/\/x\.app/)
  await handleMessage(s, elad, 'חלב 1%, חלב 3%')
  assert.match(await handleMessage(s, elad, 'קניתי חלב'), /מתאים לכמה פריטים/)
})

test('webhook signature and payload', () => {
  const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: 'wamid.1', from: '972501111111', type: 'text', text: { body: 'חלב' } }] } }] }] })
  const sig = 'sha256=' + createHmac('sha256', 'secret').update(body).digest('hex')
  assert.equal(validSignature(body, sig, 'secret'), true)
  assert.equal(validSignature(body, sig, 'wrong'), false)
  assert.equal(validSignature(body + ' ', sig, 'secret'), false)
  assert.equal(validSignature(body, null, 'secret'), false)
  assert.deepEqual(extractMessages(JSON.parse(body)), [{ id: 'wamid.1', from: '972501111111', type: 'text', text: 'חלב' }])
  assert.deepEqual(extractMessages({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] }), [])
})
