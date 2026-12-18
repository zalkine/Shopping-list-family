// Supabase access for the bot. Uses the secret (service role) key, which only exists on the server.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Member, OpenItem, Store } from './bot.js'

export function supabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export class SupabaseStore implements Store {
  private lists = new Map<string, string>()
  constructor(private db: SupabaseClient) {}

  async findMember(phone: string): Promise<Member | null> {
    const { data, error } = await this.db
      .from('family_phones')
      .select('family_id, display_name')
      .eq('phone', phone)
      .maybeSingle()
    if (error) throw error
    return data ? { familyId: data.family_id as string, name: data.display_name as string } : null
  }

  async openItems(familyId: string): Promise<OpenItem[]> {
    const { data, error } = await this.db
      .from('items')
      .select('id, name, quantity')
      .eq('family_id', familyId)
      .is('bought_at', null)
      .order('created_at')
    if (error) throw error
    return data as OpenItem[]
  }

  private async listId(familyId: string): Promise<string> {
    const cached = this.lists.get(familyId)
    if (cached) return cached
    const { data, error } = await this.db
      .from('lists')
      .select('id')
      .eq('family_id', familyId)
      .order('created_at')
      .limit(1)
      .single()
    if (error) throw error
    this.lists.set(familyId, data.id as string)
    return data.id as string
  }

  async addItem(familyId: string, name: string, quantity: string | null, addedBy: string) {
    const list_id = await this.listId(familyId)
    const { error } = await this.db
      .from('items')
      .insert({ list_id, family_id: familyId, name, quantity, added_by_name: addedBy })
    if (error) throw error
  }

  async markBought(itemId: string, boughtBy: string) {
    const { error } = await this.db
      .from('items')
      .update({ bought_at: new Date().toISOString(), bought_by_name: boughtBy })
      .eq('id', itemId)
    if (error) throw error
  }

  async deleteItem(itemId: string) {
    const { error } = await this.db.from('items').delete().eq('id', itemId)
    if (error) throw error
  }

  /** Returns false if this WhatsApp message id was already handled (WhatsApp can retry). */
  async claimMessage(id: string): Promise<boolean> {
    const { error } = await this.db.from('whatsapp_messages').insert({ id })
    if (!error) return true
    if (error.code === '23505') return false
    throw error
  }
}
