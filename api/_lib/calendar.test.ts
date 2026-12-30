import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays, byDay, occurrences, yearsSince, type CalEvent } from '../../src/lib/calendar.js'
import { applyTableOps, enqueueTable, flushTable, type TableOp } from '../../src/lib/sharedTable.js'

const ev = (p: Partial<CalEvent>): CalEvent => ({
  id: p.title ?? 'e', family_id: 'F', title: 'e', starts_on: '2027-01-04', ends_on: null, start_time: null, end_time: null,
  repeat: 'none', repeat_until: null, who: [], location: null, notes: null, ...p,
})

test('one-off, multi-day and weekly events', () => {
  const list = occurrences(
    [
      ev({ title: 'רופא', starts_on: '2027-01-05', start_time: '09:30' }),
      ev({ title: 'טיול', starts_on: '2027-01-06', ends_on: '2027-01-08' }),
      ev({ title: 'חוג', starts_on: '2026-12-01', repeat: 'weekly', start_time: '17:00' }), // Tuesdays
    ],
    '2027-01-04',
    '2027-01-17',
  )
  assert.deepEqual(
    list.map((o) => `${o.date} ${o.event.title}${o.dayOf ? ` ${o.dayOf.join('/')}` : ''}`),
    [
      '2027-01-05 רופא', '2027-01-05 חוג',
      '2027-01-06 טיול 1/3', '2027-01-07 טיול 2/3', '2027-01-08 טיול 3/3',
      '2027-01-12 חוג',
    ],
  )
  assert.equal(byDay(list).length, 5)
})

test('weekly stops at repeat_until; monthly skips short months; yearly birthdays with age', () => {
  const weekly = occurrences([ev({ starts_on: '2027-01-04', repeat: 'weekly', repeat_until: '2027-01-18' })], '2027-01-01', '2027-03-01')
  assert.deepEqual(weekly.map((o) => o.date), ['2027-01-04', '2027-01-11', '2027-01-18'])
  const monthly = occurrences([ev({ starts_on: '2027-01-31', repeat: 'monthly' })], '2027-01-01', '2027-05-31')
  assert.deepEqual(monthly.map((o) => o.date), ['2027-01-31', '2027-03-31', '2027-05-31'])
  const bday = ev({ title: 'יום הולדת לנועה', starts_on: '2015-03-10', repeat: 'yearly' })
  const y = occurrences([bday], '2027-01-01', '2028-12-31')
  assert.deepEqual(y.map((o) => o.date), ['2027-03-10', '2028-03-10'])
  assert.equal(yearsSince(bday, '2027-03-10'), 12)
  const leap = occurrences([ev({ starts_on: '2024-02-29', repeat: 'yearly' })], '2025-01-01', '2028-12-31')
  assert.deepEqual(leap.map((o) => o.date), ['2028-02-29'])
})

test('times sort within a day, all-day first', () => {
  const list = occurrences(
    [ev({ title: 'b', start_time: '18:00:00' }), ev({ title: 'a', start_time: '08:00:00' }), ev({ title: 'allday' })],
    '2027-01-04', '2027-01-04',
  )
  assert.deepEqual(list.map((o) => o.event.title), ['allday', 'a', 'b'])
  assert.equal(addDays('2027-12-31', 1), '2028-01-01')
})

test('shared table outbox: latest save wins, delete removes, sends in order', async () => {
  type R = { id: string; family_id: string; title: string }
  let ops: TableOp<R>[] = []
  ops = enqueueTable(ops, { kind: 'save', opId: '1', row: { id: 'a', family_id: 'F', title: 'v1' } })
  ops = enqueueTable(ops, { kind: 'save', opId: '2', row: { id: 'a', family_id: 'F', title: 'v2' } })
  ops = enqueueTable(ops, { kind: 'save', opId: '3', row: { id: 'b', family_id: 'F', title: 'x' } })
  ops = enqueueTable(ops, { kind: 'delete', opId: '4', id: 'b' })
  assert.deepEqual(ops.map((o) => o.opId), ['2', '4'])
  const view = applyTableOps<R>([{ id: 'b', family_id: 'F', title: 'server' }], ops)
  assert.deepEqual(view.rows.map((r) => r.title), ['v2'])
  const sent: string[] = []
  const down = { error: { message: 'Failed to fetch', code: '' }, status: 0 }
  let offline = true
  const remote = {
    save: async (r: R) => (offline ? down : (sent.push('save ' + r.title), { error: null })),
    remove: async (id: string) => (offline ? down : (sent.push('delete ' + id), { error: null })),
  }
  assert.equal((await flushTable(remote, ops)).remaining.length, 2)
  offline = false
  assert.equal((await flushTable(remote, ops)).remaining.length, 0)
  assert.deepEqual(sent, ['save v2', 'delete b'])
})
