import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key)

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
})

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

export type Member = {
  user_id: string
  display_name: string
  role: 'admin' | 'member'
}

export type Invite = { email: string; invited_at: string }

export function errorText(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return String(e)
}
