# Пыльный пояс

Постапокалиптическая пошаговая RPG на Phaser 3 + TypeScript + Vite. Спецификация — [spec.md](spec.md).

Игра — чистое веб-приложение (PWA). Android-клиент — тонкая оболочка (TWA / WebView / ярлык PWA), которая только открывает URL.

Сайт: https://drull755.github.io/web-js-rpg/

## Запуск

Нужен Node.js 22+.

```bash
npm ci
npm run dev        # dev-сервер с горячей перезагрузкой
```

Остальные команды:

| Команда | Что делает |
|---|---|
| `npm run typecheck` | проверка типов TypeScript |
| `npm test` | юнит-тесты (Vitest) |
| `npm run build` | сборка в `dist/` |
| `npm run build:itch` | сборка для itch.io: `dist-itch/` и архив `dust-belt-itch.zip` |
| `npm run preview` | раздаёт собранный `dist/` (с service worker, как на Pages) |

## Проверка на телефоне

1. Компьютер и телефон в одной Wi-Fi сети.
2. `npm run dev` (или `npm run build && npm run preview`) — Vite выведет адрес вида `Network: http://192.168.x.x:5173/web-js-rpg/`.
3. Открыть этот адрес в Chrome на телефоне.

Fullscreen, блокировка ориентации и service worker в браузере работают только по HTTPS или на `localhost`,
поэтому по IP из локальной сети их не проверить. Для них — опубликованная версия на Pages,
либо `chrome://inspect` с проброской порта по USB (тогда на телефоне это `localhost`).

Установка как приложения: на опубликованном сайте меню Chrome → «Установить приложение».

## Деплой

Push в `main` → GitHub Actions (`.github/workflows/static.yml`): `npm ci` → `npm test` → `npm run build` → публикация `dist/` на GitHub Pages.
В настройках репозитория Pages должен быть источник **GitHub Actions**.

## Сборка для itch.io

`npm run build:itch` собирает игру в режиме `itch`: относительные пути, без service worker, английский по умолчанию
(`.env.itch`). Русский включается в настройках. Архив `dust-belt-itch.zip` загружается на itch.io как HTML-игра
(«This file will be played in the browser»).

## Структура

```
src/core/       RNG, шина событий, i18n — без Phaser
src/platform/   тонкий клиент: экран и DPR, fullscreen, «Назад», жизненный цикл, PWA
src/scenes/     сцены Phaser
src/ui/         виджеты интерфейса
src/model, rules, ai, worldgen, quests, story, save — заготовки под следующие вехи
content/        данные игры (JSON, ink, Tiled)
tests/          Vitest
```
