/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { inkPlugin } from './src/story/inkPlugin';

// Сайт на GitHub Pages живёт по адресу https://<user>.github.io/web-js-rpg/
const BASE = '/web-js-rpg/';

/** Тексты index.html, которые видны до запуска игры, для сборки с английским по умолчанию. */
const HTML_EN: readonly (readonly [string, string])[] = [
  ['<html lang="ru">', '<html lang="en">'],
  ['<title>Пыльный пояс</title>', '<title>Dust Belt</title>'],
  ['>Загрузка…<', '>Loading…<'],
  ["var en = false;", "var en = true;"],
  ["en = localStorage.getItem('dust.locale') === 'en'", "en = localStorage.getItem('dust.locale') !== 'ru'"],
  ['>Поверните устройство горизонтально<', '>Rotate your device to landscape<'],
  ['>Восстанавливаем графику…<', '>Restoring graphics…<'],
  ['>Доступна новая версия<', '>New version available<'],
  ['>Обновить<', '>Update<'],
];

function englishHtml(): Plugin {
  return {
    name: 'dust-english-html',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        for (const [from, to] of HTML_EN) {
          if (!html.includes(from)) throw new Error(`index.html: не найден текст для перевода: ${from}`);
          html = html.replace(from, to);
        }
        return html;
      },
    },
  };
}

// Режим itch (`npm run build:itch`): игра лежит в iframe по заранее неизвестному пути, поэтому пути относительные,
// а service worker и манифест выключены. Язык по умолчанию задаёт .env.itch.
export default defineConfig(({ mode }) => {
  const itch = mode === 'itch';
  return {
    base: itch ? './' : BASE,
    build: {
      outDir: itch ? 'dist-itch' : 'dist',
      target: 'es2022',
      // Phaser сам по себе ~1.2 МБ, плюс движок ink ~130 КБ — не шумим предупреждением
      chunkSizeWarningLimit: 1800,
    },
    plugins: [
      // content/story/*.ink → JSON истории при dev и сборке (компилятор в бандл не попадает)
      inkPlugin(),
      itch && englishHtml(),
      VitePWA({
        disable: itch,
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
  };
});
