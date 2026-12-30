// The Supabase side of offline sync. Every request has a timeout so a weak signal
// in the supermarket never freezes the app; on failure the change just waits.
import { supabase } from './supabase'
import { applyOps, enqueue, flush, isTransient, loadCache, loadOutbox, newId, saveOutbox, type Remote } from './offline'
import { nameKey } from './categories'
import { ingredientToItem } from './ingredients'
import type { Item } from './types'

const TIMEOUT_MS = 10_000
const BOUGHT_VISIBLE_HOURS = 12
const signal = () => AbortSignal.timeout(TIMEOUT_MS)

export function supabaseRemote(familyId: string): Remote {
  return {
    async listId() {
      const r = await supabase.from('lists').select('id').eq('family_id', familyId).order('created_at').limit(1).abortSignal(signal()).single()
      return { ...r, data: (r.data?.id as string | undefined) ?? null }
    },
    async openItems() {
      const r = await supabase.from('items').select('id, name').eq('family_id', familyId).is('bought_at', null).abortSignal(signal())
      return { ...r, data: (r.data as { id: string; name: string }[] | null) ?? null }
    },
    insert: (row) => supabase.from('items').insert({ ...row, family_id: familyId }).abortSignal(signal()),
    setBought: (id, bought) =>
      supabase.from('items').update({ bought_at: bought ? new Date().toISOString() : null }).eq('id', id).abortSignal(signal()),
    remove: (id) => supabase.from('items').delete().eq('id', id).abortSignal(signal()),
    setCategory: (key, category) =>
      category === null
        ? supabase.from('category_overrides').delete().eq('family_id', familyId).eq('name_key', key).abortSignal(signal())
        : supabase
            .from('category_overrides')
            .upsert({ family_id: familyId, name_key: key, category, updated_at: new Date().toISOString() })
            .abortSignal(signal()),
  }
}

export type Fresh = {
  listId: string | null
  items: Item[]
  overrides: [string, string][] | null
  overridesOk: boolean
  suggestions: string[] | null
}

/** Everything the list screen needs, or null if the server can't be reached right now. */
export async function fetchAll(familyId: string, knownListId: string | null): Promise<Fresh | null> {
  const since = new Date(Date.now() - BOUGHT_VISIBLE_HOURS * 3600_000).toISOString()
  const [items, list, overrides, suggestions] = await Promise.all([
    supabase
      .from('items')
      .select('*')
      .eq('family_id', familyId)
      .or(`bought_at.is.null,bought_at.gte.${since}`)
      .order('created_at', { ascending: true })
      .abortSignal(signal()),
    knownListId ? Promise.resolve(null) : supabaseRemote(familyId).listId(),
    supabase.from('category_overrides').select('name_key, category').eq('family_id', familyId).abortSignal(signal()),
    supabase.rpc('item_suggestions', { p_limit: 300 }).abortSignal(signal()),
  ])
  if (items.error) {
    if (isTransient(items)) return null
    throw items.error
  }
  return {
    listId: knownListId ?? list?.data ?? null,
    items: items.data as Item[],
    // Table missing (database update 0003 not run): automatic categories still work.
    overrides: overrides.error ? null : (overrides.data as { name_key: string; category: string }[]).map((r) => [r.name_key, r.category]),
    overridesOk: !overrides.error || isTransient(overrides),
    suggestions: suggestions.error ? null : (suggestions.data as { name: string }[]).map((r) => r.name),
  }
}

// ---------------------------------------------------------------------------
// Adding items from elsewhere in the app (e.g. a recipe's ingredients)
// ---------------------------------------------------------------------------

/**
 * Puts ingredient lines on the shopping list through the same offline outbox the list uses:
 * works without a connection, skips what's already on the list, and syncs right away if it can.
 */
export function addToShoppingList(familyId: string, lines: string[]): { added: string[]; skipped: string[] } {
  const cache = loadCache(familyId)
  let outbox = loadOutbox(familyId)
  const current = applyOps(familyId, cache.listId, cache.items, cache.overrides, outbox).items
  const onList = new Set(current.filter((i) => !i.bought_at).map((i) => nameKey(i.name)))
  const added: string[] = []
  const skipped: string[] = []
  for (const line of lines) {
    const { name, quantity } = ingredientToItem(line)
    if (!name) continue
    const key = nameKey(name)
    if (onList.has(key)) {
      skipped.push(name)
      continue
    }
    onList.add(key)
    outbox = enqueue(outbox, { kind: 'add', opId: newId(), id: newId(), name, quantity, at: new Date().toISOString(), by: null })
    added.push(name)
  }
  saveOutbox(familyId, outbox)
  if (added.length) void sendNow(familyId)
  return { added, skipped }
}

/** Sends the shopping outbox in the background (when the list screen isn't open to do it). */
async function sendNow(familyId: string) {
  const sent = loadOutbox(familyId)
  const r = await flush(supabaseRemote(familyId), sent, loadCache(familyId).listId)
  const sentIds = new Set(sent.map((o) => o.opId))
  saveOutbox(familyId, [...r.remaining, ...loadOutbox(familyId).filter((o) => !sentIds.has(o.opId))])
}
