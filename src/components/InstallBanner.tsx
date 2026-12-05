import { useEffect, useState } from 'react'
import { getInstallState, promptInstall, subscribeInstall } from '../lib/install'
import { useI18n } from '../lib/i18n'
import { Logo } from './ui'

const DISMISS_KEY = 'install-dismissed-at'
const DISMISS_DAYS = 14

function recentlyDismissed() {
  const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0)
  return Date.now() - at < DISMISS_DAYS * 86400_000
}

export function InstallBanner() {
  const { t } = useI18n()
  const [state, setState] = useState(getInstallState)
  const [hidden, setHidden] = useState(recentlyDismissed)
  const [showIosHelp, setShowIosHelp] = useState(false)

  useEffect(() => {
    const update = () => setState(getInstallState())
    const unsubscribe = subscribeInstall(update)
    const mq = window.matchMedia('(display-mode: standalone)')
    mq.addEventListener('change', update)
    return () => {
      unsubscribe()
      mq.removeEventListener('change', update)
    }
  }, [])

  // Nothing to offer: already installed, or this browser can't install apps.
  if (state.installed || hidden || (!state.canPrompt && !state.isIos)) return null

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setHidden(true)
  }

  async function install() {
    if (state.canPrompt) {
      await promptInstall()
      setState(getInstallState())
    } else {
      setShowIosHelp((v) => !v)
    }
  }

  return (
    <aside className="install-banner" aria-label={t('installTitle')}>
      <div className="install-row">
        <Logo size={40} />
        <div className="install-text">
          <strong>{t('installTitle')}</strong>
          <span className="muted">{t('installText')}</span>
        </div>
        <button type="button" className="primary install-button" onClick={install} aria-expanded={state.canPrompt ? undefined : showIosHelp}>
          {t('install')}
        </button>
        <button type="button" className="install-close" aria-label={t('notNow')} title={t('notNow')} onClick={dismiss}>
          ×
        </button>
      </div>
      {showIosHelp && (
        <ol className="ios-help">
          <li>
            {t('iosStep1')} <ShareIcon />
          </li>
          <li>{t('iosStep2')}</li>
          <li>{t('iosStep3')}</li>
        </ol>
      )}
    </aside>
  )
}

function ShareIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="inline-icon">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
