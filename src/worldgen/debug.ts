/** ASCII-превью карты для отладки и тестов. */
import { Ground, Prop, type MapData } from './types';

const GROUND_CH: Record<Ground, string> = {
  [Ground.Sand]: '.',
  [Ground.Dirt]: ',',
  [Ground.CrackedEarth]: ':',
  [Ground.Asphalt]: '=',
  [Ground.Rubble]: ';',
  [Ground.ToxicPuddle]: '~',
  [Ground.Chasm]: ' ',
};

const PROP_CH: Record<Prop, string> = {
  [Prop.None]: '',
  [Prop.Rock]: 'o',
  [Prop.BigRock]: 'O',
  [Prop.DeadTree]: 'T',
  [Prop.Bush]: '"',
  [Prop.CarWreck]: 'C',
  [Prop.Barrel]: 'b',
  [Prop.ConcreteWall]: '#',
  [Prop.Debris]: '%',
  [Prop.Bones]: '&',
  [Prop.Crate]: 'c',
};

/** Легенда символов debugAscii. */
export const ASCII_LEGEND =
  '. песок  , земля  : трещины  = асфальт  ; щебень  ~ токсичная лужа  (пробел) провал | ' +
  'o камень  O валун  T мёртвое дерево  " куст  C остов машины  b бочка  # бетонная стена  % мусор  & кости  c ящик | ' +
  '@ вход  E выход';

/** Строка ASCII-превью: по символу на клетку, объект поверх рельефа, вход `@`, выходы `E`. */
export function debugAscii(map: MapData): string {
  const { width: w, height: h } = map;
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      row += PROP_CH[map.props[i] as Prop] || GROUND_CH[map.ground[i] as Ground] || '?';
    }
    rows.push(row);
  }
  const set = (x: number, y: number, ch: string): void => {
    const r = rows[y];
    if (r !== undefined) rows[y] = r.slice(0, x) + ch + r.slice(x + 1);
  };
  for (const e of map.exits) set(e.x, e.y, 'E');
  set(map.entrance.x, map.entrance.y, '@');
  return rows.join('\n');
}
