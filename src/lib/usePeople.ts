import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Family names for "who" in the schedule: members + names given to WhatsApp numbers (kids without accounts). */
export function usePeople(familyId: string): string[] {
  const key = `zl:${familyId}:people`
  const [people, setPeople] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]') as string[]
    } catch {
      return []
    }
  })
  useEffect(() => {
    let cancelled = false
    Promise.all([
      supabase.from('family_members').select('display_name').eq('family_id', familyId).order('joined_at'),
      supabase.from('family_phones').select('display_name').eq('family_id', familyId),
    ]).then(([members, phones]) => {
      if (cancelled || members.error) return
      const names = [
        ...(members.data as { display_name: string }[]),
        ...((phones.data as { display_name: string }[] | null) ?? []),
      ]
        .map((r) => r.display_name?.trim())
        .filter((n): n is string => Boolean(n))
      const unique = [...new Set(names)]
      setPeople(unique)
      try {
        localStorage.setItem(key, JSON.stringify(unique))
      } catch {
        // ignore
      }
    })
    return () => {
      cancelled = true
    }
  }, [familyId, key])
  return people
}
