import type { PostHog } from 'posthog-js'
import type { Outcome } from './engine/interpreter'

/**
 * Anonymous product analytics (PostHog). Players are children: explicit events only — no autocapture,
 * no session replay, no stored identifier (memory persistence), no person profiles.
 * The PostHog project is shared with other apps: every event carries `app: 'riddle-waddle'`.
 * Off in the offline build and when the env keys are missing (dev).
 */
interface Events {
  $pageview: undefined
  level_started: { level: string }
  level_completed: { level: string; stars: number; blocks: number; attempts: number }
  run_failed: { level: string; outcome: Outcome; attempt: number }
  level_exited: { level: string; attempts: number }
  designer_opened: undefined
  level_exported: undefined
  portable_downloaded: undefined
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
  // Dynamic import: a separate chunk, and dropped entirely from the offline build (`enabled` is false there).
  import('posthog-js')
    .then(({ default: posthog }) => {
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
      })
      posthog.register({ app: 'riddle-waddle' })
      client = posthog
      for (const [e, p] of queue) posthog.capture(e, p)
      queue = []
    })
    .catch(() => {
      // Blocked (ad blocker, offline): the game runs the same without analytics.
      enabled = false
      queue = []
    })
}
