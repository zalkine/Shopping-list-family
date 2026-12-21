import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { errorText, supabase, type Item } from '../lib/supabase'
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

// Bought items stay visible (to undo mistakes) for this long.
const BOUGHT_VISIBLE_HOURS = 12

type StoreFilter = 'all' | Store
const FILTER_KEY = 'store-filter'
const catKey = (id: CategoryId) => `cat_${id}` as TKey

export function ShoppingList({ familyId }: { familyId: string }) {
  const { t } = useI18n()
  const [listId, setListId] = useState<string | null>(null)
  const [items, setItems] = useState<Item[] | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [overrides, setOverrides] = useState<Map<string, string>>(new Map())
  const [overridesOk, setOverridesOk] = useState(true)
  const [newCategory, setNewCategory] = useState<'auto' | CategoryId>('auto')
  const [filter, setFilter] = useState<StoreFilter>(() => {
    const saved = localStorage.getItem(FILTER_KEY)
    return saved === 'super' || saved === 'pharm' ? saved : 'all'
  })
  const nameInput = useRef<HTMLInputElement>(null)

  const loadOverrides = useCallback(async () => {
    const { data, error } = await supabase
      .from('category_overrides')
      .select('name_key, category')
      .eq('family_id', familyId)
    if (error) {
      // Table not created yet (migration 0003 not run): automatic categories still work.
      setOverridesOk(false)
      return
    }
    setOverridesOk(true)
    setOverrides(new Map((data as { name_key: string; category: string }[]).map((r) => [r.name_key, r.category])))
  }, [familyId])

  const loadItems = useCallback(async () => {
    const since = new Date(Date.now() - BOUGHT_VISIBLE_HOURS * 3600_000).toISOString()
    const { data, error } = await supabase
      .from('items')
      .select('*')
      .eq('family_id', familyId)
      .or(`bought_at.is.null,bought_at.gte.${since}`)
      .order('created_at', { ascending: true })
    if (error) setError(errorText(error))
    else setItems(data as Item[])
  }, [familyId])

  const loadSuggestions = useCallback(async () => {
    const { data } = await supabase.rpc('item_suggestions', { p_limit: 300 })
    if (data) setSuggestions((data as { name: string }[]).map((r) => r.name))
  }, [])

  useEffect(() => {
    supabase
      .from('lists')
      .select('id')
      .eq('family_id', familyId)
      .order('created_at')
      .limit(1)
      .single()
      .then(({ data, error }) => {
        if (error) setError(errorText(error))
        else setListId(data.id as string)
      })
    loadItems()
    loadSuggestions()
    loadOverrides()

    // Live updates from other family members.
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(loadItems, 150)
    }
    const channel = supabase
      .channel(`items-${familyId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `family_id=eq.${familyId}` }, refresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'category_overrides', filter: `family_id=eq.${familyId}` },
        () => loadOverrides(),
      )
      .subscribe()
    const onVisible = () => document.visibilityState === 'visible' && loadItems()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', loadItems)
    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', loadItems)
    }
  }, [familyId, loadItems, loadSuggestions, loadOverrides])

  useEffect(() => localStorage.setItem(FILTER_KEY, filter), [filter])

  /** Saves the family's category choice for this item name (or clears it if it matches the guess). */
  async function saveCategory(itemName: string, category: CategoryId): Promise<boolean> {
    const key = nameKey(itemName)
    if (!key) return true
    const isGuess = category === guessCategory(itemName)
    setOverrides((m) => {
      const next = new Map(m)
      if (isGuess) next.delete(key)
      else next.set(key, category)
      return next
    })
    const { error } = isGuess
      ? await supabase.from('category_overrides').delete().eq('family_id', familyId).eq('name_key', key)
      : await supabase
          .from('category_overrides')
          .upsert({ family_id: familyId, name_key: key, category, updated_at: new Date().toISOString() })
    if (error) {
      setError(overridesOk ? errorText(error) : t('categoriesUnavailable'))
      loadOverrides()
      return false
    }
    return true
  }

  async function changeCategory(item: Item, category: CategoryId) {
    setError(null)
    if (await saveCategory(item.name, category)) {
      setStatus(t('movedTo', { name: item.name, cat: t(catKey(category)) }))
    }
  }

  async function addItem(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n || !listId) return
    setError(null)
    const existing = items?.find((i) => !i.bought_at && i.name.toLowerCase() === n.toLowerCase())
    if (existing) {
      setStatus(t('alreadyOnList', { name: existing.name }))
      setName('')
      setQuantity('')
      return
    }
    const { error } = await supabase
      .from('items')
      .insert({ list_id: listId, family_id: familyId, name: n, quantity: quantity.trim() || null })
    if (error) {
      setError(errorText(error))
      return
    }
    if (newCategory !== 'auto' && newCategory !== categoryFor(n, overrides)) await saveCategory(n, newCategory)
    const cat = newCategory === 'auto' ? categoryFor(n, overrides) : newCategory
    setStatus(`${t('added', { name: n })} · ${categoryById(cat)!.emoji} ${t(catKey(cat))}`)
    setName('')
    setQuantity('')
    setNewCategory('auto')
    nameInput.current?.focus()
    loadItems()
    if (!suggestions.some((s) => s.toLowerCase() === n.toLowerCase())) setSuggestions((s) => [...s, n])
  }

  async function toggleBought(item: Item, bought: boolean) {
    setError(null)
    setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, bought_at: bought ? new Date().toISOString() : null } : i)) ?? null)
    const { error } = await supabase
      .from('items')
      .update({ bought_at: bought ? new Date().toISOString() : null })
      .eq('id', item.id)
    if (error) setError(errorText(error))
    else setStatus(t(bought ? 'markedBought' : 'markedNotBought', { name: item.name }))
    loadItems()
  }

  async function deleteItem(item: Item) {
    setError(null)
    setItems((list) => list?.filter((i) => i.id !== item.id) ?? null)
    const { error } = await supabase.from('items').delete().eq('id', item.id)
    if (error) setError(errorText(error))
    else setStatus(t('deleted', { name: item.name }))
    loadItems()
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
        <button type="submit" className="primary add-button" disabled={!listId}>
          <PlusIcon />
          <span>{t('add')}</span>
        </button>
      </form>

      <p role="status" aria-live="polite" className={status ? 'status show' : 'status'}>
        {status}
      </p>
      {error && <p role="alert" className="alert">{t('error', { msg: error })}</p>}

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
  item: Item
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
