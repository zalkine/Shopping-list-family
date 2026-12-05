import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { errorText, supabase, type Item } from '../lib/supabase'
import { useI18n } from '../lib/i18n'

// Bought items stay visible (to undo mistakes) for this long.
const BOUGHT_VISIBLE_HOURS = 12

export function ShoppingList({ familyId }: { familyId: string }) {
  const { t } = useI18n()
  const [listId, setListId] = useState<string | null>(null)
  const [items, setItems] = useState<Item[] | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const nameInput = useRef<HTMLInputElement>(null)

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

    // Live updates from other family members.
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(loadItems, 150)
    }
    const channel = supabase
      .channel(`items-${familyId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `family_id=eq.${familyId}` }, refresh)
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
  }, [familyId, loadItems, loadSuggestions])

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
    setStatus(t('added', { name: n }))
    setName('')
    setQuantity('')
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
  const bought = (items?.filter((i) => i.bought_at) ?? []).sort((a, b) => (b.bought_at! > a.bought_at! ? 1 : -1))

  return (
    <>
      <form className="card add-form" onSubmit={addItem} aria-label={t('addItemForm')}>
        <div className="field grow">
          <label htmlFor="item-name">{t('itemLabel')}</label>
          <input
            id="item-name"
            ref={nameInput}
            name="item"
            list="item-suggestions"
            autoComplete="off"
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
        </div>
        <div className="field qty">
          <label htmlFor="item-quantity">{t('quantityLabel')}</label>
          <input
            id="item-quantity"
            name="quantity"
            autoComplete="off"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            maxLength={50}
          />
        </div>
        <button type="submit" className="primary" disabled={!listId}>
          {t('add')}
        </button>
      </form>

      <p role="status" aria-live="polite" className="status">
        {status}
      </p>
      {error && <p role="alert">{t('error', { msg: error })}</p>}

      {items === null ? (
        <p>{t('loading')}</p>
      ) : (
        <>
          <section className="card" aria-labelledby="to-buy-heading">
            <h2 id="to-buy-heading">
              {t('toBuy')} <span className="count">({t('itemsCount', { n: toBuy.length })})</span>
            </h2>
            {toBuy.length === 0 ? (
              <p className="muted">{t('nothingToBuy')}</p>
            ) : (
              <ul className="items" aria-labelledby="to-buy-heading">
                {toBuy.map((item) => (
                  <ItemRow key={item.id} item={item} onToggle={toggleBought} onDelete={deleteItem} />
                ))}
              </ul>
            )}
          </section>

          {bought.length > 0 && (
            <section className="card" aria-labelledby="bought-heading">
              <h2 id="bought-heading">{t('boughtRecently')}</h2>
              <ul className="items bought" aria-labelledby="bought-heading">
                {bought.map((item) => (
                  <ItemRow key={item.id} item={item} onToggle={toggleBought} onDelete={deleteItem} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  )
}

type RowProps = {
  item: Item
  onToggle: (item: Item, bought: boolean) => void
  onDelete: (item: Item) => void
}

function ItemRow({ item, onToggle, onDelete }: RowProps) {
  const { t } = useI18n()
  const id = `item-${item.id}`
  const isBought = Boolean(item.bought_at)
  const meta = isBought
    ? item.bought_by_name && t('boughtBy', { name: item.bought_by_name })
    : item.added_by_name && t('addedBy', { name: item.added_by_name })
  return (
    <li>
      <input
        type="checkbox"
        id={id}
        checked={isBought}
        onChange={(e) => onToggle(item, e.target.checked)}
        aria-describedby={meta ? `${id}-meta` : undefined}
      />
      <label htmlFor={id}>
        <span className="item-name">{item.name}</span>
        {item.quantity && <span className="qty-badge"> × {item.quantity}</span>}
        {meta && (
          <span className="meta" id={`${id}-meta`}>
            {meta}
          </span>
        )}
      </label>
      <button type="button" className="delete" aria-label={t('deleteItem', { name: item.name })} onClick={() => onDelete(item)}>
        {t('delete')}
      </button>
    </li>
  )
}
