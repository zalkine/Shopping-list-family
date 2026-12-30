import { useCallback, useEffect, useRef, useState } from 'react'
import { errorText, supabase } from './supabase'
import { isTransient } from './offline'
import { applyTableOps, enqueueTable, flushTable, type Row, type TableOp, type TableRemote } from './sharedTable'

const TIMEOUT_MS = 10_000
const SERVER_FIELDS = ['created_by', 'created_by_name', 'created_at', 'updated_at']

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable: still works online.
  }
}

function remoteFor<T extends Row>(table: string): TableRemote<T> {
  return {
    save(row) {
      const payload: Record<string, unknown> = { ...row }
      for (const f of SERVER_FIELDS) delete payload[f]
      return supabase.from(table).upsert(payload).abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    },
    remove: (id) => supabase.from(table).delete().eq('id', id).abortSignal(AbortSignal.timeout(TIMEOUT_MS)),
  }
}

/**
 * A family-shared table that opens instantly from the phone's copy, works offline,
 * and syncs (plus live updates from others) whenever there's a connection.
 */
export function useSharedTable<T extends Row>(table: string, familyId: string) {
  const rowsKey = `zl:${familyId}:${table}`
  const outboxKey = `zl:${familyId}:${table}:outbox`
  const [server, setServer] = useState<{ rows: T[]; syncedAt: string | null }>(() =>
    read(rowsKey, { rows: [] as T[], syncedAt: null }),
  )
  const [outbox, setOutboxState] = useState<TableOp<T>[]>(() => read(outboxKey, []))
  const outboxRef = useRef(outbox)
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const [error, setError] = useState<string | null>(null)

  const setOutbox = useCallback(
    (next: TableOp<T>[]) => {
      outboxRef.current = next
      write(outboxKey, next)
      setOutboxState(next)
    },
    [outboxKey],
  )

  const running = useRef(false)
  const again = useRef(false)
  const sync = useCallback(async () => {
    if (running.current) {
      again.current = true
      return
    }
    running.current = true
    try {
      do {
        again.current = false
        const sent = outboxRef.current
        if (sent.length) {
          const r = await flushTable(remoteFor<T>(table), sent)
          const sentIds = new Set(sent.map((o) => o.opId))
          setOutbox([...r.remaining, ...outboxRef.current.filter((o) => !sentIds.has(o.opId))])
          if (r.rejected.length) setError(r.rejected[0].message)
          if (r.remaining.length) {
            setOffline(true)
            break
          }
        }
        const res = await supabase
          .from(table)
          .select('*')
          .eq('family_id', familyId)
          .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
        if (res.error) {
          if (isTransient(res)) setOffline(true)
          else setError(res.error.message)
          break
        }
        setOffline(false)
        const next = { rows: res.data as T[], syncedAt: new Date().toISOString() }
        write(rowsKey, next)
        setServer(next)
      } while (again.current)
    } catch (e) {
      setError(errorText(e))
    } finally {
      running.current = false
    }
  }, [familyId, rowsKey, setOutbox, table])

  useEffect(() => {
    sync()
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(sync, 150)
    }
    const channel = supabase
      .channel(`${table}-${familyId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `family_id=eq.${familyId}` }, refresh)
      .subscribe()
    const onVisible = () => document.visibilityState === 'visible' && sync()
    const onOffline = () => setOffline(true)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', sync)
    window.addEventListener('offline', onOffline)
    const retry = setInterval(() => {
      if (document.visibilityState === 'visible' && outboxRef.current.length) sync()
    }, 15_000)
    return () => {
      clearTimeout(timer)
      clearInterval(retry)
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', onOffline)
    }
  }, [familyId, sync, table])

  const view = applyTableOps(server.rows, outbox)

  const save = useCallback(
    (row: T) => {
      setError(null)
      setOutbox(enqueueTable(outboxRef.current, { kind: 'save', opId: crypto.randomUUID(), row }))
      sync()
    },
    [setOutbox, sync],
  )
  const remove = useCallback(
    (id: string) => {
      setError(null)
      setOutbox(enqueueTable(outboxRef.current, { kind: 'delete', opId: crypto.randomUUID(), id }))
      sync()
    },
    [setOutbox, sync],
  )

  return {
    rows: view.rows,
    pending: view.pending,
    loaded: Boolean(server.syncedAt) || outbox.length > 0 || offline,
    offline,
    waiting: outbox.length,
    error,
    save,
    remove,
  }
}
