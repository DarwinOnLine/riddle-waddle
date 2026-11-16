import { useI18n } from '../i18n/I18n'
import { isUnlocked, WORLDS } from '../levels'
import { useStore } from '../state/store'
import { GearIcon, LockIcon, Star } from './icons'
import { Avatar } from './ProfilesScreen'

interface Props {
  onPlay: (levelId: string) => void
  onDesigner: () => void
  onSettings: () => void
  onProfiles: () => void
}

export function MapScreen({ onPlay, onDesigner, onSettings, onProfiles }: Props) {
  const { t, loc } = useI18n()
  const { profile } = useStore()
  if (!profile) return null

  return (
    <div className="screen map">
      <header className="topbar">
        <button type="button" className="profile-chip" onClick={onProfiles} aria-label={t('map.switchPlayer')}>
          <Avatar profile={profile} size={40} />
          <span>{profile.name}</span>
        </button>
        <div className="titles">
          <h1>{t('map.title')}</h1>
        </div>
        <button type="button" className="icon-btn" onClick={onSettings} aria-label={t('settings.title')}>
          <GearIcon />
        </button>
      </header>

      <div className="worlds">
        {WORLDS.map((w, wi) => (
          <section key={w.id} className="world" style={{ '--world': w.color ?? '#4dabf7' } as React.CSSProperties}>
            <header>
              <span className="world-num">{wi + 1}</span>
              <div>
                <h2>{loc(w.title)}</h2>
                {w.description && <p>{loc(w.description)}</p>}
              </div>
            </header>
            <div className="level-grid">
              {w.levels.map((l, i) => {
                const open = isUnlocked(l.id, profile)
                const prog = profile.progress[l.id]
                const label = `${t('map.level', { n: i + 1 })} — ${loc(l.title)}${
                  prog ? `, ${t('map.done', { n: prog.stars })}` : open ? '' : `, ${t('map.locked')}`
                }`
                return (
                  <button
                    key={l.id}
                    type="button"
                    className={`level-btn ${prog ? 'done' : ''}`}
                    disabled={!open}
                    onClick={() => onPlay(l.id)}
                    aria-label={label}
                    title={loc(l.title)}
                  >
                    {open ? <span className="num">{i + 1}</span> : <LockIcon />}
                    {prog && (
                      <span className="mini-stars">
                        {[1, 2, 3].map((s) => (
                          <Star key={s} on={s <= prog.stars} />
                        ))}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
        <section className="world designer-entry" style={{ '--world': '#868e96' } as React.CSSProperties}>
          <header>
            <span className="world-num">✏️</span>
            <div>
              <h2>{t('map.designer')}</h2>
              <p>{t('map.designerInfo')}</p>
            </div>
            <button type="button" className="primary push-right" onClick={onDesigner}>
              {t('map.designer')} ▶
            </button>
          </header>
        </section>
      </div>
    </div>
  )
}
