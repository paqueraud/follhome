/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Adresse de publication : https://<compte>.github.io/follhome/
const BASE = '/follhome/';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icones/*.svg', 'icones/*.png'],
      manifest: {
        name: 'FollHome – suivi du projet maison',
        short_name: 'FollHome',
        description: 'Échéances, démarches, finances et travaux du projet maison.',
        lang: 'fr',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f172a',
        theme_color: '#0f766e',
        icons: [
          { src: 'icones/icone.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icones/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icones/icone-512-masquable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Seuls les fichiers de l'application sont mis en cache par le service worker.
        // Les données (réponses du script) sont gardées par l'application elle-même.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{mjs,ts}'],
    setupFiles: ['src/test/setup.ts'],
    // Les écrans complets sont lents à rendre sous jsdom quand tous les fichiers tournent en parallèle.
    testTimeout: 30_000,
  },
});
