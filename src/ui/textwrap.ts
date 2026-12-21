/**
 * Перенос строки по словам для моноширинного шрифта: все символы одной ширины, поэтому
 * ширину считаем в символах. Слишком длинные слова режутся жёстко.
 */
export function wrapText(text: string, maxChars: number): string[] {
  const limit = Math.max(1, Math.floor(maxChars));
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      let rest = word;
      while (rest.length > limit) {
        if (line) {
          lines.push(line);
          line = '';
        }
        lines.push(rest.slice(0, limit));
        rest = rest.slice(limit);
      }
      if (!rest) continue;
      if (!line) line = rest;
      else if (line.length + 1 + rest.length <= limit) line += ` ${rest}`;
      else {
        lines.push(line);
        line = rest;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Ширина символа моноширинного UI-шрифта (Unifont, 8×16) в долях кегля. */
export const CHAR_WIDTH_EM = 0.5;

/** Сколько символов шрифта `fontPx` влезает в `widthPx`. */
export function charsFit(widthPx: number, fontPx: number): number {
  return Math.max(1, Math.floor(widthPx / (fontPx * CHAR_WIDTH_EM)));
}
