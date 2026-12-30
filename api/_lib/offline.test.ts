import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyOps, enqueue, flush, isTransient, type Op, type Remote } from '../../src/lib/offline.js'
import type { Item } from '../../src/lib/types.js'

const NET = { error: { message: 'TypeError: Failed to fetch', code: '' }, status: 0 }
const ok = { error: null }

/** A fake server with a few items; `down` simulates no connection. */
function fakeServer(initial: { id: string; name: string }[] = []) {
  const rows = new Map(initial.map((r) => [r.id, { ...r, bought: false }]))
  const calls: string[] = []
  let down = false
  const net = <T>(f: () => T): Promise<T> => Promise.resolve(down ? (NET as T) : f())
  const remote: Remote = {
    listId: () => net(() => ({ ...ok, data: 'L' })),
    openItems: () => net(() => ({ ...ok, data: [...rows.values()].filter((r) => !r.bought) })),
    insert: (row) =>
      net(() => {
        calls.push('insert ' + row.name)
        if (rows.has(row.id)) return { error: { code: '23505', message: 'duplicate' }, status: 409 }
        rows.set(row.id, { id: row.id, name: row.name, bought: false })
        return ok
      }),
    setBought: (id, b) => net(() => (calls.push(`bought ${id} ${b}`), rows.get(id) && (rows.get(id)!.bought = b), ok)),
    remove: (id) => net(() => (calls.push('delete ' + id), rows.delete(id), ok)),
    setCategory: (key, c) => net(() => (calls.push(`category ${key} ${c}`), ok)),
  }
  return { remote, rows, calls, setDown: (d: boolean) => (down = d) }
}

const add = (id: string, name: string): Op => ({ kind: 'add', opId: 'o' + id, id, name, quantity: null, at: 't', by: 'Elad' })

test('offline changes wait in the outbox and are sent in order when back online', async () => {
  const s = fakeServer()
  let ops: Op[] = []
  ops = enqueue(ops, add('a', 'חלב'))
  ops = enqueue(ops, add('b', 'לחם'))
  ops = enqueue(ops, { kind: 'bought', opId: 'x', id: 'a', bought: true, at: 't' })
  s.setDown(true)
  const r1 = await flush(s.remote, ops, null)
  assert.equal(r1.remaining.length, 3) // nothing lost
  s.setDown(false)
  const r2 = await flush(s.remote, r1.remaining, null)
  assert.deepEqual(r2.remaining, [])
  assert.deepEqual(s.calls, ['insert חלב', 'insert לחם', 'bought a true'])
  assert.equal(s.rows.get('a')!.bought, true)
})

test('same item added on two phones is merged, not duplicated', async () => {
  const s = fakeServer([{ id: 'theirs', name: "קוטג'" }])
  const ops = [add('mine', 'קוטג׳'), { kind: 'bought', opId: 'x', id: 'mine', bought: true, at: 't' } as Op]
  const r = await flush(s.remote, ops, 'L')
  assert.deepEqual(s.calls, ['bought theirs true']) // no second insert; the tick went to their item
  assert.equal(r.merged.get('mine'), 'theirs')
})

test('a retried insert that already got through counts as done', async () => {
  const s = fakeServer([{ id: 'a', name: 'xyz-already' }])
  const r = await flush(s.remote, [add('a', 'חלב')], 'L') // same id already on server
  assert.deepEqual(r.remaining, [])
  assert.deepEqual(r.rejected, [])
})

test('ticking an item someone deleted does not get stuck', async () => {
  const s = fakeServer()
  const r = await flush(s.remote, [{ kind: 'bought', opId: 'x', id: 'gone', bought: true, at: 't' }], 'L')
  assert.deepEqual(r.remaining, [])
})

test('a permanent server error drops only that change', async () => {
  const s = fakeServer()
  s.remote.setCategory = async () => ({ error: { code: '23514', message: 'check violation' }, status: 400 })
  const r = await flush(s.remote, [{ kind: 'category', opId: 'c', key: 'x', category: 'pharm' }, add('a', 'חלב')], 'L')
  assert.equal(r.rejected.length, 1)
  assert.deepEqual(r.remaining, [])
  assert.deepEqual(s.calls, ['insert חלב'])
})

test('outbox rules: delete cancels an unsent add; only the last tick counts', () => {
  let ops: Op[] = enqueue([], add('a', 'חלב'))
  ops = enqueue(ops, { kind: 'bought', opId: '1', id: 'a', bought: true, at: 't' })
  ops = enqueue(ops, { kind: 'delete', opId: '2', id: 'a' })
  assert.deepEqual(ops, [])
  ops = enqueue([], { kind: 'bought', opId: '1', id: 'z', bought: true, at: 't' })
  ops = enqueue(ops, { kind: 'bought', opId: '2', id: 'z', bought: false, at: 't' })
  assert.deepEqual(ops.map((o) => o.opId), ['2'])
})

test('screen shows server list plus pending changes', () => {
  const server: Item[] = [
    { id: 's1', list_id: 'L', family_id: 'F', name: 'לחם', quantity: null, note: null, added_by: null, added_by_name: 'Noa', created_at: 't', bought_at: null, bought_by_name: null },
    { id: 's2', list_id: 'L', family_id: 'F', name: 'ביצים', quantity: null, note: null, added_by: null, added_by_name: 'Noa', created_at: 't', bought_at: null, bought_by_name: null },
  ]
  const ops: Op[] = [
    add('n', 'שמפו'),
    { kind: 'bought', opId: 'b', id: 's1', bought: true, at: 'now' },
    { kind: 'delete', opId: 'd', id: 's2' },
    { kind: 'category', opId: 'c', key: 'שמפו', category: 'produce' },
  ]
  const v = applyOps('F', 'L', server, [], ops)
  assert.deepEqual(v.items.map((i) => [i.name, Boolean(i.bought_at), Boolean(i.pending)]), [['לחם', true, true], ['שמפו', false, true]])
  assert.equal(v.overrides.get('שמפו'), 'produce')
})

test('which errors are temporary', () => {
  assert.equal(isTransient(NET), true)
  assert.equal(isTransient({ error: { code: 'PGRST301', message: 'JWT expired' }, status: 401 }), true)
  assert.equal(isTransient({ error: { code: '42501', message: 'rls' }, status: 403 }), false)
})
