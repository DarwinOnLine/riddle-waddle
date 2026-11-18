import { useSyncExternalStore } from 'react'

/** Chromium only (not in the DOM typings): the deferred native install dialog. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * How the game can be installed here:
 * - `prompt`: Chromium kept its install dialog for us (Android, desktop Chrome/Edge);
 * - `ios`: no install API, the player adds it by hand from the Share menu;
 * - `null`: already installed, offline file, or a browser that offers it in its own menu (Firefox).
 */
export type InstallMode = 'prompt' | 'ios' | null

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

const standalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

// iPadOS reports itself as a Mac: the touch screen gives it away.
const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// Listening at import time: the event can fire before React has mounted anything.
if (typeof window !== 'undefined' && !__PORTABLE__) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

function currentMode(): InstallMode {
  if (__PORTABLE__ || standalone()) return null
  if (deferred) return 'prompt'
  return ios() ? 'ios' : null
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useInstallMode = () => useSyncExternalStore(subscribe, currentMode, () => null)

/** Opens the native install dialog. An event works only once: if the player says no, Chromium may fire a new one later. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | null> {
  const e = deferred
  if (!e) return null
  deferred = null
  notify()
  await e.prompt()
  return (await e.userChoice).outcome
}
