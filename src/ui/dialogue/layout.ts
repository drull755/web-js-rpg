/**
 * Раскладка текста диалога без Phaser (проверяется в тестах): абзацы → строки экрана с цветом,
 * варианты ответа → номер, подпись проверки и текст в две строки.
 */
import { wrapText } from '../textwrap';

export type LineTone = 'main' | 'dim' | 'bright';

export interface PaneLine {
  text: string;
  tone: LineTone;
}

/** Абзацы → строки шириной `chars`, между абзацами пустая строка. */
export function layoutParagraphs(paras: readonly PaneLine[], chars: number): PaneLine[] {
  const out: PaneLine[] = [];
  paras.forEach((p, i) => {
    if (i > 0) out.push({ text: '', tone: p.tone });
    for (const line of wrapText(p.text, chars)) out.push({ text: line, tone: p.tone });
  });
  return out;
}

export interface ChoiceLines {
  /** Строки текста варианта; в первой место под подпись проверки занято пробелами. */
  lines: string[];
  /** Ширина подписи проверки в символах (0 — без подписи). */
  labelChars: number;
}

/**
 * Текст варианта с подписью проверки впереди, не больше `maxLines` строк по `chars` символов.
 * Подпись рисуется отдельным текстом своего цвета поверх пробелов в начале первой строки.
 */
export function layoutChoice(text: string, label: string | undefined, chars: number, maxLines = 2): ChoiceLines {
  const labelChars = label ? label.length + 1 : 0;
  const placeholder = label ? '\u0001'.repeat(label.length) : '';
  const wrapped = wrapText(placeholder ? `${placeholder} ${text}` : text, chars);
  let lines = wrapped.slice(0, maxLines);
  if (wrapped.length > maxLines && lines.length > 0) {
    const last = lines[lines.length - 1] ?? '';
    lines[lines.length - 1] = `${last.slice(0, Math.max(0, chars - 1))}…`;
  }
  lines = lines.map((l) => l.replace(/\u0001/g, ' '));
  return { lines, labelChars };
}
