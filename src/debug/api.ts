/**
 * Debug-API (spec 16, только dev): все функции доступны из консоли как `globalThis.dbg` и из панели.
 * Тексты — только по-русски. Подключается динамическим import() из main.ts под `import.meta.env.DEV`.
 */
import type Phaser from 'phaser';
import { addXp, derivedStats, skillValue } from '../model/character';
import { allItemDefs, findItemDef } from '../model/content';
import { advanceTime, clearGame, getFlag, getGame, hasGame, newGame, randomWorldSeed, setCurrentLocation, setFlag, type FlagValue } from '../model/game';
import { addItem } from '../model/inventory';
import { getPlayer, hasPlayer, notifyPlayerChanged } from '../model/session';
import { ATTRIBUTES, SKILLS, type AttributeId, type SkillId } from '../model/types';
import { allQuests, completeQuest, failQuest, getQuestDef, manualQuestDefs, questStatus, setQuestStage, startQuest } from '../quests';
import { allEnemyDefs, registerEnemyDef } from '../rules/combat/enemies';
import { TEST_ENEMIES } from './testEnemies';
import { CombatController } from '../scenes/map/CombatController';
import { setCombatSpeed } from '../scenes/map/CombatFx';
import { enterLocation } from '../scenes/map/Transitions';
import { hasKnot, resetStory } from '../story';
import { installWorldGenerator, revealLocation, START_ID } from '../world';
import type { Point } from '../worldgen/types';
import { installOverlays, overlayState } from './overlay';

type Scene = Phaser.Scene;

export interface DebugState {
  god: boolean;
  fast: boolean;
  tapTeleport: boolean;
  reveal: boolean;
}

export const state: DebugState = { god: false, fast: false, tapTeleport: false, reveal: false };

let game!: Phaser.Game;
const origMaxHp = new WeakMap<object, number>();
const GOD_HP = 99999;

/** Открытые сцены игры сверху вниз. */
function active(): Scene[] {
  return game.scene.getScenes(true);
}

function localMap(): (Scene & { debugApi(): ReturnType<import('../scenes/LocalMapScene').LocalMapScene['debugApi']>; debugTapHook?: (c: Point) => boolean }) | undefined {
  const s = game.scene.getScene('LocalMap');
  return s && game.scene.isActive('LocalMap') ? (s as never) : undefined;
}

/** Сцена-носитель для переходов: карта мира или локальная (в том числе на паузе под диалогом). */
function hostScene(): Scene | undefined {
  for (const key of ['LocalMap', 'WorldMap']) {
    if (game.scene.isActive(key) || game.scene.isPaused(key)) return game.scene.getScene(key);
  }
  return undefined;
}

function needGame(): void {
  if (!hasGame()) throw new Error('Игра не начата (создай персонажа)');
}

function ok(msg: string): string {
  console.info('[dbg]', msg);
  return msg;
}

export function installApi(g: Phaser.Game): void {
  game = g;
  CombatController.debug = {
    beforeApply(s) {
      if (!state.god) return;
      const p = s.combatants['player'];
      if (!p || !p.alive) return;
      if (!origMaxHp.has(p)) origMaxHp.set(p, p.maxHp);
      p.maxHp = GOD_HP;
      p.hp = GOD_HP;
    },
    afterFinish(p) {
      const m = origMaxHp.get(p);
      if (m === undefined) return;
      p.maxHp = m;
      p.hp = Math.min(m, Math.max(1, p.hp > m ? m : p.hp));
      if (state.god) p.hp = m;
    },
  };
  installOverlays(g, () => localMap());
  (globalThis as Record<string, unknown>).dbg = dbg;
  console.info('[debug] dbg.help() — список команд; ` (тильда) или тап тремя пальцами — панель');
}

// ── Карта и перемещение ─────────────────────────────────────────────

/** Все локации мира: id, имя, клетка, открыта ли. */
export function locations(): { id: string; name: string; wx: number; wy: number; kind: string; discovered: boolean }[] {
  needGame();
  return Object.values(getGame().world.locations).map((l) => ({ id: l.id, name: l.name, wx: l.wx, wy: l.wy, kind: l.kind, discovered: l.discovered }));
}

/** Показать/скрыть всю локальную карту (туман войны снят, все враги видны). */
export function revealMap(on = true): string {
  const api = localMap()?.debugApi();
  if (!api?.fog) return 'Нет локальной карты';
  api.fog.debugRevealAll = on;
  state.reveal = on;
  api.refreshFov();
  return ok(on ? 'Вся карта видна' : 'Туман вернулся');
}

/** Открыть все локации на глобальной карте (включая скрытые сюжетные). */
export function revealWorld(): string {
  needGame();
  const w = getGame().world;
  for (const c of w.cells) c.revealed = true;
  for (const l of Object.values(w.locations)) {
    l.discovered = true;
    revealLocation(w, l.id);
  }
  restartIf('WorldMap');
  return ok(`Открыто локаций: ${Object.keys(w.locations).length}`);
}

function restartIf(key: string): void {
  if (game.scene.isActive(key)) game.scene.getScene(key).scene.restart();
}

/** Телепорт: `tp('signal_bunker')` — в локацию мира; `tp(x, y)` — в клетку локальной карты. */
export function tp(target: string | number, y?: number): string {
  needGame();
  if (typeof target === 'number') {
    const api = localMap()?.debugApi();
    if (!api) return 'Нет локальной карты';
    return api.teleport({ x: target, y: y ?? 0 }) ? ok(`Игрок в клетке ${target},${y}`) : 'Клетка непроходима или вне карты';
  }
  const g = getGame();
  const def = g.world.locations[target];
  if (!def) return `Нет локации «${target}». dbg.locs() — список`;
  def.discovered = true;
  revealLocation(g.world, def.id);
  const from = localMap();
  from?.debugApi()?.saveLocation();
  g.world.px = def.wx;
  g.world.py = def.wy;
  const scene = hostScene();
  if (!scene) return 'Нужна карта (локальная или глобальная)';
  for (const key of ['UI', 'Pda', 'Container', 'Dialogue', 'Trade', 'Board', 'NpcMenu', 'LevelUp', 'Confirm']) {
    if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key);
  }
  state.reveal = false;
  state.tapTeleport = false;
  setCurrentLocation(undefined);
  enterLocation(scene, target);
  return ok(`Телепорт в ${def.name} (${target})`);
}

/** Телепорт тапом по клетке: следующий тап по карте переставляет игрока (on=true — постоянно). */
export function tapTeleport(on = true): string {
  state.tapTeleport = on;
  const s = localMap();
  if (s) s.debugTapHook = on ? (c) => !!s.debugApi()?.teleport(c) : undefined;
  return ok(on ? 'Тап по клетке телепортирует' : 'Телепорт тапом выключен');
}

// ── Персонаж ────────────────────────────────────────────────────────

export function itemSearch(q: string): { id: string; name: string; kind: string }[] {
  const s = q.trim().toLowerCase();
  return allItemDefs()
    .filter((d) => !s || d.id.toLowerCase().includes(s) || d.name.toLowerCase().includes(s))
    .map((d) => ({ id: d.id, name: d.name, kind: d.kind }));
}

export function give(id: string, n = 1): string {
  needGame();
  if (!findItemDef(id)) return `Нет предмета «${id}». dbg.items('часть')`;
  addItem(getPlayer().inventory, id, n);
  notifyPlayerChanged();
  return ok(`+${n} × ${id}`);
}

export function xp(n: number): string {
  needGame();
  const { levelsGained } = addXp(getPlayer().character, n);
  notifyPlayerChanged();
  return ok(`+${n} опыта, уровней: ${levelsGained}, теперь уровень ${getPlayer().character.level}`);
}

export function money(n: number): string {
  needGame();
  const inv = getPlayer().inventory;
  inv.money = Math.max(0, inv.money + n);
  notifyPlayerChanged();
  return ok(`Жетонов: ${inv.money}`);
}

export function heal(): string {
  needGame();
  const c = getPlayer().character;
  c.hp = derivedStats(c, getPlayer().inventory).maxHp;
  notifyPlayerChanged();
  return ok(`ОЗ ${c.hp}`);
}

/** God mode: в бою игрок не получает урон. */
export function god(on = !state.god): string {
  state.god = on;
  return ok(`God mode: ${on ? 'вкл' : 'выкл'}`);
}

/** Установить навык (итог = базовое+вложенное+бонус; подгоняем вложенные очки) или атрибут (1..10). */
export function stat(id: string, value: number): string {
  needGame();
  const c = getPlayer().character;
  if ((ATTRIBUTES as readonly string[]).includes(id)) {
    c.attributes[id as AttributeId] = Math.max(1, Math.min(10, Math.round(value)));
    notifyPlayerChanged();
    return ok(`Атрибут ${id} = ${c.attributes[id as AttributeId]}`);
  }
  if ((SKILLS as readonly string[]).includes(id)) {
    const sk = id as SkillId;
    const cur = skillValue(c, sk);
    c.skillInvested[sk] = Math.max(0, c.skillInvested[sk] + Math.round(value) - cur);
    notifyPlayerChanged();
    return ok(`Навык ${id} = ${skillValue(c, sk)}`);
  }
  return `Неизвестно «${id}». Атрибуты: ${ATTRIBUTES.join(', ')}; навыки: ${SKILLS.join(', ')}`;
}

// ── Квесты, флаги, диалоги ──────────────────────────────────────────

export function quests(): { id: string; title: string; status: string; stage?: string; stages: string[]; outcomes: string[] }[] {
  needGame();
  const ids = new Set<string>([...manualQuestDefs().map((d) => d.id), ...allQuests().map((q) => q.id)]);
  return [...ids].map((id) => {
    const def = getQuestDef(id);
    const st = allQuests().find((q) => q.id === id);
    return {
      id,
      title: def?.title ?? id,
      status: questStatus(id),
      stage: st?.stage,
      stages: def?.stages.map((s) => s.id) ?? [],
      outcomes: Object.keys(def?.outcomes ?? {}),
    };
  });
}

/** `quest(id)` — старт; `quest(id, 'stage')` — на стадию (не начатый стартует). */
export function quest(id: string, stage?: string): string {
  needGame();
  if (!getQuestDef(id)) return `Нет квеста «${id}»`;
  const res = stage ? setQuestStage(id, stage) : startQuest(id);
  return res ? ok(`Квест ${id}: ${questStatus(id)}${stage ? `, стадия ${stage}` : ''}`) : `Не вышло: ${id} (${questStatus(id)}); стадии: ${quests().find((q) => q.id === id)?.stages.join(', ')}`;
}

export function questDone(id: string, outcome?: string): string {
  needGame();
  return completeQuest(id, outcome) ? ok(`Квест ${id} завершён${outcome ? ` (исход ${outcome})` : ''}`) : `Не вышло завершить ${id}`;
}

export function questFail(id: string): string {
  needGame();
  return failQuest(id) ? ok(`Квест ${id} провален`) : `Не вышло провалить ${id}`;
}

export function flags(filter = ''): Record<string, FlagValue> {
  needGame();
  const out: Record<string, FlagValue> = {};
  for (const [k, v] of Object.entries(getGame().flags)) if (!k.startsWith('qdef_') && k.includes(filter)) out[k] = v;
  return out;
}

/** `flag(name)` — прочитать; `flag(name, value)` — поставить; `flag(name, undefined)` через `unflag`. */
export function flag(name: string, ...rest: [FlagValue?]): FlagValue | undefined | string {
  needGame();
  if (rest.length === 0) return getFlag(name);
  setFlag(name, rest[0]);
  return ok(`${name} = ${String(rest[0])}`);
}

export function unflag(name: string): string {
  needGame();
  setFlag(name, undefined);
  return ok(`Флаг ${name} удалён`);
}

/** Эпилог: поставить флаги финала (`ending`, `ending_<x>`, варианты) — экран откроется сам, когда закроется диалог. */
export function epilogue(ending = 'iron', variant?: string, variant2?: string): string {
  needGame();
  setFlag('epilogue_done', undefined);
  for (const e of ['new_air', 'silence', 'operator', 'iron', 'free_choir']) setFlag(`ending_${e}`, undefined);
  setFlag(`ending_${ending}`, true);
  setFlag('ending_variant', variant);
  setFlag('ending_variant2', variant2);
  setFlag('ending', ending);
  return ok(`Эпилог: ${ending}${variant ? ` / ${variant}` : ''}${variant2 ? ` / ${variant2}` : ''}`);
}

/** Запустить диалог с узла ink (`knot` или `knot.stitch`). */
export function dialog(knot: string, npcId?: string): string {
  needGame();
  if (!hasKnot(knot)) return `Нет узла ink «${knot}»`;
  const scene = active().find((s) => s.scene.key === 'LocalMap');
  if (!scene) return 'Диалог открывается поверх локальной карты';
  scene.scene.launch('Dialogue', { knot, npcId });
  scene.scene.bringToTop('Dialogue');
  return ok(`Диалог ${knot}`);
}

// ── Бой ─────────────────────────────────────────────────────────────

/** Ускорить ИИ и анимации боя: без анимаций и пауз. */
export function fast(on = !state.fast): string {
  state.fast = on;
  setCombatSpeed(on ? 0 : 1);
  return ok(`Быстрый бой: ${on ? 'вкл' : 'выкл'}`);
}

export function killAll(): string {
  const c = localMap()?.debugApi()?.combat;
  if (!c?.active) return 'Бой не идёт';
  c.debugKillAll();
  return ok('Все враги убиты');
}

/** Убить всех врагов на карте вне боя тоже (помечает мёртвыми, без лута). */
export function enemies(): { id: string; name: string; hp: number; alive: boolean; x: number; y: number }[] {
  const api = localMap()?.debugApi();
  return (api?.enemies?.list ?? []).map((e) => ({ id: e.c.id, name: e.c.name, hp: e.c.hp, alive: e.c.alive, x: e.c.pos.x, y: e.c.pos.y }));
}

export function enemyTypes(): string[] {
  return allEnemyDefs().map((d) => d.id);
}

/** Зарегистрировать временных врагов с боевыми возможностями §5.10 (dbg_summoner, dbg_phaser, dbg_hammer…). */
export function testEnemies(): string {
  const out: string[] = [];
  for (const d of TEST_ENEMIES) {
    const warns = registerEnemyDef(d);
    out.push(`${String(d.id)}${warns.length ? ` (${warns.join('; ')})` : ''}`);
  }
  return ok(`Тестовые враги: ${out.join(', ')}`);
}

/** Поставить врага типа `id` в клетку со смещением (dx, dy) от игрока (вне боя — он ждёт, в бою — вступит при виде игрока). */
export function spawn(id: string, dx = 3, dy = 0): string {
  const api = localMap()?.debugApi();
  if (!api?.map || !api.enemies) return 'Нет локальной карты';
  const me = api.cell();
  const at = { x: me.x + dx, y: me.y + dy };
  const e = api.enemies.add({ enemyDefId: id, pos: at, groupId: `dbg:${id}:${Date.now()}` });
  if (!e) return `Не удалось создать «${id}» (dbg.testEnemies()?)`;
  api.refreshFov();
  return ok(`${e.c.name} в (${at.x},${at.y})`);
}

/** Союзный отряд рядом с игроком (API глав LocalMapScene.spawnAllies). */
export function ally(id = 'dbg_ally', n = 1): string {
  const s = localMap() as unknown as { spawnAllies?: (ids: string[]) => { c: { name: string } }[] } | undefined;
  if (!s?.spawnAllies) return 'Нет локальной карты';
  const made = s.spawnAllies(Array.from({ length: n }, () => id));
  return ok(`Союзники: ${made.map((m) => m.c.name).join(', ') || 'нет места'}`);
}

/** Сетка клеток на локальной карте. */
export function grid(on = !overlayState.grid): string {
  overlayState.grid = on;
  return ok(`Сетка: ${on ? 'вкл' : 'выкл'}`);
}

/** Линии огня от игрока до видимых врагов с укрытиями. */
export function lof(on = !overlayState.lof): string {
  overlayState.lof = on;
  return ok(`Линии огня: ${on ? 'вкл' : 'выкл'}`);
}

// ── Мир ─────────────────────────────────────────────────────────────

/** Новая игра с тем же персонажем и заданным сидом мира; игрок — в стартовой локации. */
export function seed(n: number = randomWorldSeed()): string {
  if (!hasPlayer()) return 'Сначала создай персонажа';
  const player = structuredClone(getPlayer());
  installWorldGenerator();
  const scene = hostScene();
  clearGame();
  resetStory();
  newGame(player, n);
  const g = getGame();
  if (!g.world.locations[START_ID]) return 'В мире нет стартовой локации';
  for (const key of ['UI', 'Pda', 'Container', 'Dialogue', 'Trade', 'Board', 'NpcMenu', 'LevelUp', 'Confirm']) {
    if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key);
  }
  state.reveal = false;
  state.tapTeleport = false;
  if (scene) {
    setCurrentLocation(START_ID);
    enterLocation(scene, START_ID);
  }
  return ok(`Новый мир, сид ${n}`);
}

/** Пропустить время, минуты (`skip(60)` — час; `skip(24*60)` — сутки). */
export function skip(minutes: number): string {
  needGame();
  advanceTime(minutes);
  const t = getGame().time;
  return ok(`День ${t.day}, ${String(Math.floor(t.minute / 60)).padStart(2, '0')}:${String(t.minute % 60).padStart(2, '0')}`);
}

export function help(): string {
  const text = HELP.map(([cmd, d]) => `${cmd.padEnd(30)} ${d}`).join('\n');
  console.info(text);
  return text;
}

export const HELP: [string, string][] = [
  ['dbg.reveal(on?)', 'вся локальная карта без тумана'],
  ['dbg.revealWorld()', 'открыть все локации на глобальной карте'],
  ['dbg.tp(id)', 'телепорт в локацию мира (dbg.locs())'],
  ['dbg.tp(x, y)', 'телепорт в клетку локальной карты'],
  ['dbg.tapTp(on?)', 'телепорт тапом по клетке'],
  ['dbg.give(id, n?)', 'выдать предмет (dbg.items("поиск"))'],
  ['dbg.xp(n)', 'выдать опыт'],
  ['dbg.money(n)', 'добавить жетоны'],
  ['dbg.heal()', 'полное лечение'],
  ['dbg.god(on?)', 'god mode в бою'],
  ['dbg.stat(id, v)', 'навык или атрибут'],
  ['dbg.quests()', 'список квестов'],
  ['dbg.quest(id, stage?)', 'старт / переход на стадию'],
  ['dbg.questDone(id, outcome?)', 'завершить с исходом'],
  ['dbg.questFail(id)', 'провалить'],
  ['dbg.flags(filter?)', 'флаги'],
  ['dbg.flag(name, value?)', 'прочитать / поставить флаг'],
  ['dbg.unflag(name)', 'удалить флаг'],
  ['dbg.epilogue(ending?, variant?, variant2?)', 'экран эпилога: new_air | silence | operator | iron | free_choir'],
  ['dbg.dialog(knot, npc?)', 'запустить узел ink'],
  ['dbg.fast(on?)', 'ускорить бой (без анимаций)'],
  ['dbg.killAll()', 'убить всех врагов в бою'],
  ['dbg.testEnemies()', 'временные враги с возможностями §5.10'],
  ['dbg.spawn(id, dx?, dy?)', 'поставить врага рядом с игроком'],
  ['dbg.ally(id?, n?)', 'союзный отряд рядом с игроком'],
  ['dbg.grid(on?)', 'сетка клеток'],
  ['dbg.lof(on?)', 'линии огня и укрытия'],
  ['dbg.seed(n?)', 'новая игра с сидом'],
  ['dbg.skip(min)', 'пропустить время (минуты)'],
  ['dbg.panel()', 'открыть/закрыть панель'],
];

export let togglePanel: () => void = () => undefined;
export function setPanelToggle(fn: () => void): void {
  togglePanel = fn;
}

export const dbg = {
  help,
  reveal: revealMap,
  revealWorld,
  locs: locations,
  tp,
  tapTp: tapTeleport,
  items: itemSearch,
  give,
  xp,
  money,
  heal,
  god,
  stat,
  quests,
  quest,
  questDone,
  questFail,
  flags,
  flag,
  unflag,
  epilogue,
  dialog,
  fast,
  killAll,
  enemies,
  enemyTypes,
  testEnemies,
  spawn,
  ally,
  grid,
  lof,
  seed,
  skip,
  panel: () => togglePanel(),
  state,
  get game() {
    return game;
  },
};
