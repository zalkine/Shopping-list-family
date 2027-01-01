import { useState, type FormEvent } from 'react'
import { useI18n } from '../lib/i18n'
import { useSharedTable } from '../lib/useSharedTable'
import { addToShoppingList } from '../lib/remote'
import { ingredientToItem } from '../lib/ingredients'
import type { Row } from '../lib/sharedTable'
import { PlusIcon } from './ui'
import { recipeCounts } from '../lib/recipeCounts'
import { SyncNote } from './SyncNote'
import { missingTable } from '../lib/sharedTable'

export type Recipe = Row & {
  title: string
  ingredients: string
  steps: string
  servings: string | null
  minutes: number | null
  tags: string[]
  source_url: string | null
  created_by_name?: string | null
}

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean)
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0591-\u05C7\u0300-\u036f]/g, '')

export function RecipesPage({ familyId, onOpenList, startNew = false }: { familyId: string; onOpenList: () => void; startNew?: boolean }) {
  const { t } = useI18n()
  const recipes = useSharedTable<Recipe>('recipes', familyId)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Recipe | 'new' | null>(startNew ? 'new' : null)
  const [status, setStatus] = useState('')

  const open = recipes.rows.find((r) => r.id === openId) ?? null
  const counts = recipeCounts(recipes.rows)
  const UNTAGGED = '\u0000untagged'
  const q = norm(query.trim())
  const shown = recipes.rows
    .filter((r) => !tag || (tag === UNTAGGED ? r.tags.length === 0 : r.tags.includes(tag)))
    .filter((r) => !q || norm(`${r.title} ${r.ingredients} ${r.tags.join(' ')}`).includes(q))
    .sort((a, b) => a.title.localeCompare(b.title))

  function onSave(r: Recipe) {
    recipes.save(r)
    setEditing(null)
    setOpenId(r.id)
    setStatus(t('savedName', { name: r.title }))
  }
  function onDelete(r: Recipe) {
    if (!confirm(t('confirmDelete', { name: r.title }))) return
    recipes.remove(r.id)
    setEditing(null)
    setOpenId(null)
    setStatus(t('deletedName', { name: r.title }))
  }

  const header = (
    <>
      <p role="status" aria-live="polite" className={status ? 'status show' : 'status'}>
        {status}
      </p>
      {recipes.error && (
        <p role="alert" className="alert">
          {missingTable(recipes.error) ? t('needsUpdate') : t('error', { msg: recipes.error })}
        </p>
      )}
      <SyncNote offline={recipes.offline} waiting={recipes.waiting} />
    </>
  )

  if (editing !== null) {
    return (
      <section>
        {header}
        <RecipeForm
          familyId={familyId}
          recipe={editing === 'new' ? null : editing}
          onSave={onSave}
          onCancel={() => setEditing(null)}
          onDelete={onDelete}
        />
      </section>
    )
  }

  if (open) {
    return (
      <section>
        <button type="button" className="link-button small" onClick={() => setOpenId(null)}>
          ← {t('backToRecipes')}
        </button>
        {header}
        <RecipeView
          familyId={familyId}
          recipe={open}
          pending={recipes.pending.has(open.id)}
          onEdit={() => setEditing(open)}
          onStatus={setStatus}
          onOpenList={onOpenList}
        />
      </section>
    )
  }

  return (
    <section aria-labelledby="recipes-heading">
      <div className="page-head">
        <h2 id="recipes-heading" className="page-title">
          🍲 {t('recipesTitle')}
        </h2>
        <button type="button" className="primary" onClick={() => setEditing('new')}>
          <PlusIcon /> <span>{t('recipeAdd')}</span>
        </button>
      </div>
      {header}
      {recipes.rows.length > 0 && (
        <>
          <label htmlFor="recipe-search" className="sr-only">
            {t('recipeSearch')}
          </label>
          <input
            id="recipe-search"
            type="search"
            className="search-input"
            placeholder={`🔍 ${t('recipeSearch')}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            dir="auto"
          />
          <p className="recipe-total" aria-live="polite">
            {t('recipesTotal', { n: counts.total })}
            {(tag || q) && shown.length !== counts.total ? ` · ${t('recipesShown', { n: shown.length })}` : ''}
          </p>
          {counts.tags.length > 0 && (
            <div className="store-filter" role="group" aria-label={t('rTags')}>
              {([[null, counts.total], ...counts.tags, ...(counts.untagged ? [[UNTAGGED, counts.untagged]] : [])] as [string | null, number][]).map(
                ([g, n]) => {
                  const label = g === null ? t('allTags') : g === UNTAGGED ? t('untagged') : g
                  return (
                    <button
                      key={g ?? '*'}
                      type="button"
                      className={tag === g ? 'chip active' : 'chip'}
                      aria-pressed={tag === g}
                      aria-label={t('tagCount', { name: label, n })}
                      onClick={() => setTag(g)}
                    >
                      {label} <span className="count-badge">{n}</span>
                    </button>
                  )
                },
              )}
            </div>
          )}
        </>
      )}

      {!recipes.loaded ? (
        <p className="loading">{t('loading')}</p>
      ) : recipes.rows.length === 0 ? (
        <div className="empty">
          <p className="empty-title">{t('recipesEmpty')}</p>
          <p className="muted">{t('recipesEmptyText')}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="muted empty-filter">{t('recipesNoMatch')}</p>
      ) : (
        <ul className="items recipes">
          {shown.map((r) => (
            <li key={r.id} className="item">
              <button type="button" className="event-open" onClick={() => setOpenId(r.id)} aria-label={t('openRecipe', { name: r.title })}>
                <span className="event-body">
                  <span className="item-name" dir="auto">
                    {r.title}
                  </span>
                  <span className="meta">
                    {r.minutes != null && <span>⏱️ {t('minutesShort', { n: r.minutes })}</span>}
                    {r.servings && <span>🍽️ {t('servingsShort', { n: r.servings })}</span>}
                    <span>🧺 {lines(r.ingredients).length}</span>
                    {r.tags.map((g) => (
                      <span key={g} className="tag">
                        {g}
                      </span>
                    ))}
                    {recipes.pending.has(r.id) && <span className="pending-mark">⏳</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type ViewProps = {
  familyId: string
  recipe: Recipe
  pending: boolean
  onEdit: () => void
  onStatus: (s: string) => void
  onOpenList: () => void
}

function RecipeView({ familyId, recipe, pending, onEdit, onStatus, onOpenList }: ViewProps) {
  const { t } = useI18n()
  const ingredients = lines(recipe.ingredients)
  const [picked, setPicked] = useState<Set<number>>(() => new Set(ingredients.map((_, i) => i)))
  const [result, setResult] = useState<{ added: string[]; skipped: string[] } | null>(null)

  function addPicked() {
    const r = addToShoppingList(familyId, ingredients.filter((_, i) => picked.has(i)))
    setResult(r)
    onStatus('')
  }

  return (
    <article className="recipe">
      <div className="page-head">
        <h2 className="page-title" dir="auto">
          {recipe.title} {pending && <span className="pending-mark">⏳</span>}
        </h2>
        <button type="button" onClick={onEdit}>
          ✏️ {t('editRecipe')}
        </button>
      </div>
      <p className="meta recipe-meta">
        {recipe.minutes != null && <span>⏱️ {t('minutesShort', { n: recipe.minutes })}</span>}
        {recipe.servings && <span>🍽️ {t('servingsShort', { n: recipe.servings })}</span>}
        {recipe.created_by_name && <span>{t('byName', { name: recipe.created_by_name })}</span>}
        {recipe.source_url && (
          <a href={recipe.source_url} target="_blank" rel="noopener noreferrer">
            🔗 {t('openSource')}
          </a>
        )}
      </p>

      {ingredients.length > 0 && (
        <section className="card">
          <div className="page-head">
            <h3 className="form-title">{t('ingredientsHeading')}</h3>
            <button
              type="button"
              className="link-button small"
              onClick={() => setPicked(picked.size === ingredients.length ? new Set() : new Set(ingredients.map((_, i) => i)))}
            >
              {picked.size === ingredients.length ? t('selectNone') : t('selectAll')}
            </button>
          </div>
          <ul className="ingredients">
            {ingredients.map((line, i) => {
              const id = `ing-${i}`
              const { name } = ingredientToItem(line)
              return (
                <li key={i}>
                  <input
                    id={id}
                    type="checkbox"
                    className="check small"
                    checked={picked.has(i)}
                    aria-label={t('ingredientFor', { name })}
                    onChange={() => setPicked((p) => {
                      const next = new Set(p)
                      if (next.has(i)) next.delete(i)
                      else next.add(i)
                      return next
                    })}
                  />
                  <label htmlFor={id} dir="auto">
                    {line}
                  </label>
                </li>
              )
            })}
          </ul>
          <button type="button" className="primary wide" disabled={picked.size === 0} onClick={addPicked}>
            🛒 {t('addIngredients', { n: picked.size })}
          </button>
          {result && (
            <p className="muted small-note" role="status">
              {result.added.length > 0 && <>{t('ingredientsAdded', { names: result.added.join(', ') })}. </>}
              {result.skipped.length > 0 && <>{t('ingredientsSkipped', { names: result.skipped.join(', ') })}. </>}
              <button type="button" className="link-button small" onClick={onOpenList}>
                {t('tabList')} →
              </button>
            </p>
          )}
        </section>
      )}

      {recipe.steps.trim() && (
        <section className="card">
          <h3 className="form-title">{t('stepsHeading')}</h3>
          <div className="steps" dir="auto">
            {recipe.steps}
          </div>
        </section>
      )}
    </article>
  )
}

type FormProps = {
  familyId: string
  recipe: Recipe | null
  onSave: (r: Recipe) => void
  onCancel: () => void
  onDelete: (r: Recipe) => void
}

function RecipeForm({ familyId, recipe, onSave, onCancel, onDelete }: FormProps) {
  const { t } = useI18n()
  const [title, setTitle] = useState(recipe?.title ?? '')
  const [ingredients, setIngredients] = useState(recipe?.ingredients ?? '')
  const [steps, setSteps] = useState(recipe?.steps ?? '')
  const [servings, setServings] = useState(recipe?.servings ?? '')
  const [minutes, setMinutes] = useState(recipe?.minutes != null ? String(recipe.minutes) : '')
  const [tags, setTags] = useState(recipe?.tags.join(', ') ?? '')
  const [source, setSource] = useState(recipe?.source_url ?? '')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const mins = parseInt(minutes, 10)
    const url = source.trim()
    onSave({
      id: recipe?.id ?? crypto.randomUUID(),
      family_id: familyId,
      title: title.trim(),
      ingredients: lines(ingredients).join('\n'),
      steps: steps.trim(),
      servings: servings.trim() || null,
      minutes: Number.isFinite(mins) && mins >= 0 ? mins : null,
      tags: [...new Set(tags.split(/[,،]/).map((x) => x.trim()).filter(Boolean))],
      source_url: url ? (/^https?:\/\//i.test(url) ? url : `https://${url}`) : null,
    })
  }

  return (
    <form className="card form-card" onSubmit={submit} aria-label={recipe ? t('recipeFormEdit') : t('recipeFormNew')}>
      <h3 className="form-title">{recipe ? t('recipeFormEdit') : t('recipeFormNew')}</h3>
      <label>
        {t('rTitle')}
        <input aria-label={t('rTitle')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('rTitlePh')} required maxLength={200} dir="auto" />
      </label>
      <label>
        {t('rIngredients')}
        <textarea aria-label={t('rIngredients')} value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder={t('rIngredientsPh')} rows={6} maxLength={5000} dir="auto" />
      </label>
      <label>
        {t('rSteps')}
        <textarea aria-label={t('rSteps')} value={steps} onChange={(e) => setSteps(e.target.value)} rows={7} maxLength={20000} dir="auto" />
      </label>
      <div className="form-row">
        <label>
          {t('rMinutes')}
          <input aria-label={t('rMinutes')} type="number" inputMode="numeric" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        <label>
          {t('rServings')}
          <input aria-label={t('rServings')} value={servings} onChange={(e) => setServings(e.target.value)} maxLength={50} />
        </label>
      </div>
      <label>
        {t('rTags')}
        <input aria-label={t('rTags')} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('rTagsPh')} dir="auto" />
      </label>
      <label>
        {t('rSource')}
        <input aria-label={t('rSource')} type="text" inputMode="url" value={source} onChange={(e) => setSource(e.target.value)} maxLength={1000} dir="ltr" placeholder="https://" />
      </label>
      <div className="form-actions">
        <button type="submit" className="primary">
          {t('save')}
        </button>
        <button type="button" onClick={onCancel}>
          {t('cancel')}
        </button>
        {recipe && (
          <button type="button" className="delete danger-text" onClick={() => onDelete(recipe)}>
            {t('deleteRecipe')}
          </button>
        )}
      </div>
    </form>
  )
}
