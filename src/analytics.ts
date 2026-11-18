import type { PostHog } from 'posthog-js'
import type { Outcome } from './engine/interpreter'

/**
 * Anonymous product analytics (PostHog). Players are children: explicit events only — no autocapture,
 * no session replay, no stored identifier (memory persistence), no person profiles.
 * Error tracking: uncaught errors and unhandled rejections only (never console errors, which carry arbitrary content).
 * The PostHog project is shared with other apps: every event carries `app: 'riddle-waddle'`.
 * Off in the offline build and when the env keys are missing (dev).
 */
interface Events {
  $pageview: undefined
  level_started: { level: string }
  level_completed: { level: string; stars: number; blocks: number; attempts: number; seconds: number }
  run_failed: { level: string; outcome: Outcome; attempt: number }
  level_exited: { level: string; attempts: number }
  designer_opened: undefined
  level_exported: undefined
  portable_downloaded: undefined
  install_clicked: { mode: 'prompt' | 'ios' | 'firefox'; from: 'button' | 'banner'; outcome?: 'accepted' | 'dismissed' }
  language_changed: { language: string }
  theme_changed: { theme: string }
}

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined
const HOST = import.meta.env.VITE_POSTHOG_HOST as string | undefined
/** False in the offline build or without keys; turned off for good if the SDK fails to load. */
let enabled = !__PORTABLE__ && !!KEY && !!HOST

let client: PostHog | null = null
/** Events fired while the SDK chunk is still loading. */
let queue: [string, object | undefined][] = []

export function track<E extends keyof Events>(event: E, ...[props]: Events[E] extends undefined ? [] : [Events[E]]) {
  if (!enabled) return
  if (client) client.capture(event, props)
  else queue.push([event, props])
}

export function initAnalytics() {
  // Build-time constant: lets the bundler drop the SDK import from the offline file.
  if (__PORTABLE__ || !enabled) return
  track('$pageview')
  // Hash routing: no real navigation, so pageviews are sent by hand ($current_url keeps the hash).
  window.addEventListener('hashchange', () => track('$pageview'))
  // Errors thrown while the SDK chunk is loading (e.g. a first-render crash), replayed once it is ready.
  const earlyErrors: unknown[] = []
  const onError = (e: ErrorEvent) => earlyErrors.push(e.error ?? e.message)
  const onRejection = (e: PromiseRejectionEvent) => earlyErrors.push(e.reason)
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  const stopBuffering = () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
  }
  // Dynamic import: a separate chunk, and dropped entirely from the offline build (`enabled` is false there).
  // The error wrappers are bundled here rather than fetched from PostHog's CDN (external loading is disabled);
  // they must be loaded before init, which looks them up on `window.__PosthogExtensions__`.
  Promise.all([import('posthog-js'), import('posthog-js/dist/exception-autocapture')])
    .then(([{ default: posthog }]) => {
      stopBuffering()
      posthog.init(KEY!, {
        api_host: HOST,
        persistence: 'memory',
        person_profiles: 'never',
        autocapture: false,
        rageclick: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_heatmaps: false,
        capture_dead_clicks: false,
        disable_session_recording: true,
        disable_surveys: true,
        // No remote config: the shared project's settings (replay, heatmaps...) must not apply here.
        advanced_disable_flags: true,
        disable_external_dependency_loading: true,
        // Explicit, so the shared project's remote toggle cannot change it.
        capture_exceptions: {
          capture_unhandled_errors: true,
          capture_unhandled_rejections: true,
          capture_console_errors: false,
        },
      })
      posthog.register({ app: 'riddle-waddle' })
      client = posthog
      for (const [e, p] of queue) posthog.capture(e, p)
      queue = []
      for (const err of earlyErrors) posthog.captureException(err)
    })
    .catch(() => {
      // Blocked (ad blocker, offline): the game runs the same without analytics.
      stopBuffering()
      enabled = false
      queue = []
    })
}
