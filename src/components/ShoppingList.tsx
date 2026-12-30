import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { errorText, supabase, type Item } from '../lib/supabase'
import {
  applyOps,
  enqueue,
  flush,
  loadCache,
  loadOutbox,
  newId,
  saveCache,
  saveOutbox,
  type Cache,
  type Op,
  type ViewItem,
} from '../lib/offline'
import { fetchAll, supabaseRemote } from '../lib/remote'
import { useI18n, type TKey } from '../lib/i18n'
import {
  CATEGORIES,
  categoryById,
  categoryFor,
  guessCategory,
  isCategoryId,
  nameKey,
  type CategoryId,
  type Store,
} from '../lib/categories'
import { Avatar, EmptyCart, PlusIcon } from './ui'

type StoreFilter = 'all' | Store
const FILTER_KEY = 'store-filter'
const catKey = (id: CategoryId) => `cat_${id}` as TKey

export function ShoppingList({ familyId }: { familyId: string }) {
  const { t } = useI18n()
  // The device's copy of the list + changes not yet sent. Read synchronously: the list shows instantly.
  const [cache, setCache] = useState<Cache>(() => loadCache(familyId))
  const [outbox, setOutboxState] = useState<Op[]>(() => loadOutbox(familyId))
  const outboxRef = useRef(outbox)
  const cacheRef = useRef(cache)
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const overridesOkRef = useRef(true)
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [newCategory, setNewCategory] = useState<'auto' | CategoryId>('auto')
  const [filter, setFilter] = useState<StoreFilter>(() => {
    const saved = localStorage.getItem(FILTER_KEY)
    return saved === 'super' || saved === 'pharm' ? saved : 'all'
  })
  const nameInput = useRef<HTMLInputElement>(null)

  const setOutbox = useCallback(
    (next: Op[]) => {
      outboxRef.current = next
      saveOutbox(familyId, next)
      setOutboxState(next)
    },
    [familyId],
  )
  const updateCache = useCallback(
    (patch: Partial<Cache>) => {
      const next = { ...cacheRef.current, ...patch }
      cacheRef.current = next
      saveCache(familyId, next)
      setCache(next)
    },
    [familyId],
  )

  // One sync at a time; a request made meanwhile runs right after.
  const running = useRef(false)
  const again = useRef(false)
  const sync = useCallback(async () => {
    if (running.current) {
      again.current = true
      return
    }
    running.current = true
    try {
      do {
        again.current = false
        const remote = supabaseRemote(familyId)

        // 1. Send changes made on this device.
        const sent = outboxRef.current
        if (sent.length) {
          const r = await flush(remote, sent, cacheRef.current.listId)
          const sentIds = new Set(sent.map((o) => o.opId))
          const remap = (o: Op): Op => ('id' in o && r.merged.has(o.id) ? { ...o, id: r.merged.get(o.id)! } : o)
          // Keep what couldn't be sent, plus anything added while we were sending.
          setOutbox([...r.remaining, ...outboxRef.current.filter((o) => !sentIds.has(o.opId)).map(remap)])
          if (r.rejected.length) {
            const categoryRejected = r.rejected.some((x) => x.op.kind === 'category')
            setError(categoryRejected && !overridesOkRef.current ? t('categoriesUnavailable') : r.rejected[0].message)
          }
          if (r.remaining.length) {
            setOffline(true)
            break
          }
        }

        // 2. Get everyone else's changes.
        const fresh = await fetchAll(familyId, cacheRef.current.listId)
        if (!fresh) {
          setOffline(true)
          break
        }
        setOffline(false)
        overridesOkRef.current = fresh.overridesOk
        updateCache({
          listId: fresh.listId,
          items: fresh.items,
          overrides: fresh.overrides ?? cacheRef.current.overrides,
          suggestions: fresh.suggestions ?? cacheRef.current.suggestions,
          syncedAt: new Date().toISOString(),
        })
      } while (again.current)
    } catch (e) {
      setError(errorText(e))
    } finally {
      running.current = false
    }
  }, [familyId, setOutbox, t, updateCache])

  useEffect(() => {
    sync()
    // Live updates from other family members.
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(sync, 150)
    }
    const channel = supabase
      .channel(`items-${familyId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `family_id=eq.${familyId}` }, refresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'category_overrides', filter: `family_id=eq.${familyId}` },
        refresh,
      )
      .subscribe()
    const onVisible = () => document.visibilityState === 'visible' && sync()
    const onOnline = () => sync()
    const onOffline = () => setOffline(true)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    // Phones don't always report the connection coming back: retry while something is waiting.
    const retry = setInterval(() => {
      if (document.visibilityState === 'visible' && outboxRef.current.length) sync()
    }, 15_000)
    return () => {
      clearTimeout(timer)
      clearInterval(retry)
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [familyId, sync])

  useEffect(() => localStorage.setItem(FILTER_KEY, filter), [filter])

  /** Records a change on this device right away, then tries to send it. */
  function commit(op: Op) {
    setOutbox(enqueue(outboxRef.current, op))
    sync()
  }

  const view = applyOps(familyId, cache.listId, cache.items, cache.overrides, outbox)
  const items: ViewItem[] | null = cache.syncedAt || outbox.length || offline ? view.items : null
  const overrides = view.overrides
  const suggestions = cache.suggestions

  function saveCategory(itemName: string, category: CategoryId) {
    const key = nameKey(itemName)
    if (!key) return
    commit({ kind: 'category', opId: newId(), key, category: category === guessCategory(itemName) ? null : category })
  }

  function changeCategory(item: Item, category: CategoryId) {
    setError(null)
    saveCategory(item.name, category)
    setStatus(t('movedTo', { name: item.name, cat: t(catKey(category)) }))
  }

  function addItem(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    setError(null)
    const existing = items?.find((i) => !i.bought_at && nameKey(i.name) === nameKey(n))
    if (existing) {
      setStatus(t('alreadyOnList', { name: existing.name }))
      setName('')
      setQuantity('')
      return
    }
    const cat = newCategory === 'auto' ? categoryFor(n, overrides) : newCategory
    commit({ kind: 'add', opId: newId(), id: newId(), name: n, quantity: quantity.trim() || null, at: new Date().toISOString(), by: null })
    if (newCategory !== 'auto' && newCategory !== categoryFor(n, overrides)) saveCategory(n, newCategory)
    setStatus(`${t('added', { name: n })} · ${categoryById(cat)!.emoji} ${t(catKey(cat))}`)
    setName('')
    setQuantity('')
    setNewCategory('auto')
    nameInput.current?.focus()
    if (!suggestions.some((s) => s.toLowerCase() === n.toLowerCase())) updateCache({ suggestions: [...suggestions, n] })
  }

  function toggleBought(item: Item, bought: boolean) {
    setError(null)
    commit({ kind: 'bought', opId: newId(), id: item.id, bought, at: new Date().toISOString() })
    setStatus(t(bought ? 'markedBought' : 'markedNotBought', { name: item.name }))
  }

  function deleteItem(item: Item) {
    setError(null)
    commit({ kind: 'delete', opId: newId(), id: item.id })
    setStatus(t('deleted', { name: item.name }))
  }

  const toBuy = items?.filter((i) => !i.bought_at) ?? []
  const catOf = (i: Item) => categoryFor(i.name, overrides)
  const byCat = new Map<CategoryId, Item[]>()
  for (const item of toBuy) {
    const c = catOf(item)
    byCat.set(c, [...(byCat.get(c) ?? []), item])
  }
  const groups = CATEGORIES.filter((c) => byCat.has(c.id)).map((c) => ({ category: c, items: byCat.get(c.id)! }))
  const storeCount = (store: Store) => groups.filter((g) => g.category.store === store).reduce((n, g) => n + g.items.length, 0)
  const shown = groups.filter((g) => filter === 'all' || g.category.store === filter)
  const guess = name.trim() ? categoryFor(name, overrides) : null
  const bought = (items?.filter((i) => i.bought_at) ?? []).sort((a, b) => (b.bought_at! > a.bought_at! ? 1 : -1))

  return (
    <>
      <form className="add-form" onSubmit={addItem} aria-label={t('addItemForm')}>
        <label htmlFor="item-name" className="sr-only">
          {t('itemLabel')}
        </label>
        <input
          id="item-name"
          ref={nameInput}
          name="item"
          className="item-input"
          list="item-suggestions"
          autoComplete="off"
          placeholder={t('itemPlaceholder')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={200}
        />
        <datalist id="item-suggestions">
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <label htmlFor="item-quantity" className="sr-only">
          {t('quantityLabel')}
        </label>
        <input
          id="item-quantity"
          name="quantity"
          className="qty-input"
          autoComplete="off"
          placeholder={t('qtyPlaceholder')}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          maxLength={50}
        />
        <label htmlFor="item-category" className="sr-only">
          {t('categoryLabel')}
        </label>
        <select
          id="item-category"
          name="category"
          className="cat-select"
          value={newCategory}
          onChange={(e) => setNewCategory(isCategoryId(e.target.value) ? e.target.value : 'auto')}
        >
          <option value="auto">
            {guess ? t('categoryAuto', { cat: `${categoryById(guess)!.emoji} ${t(catKey(guess))}` }) : `✨ ${t('categoryAutoEmpty')}`}
          </option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji} {t(catKey(c.id))}
            </option>
          ))}
        </select>
        <button type="submit" className="primary add-button">
          <PlusIcon />
          <span>{t('add')}</span>
        </button>
      </form>

      <p role="status" aria-live="polite" className={status ? 'status show' : 'status'}>
        {status}
      </p>
      {error && <p role="alert" className="alert">{t('error', { msg: error })}</p>}
      {(offline || outbox.length > 0) && (
        <p className={offline ? 'sync-note offline' : 'sync-note'} role="status">
          {offline ? `📴 ${t('offlineNote')}` : `⏳ ${t('syncingNote', { n: outbox.length })}`}
        </p>
      )}

      {items === null ? (
        <p>{t('loading')}</p>
      ) : (
        <>
          <section aria-labelledby="to-buy-heading">
            <h2 id="to-buy-heading" className="section-title">
              {t('toBuy')} <span className="count-pill">{t('itemsCount', { n: toBuy.length })}</span>
            </h2>
            {toBuy.length === 0 ? (
              <div className="empty">
                <EmptyCart />
                <p className="empty-title">{t('emptyTitle')}</p>
                <p className="muted">{t('emptyText')}</p>
              </div>
            ) : (
              <>
                <div className="store-filter" role="group" aria-label={t('storeFilter')}>
                  {(['all', 'super', 'pharm'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={filter === f ? 'chip active' : 'chip'}
                      aria-pressed={filter === f}
                      onClick={() => setFilter(f)}
                    >
                      {f === 'all' ? t('storeAll') : f === 'super' ? `🛒 ${t('storeSuper')}` : `💊 ${t('storePharm')}`}
                      <span className="chip-count">{f === 'all' ? toBuy.length : storeCount(f)}</span>
                    </button>
                  ))}
                </div>
                <p className="muted cat-hint">{t('categoryHint')}</p>
                {shown.map(({ category, items: groupItems }) => (
                  <div key={category.id} className={`cat-group cat-${category.store}`}>
                    <h3 className="cat-title" id={`cat-${category.id}`}>
                      <span aria-hidden="true">{category.emoji}</span> {t(catKey(category.id))}
                      <span className="cat-count">{groupItems.length}</span>
                    </h3>
                    <ul className="items" aria-labelledby={`cat-${category.id}`}>
                      {groupItems.map((item) => (
                        <ItemRow
                          key={item.id}
                          item={item}
                          category={catOf(item)}
                          onCategory={changeCategory}
                          onToggle={toggleBought}
                          onDelete={deleteItem}
                        />
                      ))}
                    </ul>
                  </div>
                ))}
                {shown.length === 0 && <p className="muted empty-filter">{t('emptyTitle')}</p>}
              </>
            )}
          </section>

          {bought.length > 0 && (
            <details className="bought-section">
              <summary>
                <h2 id="bought-heading" className="section-title">
                  {t('boughtRecently')} <span className="count-pill muted-pill">{bought.length}</span>
                </h2>
              </summary>
              <ul className="items bought" aria-labelledby="bought-heading">
                {bought.map((item) => (
                  <ItemRow key={item.id} item={item} onToggle={toggleBought} onDelete={deleteItem} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </>
  )
}

type RowProps = {
  item: ViewItem
  category?: CategoryId
  onCategory?: (item: Item, category: CategoryId) => void
  onToggle: (item: Item, bought: boolean) => void
  onDelete: (item: Item) => void
}

function ItemRow({ item, category, onCategory, onToggle, onDelete }: RowProps) {
  const { t, ago } = useI18n()
  const id = `item-${item.id}`
  const isBought = Boolean(item.bought_at)
  const who = isBought ? item.bought_by_name : item.added_by_name
  const when = isBought ? item.bought_at! : item.created_at
  const meta = who ? t(isBought ? 'boughtBy' : 'addedBy', { name: who }) + ' · ' + ago(when) : ago(when)
  return (
    <li className="item">
      <input
        type="checkbox"
        id={id}
        className="check"
        checked={isBought}
        onChange={(e) => onToggle(item, e.target.checked)}
        aria-describedby={`${id}-meta`}
      />
      <label htmlFor={id} className="item-body">
        <span className="item-line">
          <span className="item-name" dir="auto">{item.name}</span>
          {item.quantity && <span className="qty-pill" dir="auto">{item.quantity}</span>}
        </span>
        <span className="meta" id={`${id}-meta`}>
          {who && <Avatar name={who} size={18} />}
          <span>{meta}</span>
          {item.pending && (
            <span className="pending-mark" title={t('pendingSync')} aria-label={t('pendingSync')}>
              ⏳
            </span>
          )}
        </span>
      </label>
      {category && onCategory && (
        <span className="cat-chip" title={t('changeCategory')}>
          <span aria-hidden="true">{categoryById(category)!.emoji}</span>
          <span className="cat-chip-caret" aria-hidden="true">▾</span>
          <select
            aria-label={t('categoryFor', { name: item.name })}
            value={category}
            onChange={(e) => isCategoryId(e.target.value) && onCategory(item, e.target.value)}
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {t(catKey(c.id))}
              </option>
            ))}
          </select>
        </span>
      )}
      <button
        type="button"
        className="delete"
        aria-label={t('deleteItem', { name: item.name })}
        onClick={() => onDelete(item)}
      >
        {t('delete')}
      </button>
    </li>
  )
}
