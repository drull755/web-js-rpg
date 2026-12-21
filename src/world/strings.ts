/** Тексты глобальной карты и переходов между локациями. */
import type { Biome } from '../model/gameState';
import type { GameTime } from '../model/gameState';
import type { LocationKind } from '../worldgen/types';

export const BIOME_NAMES: Record<Biome, string> = {
  wasteland: 'Пустошь',
  ruins: 'Руины',
  radiation: 'Радиация',
  swamp: 'Болото',
  mountains: 'Горы',
};

export const KIND_NAMES: Record<LocationKind, string> = {
  wasteland: 'пустошь',
  ruins: 'руины города',
  bunker: 'бункер',
  cave: 'пещера',
  camp: 'лагерь',
};

export const WORLD_STRINGS = {
  title: 'ГЛОБАЛЬНАЯ КАРТА',
  unknown: 'Неизвестная местность',
  danger: 'Опасность',
  here: 'Вы здесь',
  path: 'Путь',
  cells: 'кл.',
  hours: 'ч',
  noPath: 'Туда не пройти',
  mountains: 'Горы непроходимы',
  enter: 'ВОЙТИ',
  go: 'В ПУТЬ',
  stop: 'СТОП',
  menu: 'МЕНЮ',
  tapHint: 'Тап по клетке — путь, повторный — идти',
  traveling: 'В пути…',
  discovered: 'Обнаружено',
  arrived: 'Прибыли',
  menuTitle: 'ВЫХОД В МЕНЮ',
  menuConfirm: 'Выйти в главное меню? Прогресс после последнего автосохранения будет потерян.',
  yes: 'ДА',
  no: 'НЕТ',
  visited: 'посещено',
  notVisited: 'не исследовано',
  encounterAmbushTitle: 'ЗАСАДА!',
  encounterAmbush: 'Из-за ржавых остовов поднимаются вооружённые фигуры. Уйти не дадут.',
  encounterTraderTitle: 'ТОРГОВЕЦ НА ДОРОГЕ',
  encounterTrader: 'У обочины дымит костёр, рядом гружёная тележка. Торговец машет рукой.',
  encounterNothingTitle: 'НИЧЕГО ИНТЕРЕСНОГО',
  encounterNothing: 'Ветер гонит пыль по пустой дороге. Можно осмотреться или идти дальше.',
  toFight: 'К БОЮ',
  approach: 'ПОДОЙТИ',
  passBy: 'МИМО',
  lookAround: 'ОСМОТРЕТЬСЯ',
  onward: 'ДАЛЬШЕ',
  // Локальная карта
  leaveTitle: 'ВЫХОД',
  leaveConfirm: 'Покинуть локацию и выйти на глобальную карту?',
  leave: 'ПОКИНУТЬ',
  stay: 'ОСТАТЬСЯ',
  leaveCombat: 'Во время боя не уйти — бегите с края карты.',
  exitHint: 'Выход с локации.',
  fled: 'Вы сбежали с локации.',
  mapLegendYou: '◎ вы',
  mapLegendLoc: '■ локации',
} as const;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** «ДЕНЬ 3 · 14:05». */
export function formatTime(t: GameTime): string {
  return `ДЕНЬ ${t.day} · ${pad2(Math.floor(t.minute / 60))}:${pad2(t.minute % 60)}`;
}

/** «~6 ч» / «~1.5 ч» из минут. */
export function formatHours(minutes: number): string {
  const h = Math.round((minutes / 60) * 2) / 2;
  return `~${h} ${WORLD_STRINGS.hours}`;
}
