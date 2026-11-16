import { useEffect, useState } from 'react'
import { setMuted } from './audio/sfx'
import { GameScreen } from './components/GameScreen'
import { MapScreen } from './components/MapScreen'
import { ProfilesScreen } from './components/ProfilesScreen'
import { SettingsDialog } from './components/SettingsDialog'
import { I18nProvider, useI18n } from './i18n/I18n'
import { findLevel, isUnlocked, locateLevel, nextLevel } from './levels'
import { useStore } from './state/store'
import { DEFAULT_THEME_ID } from './themes'
import { ThemeProvider } from './themes/ThemeContext'
import { useHashRoute } from './useHashRoute'

function Routes() {
  const { t, loc } = useI18n()
  const { profile, dispatch } = useStore()
  const [route, go] = useHashRoute()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settings = settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />

  const [page, arg] = route

  if (!profile || page === undefined || page === 'profiles') {
    return (
      <>
        <ProfilesScreen onPlay={() => go('map')} onSettings={() => setSettingsOpen(true)} />
        {settings}
      </>
    )
  }

  if (page === 'play' && arg) {
    const level = findLevel(arg)
    const where = locateLevel(arg)
    if (level && where && isUnlocked(level.id, profile)) {
      const next = nextLevel(level.id)
      return (
        <GameScreen
          key={level.id}
          level={level}
          subtitle={t('game.levelOf', { world: loc(where.world.title), n: where.index + 1 })}
          onExit={() => go('map')}
          onWin={(stars, blocks) => dispatch({ type: 'recordResult', levelId: level.id, stars, blocks })}
          onNext={next ? () => go(`play/${next.id}`) : undefined}
          isLast={!next}
        />
      )
    }
  }

  return (
    <>
      <MapScreen
        onPlay={(id) => go(`play/${id}`)}
        onSettings={() => setSettingsOpen(true)}
        onProfiles={() => {
          dispatch({ type: 'selectProfile', id: null })
          go('profiles')
        }}
      />
      {settings}
    </>
  )
}

export default function App() {
  const { state, profile } = useStore()
  useEffect(() => setMuted(state.settings.muted), [state.settings.muted])
  useEffect(() => {
    document.documentElement.lang = state.settings.lang
  }, [state.settings.lang])

  return (
    <I18nProvider lang={state.settings.lang}>
      <ThemeProvider themeId={profile?.themeId ?? DEFAULT_THEME_ID}>
        <Routes />
      </ThemeProvider>
    </I18nProvider>
  )
}
