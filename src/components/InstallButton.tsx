import { useState } from 'react'
import { track } from '../analytics'
import { useI18n } from '../i18n/I18n'
import { promptInstall, useInstallMode } from '../pwa'
import { ShareIcon } from './icons'

/** "Install the app" button, shown only where it can do something (see `InstallMode`). */
export function InstallButton({ className = '' }: { className?: string }) {
  const { t } = useI18n()
  const mode = useInstallMode()
  const [help, setHelp] = useState(false)
  if (!mode && !help) return null

  return (
    <>
      {mode && (
        <button
          type="button"
          className={`install-btn ${className}`}
          onClick={async () => {
            if (mode === 'ios') {
              track('install_clicked', { mode })
              return setHelp(true)
            }
            const outcome = await promptInstall()
            if (outcome) track('install_clicked', { mode, outcome })
          }}
        >
          📲 {t('install.button')}
        </button>
      )}
      {help && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setHelp(false)}>
          <div className="modal install-help" role="dialog" aria-modal="true" aria-labelledby="install-title">
            <h2 id="install-title">{t('install.iosTitle')}</h2>
            <ol>
              <li>
                {t('install.iosStep1')} <ShareIcon />
              </li>
              <li>{t('install.iosStep2')}</li>
              <li>{t('install.iosStep3')}</li>
            </ol>
            <p className="muted">{t('install.iosSave')}</p>
            <div className="modal-actions">
              <button type="button" className="primary" autoFocus onClick={() => setHelp(false)}>
                {t('install.ok')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
