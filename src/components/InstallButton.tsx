import { useState } from 'react'
import { track } from '../analytics'
import { useI18n } from '../i18n/I18n'
import { promptInstall, snoozeBanner, useBannerVisible, useInstallMode } from '../pwa'
import { ShareIcon } from './icons'

type From = 'button' | 'banner'

/** Install action shared by the button and the banner: native dialog where possible, else the manual steps. */
function useInstall(from: From) {
  const mode = useInstallMode()
  const [help, setHelp] = useState<'ios' | 'firefox' | null>(null)
  const install = async () => {
    if (!mode) return
    if (mode !== 'prompt') {
      track('install_clicked', { mode, from })
      return setHelp(mode)
    }
    const outcome = await promptInstall()
    if (outcome) track('install_clicked', { mode, from, outcome })
  }
  const close = () => {
    setHelp(null)
    // Manual install cannot be detected from the browser: once the steps are read, the banner has done its job.
    if (from === 'banner') snoozeBanner()
  }
  return { mode, install, help: help && <InstallHelp kind={help} onClose={close} /> }
}

function InstallHelp({ kind, onClose }: { kind: 'ios' | 'firefox'; onClose: () => void }) {
  const { t } = useI18n()
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal install-help" role="dialog" aria-modal="true" aria-labelledby="install-title">
        <h2 id="install-title">{t(`install.${kind}Title`)}</h2>
        <ol>
          <li>
            {t(`install.${kind}Step1`)} {kind === 'ios' && <ShareIcon />}
          </li>
          <li>{t(`install.${kind}Step2`)}</li>
          <li>{t('install.step3')}</li>
        </ol>
        {/* Android shares storage with the browser; iOS gives the installed app its own. */}
        {kind === 'ios' && <p className="muted">{t('install.iosSave')}</p>}
        <div className="modal-actions">
          <button type="button" className="primary" autoFocus onClick={onClose}>
            {t('install.ok')}
          </button>
        </div>
      </div>
    </div>
  )
}

/** "Install the app" button, shown only where it can do something (see `InstallMode`). */
export function InstallButton({ className = '' }: { className?: string }) {
  const { t } = useI18n()
  const { mode, install, help } = useInstall('button')
  return (
    <>
      {mode && (
        <button type="button" className={`install-btn ${className}`} onClick={install}>
          📲 {t('install.button')}
        </button>
      )}
      {help}
    </>
  )
}

/** Invitation pinned to the bottom of the home and map screens, on touch devices, until installed or snoozed. */
export function InstallBanner() {
  const { t } = useI18n()
  const visible = useBannerVisible()
  const { install, help } = useInstall('banner')
  return (
    <>
      {visible && (
        <aside className="install-banner" aria-label={t('install.button')}>
          <img src="./favicon.svg" alt="" />
          <p>
            <strong>{t('install.bannerTitle')}</strong>
            <span>{t('install.bannerText')}</span>
          </p>
          <div className="install-banner-actions">
            <button type="button" className="primary" onClick={install}>
              {t('install.bannerInstall')}
            </button>
            <button type="button" className="link" onClick={snoozeBanner}>
              {t('install.later')}
            </button>
          </div>
        </aside>
      )}
      {help}
    </>
  )
}
