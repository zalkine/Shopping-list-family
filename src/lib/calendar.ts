// Family schedule logic: dates as 'YYYY-MM-DD' strings in local time, repeats expanded on the phone.
import type { Row } from './sharedTable.js'

export type Repeat = 'none' | 'weekly' | 'monthly' | 'yearly'

export type CalEvent = Row & {
  title: string
  starts_on: string
  ends_on: string | null
  start_time: string | null // 'HH:MM' or 'HH:MM:SS'; null = all day
  end_time: string | null
  repeat: Repeat
  repeat_until: string | null
  who: string[]
  location: string | null
  notes: string | null
  created_by_name?: string | null
}

export type Occurrence = { event: CalEvent; date: string; dayOf?: [number, number] }

const pad = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, days: number): string {
  const d = parseISODate(s)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

export const today = () => toISODate(new Date())

const daysBetween = (a: string, b: string) => Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000)

/** 'HH:MM:SS' → 'HH:MM' */
export const shortTime = (t: string | null) => (t ? t.slice(0, 5) : null)

/** Dates (within [from, to]) on which an event happens. */
function eventDates(e: CalEvent, from: string, to: string): Occurrence[] {
  const out: Occurrence[] = []
  const last = e.repeat_until && e.repeat_until < to ? e.repeat_until : to

  if (e.repeat === 'none') {
    const end = e.ends_on && e.ends_on > e.starts_on ? e.ends_on : e.starts_on
    const total = daysBetween(e.starts_on, end) + 1
    for (let i = 0; i < total; i++) {
      const date = addDays(e.starts_on, i)
      if (date >= from && date <= to) out.push({ event: e, date, ...(total > 1 ? { dayOf: [i + 1, total] as [number, number] } : {}) })
    }
    return out
  }

  if (e.repeat === 'weekly') {
    // Jump straight to the first week inside the window.
    const skip = Math.max(0, Math.floor(daysBetween(e.starts_on, from) / 7))
    for (let date = addDays(e.starts_on, skip * 7); date <= last; date = addDays(date, 7)) {
      if (date >= from) out.push({ event: e, date })
    }
    return out
  }

  const start = parseISODate(e.starts_on)
  const day = start.getDate()
  const month = start.getMonth()
  const fromD = parseISODate(from)
  const lastD = parseISODate(last)
  for (let y = Math.max(start.getFullYear(), fromD.getFullYear()); y <= lastD.getFullYear(); y++) {
    const months = e.repeat === 'yearly' ? [month] : [...Array(12).keys()]
    for (const m of months) {
      const d = new Date(y, m, day)
      if (d.getMonth() !== m) continue // no 31st this month / no Feb 29 this year
      const date = toISODate(d)
      if (date >= e.starts_on && date >= from && date <= last) out.push({ event: e, date })
    }
  }
  return out
}

/** All occurrences between two dates (inclusive), sorted by day, then all-day first, then time. */
export function occurrences(events: CalEvent[], from: string, to: string): Occurrence[] {
  return events
    .flatMap((e) => eventDates(e, from, to))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.event.start_time ?? '').localeCompare(b.event.start_time ?? '') ||
        a.event.title.localeCompare(b.event.title),
    )
}

/** Groups occurrences by date, keeping order. */
export function byDay(list: Occurrence[]): [string, Occurrence[]][] {
  const map = new Map<string, Occurrence[]>()
  for (const o of list) map.set(o.date, [...(map.get(o.date) ?? []), o])
  return [...map.entries()]
}

/** Age someone turns on a yearly event (birthdays), if the first date was the birth date. */
export function yearsSince(e: CalEvent, date: string): number | null {
  if (e.repeat !== 'yearly') return null
  const n = parseISODate(date).getFullYear() - parseISODate(e.starts_on).getFullYear()
  return n > 0 ? n : null
}
