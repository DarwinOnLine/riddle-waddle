/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** The offline file cannot reference public/ files: inline the favicon, drop the home screen icon. */
const inlineFavicon = (): Plugin => ({
  name: 'inline-favicon',
  transformIndexHtml: (html) =>
    html
      .replace(
        'href="./favicon.svg"',
        `href="data:image/svg+xml,${encodeURIComponent(readFileSync('public/favicon.svg', 'utf8'))}"`,
      )
      .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, ''),
})

/**
 * Installable app (website only: a service worker cannot run from file://).
 * autoUpdate: a new version installs in the background and applies on the next launch, never mid-game.
 */
const pwa = () =>
  VitePWA({
    registerType: 'autoUpdate',
    // Registered by src/pwa.ts: the generated registerSW.js leaves a refused registration unhandled.
    injectRegister: false,
    manifest: {
      name: 'Riddle Waddle',
      short_name: 'Riddle Waddle',
      description: "Un jeu pour apprendre à programmer en s'amusant.",
      lang: 'fr',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#dff3ff',
      theme_color: '#2f80ed',
      icons: [
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      // The offline download, the link preview image and the 404 page are never needed by the app itself.
      globIgnores: ['download/**', 'og-image.png', '404.html'],
      // Hash routing: the only page is index.html; unknown paths keep getting the real 404 page.
      navigateFallback: null,
    },
  })

// `vite build --mode portable` produces a single self-contained HTML file
// that runs from file:// (double-click), offered as a download on the website.
export default defineConfig(({ mode }) => {
  const portable = mode === 'portable'
  return {
    base: './',
    plugins: [react(), ...(portable ? [viteSingleFile(), inlineFavicon()] : [pwa()])],
    define: {
      __PORTABLE__: JSON.stringify(portable),
    },
    build: {
      target: ['es2020', 'safari14'],
      outDir: portable ? 'dist-portable' : 'dist',
      emptyOutDir: true,
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
