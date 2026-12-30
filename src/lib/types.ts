// Row types shared by the app and tests (no browser-only imports here).

export type Item = {
  id: string
  list_id: string
  family_id: string
  name: string
  quantity: string | null
  note: string | null
  added_by: string | null
  added_by_name: string | null
  created_at: string
  bought_at: string | null
  bought_by_name: string | null
}
