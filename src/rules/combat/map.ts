/**
 * CombatMap поверх MapData (spec 6.4): проходимость и прозрачность из контракта карты,
 * укрытие — максимум из свойств земли и объекта клетки. Занятость клеток существами здесь не учитывается —
 * её проверяет движок.
 */
import { GROUND_PROPS, Ground, PROP_PROPS, inBounds, isOpaque, isWalkable, type MapData, type Point, type Prop } from '../../worldgen/types';
import type { CombatMap } from './types';

/** CombatMap с выходами карты (для бегства, spec 6.1). Поле необязательное — тесты могут строить карту сами. */
export interface CombatMapWithExits extends CombatMap {
  exits?: Point[];
}

export function combatMapFrom(map: MapData): CombatMapWithExits {
  return {
    width: map.width,
    height: map.height,
    exits: map.exits,
    isWalkable: (x, y) => isWalkable(map, x, y),
    isOpaque: (x, y) => isOpaque(map, x, y),
    isWet: (x, y) => inBounds(map, x, y) && map.ground[y * map.width + x] === Ground.ToxicPuddle,
    coverAt: (x, y) => {
      if (!inBounds(map, x, y)) return 0;
      const i = y * map.width + x;
      const g = GROUND_PROPS[map.ground[i] as Ground].cover;
      const p = PROP_PROPS[map.props[i] as Prop].cover;
      return g > p ? g : p;
    },
  };
}
