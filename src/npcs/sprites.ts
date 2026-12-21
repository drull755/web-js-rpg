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
  /** M6, хаб «Колодец». Рыжая, крепкая — старейшина Марта. */
  'npc-elder': f(128, 48),
  /** Бородач в шляпе — механик Вик. */
  'npc-mechanic': f(144, 64),
  /** Тёмный плащ — писарь Ордена. */
  'npc-scribe': f(96, 16),
  /** Красная повязка, синяя куртка — посредник Ржавых. */
  'npc-broker': f(112, 16),
  /** Повязка, с оружием — стражник. */
  'npc-guard': f(48, 48),
  /** Светловолосая — медик. */
  'npc-medic': f(96, 48),
  /** Зелёная рубаха без оружия — фермер. */
  'npc-farmer': f(48, 64),
  /** Повязка, зелёная рубаха — хозяйка забегаловки. */
  'npc-barkeep': f(80, 32),
  /** Бродячий торговец на дороге. */
  'npc-road-trader': f(80, 16),
  /** Щит с приколотыми листками. */
  'npc-board': f(160, 48),
};

export function npcSprite(key: string): SpriteFrame | undefined {
  return NPC_SPRITES[key];
}
