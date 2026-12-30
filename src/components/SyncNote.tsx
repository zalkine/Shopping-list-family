import { useI18n } from '../lib/i18n'

/** "No connection, changes saved on the phone" / "Syncing N changes…" */
export function SyncNote({ offline, waiting }: { offline: boolean; waiting: number }) {
  const { t } = useI18n()
  if (!offline && waiting === 0) return null
  return (
    <p className={offline ? 'sync-note offline' : 'sync-note'} role="status">
      {offline ? `📴 ${t('offlineNote')}` : `⏳ ${t('syncingNote', { n: waiting })}`}
    </p>
  )
}
