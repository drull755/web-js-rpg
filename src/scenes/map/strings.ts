/**
 * Строки карты: осмотр (долгий тап) и сообщения взаимодействия с контейнерами.
 * Тексты — в content/i18n (ключи map.*), здесь только таблицы с переводом при обращении.
 */
import { tRecord, tTable } from '../../core/i18n';
import { Ground, Prop } from '../../worldgen/types';

export const GROUND_DESCRIPTIONS: Readonly<Record<Ground, string>> = tRecord({
  [Ground.Sand]: 'map.ground.sand',
  [Ground.Dirt]: 'map.ground.dirt',
  [Ground.CrackedEarth]: 'map.ground.crackedEarth',
  [Ground.Asphalt]: 'map.ground.asphalt',
  [Ground.Rubble]: 'map.ground.rubble',
  [Ground.ToxicPuddle]: 'map.ground.toxicPuddle',
  [Ground.Chasm]: 'map.ground.chasm',
});

export const PROP_DESCRIPTIONS: Readonly<Record<Exclude<Prop, Prop.None>, string>> = tRecord({
  [Prop.Rock]: 'map.prop.rock',
  [Prop.BigRock]: 'map.prop.bigRock',
  [Prop.DeadTree]: 'map.prop.deadTree',
  [Prop.Bush]: 'map.prop.bush',
  [Prop.CarWreck]: 'map.prop.carWreck',
  [Prop.Barrel]: 'map.prop.barrel',
  [Prop.ConcreteWall]: 'map.prop.concreteWall',
  [Prop.Debris]: 'map.prop.debris',
  [Prop.Bones]: 'map.prop.bones',
  [Prop.Crate]: 'map.prop.crate',
});

/** Сообщения карты: unexplored, emptied, lockedHint, locked, noPath, found, foundEmpty, money, searchFailed. */
export const MAP_STRINGS = tTable('map', ['unexplored', 'emptied', 'lockedHint', 'locked', 'noPath', 'found', 'foundEmpty', 'money', 'searchFailed'] as const);

/** Подстановка `{key}` в строку. */
export function fmt(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
