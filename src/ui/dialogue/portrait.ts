/**
 * Портрет собеседника в рамке-терминале. Если загружена текстура `portrait-<ключ>` — рисуем её,
 * иначе заглушка: силуэт головы и плеч люминофором, сканлайны и инициал. Оттенок фона зависит
 * от ключа, чтобы разные NPC различались даже без арта.
 */
import Phaser from 'phaser';
import { glowShadow } from '../crt';
import { FONT_SIZE, theme } from '../theme';
import { makeTermText } from '../widgets';

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function drawPortrait(
  scene: Phaser.Scene,
  x: number,
  y: number,
  size: number,
  key: string | undefined,
  speaker: string | undefined,
): Phaser.GameObjects.GameObject[] {
  const p = theme.phosphor;
  const out: Phaser.GameObjects.GameObject[] = [];
  out.push(scene.add.rectangle(x, y, size, size, p.screen.num).setOrigin(0).setStrokeStyle(2, p.main.num));
  const tex = key ? `portrait-${key}` : '';
  if (tex && scene.textures.exists(tex)) {
    out.push(scene.add.image(x + size / 2, y + size / 2, tex).setDisplaySize(size - 6, size - 6));
    return out;
  }
  const g = scene.add.graphics();
  const h = hash(key ?? speaker ?? '?');
  const pad = 3;
  // фон: тёмная заливка с полосками разной густоты по ключу
  g.fillStyle(p.dark.num, 1).fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
  const stripe = 3 + (h % 3);
  g.fillStyle(p.screen.num, 0.6);
  for (let yy = y + pad; yy < y + size - pad; yy += stripe) g.fillRect(x + pad, yy, size - pad * 2, 1);
  // силуэт: голова и плечи
  const cx = x + size / 2 + ((h >> 3) % 5) - 2;
  const headR = size * (0.17 + ((h >> 6) % 4) * 0.01);
  g.fillStyle(p.dim.num, 1);
  g.fillCircle(cx, y + size * 0.4, headR);
  g.fillRoundedRect(cx - size * 0.3, y + size * 0.62, size * 0.6, size * 0.4, size * 0.12);
  g.fillStyle(p.dark.num, 1).fillRect(x + pad, y + size - pad, size - pad * 2, pad);
  out.push(g);
  const initial = (speaker ?? key ?? '?').trim().charAt(0).toUpperCase();
  out.push(
    glowShadow(
      makeTermText(scene, x + size - 6, y + 4, initial, { fontSize: `${FONT_SIZE.large}px`, color: p.bright.css }).setOrigin(1, 0),
      p.main.css,
    ),
  );
  return out;
}
