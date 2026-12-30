import { useState, type FormEvent } from 'react'
import { useI18n, type TKey } from '../lib/i18n'
import { useSharedTable } from '../lib/useSharedTable'
import { usePeople } from '../lib/usePeople'
import { missingTable } from '../lib/sharedTable'
import { parseISODate } from '../lib/calendar'
import { STATUSES, sortPackages, trackingUrl, type PackageStatus, type Pkg } from '../lib/packages'
import { Avatar, PlusIcon } from './ui'
import { SyncNote } from './SyncNote'

export function PackagesPage({ familyId, startNew = false }: { familyId: string; startNew?: boolean }) {
  const { t, lang } = useI18n()
  const packages = useSharedTable<Pkg>('packages', familyId)
  const people = usePeople(familyId)
  const [editing, setEditing] = useState<Pkg | 'new' | null>(startNew ? 'new' : null)
  const [status, setStatus] = useState('')
  const [showCollected, setShowCollected] = useState(false)

  const sorted = sortPackages(packages.rows)
  const active = sorted.filter((p) => p.status !== 'collected')
  const collected = sorted.filter((p) => p.status === 'collected')
  const names = [...new Set([...people, ...packages.rows.flatMap((p) => p.who)])]
  const fmtDate = (d: string) =>
    new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'numeric' }).format(parseISODate(d))

  function onSave(p: Pkg) {
    packages.save(p)
    setEditing(null)
    setStatus(t('savedName', { name: p.title }))
  }
  function onDelete(p: Pkg) {
    if (!confirm(t('confirmDelete', { name: p.title }))) return
    packages.remove(p.id)
    setEditing(null)
    setStatus(t('deletedName', { name: p.title }))
  }
  function collect(p: Pkg) {
    packages.save({ ...p, status: 'collected' })
    setStatus(`${t('status_collected')}: ${p.title}`)
  }

  const row = (p: Pkg) => (
    <PackageRow
      key={p.id}
      pkg={p}
      pending={packages.pending.has(p.id)}
      fmtDate={fmtDate}
      onOpen={() => setEditing(p)}
      onCollect={() => collect(p)}
      onCopied={() => setStatus(t('copied'))}
    />
  )

  return (
    <section aria-labelledby="pkg-heading">
      <div className="page-head">
        <h2 id="pkg-heading" className="page-title">
          📦 {t('pkgTitle')}
        </h2>
        {editing === null && (
          <button type="button" className="primary" onClick={() => setEditing('new')}>
            <PlusIcon /> <span>{t('pkgAdd')}</span>
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className={status ? 'status show' : 'status'}>
        {status}
      </p>
      {packages.error && (
        <p role="alert" className="alert">
          {missingTable(packages.error) ? t('needsUpdate') : t('error', { msg: packages.error })}
        </p>
      )}
      <SyncNote offline={packages.offline} waiting={packages.waiting} />

      {editing !== null && (
        <PackageForm
          familyId={familyId}
          pkg={editing === 'new' ? null : editing}
          names={names}
          onSave={onSave}
          onCancel={() => setEditing(null)}
          onDelete={onDelete}
        />
      )}

      {!packages.loaded ? (
        <p className="loading">{t('loading')}</p>
      ) : packages.rows.length === 0 ? (
        editing === null && (
          <div className="empty">
            <p className="empty-title">{t('pkgEmpty')}</p>
            <p className="muted">{t('pkgEmptyText')}</p>
          </div>
        )
      ) : (
        <>
          {active.length > 0 ? <ul className="items packages">{active.map(row)}</ul> : <p className="muted empty-filter">{t('pkgEmpty')}</p>}
          {collected.length > 0 && (
            <>
              <button type="button" className="link-button small" aria-expanded={showCollected} onClick={() => setShowCollected(!showCollected)}>
                {showCollected ? '▾' : '▸'} {t('showCollected', { n: collected.length })}
              </button>
              {showCollected && <ul className="items packages collected">{collected.map(row)}</ul>}
            </>
          )}
        </>
      )}
    </section>
  )
}

type RowProps = {
  pkg: Pkg
  pending: boolean
  fmtDate: (d: string) => string
  onOpen: () => void
  onCollect: () => void
  onCopied: () => void
}

function PackageRow({ pkg: p, pending, fmtDate, onOpen, onCollect, onCopied }: RowProps) {
  const { t } = useI18n()
  const url = trackingUrl(p.tracking_number)
  const copy = () => {
    if (!p.tracking_number) return
    navigator.clipboard?.writeText(p.tracking_number).then(onCopied, () => undefined)
  }
  return (
    <li className={`item pkg status-${p.status}`}>
      <button type="button" className="event-open" onClick={onOpen} aria-label={t('editPackage', { name: p.title })}>
        <span className="pkg-icon" aria-hidden="true">
          {p.status === 'arrived' ? '📬' : p.status === 'collected' ? '✅' : p.status === 'shipped' ? '🚚' : '🛍️'}
        </span>
        <span className="event-body">
          <span className="item-name" dir="auto">
            {p.title}
            <span className={`status-pill s-${p.status}`}>{t(`status_${p.status}` as TKey)}</span>
          </span>
          <span className="meta">
            {p.sender && <span dir="auto">{p.sender}</span>}
            {p.carrier && <span dir="auto">🚚 {p.carrier}</span>}
            {p.expected_on && p.status !== 'collected' && <span>📅 {t('expectedShort', { date: fmtDate(p.expected_on) })}</span>}
            {p.who.map((w) => (
              <span key={w} className="who">
                <Avatar name={w} size={16} /> {w}
              </span>
            ))}
            {pending && <span className="pending-mark" aria-label={t('pendingSync')}>⏳</span>}
          </span>
          {p.pickup_location && <span className="event-notes" dir="auto">📍 {p.pickup_location}</span>}
          {p.notes && <span className="event-notes" dir="auto">{p.notes}</span>}
        </span>
        {p.pickup_code && p.status !== 'collected' && (
          <span className="pickup-code" aria-label={`${t('pCode')}: ${p.pickup_code}`}>
            <span className="muted">{t('pCode')}</span>
            <strong dir="ltr">{p.pickup_code}</strong>
          </span>
        )}
      </button>
      {(p.tracking_number || p.status !== 'collected') && (
        <div className="pkg-actions">
          {p.tracking_number && (
            <>
              <button type="button" className="link-button small mono" dir="ltr" onClick={copy} aria-label={`${t('copyNumber')} ${p.tracking_number}`}>
                📋 {p.tracking_number}
              </button>
              {url && (
                <a className="link-button small" href={url} target="_blank" rel="noopener noreferrer">
                  🔎 {t('track')}
                </a>
              )}
            </>
          )}
          {p.status !== 'collected' && (
            <button type="button" className="chip collect" onClick={onCollect} aria-label={t('markCollectedName', { name: p.title })}>
              {t('markCollected')}
            </button>
          )}
        </div>
      )}
    </li>
  )
}

type FormProps = {
  familyId: string
  pkg: Pkg | null
  names: string[]
  onSave: (p: Pkg) => void
  onCancel: () => void
  onDelete: (p: Pkg) => void
}

function PackageForm({ familyId, pkg, names, onSave, onCancel, onDelete }: FormProps) {
  const { t } = useI18n()
  const [title, setTitle] = useState(pkg?.title ?? '')
  const [sender, setSender] = useState(pkg?.sender ?? '')
  const [carrier, setCarrier] = useState(pkg?.carrier ?? '')
  const [tracking, setTracking] = useState(pkg?.tracking_number ?? '')
  const [pickup, setPickup] = useState(pkg?.pickup_location ?? '')
  const [code, setCode] = useState(pkg?.pickup_code ?? '')
  const [expected, setExpected] = useState(pkg?.expected_on ?? '')
  const [who, setWho] = useState<string[]>(pkg?.who ?? [])
  const [status, setStatus] = useState<PackageStatus>(pkg?.status ?? 'ordered')
  const [notes, setNotes] = useState(pkg?.notes ?? '')
  const opt = (s: string) => s.trim() || null

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    onSave({
      id: pkg?.id ?? crypto.randomUUID(),
      family_id: familyId,
      title: title.trim(),
      sender: opt(sender),
      carrier: opt(carrier),
      tracking_number: opt(tracking.replace(/\s+/g, '')),
      pickup_location: opt(pickup),
      pickup_code: opt(code),
      expected_on: expected || null,
      who,
      status,
      notes: opt(notes),
    })
  }
  const toggleWho = (n: string) => setWho((w) => (w.includes(n) ? w.filter((x) => x !== n) : [...w, n]))

  return (
    <form className="card form-card" onSubmit={submit} aria-label={pkg ? t('pkgFormEdit') : t('pkgFormNew')}>
      <h3 className="form-title">{pkg ? t('pkgFormEdit') : t('pkgFormNew')}</h3>
      <label>
        {t('pTitle')}
        <input aria-label={t('pTitle')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('pTitlePh')} required maxLength={200} dir="auto" />
      </label>
      <div className="form-row">
        <label>
          {t('pSender')}
          <input aria-label={t('pSender')} value={sender} onChange={(e) => setSender(e.target.value)} placeholder={t('pSenderPh')} maxLength={200} dir="auto" />
        </label>
        <label>
          {t('pCarrier')}
          <input aria-label={t('pCarrier')} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder={t('pCarrierPh')} maxLength={100} dir="auto" list="carriers" />
          <datalist id="carriers">
            {['דואר ישראל', 'UPS', 'DHL', 'FedEx', 'צ׳יטה', 'HFD', 'Done', 'בוקסיט', 'Cainiao'].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
      </div>
      <label>
        {t('pTracking')}
        <input aria-label={t('pTracking')} value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={100} dir="ltr" autoCapitalize="characters" />
      </label>
      <div className="form-row">
        <label>
          {t('pStatus')}
          <select aria-label={t('pStatus')} value={status} onChange={(e) => setStatus(e.target.value as PackageStatus)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`status_${s}` as TKey)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('pExpected')}
          <input aria-label={t('pExpected')} type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
        </label>
      </div>
      <div className="form-row">
        <label>
          {t('pPickup')}
          <input aria-label={t('pPickup')} value={pickup} onChange={(e) => setPickup(e.target.value)} placeholder={t('pPickupPh')} maxLength={300} dir="auto" />
        </label>
        <label>
          {t('pCode')}
          <input aria-label={t('pCode')} value={code} onChange={(e) => setCode(e.target.value)} maxLength={50} dir="ltr" />
        </label>
      </div>
      {names.length > 0 && (
        <fieldset className="who-field">
          <legend>{t('evWho')}</legend>
          <div className="store-filter">
            {names.map((n) => (
              <button key={n} type="button" className={who.includes(n) ? 'chip active' : 'chip'} aria-pressed={who.includes(n)} onClick={() => toggleWho(n)}>
                <Avatar name={n} size={18} /> {n}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <label>
        {t('evNotes')}
        <textarea aria-label={t('evNotes')} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} dir="auto" />
      </label>
      <div className="form-actions">
        <button type="submit" className="primary">
          {t('save')}
        </button>
        <button type="button" onClick={onCancel}>
          {t('cancel')}
        </button>
        {pkg && (
          <button type="button" className="delete danger-text" onClick={() => onDelete(pkg)}>
            {t('deletePackage')}
          </button>
        )}
      </div>
    </form>
  )
}
