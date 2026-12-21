/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { inkPlugin } from './src/story/inkPlugin';

// Сайт на GitHub Pages живёт по адресу https://<user>.github.io/web-js-rpg/
const BASE = '/web-js-rpg/';

export default defineConfig({
  base: BASE,
  build: {
    target: 'es2022',
    // Phaser сам по себе ~1.2 МБ, плюс движок ink ~130 КБ — не шумим предупреждением
    chunkSizeWarningLimit: 1800,
  },
  plugins: [
    // content/story/*.ink → JSON истории при dev и сборке (компилятор в бандл не попадает)
    inkPlugin(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Пыльный пояс',
        short_name: 'Пыльный пояс',
        description: 'Постапокалиптическая пошаговая RPG',
        lang: 'ru',
        id: BASE,
        start_url: BASE,
        scope: BASE,
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#1a1612',
        theme_color: '#1a1612',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,json,ogg,mp3,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
