// Tracks whether the app can be installed to the home screen.
// The browser's install event can fire before React starts, so we capture it here at load time.

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState = {
  /** Already running as an installed app (opened from the home screen). */
  installed: boolean
  /** Chrome/Edge/Samsung (Android, desktop): we can show the system install dialog. */
  canPrompt: boolean
  /** iPhone/iPad Safari: no install dialog exists, we show instructions instead. */
  isIos: boolean
}

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

const ua = navigator.userAgent
const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

function runningInstalled() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

let installedNow = runningInstalled()

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as InstallPromptEvent
  notify()
})
window.addEventListener('appinstalled', () => {
  deferred = null
  installedNow = true
  localStorage.setItem('installed', '1')
  notify()
})

export function getInstallState(): InstallState {
  return { installed: installedNow || runningInstalled(), canPrompt: deferred !== null, isIos }
}

export function subscribeInstall(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Shows the browser's install dialog. Returns true if the user installed. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  const ev = deferred
  deferred = null
  await ev.prompt()
  const { outcome } = await ev.userChoice
  notify()
  return outcome === 'accepted'
}
