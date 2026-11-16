/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** The offline file cannot reference public/ files: inline the favicon. */
const inlineFavicon = (): Plugin => ({
  name: 'inline-favicon',
  transformIndexHtml: (html) =>
    html.replace(
      'href="./favicon.svg"',
      `href="data:image/svg+xml,${encodeURIComponent(readFileSync('public/favicon.svg', 'utf8'))}"`,
    ),
})

// `vite build --mode portable` produces a single self-contained HTML file
// that runs from file:// (double-click), offered as a download on the website.
export default defineConfig(({ mode }) => {
  const portable = mode === 'portable'
  return {
    base: './',
    plugins: [react(), ...(portable ? [viteSingleFile(), inlineFavicon()] : [])],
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
