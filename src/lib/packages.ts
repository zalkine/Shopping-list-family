import type { Row } from './sharedTable.js'

export type PackageStatus = 'ordered' | 'shipped' | 'arrived' | 'collected'
export const STATUSES: PackageStatus[] = ['ordered', 'shipped', 'arrived', 'collected']

export type Pkg = Row & {
  title: string
  sender: string | null
  carrier: string | null
  tracking_number: string | null
  pickup_location: string | null
  pickup_code: string | null
  expected_on: string | null
  who: string[]
  status: PackageStatus
  notes: string | null
  created_by_name?: string | null
}

/** A page that tracks the parcel: Israel Post for its own format, otherwise 17track (any carrier). */
export function trackingUrl(number: string | null): string | null {
  const n = (number ?? '').replace(/\s+/g, '').toUpperCase()
  if (n.length < 6 || !/^[A-Z0-9-]+$/.test(n)) return null
  if (/^[A-Z]{2}\d{9}IL$/.test(n)) return `https://israelpost.co.il/itemtrace?itemcode=${n}`
  return `https://t.17track.net/en#nums=${encodeURIComponent(n)}`
}

/** Waiting at the pickup point first, then on the way (soonest first), then collected (newest first). */
export function sortPackages(list: Pkg[]): Pkg[] {
  const rank: Record<PackageStatus, number> = { arrived: 0, shipped: 1, ordered: 2, collected: 3 }
  return [...list].sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      (a.status === 'collected'
        ? (b.updated_at ?? '').localeCompare(a.updated_at ?? '')
        : (a.expected_on ?? '9999').localeCompare(b.expected_on ?? '9999')) ||
      a.title.localeCompare(b.title),
  )
}
