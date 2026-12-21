/**
 * Кадры NPC в листе CobraLad (`public/assets/tiles/cobralad-apocalypse.png`), по образцу
 * src/rules/combat/sprites.ts. Ключ — поле `sprite` в content/npcs/*.json. Кадры врагов и игрока
 * (32,16) не повторяются, чтобы жителей не путали с рейдерами.
 */
import type { SpriteFrame } from '../rules/combat/sprites';

const f = (x: number, y: number): SpriteFrame => ({ x, y, w: 16, h: 16 });

export const NPC_SPRITES: Record<string, SpriteFrame> = {
  /** Смуглый в тёмном плаще, без оружия. */
  'npc-mentor': f(96, 32),
  /** Светловолосая в синем комбинезоне. */
  'npc-trader': f(96, 64),
  /** Ирокез, кожанка с шипами. */
  'npc-raider-gate': f(128, 32),
  /** Лысый в рыжей рубахе. */
  'npc-villager-1': f(48, 80),
  /** Красная кепка, синяя рубаха. */
  'npc-villager-2': f(112, 32),
  /** Зелёная кепка, без ствола. */
  'npc-villager-3': f(64, 32),
  /** Светлые волосы, очки-гогглы. */
  'npc-villager-4': f(80, 48),
  /** Щит с приколотыми листками. */
  'npc-board': f(160, 48),
};

export function npcSprite(key: string): SpriteFrame | undefined {
  return NPC_SPRITES[key];
}
