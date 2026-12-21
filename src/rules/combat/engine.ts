/**
 * Движок пошагового боя (spec 6, состояния — 5.5). Чистый TS, без Phaser.
 *
 * View отправляет Action текущего участника в applyAction, получает CombatEvent[] и проигрывает их.
 * Ход врага: View спрашивает ИИ и так же зовёт applyAction. `endTurn` возвращает события до начала хода
 * следующего живого участника включительно (тики состояний, оглушение и т.п.).
 *
 * Состояние мутируется на месте. Игрок — те же объекты Character/Inventory, что в PlayerState:
 * урон, расход патронов и предметов сразу отражаются в модели (HP синхронизируется в `character.hp`).
 */
import { t as tr, tRecord } from '../../core/i18n';
import { hashSeed, Rng } from '../../core/rng';
import { derivedStats, skillValue } from '../../model/character';
import { getItemDef, isConsumable, isWeapon } from '../../model/content';
import { activeWeapon, findStack, loadMagazine, removeItem, slotOf, switchWeapon } from '../../model/inventory';
import { rollLoot } from '../../model/loot';
import { perkHealMult, perkStatusResist } from '../../model/perks';
import type { ContainerState, ItemStack } from '../../model/types';
import type { Point } from '../../worldgen/types';
import { chebyshev, lineOfFire } from '../los';
import * as ab from './abilities';
import { getEnemyDef, isMechanical, onHitEffect, PLAYER_ID } from './enemies';
import type { CombatMapWithExits } from './map';
import {
  AP_BACKPACK_EXTRA,
  AP_CROUCH,
  AP_RELOAD,
  AP_SWITCH,
  applyArmor,
  armorFor,
  attackOf,
  attackPerks,
  canReload,
  critChance,
  critEffects,
  CRIT_TABLE,
  DODGE_MAX_AP,
  DODGE_PER_AP,
  effectiveSight,
  hasStatus,
  moveCost,
  pathSteps,
  previewAttack,
  rollDamage,
  rollHitPart,
  type AttackProfile,
} from './rules';
import type {
  Action,
  BodyPart,
  Combatant,
  CombatantId,
  CombatEvent,
  CombatMap,
  CombatState,
  StatusEffect,
  StatusId,
} from './types';
import { sideOf } from './types';

/** Выстрелы слышны в этом радиусе: враждебные рядом узнают об игроке. */
export const NOISE_RADIUS = 10;
/** Враг забывает об игроке, если не видит его и тот дальше sight × этот множитель (и сам врага не видит). */
export const LOSE_TRACK_FACTOR = 1.5;

export const PART_NAMES: Readonly<Record<BodyPart, string>> = tRecord({
  torso: 'combat.partName.torso', head: 'combat.partName.head', eyes: 'combat.partName.eyes', leftArm: 'combat.partName.leftArm',
  rightArm: 'combat.partName.rightArm', leftLeg: 'combat.partName.leftLeg', rightLeg: 'combat.partName.rightLeg',
});
export const STATUS_NAMES: Readonly<Record<StatusId, string>> = tRecord({
  bleeding: 'combat.status.bleeding', poisoned: 'combat.status.poisoned', stunned: 'combat.status.stunned',
  crippledArm: 'combat.status.crippledArm', crippledLeg: 'combat.status.crippledLeg', crippledHead: 'combat.status.crippledHead',
  prone: 'combat.status.prone',
});

// ── Доступ к состоянию ──────────────────────────────────────────────

export function currentCombatant(state: CombatState): Combatant | undefined {
  const id = state.order[state.turnIndex];
  return id === undefined ? undefined : state.combatants[id];
}

function player(state: CombatState): Combatant | undefined {
  return state.combatants[PLAYER_ID] ?? Object.values(state.combatants).find((c) => c.faction === 'player');
}

function hostiles(state: CombatState): Combatant[] {
  return Object.values(state.combatants).filter((c) => c.faction === 'hostile' && c.alive);
}

/** Видит ли viewer цель: круг радиуса зрения (как FOV: dx²+dy² ≤ r²+r) и нет непрозрачных клеток между. */
export function canSee(state: CombatState, map: CombatMap, viewerId: CombatantId, targetId: CombatantId): boolean {
  const v = state.combatants[viewerId];
  const t = state.combatants[targetId];
  if (!v || !t || !v.alive) return false;
  const r = effectiveSight(v);
  const dx = v.pos.x - t.pos.x;
  const dy = v.pos.y - t.pos.y;
  if (dx * dx + dy * dy > r * r + r) return false;
  return lineOfFire(map, v.pos, t.pos).clear;
}

// ── Начало боя ──────────────────────────────────────────────────────

/**
 * Очередь по инициативе (Лов + Восп), ничьи — Восприятие, затем случайность (spec 6.2).
 * surprise — атака из скрытности: раунд 0, ходит только игрок с бонусами, враги ещё не знают о нём (spec 6.1).
 * Без внезапности все враждебные участники сразу aware.
 */
export function startCombat(
  combatants: Combatant[],
  map: CombatMap,
  rng: Rng,
  opts: { surprise: boolean; /** Очередь — в порядке списка, без бросков инициативы (сценарные бои, тесты). */ keepOrder?: boolean },
): { state: CombatState; events: CombatEvent[] } {
  const record: Record<CombatantId, Combatant> = {};
  const keyed = combatants.map((c) => {
    record[c.id] = c;
    const ds = derivedStats(c.character, c.inventory);
    return { id: c.id, init: ds.initiative, per: c.character.attributes.per, tie: rng.next() };
  });
  if (!opts.keepOrder) keyed.sort((a, b) => b.init - a.init || b.per - a.per || a.tie - b.tie);
  const order = keyed.map((k) => k.id);
  const surprise = opts.surprise && player({ order, combatants: record } as CombatState) !== undefined;

  const state: CombatState = { order, turnIndex: 0, round: surprise ? 0 : 1, combatants: record, surprise, over: false };
  for (const c of combatants) {
    c.dodgeBonus = 0;
    if (c.faction === 'hostile') c.aware = !surprise;
    if (c.faction === 'player' || c.faction === 'player_ally') c.aware = true;
  }
  ab.initCombat(state);
  if (surprise) state.turnIndex = Math.max(0, order.indexOf((player(state) as Combatant).id));

  const events: CombatEvent[] = [
    { type: 'combatStart', surprise, log: surprise ? tr('combat.log.surprise') : tr('combat.log.start') },
  ];
  beginTurn(state, map, rng, events);
  ab.afterAction(state, map, rng, OPS, events);
  finishIfOver(state, events);
  return { state, events };
}

// ── Ходы ────────────────────────────────────────────────────────────

function advanceIndex(state: CombatState, map: CombatMap): void {
  state.turnIndex += 1;
  if (state.turnIndex >= state.order.length) {
    state.turnIndex = 0;
    state.round += 1;
    if (state.round === 1 && state.surprise) checkAwareness(state, map);
  }
}

/** Пропускает мёртвых (и врагов в раунде внезапности), начинает ход следующего: ОД, тики состояний. */
function beginTurn(state: CombatState, map: CombatMap, rng: Rng, events: CombatEvent[]): void {
  for (let guard = 0; guard < state.order.length * 3 + 3; guard++) {
    if (state.over) return;
    const c = currentCombatant(state);
    if (!c) return;
    if (!c.alive || (state.round === 0 && c.faction !== 'player')) {
      advanceIndex(state, map);
      continue;
    }
    events.push({ type: 'turnStart', who: c.id, round: state.round, log: c.faction === 'player' ? tr('combat.log.yourTurn', { round: state.round }) : undefined });
    c.dodgeBonus = 0;
    if (c.faction === 'player') {
      const ds = derivedStats(c.character, c.inventory);
      c.maxAp = ds.ap;
      c.maxHp = ds.maxHp;
    }
    c.ap = c.maxAp;
    tickStatuses(c, events);
    if (!c.alive) {
      if (finishIfOver(state, events)) return;
      advanceIndex(state, map);
      continue;
    }
    if (c.faction === 'hostile' && state.round >= 1) checkAwarenessOf(state, map, c);
    ab.onTurnStart(state, map, rng, c, OPS, events);
    if (!c.alive) {
      if (finishIfOver(state, events)) return;
      advanceIndex(state, map);
      continue;
    }
    events.push({ type: 'apChanged', who: c.id, ap: c.ap, maxAp: c.maxAp });
    return;
  }
}

/** Тик в начале хода: урон кровотечения/яда, оглушение (-половина ОД), уменьшение длительностей. */
function tickStatuses(c: Combatant, events: CombatEvent[]): void {
  for (const s of [...c.statuses]) {
    if (s.tickDamage && s.tickDamage > 0 && c.alive) {
      tickDamage(c, s, events);
    }
    if (s.id === 'stunned') c.ap = Math.floor(c.ap / 2);
  }
  if (!c.alive) return;
  for (const s of [...c.statuses]) {
    if (s.turnsLeft === undefined) continue;
    s.turnsLeft -= 1;
    if (s.turnsLeft <= 0) removeStatus(c, s.id, events);
  }
}

function addStatus(c: Combatant, eff: StatusEffect, events: CombatEvent[]): void {
  if (!c.alive) return;
  if ((eff.id === 'bleeding' || eff.id === 'poisoned') && isMechanical(c)) return;
  const cur = c.statuses.find((s) => s.id === eff.id);
  if (cur) {
    if (eff.turnsLeft !== undefined && cur.turnsLeft !== undefined) cur.turnsLeft = Math.max(cur.turnsLeft, eff.turnsLeft);
    else if (eff.turnsLeft === undefined) delete cur.turnsLeft;
    if (eff.tickDamage !== undefined) cur.tickDamage = Math.max(cur.tickDamage ?? 0, eff.tickDamage);
    return;
  }
  c.statuses.push({ ...eff });
  events.push({ type: 'status', target: c.id, status: eff.id, added: true, log: tr('combat.log.status', { name: c.name, status: STATUS_NAMES[eff.id] }) });
}

function removeStatus(c: Combatant, id: StatusId, events: CombatEvent[]): void {
  const i = c.statuses.findIndex((s) => s.id === id);
  if (i < 0) return;
  c.statuses.splice(i, 1);
  events.push({ type: 'status', target: c.id, status: id, added: false, log: tr('combat.log.statusGone', { name: c.name, status: STATUS_NAMES[id] }) });
}

function setHp(c: Combatant, hp: number, events: CombatEvent[]): void {
  c.hp = Math.max(0, Math.min(c.maxHp, hp));
  c.character.hp = c.hp;
  events.push({ type: 'hpChanged', who: c.id, hp: c.hp, maxHp: c.maxHp });
}

/** Урон тика состояния (без брони): событие status (состояние ещё действует) с текстом, затем hpChanged. */
function tickDamage(c: Combatant, s: StatusEffect, events: CombatEvent[]): void {
  const amount = s.tickDamage ?? 0;
  events.push({ type: 'status', target: c.id, status: s.id, added: true, log: tr('combat.log.statusTick', { name: c.name, status: STATUS_NAMES[s.id], n: amount }) });
  setHp(c, c.hp - amount, events);
  if (c.hp <= 0) kill(c, events);
}

function kill(c: Combatant, events: CombatEvent[]): void {
  if (!c.alive) return;
  c.alive = false;
  c.ap = 0;
  c.statuses = [];
  events.push({ type: 'death', who: c.id, log: tr(c.faction === 'player' ? 'combat.log.playerDies' : 'combat.log.dies', { name: c.name }) });
}

function spendAp(c: Combatant, cost: number, events: CombatEvent[]): void {
  c.ap = Math.max(0, c.ap - cost);
  events.push({ type: 'apChanged', who: c.id, ap: c.ap, maxAp: c.maxAp });
}

const err = (log: string): CombatEvent[] => [{ type: 'error', log }];

// ── Осведомлённость и конец боя ─────────────────────────────────────

function checkAwarenessOf(state: CombatState, map: CombatMap, h: Combatant): void {
  const p = player(state);
  if (!p || !p.alive || !h.alive) return;
  // Видит игрока или его союзника (allyUnit) — знает о противнике.
  if (Object.values(state.combatants).some((f) => f.alive && sideOf(f.faction) === 'player' && canSee(state, map, h.id, f.id))) {
    h.aware = true;
    return;
  }
  if (!h.aware) return;
  // Потерял из виду: забывает, только если игрок далеко за пределом его зрения и сам его не видит.
  if (chebyshev(h.pos, p.pos) > effectiveSight(h) * LOSE_TRACK_FACTOR && !canSee(state, map, p.id, h.id)) h.aware = false;
}

/**
 * Пересчёт `aware` враждебных: видит игрока — знает; знал, но игрок ушёл дальше 1,5 радиуса зрения
 * и не видит врага сам — потерял. В раунде внезапности не меняется (игрок ещё скрыт).
 */
export function checkAwareness(state: CombatState, map: CombatMap): void {
  if (state.round === 0) return;
  for (const h of hostiles(state)) checkAwarenessOf(state, map, h);
}

/**
 * Бой окончен (spec 6.1): игрок погиб или сбежал, либо не осталось живых враждебных, знающих об игроке
 * («не aware и вне зрения» сводится к aware — его снимает checkAwareness). В раунде внезапности бой идёт.
 */
export function isCombatOver(state: CombatState): boolean {
  if (state.over) return true;
  const p = player(state);
  if (!p || !p.alive) return true;
  if (state.outcome === 'fled') return true;
  const hs = hostiles(state);
  if (hs.length === 0) return true;
  if (state.round === 0) return false;
  return hs.every((h) => !h.aware);
}

function outcomeOf(state: CombatState): 'victory' | 'fled' | 'defeat' {
  const p = player(state);
  if (!p || !p.alive) return 'defeat';
  if (state.outcome === 'fled') return 'fled';
  return 'victory';
}

/** Опыт за убитых враждебных. */
export function combatXp(state: CombatState): number {
  let xp = 0;
  for (const c of Object.values(state.combatants)) {
    if (c.alive || !c.enemyDefId || sideOf(c.faction) === 'player' || ab.noRewards(c)) continue;
    xp += getEnemyDef(c.enemyDefId).xp;
  }
  return xp;
}

function finishIfOver(state: CombatState, events: CombatEvent[]): boolean {
  if (state.over) return true;
  if (!isCombatOver(state)) return false;
  state.over = true;
  const outcome = outcomeOf(state);
  state.outcome = outcome;
  const xp = outcome === 'defeat' ? 0 : combatXp(state);
  const log =
    outcome === 'defeat' ? tr('combat.log.defeat') : tr(outcome === 'fled' ? 'combat.log.fled' : 'combat.log.victory', { xp });
  events.push({ type: 'combatEnd', outcome, xp, log });
  return true;
}

/** Игрок может сбежать: стоит на краю карты или на выходе. */
export function fleeAllowed(state: CombatState, map: CombatMap): boolean {
  const p = player(state);
  if (!p || !p.alive || state.over) return false;
  const { x, y } = p.pos;
  if (x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1) return true;
  const exits = (map as CombatMapWithExits).exits ?? [];
  return exits.some((e) => e.x === x && e.y === y);
}

// ── Атака ───────────────────────────────────────────────────────────

function alertByNoise(state: CombatState, attacker: Combatant): void {
  if (sideOf(attacker.faction) !== 'player') return;
  for (const h of hostiles(state)) if (chebyshev(h.pos, attacker.pos) <= NOISE_RADIUS) h.aware = true;
}

/** Проводит атаку (проверки уже сделаны). chance — шанс одной пули из previewAttack. */
function performAttack(
  state: CombatState,
  rng: Rng,
  a: Combatant,
  t: Combatant,
  profile: AttackProfile,
  chance: number,
  opts: { aimed?: BodyPart; burst?: boolean; free?: boolean; stun?: boolean },
  events: CombatEvent[],
): void {
  const burst = opts.burst === true && profile.burst !== undefined;
  const shots = burst && profile.burst ? Math.max(1, Math.min(profile.burst.shots, profile.loaded)) : 1;
  const stack = profile.itemUid ? findStack(a.inventory, profile.itemUid) : undefined;
  if (profile.usesAmmo && stack) stack.loaded = Math.max(0, (stack.loaded ?? 0) - shots);
  if (profile.kind === 'thrown' && profile.itemUid) removeItem(a.inventory, profile.itemUid, 1);

  const verb = tr(profile.kind === 'thrown' ? 'combat.log.verb.throw' : profile.melee ? 'combat.log.verb.strike' : burst ? 'combat.log.verb.burst' : 'combat.log.verb.shoot');
  const aimedTxt = opts.aimed ? ` ${tr('combat.log.aimedAt', { part: PART_NAMES[opts.aimed] })}` : '';
  const freeTxt = opts.free ? ` ${tr('combat.log.freeAttack')}` : '';
  events.push({
    type: 'attack', who: a.id, target: t.id, weaponName: profile.name, aimed: opts.aimed, shots,
    log: tr('combat.log.attack', { who: a.name, verb, aimed: aimedTxt, target: t.name, weapon: profile.name, free: freeTxt }),
  });

  t.aware = true;
  if (t.faction === 'neutral' && sideOf(a.faction) === 'player') t.faction = 'hostile';
  ab.onAttack(a);
  // Ложная копия бьёт «понарошку»: все выстрелы мимо.
  if (ab.isDecoy(a)) chance = 0;
  const stun = opts.stun === true && profile.melee && !!ab.nonLethalDef(t);
  if (!profile.melee) alertByNoise(state, a);

  const onHit = profile.kind === 'natural' ? onHitEffect(a) : undefined;
  const perks = attackPerks(a, profile, { aimed: opts.aimed, burst, distance: chebyshev(a.pos, t.pos), machine: isMechanical(t) });
  /** Состояние от атаки; перки цели (statusResist) дают шанс его избежать. */
  const inflict = (eff: StatusEffect): void => {
    const resist = perkStatusResist(t.character, eff.id);
    if (resist > 0 && rng.chance(resist)) return;
    addStatus(t, eff, events);
  };
  for (let i = 0; i < shots; i++) {
    if (!t.alive) break;
    if (rng.int(1, 100) > chance) {
      events.push({ type: 'miss', who: a.id, target: t.id, log: tr('combat.log.miss', { name: a.name }) });
      continue;
    }
    const part = opts.aimed ?? rollHitPart(rng);
    const crit = rng.int(1, 100) <= critChance(state, a, opts.aimed, perks.crit + ab.abilityCritBonus(a));
    const armor = armorFor(t, part, profile.damageType);
    const dmg = ab.shieldReduce(a, t, rollDamage(rng, {
      min: profile.damage.min, max: profile.damage.max, bonus: profile.damageBonus + perks.damage,
      critMult: crit ? CRIT_TABLE[part].mult + perks.critMult : 1, threshold: armor.threshold, resist: armor.resist,
    }));
    events.push({
      type: 'hit', who: a.id, target: t.id, damage: dmg, crit, part,
      log: tr(crit ? 'combat.log.crit' : 'combat.log.hit', { name: t.name, n: dmg, part: PART_NAMES[part] }),
    });
    setHp(t, t.hp - dmg, events);
    ab.lifesteal(a, dmg, OPS, events);
    if (t.hp > 0) ab.slowOnHit(a, t);
    if (t.hp <= 0) {
      if (stun) ab.knockOut(t, events);
      else kill(t, events);
      break;
    }
    if (crit) for (const eff of critEffects(part, rng)) inflict(eff);
    if (onHit && rng.chance(onHit.chance)) {
      const eff: StatusEffect = { id: onHit.status, turnsLeft: onHit.turns };
      if (onHit.tickDamage) eff.tickDamage = onHit.tickDamage;
      inflict(eff);
    }
  }
}

// ── Действия ────────────────────────────────────────────────────────

function occupied(state: CombatState, x: number, y: number, except: CombatantId): boolean {
  return Object.values(state.combatants).some((c) => c.alive && c.id !== except && c.pos.x === x && c.pos.y === y);
}

function doMove(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, path: Point[]): CombatEvent[] {
  // Мина противника на пути обрывает движение (взрыв — после шага).
  const steps = ab.truncateAtMine(state, c, pathSteps(c, path));
  if (steps.length === 0) return err(tr('combat.err.emptyPath'));
  const cost = moveCost(state, c.id, steps);
  if (!Number.isFinite(cost)) return err(tr('combat.err.cantMove', { name: c.name }));
  if (cost > c.ap) return err(tr('combat.err.noAp'));
  let prev = c.pos;
  for (const s of steps) {
    const dx = s.x - prev.x;
    const dy = s.y - prev.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return err(tr('combat.err.brokenPath'));
    if (!map.isWalkable(s.x, s.y)) return err(tr('combat.err.blocked'));
    if (occupied(state, s.x, s.y, c.id)) return err(tr('combat.err.occupied'));
    if (dx !== 0 && dy !== 0 && (!map.isWalkable(prev.x + dx, prev.y) || !map.isWalkable(prev.x, prev.y + dy)))
      return err(tr('combat.err.corner'));
    prev = s;
  }
  const events: CombatEvent[] = [];
  if (hasStatus(c, 'prone')) removeStatus(c, 'prone', events);
  c.pos = { x: prev.x, y: prev.y };
  events.push({ type: 'moved', who: c.id, path: steps.map((p) => ({ x: p.x, y: p.y })), apSpent: cost });
  if (c.ab?.freeSteps) c.ab.freeSteps = Math.max(0, c.ab.freeSteps - steps.length);
  spendAp(c, cost, events);
  ab.triggerMines(state, rng, c, OPS, events);
  return events;
}

function doAttack(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, action: Extract<Action, { type: 'attack' }>): CombatEvent[] {
  const pv = previewAttack(state, map, c.id, action.target, { aimed: action.aimed, burst: action.burst });
  if (!pv.allowed) return err(pv.reason ?? tr('combat.err.cantAttack'));
  const t = state.combatants[action.target] as Combatant;
  const profile = attackOf(c) as AttackProfile;
  if (action.stun && !canStun(c, t)) return err(tr('combat.err.cantStun'));
  const events: CombatEvent[] = [];
  spendAp(c, pv.apCost, events);
  performAttack(state, rng, c, t, profile, pv.hitChance, { aimed: action.aimed, burst: action.burst, stun: action.stun }, events);
  if (events.some((e) => e.type === 'hit' && e.who === c.id && e.target === t.id)) ab.knockback(state, map, c, t, profile.melee, events);
  ab.afterAttack(c);
  return events;
}

function doReload(c: Combatant): CombatEvent[] {
  const reason = canReload(c);
  if (reason) return err(reason);
  if (c.ap < AP_RELOAD) return err(tr('combat.err.noAp'));
  const w = activeWeapon(c.inventory) as ItemStack;
  const def = getItemDef(w.defId);
  if (!isWeapon(def) || !def.ammo) return err(tr('combat.err.nothingToReload'));
  loadMagazine(c.inventory, w);
  const events: CombatEvent[] = [{ type: 'reload', who: c.id, log: tr('combat.log.reload', { name: c.name, weapon: def.name, n: w.loaded ?? 0, max: def.magazine }) }];
  spendAp(c, AP_RELOAD, events);
  return events;
}

function onBelt(c: Combatant, uid: string): boolean {
  const s = slotOf(c.inventory, uid);
  return s === 'belt1' || s === 'belt2' || s === 'belt3';
}

function doUseItem(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, action: Extract<Action, { type: 'useItem' }>): CombatEvent[] {
  const stack = findStack(c.inventory, action.itemUid);
  if (!stack) return err(tr('combat.err.noItem'));
  const def = getItemDef(stack.defId);

  if (isWeapon(def) && def.skill === 'explosives') {
    if (!action.target) return err(tr('combat.err.needTarget'));
    const pv = previewAttack(state, map, c.id, action.target, { itemUid: action.itemUid });
    if (!pv.allowed) return err(pv.reason ?? tr('combat.err.cantThrow'));
    const profile = attackOf(c, action.itemUid) as AttackProfile;
    const events: CombatEvent[] = [];
    spendAp(c, pv.apCost, events);
    performAttack(state, rng, c, state.combatants[action.target] as Combatant, profile, pv.hitChance, {}, events);
    ab.afterAttack(c);
    return events;
  }
  if (!isConsumable(def)) return err(tr('combat.err.notInCombat', { item: def.name }));

  const target = state.combatants[action.target ?? c.id];
  if (!target || !target.alive) return err(tr('combat.err.noTarget'));
  if (chebyshev(target.pos, c.pos) > 1) return err(tr('combat.err.tooFar'));
  const cost = def.apCost + (onBelt(c, stack.uid) ? 0 : AP_BACKPACK_EXTRA);
  if (c.ap < cost) return err(tr('combat.err.noAp'));

  const events: CombatEvent[] = [];
  const who = target.id === c.id ? '' : ` → ${target.name}`;
  events.push({ type: 'itemUsed', who: c.id, itemName: def.name, log: `${c.name}: ${def.name}${who}` });
  // Медицина повышает лечение: +1 % за каждые 2 % навыка.
  // Перки лечащего (полевой медик) умножают лечение.
  const medBonus = skillValue(c.character, 'medicine') / 200;
  const healMult = perkHealMult(c.character);
  for (const eff of def.effects) {
    if (eff.heal && eff.heal > 0) setHp(target, target.hp + Math.floor(eff.heal * (1 + medBonus) * healMult), events);
    else if (eff.heal && eff.heal < 0) setHp(target, target.hp + eff.heal, events);
  }
  // Перевязка останавливает кровотечение.
  if (def.id === 'bandage' && hasStatus(target, 'bleeding')) removeStatus(target, 'bleeding', events);
  removeItem(c.inventory, stack.uid, 1);
  spendAp(c, cost, events);
  if (target.hp <= 0) kill(target, events);
  return events;
}

function doFlee(state: CombatState, map: CombatMap, rng: Rng, c: Combatant): CombatEvent[] {
  if (c.faction !== 'player') return err(tr('combat.err.onlyPlayerFlees'));
  if (!fleeAllowed(state, map)) return err(tr('combat.err.fleeEdge'));
  const events: CombatEvent[] = [];
  // Свободные атаки соседей (spec 6.1).
  for (const h of hostiles(state)) {
    if (!c.alive) break;
    if (!h.aware || chebyshev(h.pos, c.pos) > 1) continue;
    const profile = attackOf(h);
    if (!profile) continue;
    const pv = previewAttack(state, map, h.id, c.id);
    if (!pv.allowed && pv.reason !== tr('combat.err.noAp')) continue;
    performAttack(state, rng, h, c, profile, pv.hitChance, { free: true }, events);
  }
  if (c.alive) state.outcome = 'fled';
  return events;
}

function doEndTurn(state: CombatState, map: CombatMap, rng: Rng, c: Combatant): CombatEvent[] {
  const events: CombatEvent[] = [];
  c.dodgeBonus = Math.min(DODGE_MAX_AP, c.ap) * DODGE_PER_AP;
  events.push({ type: 'turnEnd', who: c.id });
  advanceIndex(state, map);
  beginTurn(state, map, rng, events);
  return events;
}

/**
 * Действие текущего участника. Проверяет ОД и правила; при нарушении — одно событие `error`, состояние не меняется.
 * После действия проверяет конец боя (событие combatEnd, state.over/outcome).
 */
export function applyAction(state: CombatState, map: CombatMap, rng: Rng, action: Action): CombatEvent[] {
  if (state.over) return err(tr('combat.err.over'));
  const c = currentCombatant(state);
  if (!c || !c.alive) return err(tr('combat.err.noTurn'));

  let events: CombatEvent[];
  switch (action.type) {
    case 'move':
      events = doMove(state, map, rng, c, action.path);
      break;
    case 'attack':
      events = doAttack(state, map, rng, c, action);
      break;
    case 'reload':
      events = doReload(c);
      break;
    case 'useItem':
      events = doUseItem(state, map, rng, c, action);
      break;
    case 'switchWeapon': {
      if (c.ap < AP_SWITCH) return err(tr('combat.err.noAp'));
      switchWeapon(c.inventory);
      const w = activeWeapon(c.inventory);
      events = [{ type: 'weaponSwitched', who: c.id, log: tr('combat.log.switch', { name: c.name, weapon: w ? getItemDef(w.defId).name : tr('combat.log.nothing') }) }];
      spendAp(c, AP_SWITCH, events);
      break;
    }
    case 'crouch': {
      if (c.ap < AP_CROUCH) return err(tr('combat.err.noAp'));
      events = [];
      if (hasStatus(c, 'prone')) removeStatus(c, 'prone', events);
      else addStatus(c, { id: 'prone' }, events);
      spendAp(c, AP_CROUCH, events);
      break;
    }
    case 'endTurn':
      events = doEndTurn(state, map, rng, c);
      break;
    case 'flee':
      events = doFlee(state, map, rng, c);
      break;
  }
  if (events.length === 1 && events[0]?.type === 'error') return events;
  if (action.type !== 'endTurn') checkAwareness(state, map);
  ab.afterAction(state, map, rng, OPS, events);
  // Текущий погиб не своим ходом (мина, рассеялась копия) — ход переходит дальше сам.
  for (let guard = 0; guard < state.order.length + 2; guard++) {
    const cur = currentCombatant(state);
    if (!cur || cur.alive || state.over || finishIfOver(state, events)) break;
    events.push(...doEndTurn(state, map, rng, cur));
    ab.afterAction(state, map, rng, OPS, events);
  }
  finishIfOver(state, events);
  return events;
}

/**
 * «Оглушить» (§5.10 nonLethal): ближний бой (оружие ближнего боя, кулаки, естественная атака вплотную)
 * по цели с `nonLethal`. Урон обычный, но при 0 ОЗ цель падает без сознания, а не умирает.
 */
export function canStun(attacker: Combatant, target: Combatant): boolean {
  const p = attackOf(attacker);
  return !!p && p.melee && !!ab.nonLethalDef(target) && target.alive;
}

/** Операции движка для боевых возможностей (abilities.ts). */
const OPS: ab.EngineOps = {
  setHp,
  kill,
  spendAp,
  armored: (t, raw, type) => {
    const a = armorFor(t, 'torso', type);
    return applyArmor(raw, a.threshold, a.resist);
  },
};

// ── Награды ─────────────────────────────────────────────────────────

/**
 * Опыт и трупы после боя. Труп — ContainerState «Труп: <имя>» на клетке врага: всё его снаряжение и рюкзак
 * плюс бросок по lootTable из EnemyDef (уже сгенерирован — `items` заполнен). Звери без лута трупов не дают.
 * Опыт не начисляется — вызывающий зовёт addXp(player.character, xp). rng по умолчанию — от id врага и раунда.
 */
export function endCombatRewards(state: CombatState, rng?: Rng, danger = 0): { xp: number; containers: ContainerState[] } {
  const containers: ContainerState[] = [];
  for (const c of Object.values(state.combatants)) {
    if (c.alive || !c.enemyDefId || sideOf(c.faction) === 'player' || ab.noRewards(c)) continue;
    // Оглушённый (nonLethal) трупа с лутом не даёт, если в определении не сказано иное.
    if (c.downed && !ab.nonLethalDef(c)?.loot) continue;
    const def = getEnemyDef(c.enemyDefId);
    const items: ItemStack[] = c.inventory.items.map((s) => ({ ...s }));
    let money = c.inventory.money;
    if (def.lootTable) {
      const loot = rollLoot(def.lootTable, rng ?? new Rng(hashSeed('corpse', c.id, state.round)), danger);
      items.push(...loot.items);
      money += loot.money;
    }
    if (items.length === 0 && money === 0) continue;
    containers.push({
      id: `corpse:${c.id}`, x: c.pos.x, y: c.pos.y, name: tr('combat.corpse', { name: c.name }),
      lootTable: def.lootTable ?? 'corpse_empty', items, money,
    });
  }
  return { xp: combatXp(state), containers };
}
