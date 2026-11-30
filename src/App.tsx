import { useEffect, useState } from 'react'
import { track } from './analytics'
import { setMuted } from './audio/sfx'
import { Credits } from './components/Credits'
import { DesignerEditor, DesignerList } from './components/DesignerScreen'
import { GameScreen } from './components/GameScreen'
import { InstallBanner } from './components/InstallButton'
import { MapScreen } from './components/MapScreen'
import { ProfilesScreen } from './components/ProfilesScreen'
import { SettingsDialog } from './components/SettingsDialog'
import { I18nProvider, useI18n } from './i18n/I18n'
import { findLevel, isUnlocked, locateLevel, newBlocks, nextLevel, worldOpenedBy } from './levels'
import { useMods } from './mods/useMods'
import { useCustomLevels } from './state/customLevels'
import { useStore } from './state/store'
import { DEFAULT_THEME_ID } from './themes'
import { useScheme } from './themes/scheme'
import { ThemeProvider } from './themes/ThemeContext'
import { useHashRoute } from './useHashRoute'

function Routes() {
  const { t, loc } = useI18n()
  const { profile, dispatch } = useStore()
  const [route, go] = useHashRoute()
  const { levels: customLevels } = useCustomLevels()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settings = settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />

  const [page, arg] = route

  if (!profile || page === undefined || page === 'profiles') {
    return (
      <>
        <ProfilesScreen onPlay={() => go('map')} onSettings={() => setSettingsOpen(true)} />
        <InstallBanner />
        {settings}
      </>
    )
  }

  if (page === 'play' && arg) {
    const level = findLevel(arg)
    const where = locateLevel(arg)
    if (level && where && isUnlocked(level.id, profile)) {
      const next = nextLevel(level.id)
      // Announced until the player sets foot in it; pointless in teacher mode, where every world is open.
      const opened = worldOpenedBy(level.id)
      const newWorld = opened && !profile.unlockAll && !profile.progress[opened.levels[0].id] ? opened : null
      return (
        <GameScreen
          key={level.id}
          level={level}
          subtitle={t('game.levelOf', { world: loc(where.world.title), n: where.index + 1 })}
          onExit={() => go('map')}
          onWin={(stars, blocks, time) => dispatch({ type: 'recordResult', levelId: level.id, stars, blocks, time })}
          bestTime={profile.progress[level.id]?.time}
          onNext={next ? () => go(`play/${next.id}`) : undefined}
          isLast={!next}
          newWorld={
            newWorld ? { title: loc(newWorld.title), color: newWorld.color, onGo: () => go(`play/${newWorld.levels[0].id}`) } : undefined
          }
          introBlocks={profile.progress[level.id] ? [] : newBlocks(level.id)}
        />
      )
    }
  }

  if (page === 'designer') {
    if (arg) return <DesignerEditor key={arg} levelId={arg} onBack={() => go('designer')} onPlay={(id) => go(`custom/${id}`)} />
    return <DesignerList onBack={() => go('map')} onEdit={(id) => go(`designer/${id}`)} onPlay={(id) => go(`custom/${id}`)} />
  }

  if (page === 'custom' && arg) {
    const level = customLevels.find((l) => l.id === arg)
    if (level) {
      return (
        <GameScreen
          key={level.id}
          level={level}
          subtitle={t('map.customTitle')}
          onExit={() => go(`designer/${level.id}`)}
        />
      )
    }
  }

  return (
    <>
      <MapScreen
        onPlay={(id) => go(`play/${id}`)}
        onDesigner={() => {
          track('designer_opened')
          go('designer')
        }}
        onSettings={() => setSettingsOpen(true)}
        onProfiles={() => {
          dispatch({ type: 'selectProfile', id: null })
          go('profiles')
        }}
      />
      <InstallBanner />
      {settings}
    </>
  )
}

export default function App() {
  const { state, profile } = useStore()
  const { mods, install, uninstall } = useMods()
  const scheme = useScheme(state.settings.appearance)
  useEffect(() => setMuted(state.settings.muted), [state.settings.muted])
  useEffect(() => {
    document.documentElement.lang = state.settings.lang
  }, [state.settings.lang])

  return (
    <I18nProvider lang={state.settings.lang}>
      <ThemeProvider themeId={profile?.themeId ?? DEFAULT_THEME_ID} scheme={scheme} mods={mods} installMod={install} uninstallMod={uninstall}>
        <div className="app">
          <Routes />
          <Credits />
        </div>
      </ThemeProvider>
    </I18nProvider>
  )
}
