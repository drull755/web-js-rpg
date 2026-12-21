/**
 * Состояние туториала во флагах игры (`tut:*`) — переживает сохранение. Модуль без Phaser.
 *
 *   tut:skip        — игрок ответил Расти «Бывал в Пустоши»: учебного квеста нет;
 *   tut:hints=false — подсказки выключены в этом сохранении (тот же ответ или пункт настроек в КПК);
 *   tut:seen:<id>   — подсказка уже показана и закрыта;
 *   tut:toolbox, tut:rat_dead, tut:reported — шаги квеста tut_basics (ставят ink и квест);
 *   tut:shed_filled — ящик в сарае уже наполнен (обрез и патроны кладутся при первом открытии);
 *   tut:left        — игрок вышел из лагеря на глобальную карту.
 */
import { getFlag, hasGame, setFlag } from '../model/game';
import { tutorialSettings } from './settings';

export const TUT_QUEST = 'tut_basics';
export const TUT_SHED_POI = 'tut_shed';
export const TUT_SHED_CONTAINER = `poi:${TUT_SHED_POI}`;
export const TUT_TOOLBOX = 'tut_toolbox';
export const TUT_WEAPON = 'sawed_off';
export const TUT_AMMO = 'ammo_shell';
export const TUT_AMMO_COUNT = 6;
export const TUT_RAT = 'giant_rat';
export const TUT_RAT_GROUP = 'tut:rat';
export const MENTOR = 'mentor_rusty';
export const TRADER = 'trader_jay';
export const START_LOCATION = 'start';

export const FLAG = {
  skip: 'tut:skip',
  hints: 'tut:hints',
  seen: (id: string) => `tut:seen:${id}`,
  toolbox: 'tut:toolbox',
  ratDead: 'tut:rat_dead',
  reported: 'tut:reported',
  shedFilled: 'tut:shed_filled',
  left: 'tut:left',
} as const;

/** Подсказки показываются: настройка включена и в этом сохранении их не выключали. */
export function hintsVisible(): boolean {
  if (!tutorialSettings.hints) return false;
  return !hasGame() || getFlag(FLAG.hints) !== false;
}

/**
 * Пункт настроек «Подсказки»: в игре переключает и сохранение, и общую настройку (включить в КПК —
 * значит включить совсем), в главном меню — только общую.
 */
export function toggleHints(): void {
  const on = !hintsVisible();
  tutorialSettings.setHints(on);
  if (hasGame()) setFlag(FLAG.hints, on ? undefined : false);
}
