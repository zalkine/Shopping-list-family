// Offline-first storage for the shopping list.
//
// Every device keeps a copy of the list (localStorage) and an "outbox" of changes made on it.
// The screen always shows: last list received from the server + the outbox applied on top.
// So the app opens instantly and adding/ticking/deleting works with no connection.
// Whenever there's a connection the outbox is sent in order, then a fresh copy is fetched.
//
// Conflicts between family members are resolved simply and predictably:
// - Two people add the same item: whoever syncs second is merged into the existing one.
// - Ticking/unticking: the last change to reach the server wins.
// - Someone deleted an item that you ticked offline: the delete wins.
import { nameKey, type CategoryId } from './categories.js'
import type { Item } from './types.js'

export type Op =
  | { kind: 'add'; opId: string; id: string; name: string; quantity: string | null; at: string; by: string | null }
  | { kind: 'bought'; opId: string; id: string; bought: boolean; at: string }
  | { kind: 'delete'; opId: string; id: string }
  | { kind: 'category'; opId: string; key: string; category: CategoryId | null }

/** An item as shown on screen; `pending` while its change hasn't reached the server yet. */
export type ViewItem = Item & { pending?: boolean }

export type Cache = {
  listId: string | null
  items: Item[]
  overrides: [string, string][]
  suggestions: string[]
  syncedAt: string | null
}

const EMPTY: Cache = { listId: null, items: [], overrides: [], suggestions: [], syncedAt: null }

const cacheKey = (familyId: string) => `zl:${familyId}:cache`
const outboxKey = (familyId: string) => `zl:${familyId}:outbox`

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked (private mode): the app still works, just without the offline copy.
  }
}

export const loadCache = (familyId: string): Cache => ({ ...EMPTY, ...read<Partial<Cache>>(cacheKey(familyId), {}) })
export const saveCache = (familyId: string, cache: Cache) => write(cacheKey(familyId), cache)
export const loadOutbox = (familyId: string): Op[] => read<Op[]>(outboxKey(familyId), [])
export const saveOutbox = (familyId: string, ops: Op[]) => write(outboxKey(familyId), ops)

export const newId = () => crypto.randomUUID()

/** Adds an op to the outbox. Deleting an item that never reached the server just cancels it. */
export function enqueue(ops: Op[], op: Op): Op[] {
  if (op.kind === 'delete' && ops.some((o) => o.kind === 'add' && o.id === op.id)) {
    return ops.filter((o) => !('id' in o) || o.id !== op.id)
  }
  if (op.kind === 'bought') {
    // Only the latest tick/untick of an item matters.
    ops = ops.filter((o) => !(o.kind === 'bought' && o.id === op.id))
  }
  if (op.kind === 'category') ops = ops.filter((o) => !(o.kind === 'category' && o.key === op.key))
  return [...ops, op]
}

/** What the screen shows: the server's list with the outbox applied on top. */
export function applyOps(
  familyId: string,
  listId: string | null,
  items: Item[],
  overrides: [string, string][],
  ops: Op[],
): { items: ViewItem[]; overrides: Map<string, string> } {
  let view: ViewItem[] = items.map((i) => ({ ...i }))
  const map = new Map(overrides)
  for (const op of ops) {
    if (op.kind === 'add') {
      if (!view.some((i) => i.id === op.id)) {
        view.push({
          id: op.id,
          list_id: listId ?? '',
          family_id: familyId,
          name: op.name,
          quantity: op.quantity,
          note: null,
          added_by: null,
          added_by_name: op.by,
          created_at: op.at,
          bought_at: null,
          bought_by_name: null,
          pending: true,
        })
      }
    } else if (op.kind === 'bought') {
      view = view.map((i) =>
        i.id === op.id
          ? { ...i, bought_at: op.bought ? op.at : null, bought_by_name: op.bought ? i.bought_by_name : null, pending: true }
          : i,
      )
    } else if (op.kind === 'delete') {
      view = view.filter((i) => i.id !== op.id)
    } else if (op.category === null) map.delete(op.key)
    else map.set(op.key, op.category)
  }
  return { items: view, overrides: map }
}

// ---------------------------------------------------------------------------
// Sending the outbox
// ---------------------------------------------------------------------------

type Result = { error: { code?: string; message: string } | null; status?: number; count?: number | null }

/** No connection, timeout, server hiccup or expired login: keep the change and try again later. */
export function isTransient(res: Result): boolean {
  const e = res.error
  if (!e) return false
  if (!e.code) return true // network failure / timeout: PostgREST errors always carry a code
  if (res.status === 0 || (res.status ?? 0) >= 500 || res.status === 401 || res.status === 429) return true
  return e.code === 'PGRST301' || e.code === 'PGRST303' // JWT expired / invalid
}

/** The database calls sync needs; injected so it can be tested without Supabase. */
export type Remote = {
  listId(): PromiseLike<Result & { data: string | null }>
  openItems(): PromiseLike<Result & { data: { id: string; name: string }[] | null }>
  insert(row: { id: string; list_id: string; name: string; quantity: string | null }): PromiseLike<Result>
  setBought(id: string, bought: boolean): PromiseLike<Result>
  remove(id: string): PromiseLike<Result>
  setCategory(key: string, category: CategoryId | null): PromiseLike<Result>
}

export type FlushResult = {
  /** Ops still waiting (connection problem). */
  remaining: Op[]
  /** Ops the server refused for good (dropped), with the reason. */
  rejected: { op: Op; message: string }[]
  /** Pending add ids that were merged into an item another device had already added. */
  merged: Map<string, string>
}

/** Sends ops in order. Stops at the first connection problem and keeps the rest for later. */
export async function flush(remote: Remote, ops: Op[], knownListId: string | null): Promise<FlushResult> {
  const rejected: FlushResult['rejected'] = []
  const merged = new Map<string, string>()
  let listId = knownListId
  let open: { id: string; name: string }[] | null = null
  let queue = [...ops]

  while (queue.length) {
    const op = queue[0]
    let res: Result

    if (op.kind === 'add') {
      if (!listId) {
        const r = await remote.listId()
        if (r.error) {
          if (isTransient(r)) break
          rejected.push({ op, message: r.error.message })
          queue.shift()
          continue
        }
        listId = r.data
      }
      if (!open) {
        const r = await remote.openItems()
        if (r.error) {
          if (isTransient(r)) break
          open = []
        } else open = r.data ?? []
      }
      // Someone else already added the same item: use theirs instead of a duplicate.
      const same = open.find((i) => i.id !== op.id && nameKey(i.name) === nameKey(op.name))
      if (same) {
        merged.set(op.id, same.id)
        queue = queue.slice(1).map((o) => ('id' in o && o.id === op.id ? { ...o, id: same.id } : o))
        continue
      }
      res = await remote.insert({ id: op.id, list_id: listId!, name: op.name, quantity: op.quantity })
      // Already there: an earlier attempt got through but the reply was lost.
      if (res.error?.code === '23505') res = { error: null }
      if (!res.error) open.push({ id: op.id, name: op.name })
    } else if (op.kind === 'bought') {
      res = await remote.setBought(op.id, op.bought)
    } else if (op.kind === 'delete') {
      res = await remote.remove(op.id)
      if (open) open = open.filter((i) => i.id !== op.id)
    } else {
      res = await remote.setCategory(op.key, op.category)
    }

    if (res.error) {
      if (isTransient(res)) break
      rejected.push({ op, message: res.error.message })
    }
    queue.shift()
  }
  return { remaining: queue, rejected, merged }
}
