import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base './': las rutas son relativas, así funciona igual en GitHub Pages
// (usuario.github.io/nombre-del-repo/) sin importar cómo se llame el repo.
export default defineConfig({
  base: './',
  define: { __BUILT_AT__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/favicon.svg', 'icons/favicon-48.png', 'icons/apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Luztoria',
        short_name: 'Luztoria',
        description: 'Hábitos, journal, focus y finanzas. Tus datos son solo tuyos.',
        lang: 'es-CR',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0B0B0C',
        theme_color: '#0B0B0C',
        categories: ['productivity', 'lifestyle', 'finance'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Hoy', url: './#/', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Journal', url: './#/journal', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Focus', url: './#/focus', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Nuevo movimiento', url: './#/finanzas/nuevo', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // Todo lo necesario queda guardado en el dispositivo: funciona sin internet.
        globPatterns: ['**/*.{js,css,html,woff2,webp,png,svg,ico}'],
        // Inter trae alfabetos que la app no usa (cirílico, griego, vietnamita): no se guardan.
        globIgnores: ['**/inter-cyrillic*', '**/inter-greek*', '**/inter-vietnamese*'],
        importScripts: ['avisos-sw.js'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
