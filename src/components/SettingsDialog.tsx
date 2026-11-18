import { useRef, useState, type KeyboardEvent } from 'react'
import { track } from '../analytics'
import { parseMod } from '../mods/mods'
import { useInstallMode } from '../pwa'
import { LANGS, useI18n } from '../i18n/I18n'
import { normalizeSave, type Appearance, type Speed } from '../state/storage'
import { useStore } from '../state/store'
import { BUILTIN_THEMES } from '../themes'
import { useTheme } from '../themes/ThemeContext'
import { InstallButton } from './InstallButton'

const TABS = ['general', 'themes', 'save'] as const
type Tab = (typeof TABS)[number]

function download(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function InstallInfo() {
  const { t } = useI18n()
  if (!useInstallMode()) return null
  return (
    <div className="setting column">
      <InstallButton className="primary" />
      <small className="muted">{t('install.info')}</small>
    </div>
  )
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { t, loc } = useI18n()
  const { themes, mods, installMod, uninstallMod } = useTheme()
  const modRef = useRef<HTMLInputElement>(null)
  const [modMsg, setModMsg] = useState<{ ok: boolean; lines: string[] } | null>(null)
  const { state, profile, dispatch } = useStore()
  const { settings } = state
  const fileRef = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')
  const [armedReset, setArmedReset] = useState(false)
  const [tab, setTab] = useState<Tab>('general')
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({})

  const selectTab = (next: Tab) => {
    setTab(next)
    // A destructive button must not stay armed on a tab the user is no longer looking at.
    setArmedReset(false)
  }

  // WAI-ARIA tabs pattern: arrows move between tabs (and select them), Home/End jump to the ends.
  const onTabKey = (e: KeyboardEvent) => {
    const i = TABS.indexOf(tab)
    const next =
      e.key === 'ArrowRight'
        ? TABS[(i + 1) % TABS.length]
        : e.key === 'ArrowLeft'
          ? TABS[(i - 1 + TABS.length) % TABS.length]
          : e.key === 'Home'
            ? TABS[0]
            : e.key === 'End'
              ? TABS[TABS.length - 1]
              : null
    if (!next) return
    e.preventDefault()
    selectTab(next)
    tabRefs.current[next]?.focus()
  }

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

  const general = (
    <>
      <div className="setting">
        <span>{t('settings.language')}</span>
        <div className="seg">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              className={settings.lang === l.code ? 'on' : ''}
              aria-pressed={settings.lang === l.code}
              onClick={() => {
                dispatch({ type: 'settings', patch: { lang: l.code } })
                track('language_changed', { language: l.code })
              }}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting">
        <span>{t('settings.appearance')}</span>
        <div className="seg">
          {(['system', 'light', 'dark'] as Appearance[]).map((a) => (
            <button
              key={a}
              type="button"
              className={settings.appearance === a ? 'on' : ''}
              aria-pressed={settings.appearance === a}
              onClick={() => dispatch({ type: 'settings', patch: { appearance: a } })}
            >
              {t(`settings.appearance.${a}`)}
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
        <label className="setting check">
          <input
            type="checkbox"
            checked={profile.unlockAll}
            onChange={(e) => dispatch({ type: 'updateProfile', patch: { unlockAll: e.target.checked } })}
          />
          <span>{t('settings.unlockAll')}</span>
        </label>
      )}
    </>
  )

  const themesTab = (
    <>
      {profile && (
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
                onClick={() => {
                  dispatch({ type: 'updateProfile', patch: { themeId: th.id } })
                  // Mods are user content: only built-in theme ids are sent.
                  track('theme_changed', { theme: BUILTIN_THEMES.some((b) => b.id === th.id) ? th.id : 'mod' })
                }}
              >
                <span className="theme-sprites">
                  <img src={th.sprites.hero} alt="" />
                  <img src={th.sprites.collect} alt="" />
                </span>
                <span className="theme-name">{loc(th.name)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="setting column">
        <span>{t('settings.mods')}</span>
        <small className="muted">{t('settings.modsInfo')}</small>
        {mods.length > 0 && (
          <ul className="mod-list">
            {mods.map((m) => (
              <li key={m.id}>
                <img src={m.sprites.hero ?? themes[0].sprites.hero} alt="" />
                <span>{loc(m.name)}</span>
                <button type="button" className="danger" onClick={() => void uninstallMod(m.id)}>
                  {t('settings.modRemove')}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="btn-row">
          <button type="button" onClick={() => modRef.current?.click()}>
            {t('settings.modImport')}
          </button>
          <input
            ref={modRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const res = parseMod(JSON.parse(await f.text()))
                if (!res.ok) return setModMsg({ ok: false, lines: [t('settings.modError'), ...res.errors] })
                await installMod(res.theme)
                setModMsg({ ok: true, lines: [t('settings.modInstalled', { name: loc(res.theme.name) })] })
              } catch (err) {
                setModMsg({ ok: false, lines: [t('settings.modError'), (err as Error).message] })
              }
            }}
          />
        </div>
        {modMsg && (
          <div className={`bubble ${modMsg.ok ? 'ok' : 'ko'}`} role="status">
            {modMsg.lines.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        )}
      </div>
    </>
  )

  const saveTab = (
    <>
      <div className="setting column">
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

      <InstallInfo />

      {!__PORTABLE__ && (
        <div className="setting column">
          <a
            className="btn primary"
            href="./download/riddle-waddle.html"
            download
            onClick={() => track('portable_downloaded')}
          >
            ⬇ {t('settings.download')}
          </a>
          <small className="muted">{t('settings.downloadInfo')}</small>
        </div>
      )}
    </>
  )

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title">{t('settings.title')}</h2>

        <div className="tabs" role="tablist" aria-labelledby="settings-title" onKeyDown={onTabKey}>
          {TABS.map((id) => (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el
              }}
              type="button"
              role="tab"
              id={`settings-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={tab === id ? 'settings-panel' : undefined}
              tabIndex={tab === id ? 0 : -1}
              className={tab === id ? 'on' : ''}
              onClick={() => selectTab(id)}
            >
              {t(`settings.tab.${id}`)}
            </button>
          ))}
        </div>

        <div className="tab-panel" role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${tab}`}>
          {tab === 'general' ? general : tab === 'themes' ? themesTab : saveTab}
        </div>

        <div className="modal-actions">
          <button type="button" className="primary" onClick={onClose} autoFocus>
            {t('settings.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
