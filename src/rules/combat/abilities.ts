/**
 * Боевые возможности врагов (docs/story/chapters.md §5.10, схема полей — docs/enemies.md).
 * Чистый TS, без Phaser. Движок (engine.ts) зовёт хуки: начало хода, после действия, атака, ход;
 * правила (rules.ts) и ИИ берут отсюда модификаторы попадания, зрение в буре, бесплатные шаги.
 *
 * Возможности срабатывают сами в начале хода носителя (призыв, сеть, крюк, телеграф, мины…),
 * а не через новые Action: ИИ остаётся прежним и решает, куда идти и кого бить, уже после них.
 *
 * Модуль не импортирует rules.ts/engine.ts (они импортируют его): нужные операции движка
 * приходят параметром `ops`.
 */
import { t as tr } from '../../core/i18n';
import type { Rng } from '../../core/rng';
import { slowImmune, stormSightOf } from '../../model/effects';
import { countItem } from '../../model/inventory';
import type { AttackTraits, DamageType } from '../../model/types';
import type { Point } from '../../worldgen/types';
import { getWeather } from '../weather';
import { chebyshev, lineOfFire } from '../los';
import { createEnemy, findEnemyDef, isImmobile, isMechanical, PLAYER_ID, type EnemyDefExt } from './enemies';
import {
  sideOf,
  type AbilityEventKind,
  type AbilityRuntime,
  type AuraDef,
  type BodyPart,
  type CellZone,
  type Combatant,
  type CombatantId,
  type CombatEvent,
  type CombatMap,
  type CombatState,
  type DamageRange,
  type NonLethalDef,
  type Mine,
  type StatusEffect,
  type SummonDef,
  type ZoneDef,
} from './types';

/** Буря: штраф к зрению и к попаданию дальше STORM_RANGE клеток. */
export const STORM_SIGHT = 3;
export const STORM_HIT = 10;
export const STORM_RANGE = 6;
/** Засада: первая атака — внезапная. */
export const AMBUSH_HIT = 20;
export const AMBUSH_CRIT = 20;
/** Общий счётчик оглушений для `mercy_score()` (§4.2). */
export const MERCY_FLAG = 'mercy_stuns';

/** Операции движка, нужные возможностям. */
export interface EngineOps {
  setHp(c: Combatant, hp: number, events: CombatEvent[]): void;
  kill(c: Combatant, events: CombatEvent[]): void;
  spendAp(c: Combatant, cost: number, events: CombatEvent[]): void;
  /** Урон с бронёй по торсу (после порога и сопротивления). */
  armored(t: Combatant, raw: number, type: DamageType, pierce?: number): number;
  /** Сопротивление по торсу: броня, природа, перки, препараты. */
  resist(t: Combatant, type: DamageType): number;
  addStatus(t: Combatant, eff: StatusEffect, events: CombatEvent[]): void;
}

// ── Доступ ──────────────────────────────────────────────────────────

export function defOf(c: Combatant): EnemyDefExt | undefined {
  return c.enemyDefId ? findEnemyDef(c.enemyDefId) : undefined;
}

export function runtime(c: Combatant): AbilityRuntime {
  if (!c.ab) c.ab = { turns: 0, last: {}, uses: {}, phase: -1 };
  return c.ab;
}

const side = (c: Combatant) => sideOf(c.faction);
/** Противники: разные стороны, нейтралы ни с кем. */
export function opposed(a: Combatant, b: Combatant): boolean {
  const sa = side(a);
  const sb = side(b);
  return sa !== sb && sa !== 'neutral' && sb !== 'neutral';
}

function living(state: CombatState): Combatant[] {
  return Object.values(state.combatants).filter((c) => c.alive);
}

function auraList(a: AuraDef | AuraDef[] | undefined): AuraDef[] {
  return a === undefined ? [] : Array.isArray(a) ? a : [a];
}

function inCells(cells: readonly Point[], p: Point): boolean {
  return cells.some((c) => c.x === p.x && c.y === p.y);
}

function ev(who: CombatantId, kind: AbilityEventKind, log?: string, extra: Partial<Extract<CombatEvent, { type: 'ability' }>> = {}): CombatEvent {
  return { type: 'ability', who, kind, log, ...extra };
}

/** Квадрат радиуса r вокруг точки, в пределах карты и только проходимые клетки. */
export function squareCells(map: CombatMap, center: Point, r: number): Point[] {
  const out: Point[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const x = center.x + dx;
      const y = center.y + dy;
      if (x < 0 || y < 0 || x >= map.width || y >= map.height || !map.isWalkable(x, y)) continue;
      out.push({ x, y });
    }
  return out;
}

function occupiedBy(state: CombatState, p: Point, except?: CombatantId): Combatant | undefined {
  return Object.values(state.combatants).find((c) => c.alive && c.id !== except && !c.ab?.burrowed && c.pos.x === p.x && c.pos.y === p.y);
}

/** Ближайшая свободная проходимая клетка к `near` (кольцами до `maxR`). */
export function freeCellNear(state: CombatState, map: CombatMap, near: Point, maxR = 3, except?: CombatantId): Point | undefined {
  for (let r = 0; r <= maxR; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const p = { x: near.x + dx, y: near.y + dy };
        if (p.x < 0 || p.y < 0 || p.x >= map.width || p.y >= map.height || !map.isWalkable(p.x, p.y)) continue;
        if (!occupiedBy(state, p, except)) return p;
      }
  return undefined;
}

/** Видит ли a участника b: радиус зрения (с бурей) и линия обзора. Скрытых не видит. */
function sees(map: CombatMap, a: Combatant, b: Combatant): boolean {
  if (b.hidden) return false;
  const r = Math.max(1, a.sight - weatherSightPenalty(a));
  const dx = a.pos.x - b.pos.x;
  const dy = a.pos.y - b.pos.y;
  if (dx * dx + dy * dy > r * r + r) return false;
  return lineOfFire(map, a.pos, b.pos).clear;
}

/** Цель возможности: игрок, если `priorityTarget` или он ближе всех; иначе ближайший видимый противник. */
function pickTarget(state: CombatState, map: CombatMap, c: Combatant, range: number): Combatant | undefined {
  const foes = living(state).filter((f) => opposed(c, f) && chebyshev(c.pos, f.pos) <= range && sees(map, c, f));
  if (foes.length === 0) return undefined;
  const d = defOf(c);
  if (d?.priorityTarget) {
    const p = foes.find((f) => f.id === PLAYER_ID);
    if (p) return p;
  }
  foes.sort((a, b) => chebyshev(c.pos, a.pos) - chebyshev(c.pos, b.pos) || (a.id === PLAYER_ID ? -1 : b.id === PLAYER_ID ? 1 : 0));
  return foes[0];
}

/** Готова ли периодическая возможность на этом ходу. */
function ready(ab: AbilityRuntime, key: string, every: number, first = every): boolean {
  const last = ab.last[key];
  return last === undefined ? ab.turns >= first : ab.turns - last >= every;
}

function rollRange(rng: Rng, r: DamageRange): number {
  return rng.int(r.min, r.max);
}

// ── Модификаторы для rules.ts и ИИ ─────────────────────────────────

/** На сколько клеток буря режет обзор участнику (очки бури смягчают, `ignoresStorm` — не режет). */
export function weatherSightPenalty(c: Combatant): number {
  if (getWeather() !== 'storm' || defOf(c)?.ignoresStorm) return 0;
  return stormSightOf(c.inventory, STORM_SIGHT);
}

/** Бесплатные шаги этого хода (рывок). */
export function freeSteps(c: Combatant): number {
  return c.ab?.freeSteps ?? 0;
}

/** Штраф к попаданию по цели от уклонения (огонь и взрывы — без штрафа). */
export function evasionOf(target: Combatant, damageType: DamageType): number {
  if (damageType === 'fire' || damageType === 'explosive') return 0;
  return defOf(target)?.evasion ?? 0;
}

/**
 * Модификатор попадания от возможностей: ауры, метка, завеса на клетках, буря, засада, уклонение цели.
 * Прибавляется к `modifier` в HitParams (previewAttack, ИИ).
 */
export function abilityHitModifier(
  state: CombatState,
  attacker: Combatant,
  target: Combatant,
  opts: { distance: number; damageType: DamageType; from?: Point; targetPos?: Point },
): number {
  let m = 0;
  const from = opts.from ?? attacker.pos;
  const at = opts.targetPos ?? target.pos;
  for (const c of Object.values(state.combatants)) {
    if (!c.alive) continue;
    const d = defOf(c);
    if (!d) continue;
    if (c.id !== attacker.id)
      for (const au of auraList(d.aura)) {
        if (chebyshev(c.pos, from) > au.radius) continue;
        if (au.affects === 'allies' ? side(c) === side(attacker) : opposed(c, attacker)) m += au.hit;
      }
    if (d.mark && c.ab?.markTarget === target.id && side(c) === side(attacker)) m += d.mark.hit;
  }
  let veil = 0;
  for (const z of state.zones ?? []) {
    if (!z.hit) continue;
    if (inCells(z.cells, from) || inCells(z.cells, at)) veil = Math.min(veil, z.hit);
  }
  m += veil;
  if (getWeather() === 'storm' && opts.distance > STORM_RANGE && !defOf(attacker)?.ignoresStorm) m -= STORM_HIT;
  if (attacker.ab?.ambushReady) m += AMBUSH_HIT;
  m -= evasionOf(target, opts.damageType);
  return m;
}

/** Прибавка к шансу крита (засада). */
export function abilityCritBonus(attacker: Combatant): number {
  return attacker.ab?.ambushReady ? AMBUSH_CRIT : 0;
}

/** Опасность клетки для ИИ (в очках HP): отмеченный удар противника, урон зоны. */
export function cellHazard(state: CombatState, self: Combatant, p: Point): number {
  let h = 0;
  for (const t of state.telegraphs ?? []) {
    if (t.traits) continue; // заложенный заряд ИИ не замечает
    const owner = state.combatants[t.owner];
    if (owner && opposed(owner, self) && inCells(t.cells, p)) h += (t.damage.min + t.damage.max) / 2 + 6;
  }
  for (const z of state.zones ?? []) if (z.damage && inCells(z.cells, p)) h += z.damage * 1.5;
  return h;
}

/** Можно ли целиться в участника (нет — скрыт или под землёй). */
export function untargetable(attacker: Combatant, target: Combatant): string | null {
  if (target.ab?.invulnerable) return tr(defOf(target)?.guardedBy ? 'combat.err.guarded' : 'combat.err.underground');
  if (target.hidden && opposed(attacker, target)) return tr('combat.err.hidden');
  return null;
}

/** Цель с nonLethal: «Оглушить» доступно. */
export function nonLethalDef(c: Combatant): NonLethalDef | undefined {
  const v = defOf(c)?.nonLethal;
  if (!v) return undefined;
  return v === true ? {} : v;
}

/** Ложная копия или призванный — без опыта и лута. */
export function noRewards(c: Combatant): boolean {
  return !!c.ab?.decoyOf || !!c.ab?.summonedBy;
}

// ── Видимость ───────────────────────────────────────────────────────

function nearestFoeDist(state: CombatState, c: Combatant): number {
  let best = Infinity;
  for (const f of living(state)) if (opposed(c, f)) best = Math.min(best, chebyshev(c.pos, f.pos));
  return best;
}

/** Пересчитать `hidden` у всех живых (засада, невидимость, маскировка, под землёй). */
export function refreshHidden(state: CombatState, events: CombatEvent[]): void {
  for (const c of living(state)) {
    const d = defOf(c);
    const ab = c.ab;
    let hidden = false;
    if (d && ab) {
      const dist = nearestFoeDist(state, c);
      if (ab.burrowed) hidden = true;
      else if (ab.cloakUntil !== undefined && ab.cloakUntil > ab.turns) hidden = true;
      else if (d.stealth && !ab.revealed && dist > d.stealth.reveal) hidden = true;
      else if (d.ambush && !ab.uses.ambushOpen) {
        if (dist > d.ambush.reveal) hidden = true;
        else ab.uses.ambushOpen = 1;
      }
    }
    if (hidden !== (c.hidden === true)) {
      if (hidden) c.hidden = true;
      else delete c.hidden;
      const key = hidden ? 'combat.ab.hide' : 'combat.ab.reveal';
      events.push(ev(c.id, hidden ? 'hide' : 'reveal', tr(key, { name: c.name })));
    }
  }
}

/**
 * Скрыт ли враг от игрока вне боя (засада и невидимость по дистанции; маскировка — только в бою).
 * Карта прячет спрайт и не начинает бой, пока игрок дальше `reveal`.
 */
export function concealedOutside(c: Combatant, player: Point): boolean {
  if (!c.alive || c.aware) return false;
  const d = defOf(c);
  if (!d) return false;
  const dist = chebyshev(c.pos, player);
  if (d.stealth && dist > d.stealth.reveal) return true;
  if (d.ambush && !c.ab?.uses.ambushOpen && dist > d.ambush.reveal) return true;
  return false;
}

// ── Начало боя ──────────────────────────────────────────────────────

/** Свежий рантайм на бой. Фаза босса сохраняется (сбежал и вернулся — он всё ещё во второй фазе). */
export function initCombat(state: CombatState): void {
  for (const c of Object.values(state.combatants)) {
    const prev = c.ab;
    const d = defOf(c);
    c.ab = { turns: 0, last: {}, uses: {}, phase: prev?.phase ?? -1 };
    if (prev?.decoyOf) c.ab.decoyOf = prev.decoyOf;
    if (prev?.noSummon) c.ab.noSummon = true;
    if (prev?.summonedBy) {
      c.ab.summonedBy = prev.summonedBy;
      if (prev.summonKind) c.ab.summonKind = prev.summonKind;
    }
    if (prev?.uses.ambushOpen) c.ab.uses.ambushOpen = 1;
    if (d?.ambush && !c.ab.uses.ambushOpen) c.ab.ambushReady = true;
    delete c.hidden;
  }
  state.zones = [];
  state.telegraphs = [];
  state.mines = [];
  syncGuarded(state, []);
}

// ── Призыв ──────────────────────────────────────────────────────────

let spawnCounter = 0;

/**
 * Создать участника рядом с `near` и поставить в конец очереди. Фракция — как у владельца (или своя у allyUnit).
 * Возвращает участника или undefined (нет места, неизвестный id).
 */
export function spawnCombatant(
  state: CombatState,
  map: CombatMap,
  rng: Rng,
  defId: string,
  near: Point,
  owner?: Combatant,
): Combatant | undefined {
  if (!findEnemyDef(defId)) return undefined;
  const cell = freeCellNear(state, map, near, 4);
  if (!cell) return undefined;
  spawnCounter += 1;
  state.spawnSeq = (state.spawnSeq ?? 0) + 1;
  const c = createEnemy(defId, cell, rng, `s${spawnCounter}`);
  if (owner && findEnemyDef(defId)?.allyUnit !== true) c.faction = owner.faction;
  if (owner?.mods) c.mods = owner.mods;
  c.aware = true;
  c.ab = { turns: 0, last: {}, uses: {}, phase: -1 };
  state.combatants[c.id] = c;
  state.order.push(c.id);
  return c;
}

function doSummon(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, s: SummonDef, kind: 'summon' | 'build', events: CombatEvent[]): void {
  const ab = runtime(c);
  if (s.phase !== undefined && ab.phase + 2 < s.phase) return;
  if ((kind === 'summon' && ab.noSummon) || !ready(ab, kind, s.every, s.first)) return;
  const alive = living(state).filter((x) => x.ab?.summonedBy === c.id && x.ab.summonKind === kind).length;
  const max = s.max ?? (s.count ?? 1) * 3;
  const n = Math.min(s.count ?? 1, max - alive);
  if (n <= 0) return;
  const made: CombatantId[] = [];
  for (let i = 0; i < n; i++) {
    const m = spawnCombatant(state, map, rng, s.enemy, c.pos, c);
    if (!m) break;
    const mab = runtime(m);
    mab.summonedBy = c.id;
    mab.summonKind = kind;
    if (s.hpFraction !== undefined) m.hp = Math.max(1, Math.round(m.maxHp * s.hpFraction));
    made.push(m.id);
  }
  if (made.length === 0) return;
  ab.last[kind] = ab.turns;
  const first = state.combatants[made[0] as string] as Combatant;
  events.push(ev(c.id, kind, tr(kind === 'build' ? 'combat.ab.build' : 'combat.ab.summon', { name: c.name, what: first.name, n: made.length }), { spawned: made }));
}

/** `callsHelp`: один раз за бой, если дожил до хода `turn` и такого бойца на его стороне ещё нет. */
function callHelp(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, events: CombatEvent[]): void {
  const h = defOf(c)?.callsHelp;
  const ab = runtime(c);
  if (!h || ab.noSummon || ab.uses.help || ab.turns < (h.turn ?? 3)) return;
  if (living(state).some((x) => x.enemyDefId === h.enemy && side(x) === side(c))) return;
  const m = spawnCombatant(state, map, rng, h.enemy, c.pos, c);
  if (!m) return;
  ab.uses.help = 1;
  runtime(m).summonedBy = c.id;
  events.push(ev(c.id, 'summon', tr('combat.ab.summon', { name: c.name, what: m.name, n: 1 }), { spawned: [m.id] }));
}

function doDecoys(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, events: CombatEvent[]): void {
  const d = defOf(c)?.decoys;
  if (!d || !c.enemyDefId || c.ab?.decoyOf) return;
  const ab = runtime(c);
  if ((ab.uses.decoys ?? 0) >= (d.uses ?? 1) || ab.turns < (d.first ?? 1)) return;
  const made: CombatantId[] = [];
  for (let i = 0; i < d.count; i++) {
    const m = spawnCombatant(state, map, rng, c.enemyDefId, c.pos, c);
    if (!m) break;
    m.hp = 1;
    m.maxHp = 1;
    if (c.tint) m.tint = c.tint;
    if (c.sprite) m.sprite = c.sprite;
    m.name = c.name;
    runtime(m).decoyOf = c.id;
    made.push(m.id);
  }
  ab.uses.decoys = (ab.uses.decoys ?? 0) + 1;
  if (made.length) events.push(ev(c.id, 'decoys', tr('combat.ab.decoys', { name: c.name, n: made.length }), { spawned: made }));
}

// ── Фазы ────────────────────────────────────────────────────────────

/**
 * `guardedBy`: ядро неуязвимо, пока живы его пилоны. Последний пал (или их не было) — неуязвимость снята,
 * ОЗ опускаются до доли `hp`, и ближайшая проверка фаз переводит босса дальше.
 */
function syncGuarded(state: CombatState, events: CombatEvent[]): void {
  for (const c of living(state)) {
    const g = defOf(c)?.guardedBy;
    if (!g || c.ab?.decoyOf) continue;
    const ab = runtime(c);
    if (living(state).some((x) => x.enemyDefId === g.enemy && x.faction === c.faction)) {
      ab.invulnerable = true;
      continue;
    }
    delete ab.invulnerable;
    const cap = Math.round(c.maxHp * (g.hp ?? 1));
    if (c.hp <= cap) continue;
    c.hp = cap;
    c.character.hp = cap;
    events.push({ type: 'hpChanged', who: c.id, hp: c.hp, maxHp: c.maxHp });
  }
}

/** Включить фазы, до порога которых опустились ОЗ (по одной за раз, с логом). */
export function checkPhases(state: CombatState, map: CombatMap, rng: Rng, events: CombatEvent[]): void {
  syncGuarded(state, events);
  for (const c of living(state)) {
    const phases = defOf(c)?.phases;
    if (!phases || c.ab?.decoyOf) continue;
    const ab = runtime(c);
    for (let i = ab.phase + 1; i < phases.length; i++) {
      const p = phases[i];
      if (!p || c.hp / Math.max(1, c.maxHp) > p.hpBelow) break;
      applyPhase(state, map, rng, c, i, events);
    }
  }
}

/** Участник больше никого не призывает (API для глав: разбит пульт конвейера). */
export function suppressSummons(c: Combatant): void {
  runtime(c).noSummon = true;
}

/** Перевести участника в фазу `index` (API для глав: босс сразу во второй фазе — `applyPhase(..., 0)`). */
export function applyPhase(state: CombatState | undefined, map: CombatMap | undefined, rng: Rng | undefined, c: Combatant, index: number, events: CombatEvent[]): void {
  const p = defOf(c)?.phases?.[index];
  if (!p) return;
  const ab = runtime(c);
  ab.phase = index;
  if (p.ai) c.ai = p.ai;
  if (p.ap !== undefined) {
    c.maxAp = p.ap;
    c.ap = Math.min(c.ap, p.ap);
  }
  if (p.armor) c.naturalArmor = { threshold: p.armor.threshold, resist: { ...p.armor.resist } };
  if (p.attack) c.naturalAttack = p.attack;
  if (p.sprite) c.sprite = p.sprite;
  if (p.tint) c.tint = p.tint;
  if (p.name) c.name = p.name;
  if (p.heal) {
    c.hp = Math.min(c.maxHp, c.hp + Math.round(c.maxHp * p.heal));
    c.character.hp = c.hp;
    events.push({ type: 'hpChanged', who: c.id, hp: c.hp, maxHp: c.maxHp });
  }
  const made: CombatantId[] = [];
  if (state && map && rng) for (const id of p.spawn ?? []) {
    const m = spawnCombatant(state, map, rng, id, c.pos, c);
    if (m) made.push(m.id);
  }
  events.push(ev(c.id, 'phase', p.log ?? tr('combat.ab.phase', { name: c.name }), made.length ? { spawned: made } : {}));
}

// ── Клетки: зоны, удары, мины ──────────────────────────────────────

export function addZone(state: CombatState, owner: Combatant, cells: Point[], z: ZoneDef, kind: CellZone['kind']): void {
  const zone: CellZone = { owner: owner.id, cells, untilRound: state.round + z.turns - 1, kind };
  if (z.damage) zone.damage = z.damage;
  if (z.damageType) zone.damageType = z.damageType;
  if (z.hit) zone.hit = z.hit;
  (state.zones ??= []).push(zone);
}

/** Урон тиком зоны: сопротивление (и брони тоже) учитывается, порог — нет; машины не травятся. */
function zoneDamage(c: Combatant, amount: number, type: DamageType, ops: EngineOps): number {
  if (type === 'poison' && isMechanical(c)) return 0;
  return Math.max(1, Math.round(amount * (1 - ops.resist(c, type))));
}

function expireZones(state: CombatState): void {
  if (state.zones) state.zones = state.zones.filter((z) => z.untilRound >= state.round);
}

/** Удар по клеткам: всем противникам владельца на клетках — урон с бронёй, без броска попадания. */
function strike(state: CombatState, rng: Rng, owner: Combatant, cells: Point[], dmg: DamageRange, type: DamageType, ops: EngineOps, events: CombatEvent[], traits: AttackTraits = {}): void {
  for (const t of living(state)) {
    if (!opposed(owner, t) || !inCells(cells, t.pos) || t.ab?.invulnerable || (traits.machineOnly && !isMechanical(t))) continue;
    const n = ops.armored(t, rollRange(rng, dmg), type, traits.pierce);
    events.push({ type: 'hit', who: owner.id, target: t.id, damage: n, crit: false, part: 'torso', log: tr('combat.ab.strikeHit', { name: t.name, n }) });
    ops.setHp(t, t.hp - n, events);
    if (t.hp <= 0) ops.kill(t, events);
    else attackEffects(t, traits, ops, events);
  }
}

/** Мины противника на пути: путь обрезается на первой мине, мина взрывается (зовёт движок после хода). */
export function truncateAtMine(state: CombatState, c: Combatant, steps: Point[]): Point[] {
  const mines = state.mines ?? [];
  if (mines.length === 0) return steps;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i] as Point;
    const m = mines.find((x) => x.pos.x === s.x && x.pos.y === s.y);
    if (m && setsOff(state, m, c)) return steps.slice(0, i + 1);
  }
  return steps;
}

/** Сработает ли мина под участником: чужая и, если она только по машинам, — под машиной. */
function setsOff(state: CombatState, m: Mine, c: Combatant): boolean {
  return opposedOwner(state, m.owner, c) && (!m.traits?.machineOnly || isMechanical(c));
}

function opposedOwner(state: CombatState, ownerId: CombatantId, c: Combatant): boolean {
  const o = state.combatants[ownerId];
  return o ? opposed(o, c) : c.faction !== 'hostile';
}

/** После хода: мина под ногами взрывается. */
export function triggerMines(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, ops: EngineOps, events: CombatEvent[]): void {
  const mines = state.mines ?? [];
  const i = mines.findIndex((m) => m.pos.x === c.pos.x && m.pos.y === c.pos.y && c.alive && setsOff(state, m, c));
  if (i < 0) return;
  const m = mines[i]!;
  mines.splice(i, 1);
  events.push(ev(m.owner, 'mineBlast', tr('combat.ab.mineBlast', { name: c.name }), { target: c.id, at: { ...m.pos } }));
  const owner = state.combatants[m.owner];
  if (m.traits && owner) {
    // Мина-предмет: по всем подходящим противникам в радиусе.
    const r = m.traits.area?.size ?? 0;
    const cells = squareCells(map, m.pos, r).filter((p) => lineOfFire(map, m.pos, p).clear);
    strike(state, rng, owner, cells, m.damage, m.damageType, ops, events, m.traits);
    return;
  }
  const n = ops.armored(c, rollRange(rng, m.damage), m.damageType);
  events.push({ type: 'hit', who: m.owner, target: c.id, damage: n, crit: false, part: 'leftLeg', log: tr('combat.ab.strikeHit', { name: c.name, n }) });
  ops.setHp(c, c.hp - n, events);
  if (c.hp <= 0) ops.kill(c, events);
}

/** Видит ли игрок мину (Восприятие или детектор). */
export function mineVisibleTo(m: Pick<Mine, 'owner' | 'detectPer' | 'detectItem'>, viewer: Combatant): boolean {
  if (m.owner === viewer.id) return true;
  if (viewer.character.attributes.per >= m.detectPer) return true;
  return !!m.detectItem && countItem(viewer.inventory, m.detectItem) > 0;
}

// ── Перемещения: крюк, отброс ──────────────────────────────────────

/** Сдвинуть участника по клеткам `path`, пока клетки свободны. Возвращает пройденную часть. */
function forceMove(state: CombatState, map: CombatMap, t: Combatant, path: Point[], events: CombatEvent[]): Point[] {
  const done: Point[] = [];
  let prev = t.pos;
  for (const p of path) {
    if (Math.max(Math.abs(p.x - prev.x), Math.abs(p.y - prev.y)) !== 1) break;
    if (p.x < 0 || p.y < 0 || p.x >= map.width || p.y >= map.height || !map.isWalkable(p.x, p.y) || occupiedBy(state, p, t.id)) break;
    done.push(p);
    prev = p;
  }
  if (done.length === 0) return done;
  t.pos = { x: prev.x, y: prev.y };
  events.push({ type: 'moved', who: t.id, path: done.map((p) => ({ ...p })), apSpent: 0 });
  return done;
}

const sign = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);

/** Отброс от попадания: свойство врага (ближний бой) или оружия, `weaponCells`. Неподвижных не сдвинуть. */
export function knockback(state: CombatState, map: CombatMap, a: Combatant, t: Combatant, melee: boolean, events: CombatEvent[], weaponCells = 0): void {
  const cells = Math.max(weaponCells, melee ? (defOf(a)?.knockback?.cells ?? 0) : 0);
  if (cells <= 0 || !t.alive || isImmobile(t)) return;
  const dx = sign(t.pos.x - a.pos.x);
  const dy = sign(t.pos.y - a.pos.y);
  if (!dx && !dy) return;
  const path: Point[] = [];
  for (let i = 1; i <= cells; i++) path.push({ x: t.pos.x + dx * i, y: t.pos.y + dy * i });
  events.push(ev(a.id, 'knockback', tr('combat.ab.knockback', { name: t.name })));
  forceMove(state, map, t, path, events);
}

/** Вампиризм: лечение от нанесённого урона. */
export function lifesteal(a: Combatant, dmg: number, ops: EngineOps, events: CombatEvent[]): void {
  const k = defOf(a)?.lifesteal;
  if (!k || dmg <= 0 || !a.alive || a.hp >= a.maxHp) return;
  const heal = Math.max(1, Math.floor(dmg * k));
  events.push(ev(a.id, 'lifesteal', tr('combat.ab.lifesteal', { name: a.name, n: heal })));
  ops.setHp(a, a.hp + heal, events);
}

/** Замедление при попадании: −ОД в начале следующего хода цели. */
export function slowOnHit(a: Combatant, t: Combatant): void {
  if (!t.alive) return;
  const cold = defOf(a)?.slowOnHit?.apLoss ?? 0;
  if (cold > 0 && !slowImmune(t.character, t.inventory)) loseAp(t, cold, 'cold');
  // Оглушающий разряд (forceMods, гл. 10) — не холод: термоброня и грелка не спасают.
  const shock = a.mods?.apLoss ?? 0;
  if (shock > 0) loseAp(t, shock, 'shock');
}

/** `weakPoints`: прицельное попадание по ногам отнимает ОД (за ход — один раз, попадания не складываются). */
export function hitWeakPoint(t: Combatant, aimed: BodyPart | undefined): void {
  if (!t.alive || (aimed !== 'leftLeg' && aimed !== 'rightLeg')) return;
  const w = defOf(t)?.weakPoints?.find((x) => x.part === 'legs');
  if (w) loseAp(t, w.apLoss, 'legs');
}

/**
 * `waterArc`: электрический удар по цели, стоящей в воде, расходится по воде — урон атаки (с бронёй) всем
 * в воде в радиусе, своим тоже. Сам носитель и нейтралы не страдают; цель свой урон уже получила.
 */
export function waterArc(state: CombatState, map: CombatMap, rng: Rng, a: Combatant, t: Combatant, dmg: DamageRange, type: DamageType, ops: EngineOps, events: CombatEvent[]): void {
  const arc = defOf(a)?.waterArc;
  const at = t.pos;
  if (!arc || type !== 'electric' || !map.isWet?.(at.x, at.y)) return;
  const wet = living(state).filter(
    (x) => x.id !== a.id && x.id !== t.id && side(x) !== 'neutral' && !x.ab?.invulnerable && chebyshev(x.pos, at) <= arc.radius && map.isWet?.(x.pos.x, x.pos.y),
  );
  if (wet.length === 0) return;
  events.push(ev(a.id, 'zone', tr('combat.ab.waterArc'), { at: { ...at } }));
  for (const x of wet) {
    const n = ops.armored(x, rollRange(rng, dmg), type);
    events.push({ type: 'hit', who: a.id, target: x.id, damage: n, crit: false, part: 'torso', log: tr('combat.ab.strikeHit', { name: x.name, n }) });
    ops.setHp(x, x.hp - n, events);
    if (x.hp <= 0) ops.kill(x, events);
  }
}

/** Отнять ОД в начале следующего хода; сильнейшая причина перекрывает, а не складывается. */
function loseAp(t: Combatant, loss: number, by: NonNullable<AbilityRuntime['apLossBy']>): void {
  const tab = runtime(t);
  if ((tab.apLoss ?? 0) >= loss) return;
  tab.apLoss = loss;
  tab.apLossBy = by;
}

/** Последствия попадания оружием или взрывом: ослепление, сбой машины. */
export function attackEffects(t: Combatant, traits: AttackTraits, ops: EngineOps, events: CombatEvent[]): void {
  if (!t.alive) return;
  if (traits.blind) blindTarget(t, traits.blind.per, traits.blind.turns, ops, events);
  if (traits.machineStun && isMechanical(t)) {
    const all = traits.machineStun === 'all';
    // Босса целиком не выключить: половина ОД.
    const boss = (defOf(t) as { boss?: boolean } | undefined)?.boss === true;
    loseAp(t, all ? (boss ? Math.ceil(t.maxAp / 2) : t.maxAp) : (traits.machineStun as number), 'emp');
  }
}

function blindTarget(t: Combatant, per: number, turns: number, ops: EngineOps, events: CombatEvent[]): void {
  // Срок уменьшается в начале хода, поэтому +1: действует ровно `turns` своих ходов.
  ops.addStatus(t, { id: 'blinded', turnsLeft: turns + 1, modifiers: [{ target: 'per', add: -per }] }, events);
}

/** Снять замедление холодом: вернуть отнятое на этом ходу и отменить ждущее. */
export function cureSlow(c: Combatant): number {
  const ab = c.ab;
  if (!ab) return 0;
  if (ab.apLossBy === 'cold') {
    delete ab.apLoss;
    delete ab.apLossBy;
  }
  const back = ab.slowed ?? 0;
  delete ab.slowed;
  return back;
}

/** Направленный щит: урон спереди снижается. */
export function shieldReduce(a: Combatant, t: Combatant, dmg: number): number {
  const s = defOf(t)?.shield;
  const f = t.ab?.facing;
  if (!s || !f) return dmg;
  const dx = sign(a.pos.x - t.pos.x);
  const dy = sign(a.pos.y - t.pos.y);
  if (dx * f.x + dy * f.y <= 0) return dmg;
  return Math.max(1, Math.round(dmg * (1 - s.reduction)));
}

/** Щит смотрит на ближайшего противника. */
function updateFacing(state: CombatState): void {
  for (const c of living(state)) {
    if (!defOf(c)?.shield) continue;
    let best: Combatant | undefined;
    let bd = Infinity;
    for (const f of living(state)) {
      if (!opposed(c, f)) continue;
      const d = chebyshev(c.pos, f.pos);
      if (d < bd) [best, bd] = [f, d];
    }
    if (best) runtime(c).facing = { x: sign(best.pos.x - c.pos.x), y: sign(best.pos.y - c.pos.y) };
  }
}

// ── Хуки движка ─────────────────────────────────────────────────────

/**
 * Начало хода участника (ОД уже выставлены, состояния протикали). Порядок: сеть, зоны, выход из-под земли,
 * отмеченный удар, маскировка, рывок; затем активные возможности (если враг знает о противнике).
 */
export function onTurnStart(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, ops: EngineOps, events: CombatEvent[]): void {
  const ab = runtime(c);
  ab.turns += 1;
  delete ab.revealed;
  delete ab.slowed;
  expireZones(state);
  if (ab.apLoss) {
    const loss = Math.min(c.ap, ab.apLoss);
    const by = ab.apLossBy ?? 'net';
    delete ab.apLoss;
    delete ab.apLossBy;
    if (loss > 0) {
      c.ap -= loss;
      if (by === 'cold') ab.slowed = loss;
      const key = by === 'cold' ? 'combat.ab.slowed' : by === 'emp' ? 'combat.ab.jammed' : by === 'shock' ? 'combat.ab.shocked' : by === 'legs' ? 'combat.ab.hobbled' : 'combat.ab.netted';
      events.push(ev(c.id, 'net', tr(key, { name: c.name, n: loss })));
    }
  }
  for (const z of state.zones ?? []) {
    if (!z.damage || !inCells(z.cells, c.pos) || !c.alive) continue;
    const n = zoneDamage(c, z.damage, z.damageType ?? 'poison', ops);
    if (n <= 0) continue;
    events.push(ev(z.owner, 'zone', tr('combat.ab.zoneTick', { name: c.name, n }), { target: c.id }));
    ops.setHp(c, c.hp - n, events);
    if (c.hp <= 0) ops.kill(c, events);
  }
  if (!c.alive) return;

  const d = defOf(c);
  if (!d) {
    ownStrikes(state, rng, c, ops, events); // заряд, заложенный игроком
    return;
  }

  // Выход из-под земли: удар по отмеченным клеткам.
  if (ab.burrowed) {
    const tg = (state.telegraphs ?? []).find((t) => t.owner === c.id && t.kind === 'burrow');
    state.telegraphs = (state.telegraphs ?? []).filter((t) => t !== tg);
    delete ab.burrowed;
    delete ab.invulnerable;
    if (tg) {
      const center = tg.cells[Math.floor(tg.cells.length / 2)] ?? c.pos;
      strike(state, rng, c, tg.cells, tg.damage, tg.damageType, ops, events);
      const cell = freeCellNear(state, map, center, 3, c.id) ?? c.pos;
      c.pos = { ...cell };
    }
    events.push(ev(c.id, 'emerge', tr('combat.ab.emerge', { name: c.name })));
  }
  ownStrikes(state, rng, c, ops, events);
  if (d.cloak && ready(ab, 'cloak', d.cloak.every)) {
    ab.last.cloak = ab.turns;
    ab.cloakUntil = ab.turns + (d.cloak.turns ?? 1);
  }
  if (d.dash) ab.freeSteps = d.dash.cells;

  if (c.faction === 'hostile' && !c.aware) {
    refreshHidden(state, events);
    return;
  }
  active(state, map, rng, c, d, ab, ops, events);
  refreshHidden(state, events);
}

/** Отмеченный на прошлом ходу удар или заложенный заряд. */
function ownStrikes(state: CombatState, rng: Rng, c: Combatant, ops: EngineOps, events: CombatEvent[]): void {
  const own = (state.telegraphs ?? []).filter((t) => t.owner === c.id && t.kind === 'strike');
  if (own.length === 0) return;
  state.telegraphs = (state.telegraphs ?? []).filter((t) => !own.includes(t));
  for (const t of own) {
    if (t.traits) events.push(ev(c.id, 'blast', tr('combat.ab.chargeBlast'), { at: t.cells[Math.floor(t.cells.length / 2)] ?? c.pos }));
    else events.push(ev(c.id, 'strike', tr('combat.ab.strike', { name: c.name })));
    strike(state, rng, c, t.cells, t.damage, t.damageType, ops, events, t.traits);
  }
}

/** Активные возможности в начале хода. */
function active(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, d: EnemyDefExt, ab: AbilityRuntime, ops: EngineOps, events: CombatEvent[]): void {
  if (ab.decoyOf) return;
  // Под землю: ход пропускается, клетки выхода подсвечены.
  if (d.burrow && ready(ab, 'burrow', d.burrow.every)) {
    const t = pickTarget(state, map, c, 30);
    if (t) {
      ab.last.burrow = ab.turns;
      ab.burrowed = true;
      ab.invulnerable = true;
      (state.telegraphs ??= []).push({
        owner: c.id, cells: squareCells(map, t.pos, d.burrow.radius), damage: d.burrow.damage, damageType: d.burrow.damageType ?? 'normal', kind: 'burrow',
      });
      events.push(ev(c.id, 'burrow', tr('combat.ab.burrow', { name: c.name })));
      ops.spendAp(c, c.ap, events);
      return;
    }
  }
  if (d.summon) doSummon(state, map, rng, c, d.summon, 'summon', events);
  if (d.build) doSummon(state, map, rng, c, d.build, 'build', events);
  callHelp(state, map, rng, c, events);
  doDecoys(state, map, rng, c, events);

  if (d.telegraph && !(state.telegraphs ?? []).some((t) => t.owner === c.id) && ready(ab, 'telegraph', d.telegraph.every, d.telegraph.first ?? 1)) {
    const t = pickTarget(state, map, c, d.telegraph.range);
    if (t) {
      ab.last.telegraph = ab.turns;
      (state.telegraphs ??= []).push({
        owner: c.id, cells: squareCells(map, t.pos, d.telegraph.radius), damage: d.telegraph.damage, damageType: d.telegraph.damageType ?? 'explosive', kind: 'strike',
      });
      events.push(ev(c.id, 'telegraph', tr('combat.ab.telegraph', { name: c.name })));
    }
  }
  if (d.zone && ready(ab, 'zone', d.zone.every, d.zone.first ?? 1)) {
    const t = d.zone.on === 'self' ? c : pickTarget(state, map, c, d.zone.range ?? 6);
    if (t) {
      ab.last.zone = ab.turns;
      addZone(state, c, squareCells(map, t.pos, d.zone.radius), d.zone, d.zone.damage ? 'cloud' : 'veil');
      events.push(ev(c.id, 'zone', tr(d.zone.damage ? 'combat.ab.cloud' : 'combat.ab.veil', { name: c.name })));
    }
  }
  if (d.blind && ready(ab, 'blind', d.blind.every, 1)) {
    const t = pickTarget(state, map, c, d.blind.range);
    if (t) {
      ab.last.blind = ab.turns;
      events.push(ev(c.id, 'blind', tr('combat.ab.blind', { name: c.name, target: t.name }), { target: t.id }));
      blindTarget(t, d.blind.per, d.blind.turns, ops, events);
    }
  }
  if (d.mines && ready(ab, 'mines', d.mines.every)) {
    const mine = state.mines ?? (state.mines = []);
    const mineCount = mine.filter((m) => m.owner === c.id).length;
    if (mineCount < (d.mines.max ?? 3) && !mine.some((m) => m.pos.x === c.pos.x && m.pos.y === c.pos.y)) {
      ab.last.mines = ab.turns;
      const m = { owner: c.id, pos: { ...c.pos }, damage: d.mines.damage, damageType: d.mines.damageType ?? 'explosive', detectPer: d.mines.detectPer ?? 7 } as NonNullable<CombatState['mines']>[number];
      if (d.mines.detectItem) m.detectItem = d.mines.detectItem;
      mine.push(m);
      events.push(ev(c.id, 'mine', tr('combat.ab.mine', { name: c.name })));
    }
  }
  if (d.mark) {
    const cur = ab.markTarget ? state.combatants[ab.markTarget] : undefined;
    if (!cur?.alive) {
      const t = pickTarget(state, map, c, d.mark.range ?? 10);
      if (t) {
        ab.markTarget = t.id;
        events.push(ev(c.id, 'mark', tr('combat.ab.mark', { name: c.name, target: t.name }), { target: t.id }));
      }
    }
  }
  if (d.repair) {
    const cost = d.repair.apCost ?? 3;
    const range = d.repair.range ?? 3;
    const hurt = living(state)
      .filter((x) => x.id !== c.id && side(x) === side(c) && isMechanical(x) && x.hp < x.maxHp * 0.8 && chebyshev(x.pos, c.pos) <= range)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt && c.ap >= cost) {
      const n = Math.min(d.repair.amount, hurt.maxHp - hurt.hp);
      events.push(ev(c.id, 'repair', tr('combat.ab.repair', { name: c.name, target: hurt.name, n }), { target: hurt.id }));
      ops.setHp(hurt, hurt.hp + n, events);
      ops.spendAp(c, cost, events);
    }
  }
  if (d.net && (ab.uses.net ?? 0) < (d.net.uses ?? 1)) {
    const cost = d.net.apCost ?? 3;
    const t = pickTarget(state, map, c, d.net.range);
    if (t && c.ap >= cost) {
      ab.uses.net = (ab.uses.net ?? 0) + 1;
      const tab = runtime(t);
      tab.apLoss = (tab.apLoss ?? 0) + d.net.apLoss;
      tab.apLossBy = 'net';
      events.push(ev(c.id, 'net', tr('combat.ab.net', { name: c.name, target: t.name }), { target: t.id }));
      ops.spendAp(c, cost, events);
    }
  }
  if (d.pull && ready(ab, 'pull', d.pull.every, 1)) {
    const cost = d.pull.apCost ?? 3;
    const t = pickTarget(state, map, c, d.pull.range);
    if (t && c.ap >= cost && chebyshev(t.pos, c.pos) > 1 && !t.ab?.invulnerable) {
      ab.last.pull = ab.turns;
      const line = lineOfFire(map, t.pos, c.pos).cells.slice(0, -1);
      events.push(ev(c.id, 'pull', tr('combat.ab.pull', { name: c.name, target: t.name }), { target: t.id }));
      forceMove(state, map, t, line, events);
      ops.spendAp(c, cost, events);
    }
  }
}

/**
 * После каждого действия: смерти (облако, исчезновение копий и ударов), фазы, щиты, видимость.
 */
export function afterAction(state: CombatState, map: CombatMap, rng: Rng, _ops: EngineOps, events: CombatEvent[]): void {
  for (const c of Object.values(state.combatants)) {
    if (c.alive || c.ab?.deathDone) continue;
    const ab = runtime(c);
    ab.deathDone = true;
    const d = defOf(c);
    if (d?.deathCloud && !c.downed && !ab.decoyOf) {
      addZone(state, c, squareCells(map, c.pos, d.deathCloud.radius), d.deathCloud, 'cloud');
      events.push(ev(c.id, 'zone', tr('combat.ab.deathCloud', { name: c.name })));
    }
    if (state.telegraphs?.some((t) => t.owner === c.id)) {
      state.telegraphs = state.telegraphs.filter((t) => t.owner !== c.id);
      events.push(ev(c.id, 'strike'));
    }
    if (ab.decoyOf) events.push(ev(c.id, 'vanish', tr('combat.ab.decoyGone', { name: c.name })));
    // Носитель погиб — копии рассеиваются.
    for (const x of Object.values(state.combatants)) {
      if (!x.alive || x.ab?.decoyOf !== c.id) continue;
      x.alive = false;
      x.hp = 0;
      runtime(x).deathDone = true;
      events.push(ev(x.id, 'vanish', tr('combat.ab.decoyGone', { name: x.name })));
    }
  }
  checkPhases(state, map, rng, events);
  updateFacing(state);
  refreshHidden(state, events);
}

/** Атакующий раскрывается (невидимость, засада). Зовётся при начале атаки. */
export function onAttack(a: Combatant): void {
  const ab = runtime(a);
  if (defOf(a)?.stealth) ab.revealed = true;
  if (ab.ambushReady) ab.uses.ambushOpen = 1;
}

/** Засада сработала: бонус только на первую атаку. */
export function afterAttack(a: Combatant): void {
  if (a.ab) delete a.ab.ambushReady;
}

/** Ложная копия: атаки не наносят урона. */
export function isDecoy(c: Combatant): boolean {
  return !!c.ab?.decoyOf;
}

/** Оглушить вместо убийства (alive=false, downed=true). */
export function knockOut(c: Combatant, events: CombatEvent[]): void {
  if (!c.alive) return;
  c.alive = false;
  c.downed = true;
  c.ap = 0;
  c.hp = 0;
  c.character.hp = 0;
  c.statuses = [];
  events.push({ type: 'death', who: c.id, downed: true, log: tr('combat.log.downed', { name: c.name }) });
}
