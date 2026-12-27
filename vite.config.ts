import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative Pfade: läuft unter jeder Adresse, auch in einem Unterordner
  base: './',
  server: { port: 5183, strictPort: true, hmr: process.env.LABOR ? false : undefined, watch: { ignored: ['**/entwuerfe/**', '**/dist/**'] } },
  preview: { port: 4183, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      // Angemeldet wird in src/ui/install.ts, damit eine Seite ohne Service Worker nie einen Fehler wirft
      injectRegister: false,
      manifest: {
        // Keine eigene Kennung: Dann gilt die Adresse samt Unterordner, und andere Apps unter derselben Domain bleiben getrennt
        name: 'Scopa', short_name: 'Scopa', description: 'Scopa mit sizilianischen Karten', lang: 'de', dir: 'ltr', categories: ['games'],
        start_url: './', scope: './', display: 'standalone', orientation: 'any', background_color: '#160A05', theme_color: '#160A05',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,json,txt}'],
        // Den großen Kartensatz braucht nur der Rechner: Er wird beim Spielen gespeichert, ohne Netz springt sonst der kleine ein
        globIgnores: ['**/node_modules/**', 'auffrischen.js', 'assets/{coppe,spade,bastoni,back}-*.webp', 'assets/ori-{1,2,3,4,5,6,8,9,10}-*.webp'],
        runtimeCaching: [{ urlPattern: /\/assets\/(?:ori|coppe|spade|bastoni|back)-[^/]+\.webp$/, handler: 'CacheFirst', options: { cacheName: 'karten-gross', expiration: { maxEntries: 90 } } }],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        // Offene Einladungen bekommen gleich die neue Fassung
        importScripts: ['auffrischen.js'],
        clientsClaim: true, skipWaiting: true, cleanupOutdatedCaches: true,
        navigateFallback: 'index.html', navigateFallbackDenylist: [/\.txt$/],
      },
    }),
  ],
})
