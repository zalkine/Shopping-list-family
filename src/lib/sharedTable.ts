// Offline-first sync for simple shared tables (schedule, recipes): same idea as the shopping list.
// Each phone keeps a copy of the rows + an outbox of saves/deletes. The screen shows the copy with the
// outbox applied, so it opens instantly and works with no connection; the outbox is sent when possible.
// Conflicts: the last save to reach the server wins (per row); a delete wins over an older save.
import { isTransient } from './offline.js'

export type Row = { id: string; family_id: string; updated_at?: string }

export type TableOp<T extends Row> =
  | { kind: 'save'; opId: string; row: T }
  | { kind: 'delete'; opId: string; id: string }

type Result = { error: { code?: string; message: string } | null; status?: number }

export type TableRemote<T extends Row> = {
  save(row: T): PromiseLike<Result>
  remove(id: string): PromiseLike<Result>
}

/** Adds an op; a newer save or delete of the same row replaces the waiting ones. */
export function enqueueTable<T extends Row>(ops: TableOp<T>[], op: TableOp<T>): TableOp<T>[] {
  const id = op.kind === 'save' ? op.row.id : op.id
  return [...ops.filter((o) => (o.kind === 'save' ? o.row.id : o.id) !== id), op]
}

/** The server's rows with the outbox applied; rows waiting to sync are listed in `pending`. */
export function applyTableOps<T extends Row>(rows: T[], ops: TableOp<T>[]): { rows: T[]; pending: Set<string> } {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const pending = new Set<string>()
  for (const op of ops) {
    if (op.kind === 'save') {
      byId.set(op.row.id, { ...byId.get(op.row.id), ...op.row })
      pending.add(op.row.id)
    } else {
      byId.delete(op.id)
      pending.delete(op.id)
    }
  }
  return { rows: [...byId.values()], pending }
}

/** Sends ops in order; stops at the first connection problem and returns what's left. */
export async function flushTable<T extends Row>(
  remote: TableRemote<T>,
  ops: TableOp<T>[],
): Promise<{ remaining: TableOp<T>[]; rejected: { op: TableOp<T>; message: string }[] }> {
  const rejected: { op: TableOp<T>; message: string }[] = []
  const queue = [...ops]
  while (queue.length) {
    const op = queue[0]
    const res = op.kind === 'save' ? await remote.save(op.row) : await remote.remove(op.id)
    if (res.error) {
      if (isTransient(res)) break
      rejected.push({ op, message: res.error.message })
    }
    queue.shift()
  }
  return { remaining: queue, rejected }
}

/** True when the error means the table doesn't exist yet (migration not run). */
export function missingTable(msg: string) {
  return /schema cache|does not exist|PGRST205|42P01/i.test(msg)
}
