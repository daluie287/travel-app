/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Relative base by default so dist/ works from any GitHub Pages subpath.
// Override with VITE_BASE_PATH=/repo-name/ if you prefer an absolute base.
const base = process.env.VITE_BASE_PATH ?? './'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // We register the SW ourselves (production only) in src/lib/pwa.ts.
      injectRegister: false,
      registerType: 'autoUpdate',
      devOptions: { enabled: false },
      manifest: {
        name: 'Travel Atlas',
        short_name: 'Atlas',
        description: 'Loyalty-aware, offline-first personal travel planner.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f1e7',
        theme_color: '#f6f1e7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache every built asset (destination data is bundled into the JS).
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2,json,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Opportunistic map tile cache. The app never depends on it.
            urlPattern: ({ url }) =>
              /(^|\.)basemaps\.cartocdn\.com$/.test(url.hostname) ||
              /(^|\.)tile\.openstreetmap\.org$/.test(url.hostname),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
