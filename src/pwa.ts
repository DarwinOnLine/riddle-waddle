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
 * - `firefox`: Firefox for Android, no install API either, but "Add to Home screen" in its menu;
 * - `null`: already installed, offline file, or nothing to offer (desktop Firefox and Safari).
 */
export type InstallMode = 'prompt' | 'ios' | 'firefox' | null

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

const standalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

// iPadOS reports itself as a Mac: the touch screen gives it away.
const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const firefoxAndroid = () => /Android/.test(navigator.userAgent) && /Firefox\//.test(navigator.userAgent)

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
  if (ios()) return 'ios'
  return firefoxAndroid() ? 'firefox' : null
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useInstallMode = () => useSyncExternalStore(subscribe, currentMode, () => null)

const DISMISS_KEY = 'riddle-waddle:install-banner-dismissed'
const SNOOZE_MS = 7 * 24 * 3600 * 1000

function snoozed(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < SNOOZE_MS
  } catch {
    return false
  }
}

let bannerSnoozed = typeof window !== 'undefined' && snoozed()

/** "Later" on the install banner: hidden for a week (the install buttons stay). */
export function snoozeBanner() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
  } catch {
    // Storage blocked: the banner just comes back on the next visit.
  }
  bannerSnoozed = true
  notify()
}

const touch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false

/** The banner is for phones and tablets: on a computer, the install buttons are enough. */
export const useBannerVisible = () =>
  useSyncExternalStore(subscribe, () => !!currentMode() && !bannerSnoozed && touch(), () => false)

/** Opens the native install dialog. An event works only once: if the player says no, Chromium may fire a new one later. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | null> {
  const e = deferred
  if (!e) return null
  deferred = null
  notify()
  await e.prompt()
  return (await e.userChoice).outcome
}

/** Home screens (profiles, map): reloading there loses nothing, no game in progress, no level being edited. */
const onHome = () => ['', 'profiles', 'map'].includes(window.location.hash.replace(/^#\/?/, '').split('/')[0])
const typing = () => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement
const CHECK_EVERY_MS = 60 * 60 * 1000

/**
 * Silent updates. The service worker (autoUpdate) takes over as soon as a new version is downloaded, but the open
 * page keeps running the old code: it reloads once the player is on a home screen (right away if already there
 * and not typing, else on arriving there), never during a game. An app kept in memory never navigates again,
 * so coming back to the foreground also asks for an update check.
 */
export function initUpdates() {
  if (__PORTABLE__ || !('serviceWorker' in navigator)) return
  const sw = navigator.serviceWorker
  // A refusal is not a bug (private browsing, service workers disabled by policy, sw.js blocked by a proxy):
  // the game just runs without offline mode or install.
  const register = () => sw.register('./sw.js', { scope: './' }).catch(() => {})
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register)
  // First visit: the first worker also takes control, but that is not an update.
  let hadController = !!sw.controller
  let updated = false
  let lastCheck = Date.now()
  // Short delay: the store writes the save in an effect, after the click that changed the screen (e.g. new profile).
  const reloadIfSafe = () =>
    setTimeout(() => {
      if (updated && onHome() && !typing()) window.location.reload()
    }, 500)
  sw.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true
      return
    }
    updated = true
    reloadIfSafe()
  })
  window.addEventListener('hashchange', reloadIfSafe)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    reloadIfSafe()
    if (Date.now() - lastCheck < CHECK_EVERY_MS) return
    lastCheck = Date.now()
    sw.getRegistration()
      .then((r) => r?.update())
      .catch(() => {}) // offline: next time
  })
}
