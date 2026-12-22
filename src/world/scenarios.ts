/**
 * Сценарии локаций по флагам: одна и та же карта выглядит и населена иначе, пока идёт сюжетное событие
 * (гл. 8 — осада Колодца на ручной карте хаба). Сценарий задаёт:
 *   - `hidden`  — каких NPC сейчас нет на карте (их места в GameState.npcs сохраняются);
 *   - `places`  — где стоят NPC, пока сценарий действует, и кто здесь появляется дополнительно;
 *   - `props`   — объекты поверх карты (баррикады);
 *   - `waves`   — волны врагов с союзным отрядом: волна выходит, когда её флаг становится истинным,
 *     и сразу начинает бой. Победа → `onWin`, флаг снимается. Сбежал или ушёл — флаг снимается, волну
 *     можно вызвать снова из диалога.
 * Для локаций глав с отрядами, которые просто стоят на карте, есть `forces` в zones.json (storyForces.ts).
 * Чистый TS, без Phaser; применяет src/scenes/map/Scenario.ts.
 */
import type { GameState } from '../model/gameState';
import { Prop, inBounds, idx, type MapData, type Point } from '../worldgen/types';

type Flags = Readonly<Record<string, unknown>>;
type SetFlag = (name: string, value: number | boolean | string | undefined) => void;

export interface ScenarioWave {
  /** Уникален в локации: из него собираются id врагов. */
  id: string;
  enemies: string[];
  /** Центр волны; нет — в 6–8 шагах от игрока. */
  near?: Point;
  allies?: string[];
  /** Где встают союзники; нет — рядом с игроком. */
  alliesNear?: Point;
  /** Множители ОЗ по id определения (и врагов, и союзников). */
  hpMul?: Record<string, number>;
}

export interface LocationScenario {
  location: string;
  hidden?(flags: Flags): readonly string[];
  places?(flags: Flags): Readonly<Record<string, Point>>;
  props?(flags: Flags): readonly (Point & { prop: Prop })[];
  waves?: Readonly<Record<string, (flags: Flags) => ScenarioWave | undefined>>;
  onWin?(flag: string, flags: Flags, set: SetFlag): void;
}

// ── Глава 8: осада Колодца ─────────────────────────────────────────

/** Осада идёт: глава открыта и ни один путь её ещё не снял. */
export const siegeOn = (f: Flags): boolean => !!f['ch7_done'] && !f['ch8_siege_over'];

/** Союзные отряды: флаг `ch8_squad_<id>` ставит ink (призыв по рации, Марта, Богдан) → бойцы. */
export const SIEGE_SQUADS: Readonly<Record<string, readonly string[]>> = {
  command: ['ally_militia', 'ally_militia'],
  well: ['ally_settler', 'ally_settler'],
  listeners: ['ally_listener', 'ally_listener'],
  silent: ['ally_silent'],
  volnaya: ['ally_volnaya', 'ally_volnaya'],
  rust: ['ally_rust', 'ally_rust'],
  woken: ['ally_woken', 'ally_woken'],
  drifters: ['ally_drifter', 'ally_drifter'],
  order: ['ally_order', 'ally_order'],
  sappers: ['ally_sapper'],
  caravan: ['ally_caravan', 'ally_caravan'],
};
/** Больше бойцов на стене не помещается (и ход союзников слишком долгий). */
export const MAX_SIEGE_ALLIES = 8;

/** Кто стоит на стене: двое ополченцев всегда, отряды — по флагам, Страж — если поднят. */
export function siegeAllies(f: Flags): string[] {
  const out = ['ally_militia', 'ally_militia'];
  const squads = Object.entries(SIEGE_SQUADS).filter(([id]) => f[`ch8_squad_${id}`]);
  // По одному от каждого отряда, затем вторые: при нехватке мест представлены все.
  for (const k of [0, 1]) for (const [, units] of squads) if (units[k]) out.push(units[k]);
  const room = f['ch8_warden_ally'] ? MAX_SIEGE_ALLIES - 1 : MAX_SIEGE_ALLIES;
  const list = out.slice(0, room);
  if (f['ch8_warden_ally']) list.push('ally_warden');
  return list;
}

/** Сколько волн до последней: 3, +1 при чистом небе (гл. 5), −1 без Литейного цеха (гл. 7), −1 за отряд. */
export function siegeWaveCount(f: Flags): number {
  const squads = Object.keys(SIEGE_SQUADS).filter((id) => f[`ch8_squad_${id}`]).length;
  const foundry = f['ch7_foundry'] === 'destroyed' || f['ch7_foundry'] === 'halted' ? 1 : 0;
  return Math.max(0, Math.min(4, 3 + (f['ch5_storm'] === 'stopped' ? 1 : 0) - foundry - squads));
}

const NABAT_WAVES: readonly (readonly string[])[] = [
  ['ch8_nabat_hound', 'ch8_nabat_hound', 'ch8_nabat_merc'],
  ['ch8_nabat_merc', 'ch8_nabat_merc', 'ch8_seeker'],
  ['ch8_siege_drone', 'ch8_nabat_merc'],
  ['ch8_seeker', 'ch8_seeker'],
];
/** При пакте с «Набатом» Колодец осаждает Голос: Часовые и Лунатики. */
const VOICE_WAVES: readonly (readonly string[])[] = [
  ['ch8_sleepwalker', 'ch8_sleepwalker', 'ch8_sleepwalker'],
  ['ch8_rodnik_sentinel', 'ch8_sleepwalker', 'ch8_sleepwalker'],
  ['ch8_rodnik_sentinel', 'ch8_rodnik_sentinel'],
  ['ch8_rodnik_sentinel', 'ch8_sleepwalker', 'ch8_sleepwalker', 'ch8_sleepwalker'],
];

/** Поправки ОЗ гл. 8 по прошлым главам (§5.7) и потрёпанный Страж. */
export function ch8HpMul(f: Flags): Record<string, number> {
  const m: Record<string, number> = {};
  if (f['ch7_foundry'] === 'destroyed') m['ch8_boss_prime_seeker'] = 1.1;
  if (f['ch4_sleepers'] === 'woken') m['ch8_rodnik_sentinel'] = 0.85;
  if (f['act1_turrets_turned'] && !f['act1_warden_offline']) m['ally_warden'] = 0.5;
  return m;
}

/** Номер текущей волны (0…) и последняя ли она. */
export function siegeStep(f: Flags): { wave: number; total: number; last: boolean } {
  const total = siegeWaveCount(f);
  const wave = Math.min(total, Number(f['ch8_siege_wave'] ?? 0) || 0);
  return { wave, total, last: wave >= total };
}

/** Волна у ворот. Последняя — Ловчий со свитой (или старшие Часовые, если осаждает Голос). */
export function siegeWave(f: Flags): ScenarioWave {
  const pact = !!f['ch7_nabat_pact'];
  const { wave, last } = siegeStep(f);
  const enemies = last
    ? pact
      ? ['ch8_rodnik_sentinel', 'ch8_rodnik_sentinel', 'ch8_sleepwalker', 'ch8_sleepwalker']
      : f['ch8_boss_gone']
        ? ['ch8_seeker', 'ch8_seeker', 'ch8_nabat_hound'] // Ловчий убит в стане, но бой у ворот уже начат
        : ['ch8_boss_prime_seeker', 'ch8_nabat_hound']
    : [...(pact ? VOICE_WAVES : NABAT_WAVES)[wave]!];
  // Колодец без воды (Голос выключен с акта 1): люди слабее, осада смелее.
  if (last && f['act1_voice_off']) enemies.push(pact ? 'ch8_sleepwalker' : 'ch8_siege_drone');
  return { id: `siege${wave}`, enemies, near: { x: 31, y: 41 }, allies: siegeAllies(f), alliesNear: { x: 31, y: 34 }, hpMul: ch8HpMul(f) };
}

/** Флаги победы в осаде на стене: путь — по плану (`ch8_plan`: fight | rally | warden). */
export function winSiege(f: Flags, set: SetFlag): void {
  const plan = f['ch8_plan'] === 'rally' || f['ch8_plan'] === 'warden' ? (f['ch8_plan'] as string) : 'fight';
  if (!f['ch7_nabat_pact']) set('ch8_boss_gone', true);
  set('ch8_siege_broken', true);
  set('ch8_way', plan);
  set('ch8_siege_over', true);
  set(`ch8_way_${plan}`, true);
}

const BARRICADE: readonly (Point & { prop: Prop })[] = [
  ...[22, 23, 25, 27, 35, 37, 39, 40].map((x) => ({ x, y: 37, prop: Prop.BigRock })),
  ...[24, 28, 34, 38].map((x) => ({ x, y: 37, prop: Prop.Rock })),
  ...[29, 33].map((x) => ({ x, y: 36, prop: Prop.Rock })),
  ...[26, 36].map((x) => ({ x, y: 37, prop: Prop.Debris })),
];

/** Жители, которые прячутся в погребе Зои, пока идёт осада. */
export const SIEGE_HIDDEN: readonly string[] = ['farmer_gleb', 'kid_sanya', 'barkeep_zoya', 'broker_kos', 'scribe_ilya', 'board_well'];

const HUB: LocationScenario = {
  location: 'hub_well',
  hidden: (f) => (siegeOn(f) ? SIEGE_HIDDEN : []),
  places: (f) => ({
    ...(siegeOn(f)
      ? { elder_marta: { x: 28, y: 21 }, radio_vik: { x: 35, y: 21 }, guard_bogdan: { x: 30, y: 32 }, medic_lena: { x: 25, y: 26 } }
      : {}),
    ...(f['ch7_done'] ? { ch8_quartermaster: { x: 37, y: 26 } } : {}),
    // Разбуженная Ната — у матери в доме старейшины.
    ...(f['ch8_nata'] === 'awake' && f['ch8_core_done'] ? { ch8_nata: { x: 25, y: 14 } } : {}),
  }),
  props: (f) => (siegeOn(f) ? BARRICADE : []),
  waves: { ch8_siege_battle: (f) => (siegeOn(f) ? siegeWave(f) : undefined) },
  onWin: (_flag, f, set) => {
    if (siegeStep(f).last) winSiege(f, set);
    else set('ch8_siege_wave', siegeStep(f).wave + 1);
  },
};

/** Побочка Вика: дроны-осаждающие на вышке акта 1. */
const TOWER: LocationScenario = {
  location: 'radio_tower',
  waves: {
    ch8_tower_fight: (f) => ({
      id: 'ch8tower',
      enemies: f['ch7_nabat_pact'] ? ['ch8_rodnik_sentinel', 'ch8_sleepwalker', 'ch8_sleepwalker'] : ['ch8_siege_drone', 'ch8_siege_drone', 'ch8_nabat_merc'],
      hpMul: ch8HpMul(f),
    }),
  },
  onWin: (_flag, _f, set) => set('ch8_tower_clear', true),
};

export const SCENARIOS: readonly LocationScenario[] = [HUB, TOWER];

export function scenarioFor(locationId: string | undefined): LocationScenario | undefined {
  return SCENARIOS.find((s) => s.location === locationId);
}

/** Объекты сценария — в карту, до отрисовки. Занятые клетки не трогает. */
export function applyScenarioProps(locationId: string | undefined, map: MapData, flags: Flags): void {
  for (const p of scenarioFor(locationId)?.props?.(flags) ?? [])
    if (inBounds(map, p.x, p.y) && map.props[idx(map, p.x, p.y)] === Prop.None) map.props[idx(map, p.x, p.y)] = p.prop;
}

/** Вид локации: если он сменился (осада снята), сцену надо пересобрать. */
export function scenarioLayout(locationId: string | undefined, flags: Flags): string {
  const s = scenarioFor(locationId);
  return s ? JSON.stringify([s.hidden?.(flags) ?? [], s.places?.(flags) ?? {}, s.props?.(flags) ?? []]) : '';
}

/** NPC, которых сценарий селит здесь: переселить из прежней локации или добавить. Мутирует `game.npcs`. */
export function settleScenarioNpcs(game: Pick<GameState, 'npcs' | 'flags'>, locationId: string, known: (id: string) => boolean, own: readonly string[] = []): void {
  for (const [npcId, at] of Object.entries(scenarioFor(locationId)?.places?.(game.flags) ?? {})) {
    const cur = game.npcs.find((p) => p.npcId === npcId);
    // Свои жители карты (`own`) встают на свои места обычным размещением: сценарий сдвигает их только на показ.
    if (cur?.locationId === locationId || !known(npcId) || own.includes(npcId)) continue;
    if (cur) Object.assign(cur, { locationId, ...at });
    else game.npcs.push({ npcId, locationId, ...at });
  }
}
