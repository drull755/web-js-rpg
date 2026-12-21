/**
 * Кадры врагов в листе CobraLad (`public/assets/tiles/cobralad-apocalypse.png`, в сцене — текстура `src-cobralad`),
 * координаты в пикселях листа. Ключ — поле `sprite` в content/enemies/*.json. Сцена карты нарезает кадры по этой таблице.
 * Кадр игрока (32,16) здесь не используется, чтобы враги не были похожи на него.
 */
import { ACTOR_FRAMES } from '../../art/actorFrames';

export interface SpriteFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Лист кадра: по умолчанию CobraLad; 'actors' — свой лист `public/assets/sprites/actors.png` (tools/art). */
  sheet?: 'actors';
}

const f = (x: number, y: number): SpriteFrame => ({ x, y, w: 16, h: 16 });

export const ENEMY_SPRITES: Record<string, SpriteFrame> = {
  /** Смуглый в красной повязке, без ствола. */
  'enemy-raider-knife': f(48, 32),
  /** Зелёная кепка, со стволом. */
  'enemy-raider-gunner': f(64, 16),
  /** Ковбойская шляпа, обрез. */
  'enemy-raider-boss': f(144, 48),
  /** Человек в капюшоне. */
  'enemy-scavenger': f(112, 80),
  /** Красно-белая фигура — знахарь. */
  'enemy-raider-medic': f(96, 80),
  /** Бурый зверь. */
  'enemy-mad-dog': f(112, 128),
  /** Серая тварь с ушами. */
  'enemy-giant-rat': f(96, 128),
  /** Зелёный громила. */
  'enemy-mutant-brute': f(64, 48),
  /** Бурый жук-краб. */
  'enemy-acid-beetle': f(144, 112),
  /** Ящик с двумя стволами. */
  'enemy-auto-turret': f(48, 112),
  // ── M6 ──
  /** Сгорбленный бурый зверь с правой части листа. */
  'enemy-dog-alpha': f(416, 32),
  /** Зелёный слизень-змей. */
  'enemy-acid-slug': f(64, 128),
  /** Шатен с длинной синей винтовкой. */
  'enemy-raider-sniper': f(160, 80),
  /** Рыжая громила с топором и ремнями (правая часть листа). */
  'enemy-raider-brute': f(464, 32),
  /** Синий техноблок с огнями — турель в стене. */
  'enemy-bunker-turret': f(16, 48),
  /** Жёлто-чёрный робот с красным глазом. */
  'enemy-security-bot': f(144, 32),
  /** Синий шагающий мех 32×32 — босс бункера (занимает 2×2 клетки картинкой, ходит по одной). */
  'enemy-signal-warden': { x: 16, y: 112, w: 32, h: 32 },
  // ── гл. 2–10: свои кадры из листа actors (генератор tools/art/actors.mjs) ──
  ...Object.fromEntries(
    Object.entries(ACTOR_FRAMES)
      .filter(([k]) => k.startsWith('enemy-'))
      .map(([k, f]) => [k, { ...f, sheet: 'actors' as const }]),
  ),
};

/** Кадр для ключа; неизвестный ключ — undefined (сцена рисует заглушку). */
export function enemySprite(key: string): SpriteFrame | undefined {
  return ENEMY_SPRITES[key];
}
