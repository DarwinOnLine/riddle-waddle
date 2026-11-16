import { useRef, useState } from 'react'
import { LANGS, useI18n } from '../i18n/I18n'
import { normalizeSave, type Speed } from '../state/storage'
import { useStore } from '../state/store'
import { useTheme } from '../themes/ThemeContext'


function download(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { t, loc } = useI18n()
  const { themes } = useTheme()
  const { state, profile, dispatch } = useStore()
  const { settings } = state
  const fileRef = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')
  const [armedReset, setArmedReset] = useState(false)

  const importSave = async (file: File) => {
    try {
      const data = normalizeSave(JSON.parse(await file.text()))
      if (!data) throw new Error('invalid')
      dispatch({ type: 'replace', data })
      setNotice(t('settings.importDone'))
    } catch {
      setNotice(t('settings.importError'))
    }
  }

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title">{t('settings.title')}</h2>

        <div className="setting">
          <span>{t('settings.language')}</span>
          <div className="seg">
            {LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                className={settings.lang === l.code ? 'on' : ''}
                aria-pressed={settings.lang === l.code}
                onClick={() => dispatch({ type: 'settings', patch: { lang: l.code } })}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting">
          <span>{t('settings.sound')}</span>
          <div className="seg">
            {[false, true].map((m) => (
              <button
                key={String(m)}
                type="button"
                className={settings.muted === m ? 'on' : ''}
                aria-pressed={settings.muted === m}
                onClick={() => dispatch({ type: 'settings', patch: { muted: m } })}
              >
                {t(m ? 'settings.off' : 'settings.on')}
              </button>
            ))}
          </div>
        </div>

        <div className="setting">
          <span>{t('settings.speed')}</span>
          <div className="seg">
            {(['slow', 'normal', 'fast'] as Speed[]).map((s) => (
              <button
                key={s}
                type="button"
                className={settings.speed === s ? 'on' : ''}
                aria-pressed={settings.speed === s}
                onClick={() => dispatch({ type: 'settings', patch: { speed: s } })}
              >
                {t(`settings.${s}`)}
              </button>
            ))}
          </div>
        </div>

        {profile && (
          <>
            <div className="setting column">
              <span>{t('settings.theme')}</span>
              <div className="theme-grid">
                {themes.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    className={`theme-card ${profile.themeId === th.id ? 'on' : ''}`}
                    aria-pressed={profile.themeId === th.id}
                    style={{ background: th.colors.floorA, borderColor: th.colors.accent }}
                    onClick={() => dispatch({ type: 'updateProfile', patch: { themeId: th.id } })}
                  >
                    <span className="theme-sprites">
                      <img src={th.sprites.hero} alt="" />
                      <img src={th.sprites.collect} alt="" />
                    </span>
                    <span style={{ color: th.colors.ink }}>{loc(th.name)}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="setting check">
              <input
                type="checkbox"
                checked={profile.unlockAll}
                onChange={(e) => dispatch({ type: 'updateProfile', patch: { unlockAll: e.target.checked } })}
              />
              <span>{t('settings.unlockAll')}</span>
            </label>
          </>
        )}

        <div className="setting column">
          <span>{t('settings.save')}</span>
          <div className="btn-row">
            <button type="button" onClick={() => download('riddle-waddle-save.json', JSON.stringify(state, null, 2))}>
              {t('settings.export')}
            </button>
            <button type="button" onClick={() => fileRef.current?.click()}>
              {t('settings.import')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void importSave(f)
                e.target.value = ''
              }}
            />
            {profile && (
              <button
                type="button"
                className={`danger ${armedReset ? 'armed' : ''}`}
                onClick={() => {
                  if (!armedReset) return setArmedReset(true)
                  dispatch({ type: 'resetProgress' })
                  setArmedReset(false)
                }}
              >
                {t(armedReset ? 'game.clearConfirm' : 'settings.resetProgress')}
              </button>
            )}
          </div>
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
        </div>

        {!__PORTABLE__ && (
          <div className="setting column">
            <a className="btn primary" href="./download/riddle-waddle.html" download>
              ⬇ {t('settings.download')}
            </a>
            <small className="muted">{t('settings.downloadInfo')}</small>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="primary" onClick={onClose} autoFocus>
            {t('settings.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
