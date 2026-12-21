/**
 * Строки карты: осмотр (долгий тап) и сообщения взаимодействия с контейнерами.
 * Временно здесь; в content/i18n их перенесёт сессия экранов.
 */
import { Ground, Prop } from '../../worldgen/types';

export const GROUND_DESCRIPTIONS: Record<Ground, string> = {
  [Ground.Sand]: 'Сухой песок, ветер гоняет по нему мусор.',
  [Ground.Dirt]: 'Утоптанная земля.',
  [Ground.CrackedEarth]: 'Потрескавшаяся земля.',
  [Ground.Asphalt]: 'Старый асфальт, весь в выбоинах.',
  [Ground.Rubble]: 'Битый бетон и щебень.',
  [Ground.ToxicPuddle]: 'Лужа с радужной плёнкой. Лучше не наступать.',
  [Ground.Chasm]: 'Провал. Дна не видно.',
};

export const PROP_DESCRIPTIONS: Record<Exclude<Prop, Prop.None>, string> = {
  [Prop.Rock]: 'Камень.',
  [Prop.BigRock]: 'Большой валун, за ним можно укрыться.',
  [Prop.DeadTree]: 'Мёртвое дерево. Кора облезла давным-давно.',
  [Prop.Bush]: 'Сухой колючий кустарник.',
  [Prop.CarWreck]: 'Ржавый остов машины.',
  [Prop.Barrel]: 'Ржавая бочка. Внутри что-то плещется.',
  [Prop.ConcreteWall]: 'Обломок бетонной стены.',
  [Prop.Debris]: 'Мусор и обломки.',
  [Prop.Bones]: 'Чьи-то кости, обглоданные дочиста.',
  [Prop.Crate]: 'Деревянный ящик.',
};

export const MAP_STRINGS = {
  /** Клетка ещё не исследована. */
  unexplored: 'Не видно, что там.',
  /** Добавка к осмотру контейнера, который уже обыскали и опустошили. */
  emptied: 'Обыскано, пусто.',
  /** Добавка к осмотру запертого контейнера. */
  lockedHint: 'Заперто.',
  locked: 'Заперто. Нужен навык Взлом.',
  noPath: 'Не подойти.',
  /** `{name}: {list}.` — что нашлось (запасной вариант без окна контейнера). */
  found: '{name}: {list}.',
  foundEmpty: '{name}: пусто.',
  money: 'жетоны ×{n}',
  searchFailed: '{name}: не удалось обыскать.',
} as const;

/** Подстановка `{key}` в строку. */
export function fmt(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
