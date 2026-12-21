/**
 * Подключение UI-шрифта через CSS @font-face. Phaser рисует текст в canvas, а canvas не ждёт
 * загрузки шрифта: если создать текст раньше, он навсегда останется в запасном шрифте.
 * Поэтому BootScene дожидается `loadUiFonts()` до старта остальных сцен.
 */
/** Подмножество GNU Unifont 18.0.02 (OFL 1.1): латиница, кириллица, пунктуация, псевдографика. */
const FILE = 'unifont-18.0.02-subset.woff2';
const FAMILY = 'Dust Unifont';
/** Не держим игрока на загрузке, если шрифт не пришёл (офлайн без кэша, старый WebView). */
const TIMEOUT_MS = 4000;

function injectFontFaces(): void {
  if (document.getElementById('ui-fonts')) return;
  const base = `${import.meta.env.BASE_URL}assets/fonts/`;
  const style = document.createElement('style');
  style.id = 'ui-fonts';
  // Полужирного начертания у Unifont нет — браузер синтезирует его сам (заголовки, кнопки).
  style.textContent =
    `@font-face{font-family:"${FAMILY}";src:url("${base}${FILE}") format("woff2");` +
    `font-weight:normal;font-style:normal;font-display:block;}`;
  document.head.appendChild(style);
}

/** Регистрирует @font-face и ждёт загрузки шрифта (с кириллицей). Никогда не отклоняется. */
export async function loadUiFonts(): Promise<void> {
  injectFontFaces();
  if (!document.fonts?.load) return;
  const sample = 'ПЫЛЬНЫЙ ПОЯС Az09';
  const load = document.fonts.load(`16px "${FAMILY}"`, sample).then(
    () => undefined,
    () => undefined,
  );
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, TIMEOUT_MS));
  await Promise.race([load, timeout]);
}
