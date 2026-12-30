import { useState, type FormEvent } from 'react'
import { useI18n, type TKey } from '../lib/i18n'
import { useSharedTable } from '../lib/useSharedTable'
import { usePeople } from '../lib/usePeople'
import {
  addDays,
  byDay,
  occurrences,
  parseISODate,
  shortTime,
  today,
  yearsSince,
  type CalEvent,
  type Occurrence,
  type Repeat,
} from '../lib/calendar'
import { Avatar, PlusIcon } from './ui'
import { SyncNote } from './SyncNote'
import { missingTable } from '../lib/sharedTable'

const WINDOW_DAYS = 60
const REPEATS: Repeat[] = ['none', 'weekly', 'monthly', 'yearly']

export function CalendarPage({ familyId, startNew = false }: { familyId: string; startNew?: boolean }) {
  const { t, lang } = useI18n()
  const events = useSharedTable<CalEvent>('events', familyId)
  const people = usePeople(familyId)
  const [from, setFrom] = useState(today)
  const [days, setDays] = useState(WINDOW_DAYS)
  const [person, setPerson] = useState<string | null>(null)
  const [editing, setEditing] = useState<CalEvent | 'new' | null>(startNew ? 'new' : null)
  const [status, setStatus] = useState('')

  const to = addDays(from, days)
  const list = occurrences(events.rows, from, to).filter(
    (o) => !person || o.event.who.length === 0 || o.event.who.includes(person),
  )
  const groups = byDay(list)
  const names = [...new Set([...people, ...events.rows.flatMap((e) => e.who)])]

  const dayLabel = (date: string) => {
    const d = parseISODate(date)
    const fmt = new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'numeric' })
    const prefix = date === today() ? t('today') : date === addDays(today(), 1) ? t('tomorrow') : null
    return prefix ? `${prefix} · ${fmt.format(d)}` : fmt.format(d)
  }

  function onSave(e: CalEvent) {
    events.save(e)
    setEditing(null)
    setStatus(t('savedName', { name: e.title }))
  }
  function onDelete(e: CalEvent) {
    if (!confirm(t('confirmDelete', { name: e.title }))) return
    events.remove(e.id)
    setEditing(null)
    setStatus(t('deletedName', { name: e.title }))
  }

  return (
    <section aria-labelledby="cal-heading">
      <div className="page-head">
        <h2 id="cal-heading" className="page-title">
          🗓️ {t('calTitle')}
        </h2>
        {editing === null && (
          <button type="button" className="primary" onClick={() => setEditing('new')}>
            <PlusIcon /> <span>{t('calAdd')}</span>
          </button>
        )}
      </div>

      <p role="status" aria-live="polite" className={status ? 'status show' : 'status'}>
        {status}
      </p>
      {events.error && <p role="alert" className="alert">{missingTable(events.error) ? t('needsUpdate') : t('error', { msg: events.error })}</p>}
      <SyncNote offline={events.offline} waiting={events.waiting} />

      {editing !== null && (
        <EventForm
          familyId={familyId}
          event={editing === 'new' ? null : editing}
          names={names}
          defaultDate={from}
          onSave={onSave}
          onCancel={() => setEditing(null)}
          onDelete={onDelete}
        />
      )}

      {names.length > 0 && (
        <div className="store-filter" role="group" aria-label={t('personFilter')}>
          {[null, ...names].map((n) => (
            <button
              key={n ?? '*'}
              type="button"
              className={person === n ? 'chip active' : 'chip'}
              aria-pressed={person === n}
              onClick={() => setPerson(n)}
            >
              {n ? <Avatar name={n} size={18} /> : null}
              {n ?? t('everyone')}
            </button>
          ))}
        </div>
      )}

      <button type="button" className="link-button small" onClick={() => { setFrom(addDays(from, -30)); setDays(days + 30) }}>
        ↑ {t('calEarlier')}
      </button>

      {!events.loaded ? (
        <p className="loading">{t('loading')}</p>
      ) : groups.length === 0 ? (
        <div className="empty">
          <p className="empty-title">{t('calEmpty')}</p>
          <p className="muted">{t('calEmptyText')}</p>
        </div>
      ) : (
        groups.map(([date, occ]) => (
          <div key={date} className={date === today() ? 'day-group is-today' : 'day-group'}>
            <h3 className="cat-title">{dayLabel(date)}</h3>
            <ul className="items events">
              {occ.map((o) => (
                <EventRow key={o.event.id + o.date} occ={o} pending={events.pending.has(o.event.id)} onOpen={() => setEditing(o.event)} />
              ))}
            </ul>
          </div>
        ))
      )}

      <button type="button" className="link-button small" onClick={() => setDays(days + WINDOW_DAYS)}>
        ↓ {t('calMore')}
      </button>
    </section>
  )
}

function EventRow({ occ, pending, onOpen }: { occ: Occurrence; pending: boolean; onOpen: () => void }) {
  const { t } = useI18n()
  const e = occ.event
  const start = shortTime(e.start_time)
  const end = shortTime(e.end_time)
  const age = yearsSince(e, occ.date)
  return (
    <li className="item event">
      <button type="button" className="event-open" onClick={onOpen} aria-label={t('editEvent', { name: e.title })}>
        <span className="event-time">
          {start ? (
            <>
              <strong>{start}</strong>
              {end && <span className="muted">{end}</span>}
            </>
          ) : (
            <span className="muted">{t('allDay')}</span>
          )}
        </span>
        <span className="event-body">
          <span className="item-name" dir="auto">
            {e.title}
            {age ? <span className="qty-pill">{t('turns', { n: age })}</span> : null}
          </span>
          <span className="meta">
            {e.who.map((w) => (
              <span key={w} className="who">
                <Avatar name={w} size={16} /> {w}
              </span>
            ))}
            {e.location && <span dir="auto">📍 {e.location}</span>}
            {e.repeat !== 'none' && <span title={t(`repeat_${e.repeat}` as TKey)}>🔁 {t(`repeat_${e.repeat}` as TKey)}</span>}
            {occ.dayOf && <span>{t('dayOf', { i: occ.dayOf[0], n: occ.dayOf[1] })}</span>}
            {pending && <span className="pending-mark" aria-label={t('pendingSync')}>⏳</span>}
          </span>
          {e.notes && <span className="event-notes" dir="auto">{e.notes}</span>}
        </span>
      </button>
    </li>
  )
}

type FormProps = {
  familyId: string
  event: CalEvent | null
  names: string[]
  defaultDate: string
  onSave: (e: CalEvent) => void
  onCancel: () => void
  onDelete: (e: CalEvent) => void
}

function EventForm({ familyId, event, names, defaultDate, onSave, onCancel, onDelete }: FormProps) {
  const { t } = useI18n()
  const [title, setTitle] = useState(event?.title ?? '')
  const [date, setDate] = useState(event?.starts_on ?? defaultDate)
  const [endDate, setEndDate] = useState(event?.ends_on ?? '')
  const [allDay, setAllDay] = useState(event ? !event.start_time : false)
  const [start, setStart] = useState(shortTime(event?.start_time ?? null) ?? '17:00')
  const [end, setEnd] = useState(shortTime(event?.end_time ?? null) ?? '')
  const [who, setWho] = useState<string[]>(event?.who ?? [])
  const [repeat, setRepeat] = useState<Repeat>(event?.repeat ?? 'none')
  const [until, setUntil] = useState(event?.repeat_until ?? '')
  const [location, setLocation] = useState(event?.location ?? '')
  const [notes, setNotes] = useState(event?.notes ?? '')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !date) return
    onSave({
      id: event?.id ?? crypto.randomUUID(),
      family_id: familyId,
      title: title.trim(),
      starts_on: date,
      ends_on: repeat === 'none' && endDate && endDate > date ? endDate : null,
      start_time: allDay ? null : start || null,
      end_time: allDay || !start ? null : end || null,
      repeat,
      repeat_until: repeat !== 'none' && until ? until : null,
      who,
      location: location.trim() || null,
      notes: notes.trim() || null,
    })
  }

  const toggleWho = (n: string) => setWho((w) => (w.includes(n) ? w.filter((x) => x !== n) : [...w, n]))

  return (
    <form className="card form-card" onSubmit={submit} aria-label={event ? t('evFormTitleEdit') : t('evFormTitleNew')}>
      <h3 className="form-title">{event ? t('evFormTitleEdit') : t('evFormTitleNew')}</h3>
      <label>
        {t('evTitle')}
        <input aria-label={t('evTitle')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('evTitlePh')} required maxLength={200} dir="auto" />
      </label>
      <div className="form-row">
        <label>
          {t('evDate')}
          <input aria-label={t('evDate')} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        {repeat === 'none' && (
          <label>
            {t('evEndDate')}
            <input aria-label={t('evEndDate')} type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} />
          </label>
        )}
      </div>
      <label className="check-label">
        <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> {t('evAllDay')}
      </label>
      {!allDay && (
        <div className="form-row">
          <label>
            {t('evStart')}
            <input aria-label={t('evStart')} type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            {t('evEnd')}
            <input aria-label={t('evEnd')} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
      )}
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
      <div className="form-row">
        <label>
          {t('evRepeat')}
          <select value={repeat} aria-label={t('evRepeat')} onChange={(e) => setRepeat(e.target.value as Repeat)}>
            {REPEATS.map((r) => (
              <option key={r} value={r}>
                {t(`repeat_${r}` as TKey)}
              </option>
            ))}
          </select>
        </label>
        {repeat !== 'none' && (
          <label>
            {t('evRepeatUntil')}
            <input aria-label={t('evRepeatUntil')} type="date" value={until} min={date} onChange={(e) => setUntil(e.target.value)} />
          </label>
        )}
      </div>
      <label>
        {t('evLocation')}
        <input aria-label={t('evLocation')} value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} dir="auto" />
      </label>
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
        {event && (
          <button type="button" className="delete danger-text" onClick={() => onDelete(event)}>
            {t('deleteEvent')}
          </button>
        )}
      </div>
    </form>
  )
}
