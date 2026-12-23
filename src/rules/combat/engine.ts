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
import { ARMOR_WEAR, repairMaterial, shotWear, wearable, wearDown } from '../../model/condition';
import { getItemDef, isConsumable, isWeapon } from '../../model/content';
import { addRadiation, applyConsumableEffects, tickEffects } from '../../model/effects';
import { activeWeapon, createStacks, findStack, loadMagazine, removeItem, slotOf, switchWeapon } from '../../model/inventory';
import { rollLoot } from '../../model/loot';
import { perkHealMult, perkStatusResist } from '../../model/perks';
import type { ContainerState, CureId, ItemStack } from '../../model/types';
import type { Point } from '../../worldgen/types';
import { chebyshev, lineOfFire } from '../los';
import * as ab from './abilities';
import { attackCells, blastCells, BLAST_FALLOFF, collateral, targetMult } from './area';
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
  burstShots,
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
  previewThrow,
  secondaryOf,
  rollDamage,
  wornDamage,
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
  prone: 'combat.status.prone', blinded: 'combat.status.blinded',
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
    for (const name of tickEffects(c.character)) events.push({ type: 'itemUsed', who: c.id, itemName: name, log: tr('combat.log.effectGone', { item: name }) });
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
  const raw = s.tickDamage ?? 0;
  // Яд слабеет от сопротивления (респиратор, антитоксин).
  const amount = s.id === 'poisoned' ? Math.max(1, Math.round(raw * (1 - OPS.resist(c, 'poison')))) : raw;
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
  // Радиус берём без ран и ослепления: выстрел в глаза мешает видеть, но не заставляет забыть о бое.
  // Босс не забывает никогда — иначе бой с ним кончался «победой» при живом боссе.
  if (h.enemyDefId && getEnemyDef(h.enemyDefId).boss) return;
  if (chebyshev(h.pos, p.pos) > h.sight * LOSE_TRACK_FACTOR && !canSee(state, map, p.id, h.id)) h.aware = false;
}

/**
 * Пересчёт `aware` враждебных: видит игрока — знает; знал, но игрок ушёл дальше 1,5 обычного радиуса зрения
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

/** Износ снаряжения игрока; о переходе в худшую степень — строка в лог. */
function wearGear(c: Combatant, stack: ItemStack, amount: number, events: CombatEvent[]): void {
  if (c.faction !== 'player') return;
  const tier = wearDown(stack, amount);
  if (tier) events.push({ type: 'gear', who: c.id, log: tr(tier === 'bad' ? 'combat.log.gearBad' : 'combat.log.gearWorn', { item: getItemDef(stack.defId).name }) });
}

/** Попадание изнашивает броню тела, в голову — и то, что на голове. */
function wearArmor(t: Combatant, part: BodyPart, events: CombatEvent[]): void {
  if (t.faction !== 'player') return;
  const head = part === 'head' || part === 'eyes';
  for (const slot of head ? (['body', 'head'] as const) : (['body'] as const)) {
    const uid = t.inventory.equipped[slot];
    const stack = uid === undefined ? undefined : findStack(t.inventory, uid);
    if (stack) wearGear(t, stack, ARMOR_WEAR, events);
  }
}

/** Проводит атаку (проверки уже сделаны). chance — шанс одной пули из previewAttack. */
function performAttack(
  state: CombatState,
  map: CombatMap,
  rng: Rng,
  a: Combatant,
  t: Combatant,
  profile: AttackProfile,
  chance: number,
  opts: { aimed?: BodyPart; burst?: boolean; free?: boolean; stun?: boolean; alt?: boolean },
  events: CombatEvent[],
): void {
  const burst = opts.burst === true && profile.burst !== undefined;
  const shots = burst ? Math.max(1, burstShots(profile)) : 1;
  const traits = profile.traits;
  const stack = profile.itemUid ? findStack(a.inventory, profile.itemUid) : undefined;
  // Осечка изношенного оружия: ОД потрачены, патрон цел, цель ничего не заметила.
  if (profile.wear && profile.wear.misfire > 0 && rng.chance(profile.wear.misfire)) {
    events.push({ type: 'gear', who: a.id, log: tr('combat.log.misfire', { name: a.name, weapon: profile.name }) });
    return;
  }
  if (profile.usesAmmo && stack) stack.loaded = Math.max(0, (stack.loaded ?? 0) - shots);
  if (stack && profile.kind === 'weapon') wearGear(a, stack, shotWear(shots), events);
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
  if (!profile.melee && !traits.silent) alertByNoise(state, a);

  // Газовая граната: прямого урона нет, облако у цели; промах — облако рядом.
  if (traits.cloud) {
    const center = rng.int(1, 100) <= chance ? t.pos : scatter(map, rng, t.pos);
    releaseCloud(state, map, a, profile, center, events);
    return;
  }
  if (traits.placed) {
    plant(state, map, rng, a, profile, t.pos, events);
    return;
  }
  // Кого ещё накроет: конус и прямая — свой бросок на каждого, дуга — ближайшие враги (считаем до выстрела).
  const blast = traits.area?.shape === 'blast';
  const others = blast ? [] : collateral(state, map, a, traits, a.pos, t.pos, t.id);
  const landed = shootAt(state, rng, a, t, profile, chance, { ...opts, burst, stun }, shots, events);
  if (landed) ab.waterArc(state, map, rng, a, t, profile.damage, profile.damageType, OPS, events);
  for (const o of others) {
    if (!o.alive || !a.alive) continue;
    o.aware = true;
    const pv = previewAttack(state, map, a.id, o.id, { alt: opts.alt });
    shootAt(state, rng, a, o, profile, ab.isDecoy(a) ? 0 : pv.hitChance, {}, 1, events);
  }
  if (blast && !ab.isDecoy(a)) explode(state, map, rng, a, profile, landed ? t.pos : scatter(map, rng, t.pos), landed ? t : undefined, events);
}

/** Куда упала граната при промахе: случайная клетка в шаге-двух, куда есть прямая. */
function scatter(map: CombatMap, rng: Rng, at: Point): Point {
  const cells = blastCells(map, at, 2).filter((c) => c.x !== at.x || c.y !== at.y);
  return cells.length ? rng.pick(cells) : at;
}

/** Взрыв: урон всем на клетках, вне центра — меньше. `direct` уже получил своё прямым попаданием. */
function explode(state: CombatState, map: CombatMap, rng: Rng, a: Combatant, profile: AttackProfile, center: Point, direct: Combatant | undefined, events: CombatEvent[]): void {
  const { traits } = profile;
  events.push({ type: 'ability', who: a.id, kind: 'blast', at: { ...center } });
  for (const v of collateral(state, map, a, traits, a.pos, center, direct?.id)) {
    const core = v.pos.x === center.x && v.pos.y === center.y;
    const perks = attackPerks(a, profile, { distance: chebyshev(a.pos, v.pos), machine: isMechanical(v) });
    const raw = (rng.int(profile.damage.min, profile.damage.max) + profile.damageBonus + perks.damage) * targetMult(traits, v) * (core ? 1 : BLAST_FALLOFF);
    let n = wornDamage(profile, OPS.armored(v, raw, profile.damageType, traits.pierce));
    if (a.mods?.damage !== undefined) n = Math.max(1, Math.round(n * a.mods.damage));
    v.aware = true;
    events.push({ type: 'hit', who: a.id, target: v.id, damage: n, crit: false, part: 'torso', log: tr('combat.ab.strikeHit', { name: v.name, n }) });
    setHp(v, v.hp - n, events);
    wearArmor(v, 'torso', events);
    if (v.hp <= 0) kill(v, events);
    else ab.attackEffects(v, traits, OPS, events);
  }
}

function releaseCloud(state: CombatState, map: CombatMap, a: Combatant, profile: AttackProfile, center: Point, events: CombatEvent[]): void {
  const cloud = profile.traits.cloud!;
  const damage = Math.round((profile.damage.min + profile.damage.max) / 2);
  ab.addZone(state, a, attackCells(map, a.pos, center, profile.traits), { radius: cloud.radius, turns: cloud.turns, damage, damageType: profile.damageType }, 'cloud');
  events.push({ type: 'ability', who: a.id, kind: 'zone', at: { ...center }, log: tr('combat.ab.gas') });
}

/** Поставить мину или заряд на клетку. Мина под подходящим врагом срабатывает сразу. */
function plant(state: CombatState, map: CombatMap, rng: Rng, a: Combatant, profile: AttackProfile, cell: Point, events: CombatEvent[]): void {
  const { traits, damage, damageType } = profile;
  if (traits.placed === 'charge') {
    (state.telegraphs ??= []).push({ owner: a.id, cells: attackCells(map, a.pos, cell, traits), damage, damageType, kind: 'strike', traits });
    events.push({ type: 'ability', who: a.id, kind: 'charge', at: { ...cell }, log: tr('combat.ab.chargeSet', { item: profile.name }) });
    return;
  }
  (state.mines ??= []).push({ owner: a.id, pos: { ...cell }, damage, damageType, detectPer: 99, traits });
  events.push({ type: 'ability', who: a.id, kind: 'mine', at: { ...cell }, log: tr('combat.ab.mineSet', { item: profile.name }) });
  const on = Object.values(state.combatants).find((c) => c.alive && c.pos.x === cell.x && c.pos.y === cell.y);
  if (on) ab.triggerMines(state, map, rng, on, OPS, events);
}

/** Выстрелы по одной цели: бросок на каждый, урон, крит, состояния. Возвращает, было ли попадание. */
function shootAt(
  state: CombatState,
  rng: Rng,
  a: Combatant,
  t: Combatant,
  profile: AttackProfile,
  chance: number,
  opts: { aimed?: BodyPart; burst?: boolean; stun?: boolean },
  shots: number,
  events: CombatEvent[],
): boolean {
  const { burst, stun } = opts;
  const { traits } = profile;
  let landed = false;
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
    landed = true;
    const part = opts.aimed ?? rollHitPart(rng);
    const crit = rng.int(1, 100) <= critChance(state, a, opts.aimed, perks.crit + (traits.critBonus ?? 0) + ab.abilityCritBonus(a));
    const armor = armorFor(t, part, profile.damageType, traits.pierce);
    let dmg = ab.shieldReduce(a, t, rollDamage(rng, {
      min: profile.damage.min, max: profile.damage.max, bonus: profile.damageBonus + perks.damage,
      critMult: (crit ? CRIT_TABLE[part].mult + perks.critMult : 1) * targetMult(traits, t), threshold: armor.threshold, resist: armor.resist,
    }));
    dmg = wornDamage(profile, dmg);
    if (a.mods?.damage !== undefined) dmg = Math.max(1, Math.round(dmg * a.mods.damage));
    events.push({
      type: 'hit', who: a.id, target: t.id, damage: dmg, crit, part,
      log: tr(crit ? 'combat.log.crit' : 'combat.log.hit', { name: t.name, n: dmg, part: PART_NAMES[part] }),
    });
    setHp(t, t.hp - dmg, events);
    wearArmor(t, part, events);
    ab.lifesteal(a, dmg, OPS, events);
    if (t.hp > 0) {
      ab.slowOnHit(a, t);
      ab.hitWeakPoint(t, opts.aimed);
    }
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
    ab.attackEffects(t, traits, OPS, events);
    const rad = profile.kind === 'natural' && t.faction === 'player' ? (ab.defOf(a)?.radOnHit ?? 0) : 0;
    if (rad > 0) {
      const got = Math.round(addRadiation(t.character, rad));
      if (got > 0) events.push({ type: 'ability', who: a.id, kind: 'mark', target: t.id, log: tr('inv.log.radIn', { n: got }) });
    }
  }
  return landed;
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
  ab.triggerMines(state, map, rng, c, OPS, events);
  return events;
}

function doAttack(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, action: Extract<Action, { type: 'attack' }>): CombatEvent[] {
  const pv = previewAttack(state, map, c.id, action.target, { aimed: action.aimed, burst: action.burst, alt: action.alt });
  if (!pv.allowed) return err(pv.reason ?? tr('combat.err.cantAttack'));
  const t = state.combatants[action.target] as Combatant;
  const profile = (action.alt ? secondaryOf(c) : attackOf(c)) as AttackProfile;
  if (action.stun && !canStun(c, t)) return err(tr('combat.err.cantStun'));
  const events: CombatEvent[] = [];
  spendAp(c, pv.apCost, events);
  performAttack(state, map, rng, c, t, profile, pv.hitChance, { aimed: action.aimed, burst: action.burst, stun: action.stun, alt: action.alt }, events);
  if (events.some((e) => e.type === 'hit' && e.who === c.id && e.target === t.id)) {
    const at = t.pos;
    ab.knockback(state, map, c, t, profile.melee, events, profile.traits.knockback);
    if (t.pos !== at) ab.triggerMines(state, map, rng, t, OPS, events);
  }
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
    // Бросок в клетку: если на ней видимая цель — обычный бросок в неё, иначе в землю.
    const cell = action.cell;
    const on = cell && Object.values(state.combatants).find((x) => x.alive && x.pos.x === cell.x && x.pos.y === cell.y && ab.opposed(c, x) && !ab.untargetable(c, x));
    if (cell && (!on || def.placed)) return throwAt(state, map, rng, c, action.itemUid, cell);
    if (on) return doUseItem(state, map, rng, c, { type: 'useItem', itemUid: action.itemUid, target: on.id });
    if (!action.target) return err(tr('combat.err.needTarget'));
    const pv = previewAttack(state, map, c.id, action.target, { itemUid: action.itemUid });
    if (!pv.allowed) return err(pv.reason ?? tr('combat.err.cantThrow'));
    const profile = attackOf(c, action.itemUid) as AttackProfile;
    const events: CombatEvent[] = [];
    spendAp(c, pv.apCost, events);
    performAttack(state, map, rng, c, state.combatants[action.target] as Combatant, profile, pv.hitChance, {}, events);
    ab.afterAttack(c);
    return events;
  }
  if (!isConsumable(def)) return err(tr('combat.err.notInCombat', { item: def.name }));
  const onceKey = `item:${def.id}`;
  if (def.oncePerCombat && ab.runtime(c).uses[onceKey]) return err(tr('combat.err.oncePerCombat', { item: def.name }));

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
  // Состояния: бинт и мази — кровотечение, антитоксин — яд, наборы хирурга — конечности, грелка — холод.
  let refund = 0;
  for (const eff of def.effects)
    for (const cure of eff.cure ?? []) {
      if (cure === 'slow') refund += ab.cureSlow(target);
      else for (const id of CURES[cure]) removeStatus(target, id, events);
    }
  for (const line of applyConsumableEffects(target.character, def, () => rng.next())) events.push({ type: 'itemUsed', who: target.id, itemName: def.name, log: line });
  if (def.oncePerCombat) ab.runtime(c).uses[onceKey] = 1;
  removeItem(c.inventory, stack.uid, 1);
  spendAp(c, cost, events);
  // Стимулятор действует сразу: прибавка к ОД приходит на этом же ходу.
  if (target.faction === 'player') {
    const ds = derivedStats(target.character, target.inventory);
    refund += Math.max(0, ds.ap - target.maxAp);
    target.maxAp = ds.ap;
    target.maxHp = ds.maxHp;
  }
  if (def.effects.some((e) => e.restoreAp)) target.ap = target.maxAp;
  else if (refund > 0) target.ap = Math.min(target.maxAp, target.ap + refund);
  if (refund > 0 || def.oncePerCombat) events.push({ type: 'apChanged', who: target.id, ap: target.ap, maxAp: target.maxAp });
  if (target.hp <= 0) kill(target, events);
  return events;
}

/** Какие состояния снимает лечение. */
const CURES: Record<Exclude<CureId, 'slow'>, readonly StatusId[]> = {
  bleeding: ['bleeding'],
  poisoned: ['poisoned'],
  limbs: ['crippledArm', 'crippledLeg', 'crippledHead'],
};

/** Граната в клетку, мина или заряд на клетку. */
function throwAt(state: CombatState, map: CombatMap, rng: Rng, c: Combatant, uid: string, cell: Point): CombatEvent[] {
  const pv = previewThrow(state, map, c.id, uid, cell);
  if (!pv.allowed) return err(pv.reason ?? tr('combat.err.cantThrow'));
  const profile = attackOf(c, uid) as AttackProfile;
  const { traits } = profile;
  const events: CombatEvent[] = [];
  spendAp(c, pv.apCost, events);
  removeItem(c.inventory, uid, 1);
  ab.onAttack(c);
  if (traits.placed) plant(state, map, rng, c, profile, cell, events);
  else {
    events.push({ type: 'itemUsed', who: c.id, itemName: profile.name, log: tr('combat.log.throwCell', { who: c.name, item: profile.name }) });
    if (!traits.silent) alertByNoise(state, c);
    const at = rng.int(1, 100) <= pv.hitChance ? cell : scatter(map, rng, cell);
    if (traits.cloud) releaseCloud(state, map, c, profile, at, events);
    else explode(state, map, rng, c, profile, at, undefined, events);
  }
  ab.afterAttack(c);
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
    performAttack(state, map, rng, h, c, profile, pv.hitChance, { free: true }, events);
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
  addStatus,
  resist: (t, type) => armorFor(t, 'torso', type).resist,
  armored: (t, raw, type, pierce) => {
    const a = armorFor(t, 'torso', type, pierce);
    return applyArmor(raw, a.threshold, a.resist);
  },
};

// ── Награды ─────────────────────────────────────────────────────────

/** С какой вероятностью оружие и броня врага переживают бой. */
export const DROP_CHANCE = 0.3;
/** Прочность уцелевшего: от и до, доля. */
const DROP_CONDITION = { min: 0.2, max: 0.6 } as const;

/** Снаряжение убитого: чаще всего разбито, и с него остаётся только сырьё для ремонта. Прочее — как есть. */
function dropGear(s: ItemStack, rng: Rng): ItemStack[] {
  const def = wearable(s);
  if (!def) return [{ ...s }];
  if (!rng.chance(DROP_CHANCE)) return createStacks(repairMaterial(def), 1);
  const share = DROP_CONDITION.min + (DROP_CONDITION.max - DROP_CONDITION.min) * rng.next();
  return [{ ...s, condition: Math.max(1, Math.round(def.maxCondition * share)) }];
}

/**
 * Опыт и трупы после боя. Труп — ContainerState «Труп: <имя>» на клетке врага: рюкзак, уцелевшее снаряжение (у босса — всё)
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
    const dice = rng ?? new Rng(hashSeed('corpse', c.id, state.round));
    const items: ItemStack[] = c.inventory.items.flatMap((s) => (def.boss ? [{ ...s }] : dropGear(s, dice)));
    let money = c.inventory.money;
    if (def.lootTable) {
      const loot = rollLoot(def.lootTable, dice, danger, { plentiful: def.boss });
      items.push(...loot.items);
      money += loot.money;
    }
    if (def.ammoDrop) items.push(...createStacks(def.ammoDrop.item, dice.int(def.ammoDrop.min, def.ammoDrop.max)));
    if (items.length === 0 && money === 0) continue;
    containers.push({
      id: `corpse:${c.id}`, x: c.pos.x, y: c.pos.y, name: tr('combat.corpse', { name: c.name }),
      lootTable: def.lootTable ?? 'corpse_empty', items, money,
    });
  }
  return { xp: combatXp(state), containers };
}
