import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Shown at the bottom of the home page and sent with feedback, so we know which version someone has
const BUILD = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(2, 16).replace('T', ' ').replaceAll('-', '.')

export default defineConfig({
  define: { __BUILD__: JSON.stringify(BUILD) },
  server: {
    host: true,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
  // JSX goes through src/i18n, which shows the pages in Hindi when that is chosen
  resolve: { alias: { '@ark/i18n': fileURLToPath(new URL('./src/i18n', import.meta.url)) } },
  plugins: [
    react({ jsxImportSource: '@ark/i18n' }),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/',
        start_url: '/',
        lang: 'en-IN',
        categories: ['education', 'productivity'],
        name: 'ARKMaester',
        short_name: 'ARKMaester',
        description: 'Say your plan, work in focused rounds and turn chapters into notes.',
        theme_color: '#14213b',
        background_color: '#14213b',
        display: 'standalone',
        icons: [
          { src: '/am5-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/am5-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/am5-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // New deploys take over at once instead of waiting for every tab to close
        importScripts: ['/push-sw.js'],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Never serve API calls from the offline cache
        navigateFallbackDenylist: [/^\/api\//, /\.html$/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 10, maxAgeSeconds: 31536000 } },
          },
        ],
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
  },
})
