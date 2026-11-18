import { useState } from 'react'
import logo from '../assets/logo.svg'
import { useI18n } from '../i18n/I18n'
import { AVATAR_COLORS, type Profile } from '../state/storage'
import { useStore } from '../state/store'
import { DEFAULT_THEME_ID } from '../themes'
import { useTheme } from '../themes/ThemeContext'
import { GearIcon } from './icons'
import { InstallButton } from './InstallButton'
import { useBannerVisible } from '../pwa'

export function Avatar({ profile, size = 64 }: { profile: Pick<Profile, 'avatar' | 'color'>; size?: number }) {
  const { themes } = useTheme()
  const theme = themes.find((t) => t.id === profile.avatar) ?? themes[0]
  return (
    <span className="avatar" style={{ background: profile.color, width: size, height: size }}>
      <img src={theme.sprites.hero} alt="" draggable={false} />
    </span>
  )
}

const totalStars = (p: Profile) => Object.values(p.progress).reduce((n, lp) => n + lp.stars, 0)

export function ProfilesScreen({ onPlay, onSettings }: { onPlay: () => void; onSettings: () => void }) {
  const { t } = useI18n()
  const { themes } = useTheme()
  const { state, dispatch } = useStore()
  const [creating, setCreating] = useState(state.profiles.length === 0)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(DEFAULT_THEME_ID)
  const [color, setColor] = useState(AVATAR_COLORS[4])
  const [armedDelete, setArmedDelete] = useState<string | null>(null)
  const bannerVisible = useBannerVisible()

  const create = () => {
    const n = name.trim()
    if (!n) return
    dispatch({ type: 'createProfile', profile: { name: n, avatar, color, themeId: avatar } })
    setName('')
    setCreating(false)
    onPlay()
  }

  return (
    <div className="screen profiles">
      <header className="hero-header">
        <div className="brand">
          <h1 className="logo">
            <img src={logo} alt={t('app.title')} />
          </h1>
          <p className="tagline">{t('app.tagline')}</p>
        </div>
        <button type="button" className="icon-btn corner" onClick={onSettings} aria-label={t('settings.title')}>
          <GearIcon />
        </button>
      </header>

      {!creating ? (
        <section className="panel">
          <h2>{t('profiles.title')}</h2>
          <div className="profile-grid">
            {state.profiles.map((p) => (
              <div key={p.id} className="profile-card">
                <button
                  type="button"
                  className="profile-pick"
                  onClick={() => {
                    dispatch({ type: 'selectProfile', id: p.id })
                    onPlay()
                  }}
                >
                  <Avatar profile={p} size={72} />
                  <strong>{p.name}</strong>
                  <small>{t('profiles.stars', { n: totalStars(p) })}</small>
                </button>
                <button
                  type="button"
                  className={`link danger ${armedDelete === p.id ? 'armed' : ''}`}
                  onClick={() => {
                    if (armedDelete === p.id) {
                      dispatch({ type: 'deleteProfile', id: p.id })
                      setArmedDelete(null)
                    } else {
                      setArmedDelete(p.id)
                      setTimeout(() => setArmedDelete((cur) => (cur === p.id ? null : cur)), 3000)
                    }
                  }}
                >
                  {t(armedDelete === p.id ? 'profiles.deleteConfirm' : 'profiles.delete')}
                </button>
              </div>
            ))}
            <button type="button" className="profile-card new" onClick={() => setCreating(true)}>
              <span className="plus">+</span>
              <strong>{t('profiles.new')}</strong>
            </button>
          </div>
        </section>
      ) : (
        <section className="panel">
          <h2>{t('profiles.new')}</h2>
          <form
            className="new-profile"
            onSubmit={(e) => {
              e.preventDefault()
              create()
            }}
          >
            <label className="field">
              <span>{t('profiles.name')}</span>
              <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
            <fieldset>
              <legend>{t('profiles.avatar')}</legend>
              <div className="choice-row">
                {themes.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    className={`choice ${avatar === th.id ? 'on' : ''}`}
                    aria-pressed={avatar === th.id}
                    onClick={() => setAvatar(th.id)}
                  >
                    <Avatar profile={{ avatar: th.id, color }} size={56} />
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>{t('profiles.color')}</legend>
              <div className="choice-row">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`swatch ${color === c ? 'on' : ''}`}
                    style={{ background: c }}
                    aria-pressed={color === c}
                    aria-label={c}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
            </fieldset>
            <div className="modal-actions">
              {state.profiles.length > 0 && (
                <button type="button" onClick={() => setCreating(false)}>
                  {t('profiles.cancel')}
                </button>
              )}
              <button type="submit" className="primary" disabled={!name.trim()}>
                {t('profiles.create')}
              </button>
            </div>
          </form>
        </section>
      )}
      {!bannerVisible && <InstallButton className="home-install" />}
    </div>
  )
}
