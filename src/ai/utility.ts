/**
 * Utility AI (spec 6.6). На каждый вызов строятся «планы» на остаток хода и оцениваются в очках HP:
 *
 *   план = [подойти/отойти на клетку P] → [лучшая активность на P на оставшиеся ОД]
 *        | [активность на текущей клетке] → [отход на лучшую клетку на остаток ОД]
 *
 *   оценка = позиция(P) + активность(P, ОД) + уклонение(неистраченные ОД) - штраф за ходьбу
 *
 * Активность — лучшая из последовательностей: атаки по цели (обычные, прицельные в голову/глаза,
 * очередь; при необходимости сначала смена оружия или перезарядка), лечение себя или союзника,
 * бросок гранаты — каждое с добором атак на оставшиеся ОД. Позиция — ожидаемый урон по себе
 * на клетке (укрытие и линия огня врагов), дистанция до врагов по пути и полоса дальности оружия,
 * для бегства — удалённость, выход из зоны огня и край карты.
 *
 * Возвращается первое действие лучшего плана. Карта зовёт decideAction снова, план пересчитывается
 * с новым состоянием; штраф за ходьбу больше шума выбора, поэтому ИИ не мечется между клетками.
 */
import type { Rng } from '../core/rng';
import type { Point } from '../worldgen/types';
import type { Action, BodyPart, CombatMap, CombatState, Combatant, CombatantId } from '../rules/combat/types';
import type { CombatMapWithExits } from '../rules/combat/map';
import type { HitParams } from '../rules/combat/rules';
import { skillValue } from '../model/character';
import { cellHazard, defOf } from '../rules/combat/abilities';
import { BLAST_FALLOFF, collateral } from '../rules/combat/area';
import { PLAYER_ID } from '../rules/combat/enemies';
import { sideOf } from '../rules/combat/types';
import { distanceField, pathTo, reachable, type Passable } from './grid';
import { PROFILES, type ProfileWeights } from './profiles';
import {
  lineOfFire,
  AIMED_EXTRA_AP, CROUCH_AP, RELOAD_AP, SWITCH_AP,
  type AttackMode, type UsableItem,
  attackModeOf, canWalk, chanceOf, cheb, damageEstimate, freeStepsOf, hasStatus, hitParams, isDry, meleeParams, otherSlot, secondaryModeOf,
  standUpCost, stepCost, usableItems,
} from './rulesBridge';

/** Штраф за каждое ОД, потраченное на ходьбу: больше шума, чтобы не метаться. */
const MOVE_PENALTY = 0.06;
/** Шум выбора — немного разнообразия, детерминированно через rng. */
const NOISE = 0.04;
/** Оценка действия «сбежать» с края карты в режиме бегства (движок разрешает это только игроку). */
const FLEE_SCORE = 1000;
/** Радиус поля расстояний от врагов (шаги). */
const FIELD_LIMIT = 64;
/** Сколько атак врага за ход учитывать в угрозе. */
const MAX_THREAT_ATTACKS = 3;
const AIM_PARTS: readonly BodyPart[] = ['head', 'eyes'];

export interface Candidate {
  action: Action;
  score: number;
  /** Человекочитаемое описание (лог, отладка, тесты). */
  label: string;
}

interface Activity {
  value: number;
  first: Action | null;
  used: number;
  label: string;
}

const NOTHING: Activity = { value: 0, first: null, used: 0, label: 'ничего' };

/** Противники: разные стороны (игрок и его союзники allyUnit — одна сторона), нейтралы ни с кем. */
export function isHostile(a: Combatant, b: Combatant): boolean {
  const sa = sideOf(a.faction);
  const sb = sideOf(b.faction);
  return sa !== sb && sa !== 'neutral' && sb !== 'neutral';
}

/** Неподвижный (`immobile: true` в EnemyDef или не может ходить по правилам движка): только стреляет. */
export function isStationary(c: Combatant): boolean {
  if (!canWalk(c)) return true;
  return c.maxAp <= 0;
}

/** Клетка, с которой можно сбежать: выход карты (CombatMapWithExits.exits) или край. */
export function isEscape(map: CombatMapWithExits, p: Point): boolean {
  if (map.exits?.some((e) => e.x === p.x && e.y === p.y)) return true;
  return p.x === 0 || p.y === 0 || p.x === map.width - 1 || p.y === map.height - 1;
}

class Ctx {
  readonly w: ProfileWeights;
  readonly enemies: Combatant[];
  readonly allies: Combatant[];
  readonly fleeing: boolean;
  readonly stationary: boolean;
  readonly pass: Passable;
  readonly enemyField: Float64Array;
  readonly items: UsableItem[];
  readonly active: AttackMode | null;
  readonly other: AttackMode | null;
  /** Вторая естественная атака (`secondaryAttack`). */
  readonly second: AttackMode | null;
  /** Основное оружие для дистанции: активное, или запасное, если в активном не осталось патронов вовсе. */
  readonly primary: AttackMode | null;
  /** Он же стоя: на другой клетке он уже не лежит (шаг поднимает). */
  readonly standing: Combatant;
  private readonly skillCache = new Map<string, number>();
  private readonly enemyModes = new Map<CombatantId, { mode: AttackMode; switchAp: number }[]>();
  private readonly dangerCache = new Map<number, number>();
  private readonly posCache = new Map<number, number>();

  constructor(
    readonly state: CombatState,
    readonly map: CombatMap,
    readonly self: Combatant,
  ) {
    this.w = PROFILES[self.ai ?? 'aggressive'];
    const all: Combatant[] = [];
    for (const id of state.order) {
      const c = state.combatants[id];
      if (c) all.push(c);
    }
    for (const c of Object.values(state.combatants)) if (!all.includes(c)) all.push(c);
    // Скрытых (засада, невидимость, под землёй) не видно; priorityTarget бьёт только игрока.
    let enemies = all.filter((c) => c.alive && isHostile(self, c) && !c.hidden && !c.ab?.invulnerable);
    if (defOf(self)?.priorityTarget && enemies.some((c) => c.id === PLAYER_ID)) enemies = enemies.filter((c) => c.id === PLAYER_ID);
    this.enemies = enemies;
    const exAllies = all.filter((c) => c.id !== self.id && sideOf(c.faction) === sideOf(self.faction) && !c.ab?.decoyOf);
    this.allies = exAllies.filter((c) => c.alive);
    const hpFrac = self.hp / Math.max(1, self.maxHp);
    this.fleeing =
      (this.w.fleeBelow > 0 && hpFrac < this.w.fleeBelow) ||
      (this.w.fleeWhenAlone && exAllies.length > 0 && this.allies.length === 0);
    this.stationary = isStationary(self);
    this.standing = hasStatus(self, 'prone') ? { ...self, statuses: self.statuses.filter((st) => st.id !== 'prone') } : self;

    const occupied = new Set<number>();
    for (const c of all) if (c.alive && c.id !== self.id) occupied.add(c.pos.y * map.width + c.pos.x);
    this.pass = (x, y) => map.isWalkable(x, y) && !occupied.has(y * map.width + x);
    const walk: Passable = (x, y) => map.isWalkable(x, y);
    this.enemyField = distanceField(map, this.enemies.map((e) => e.pos), walk, FIELD_LIMIT);

    this.items = this.w.meleeOnly ? [] : usableItems(self);
    const ok = (m: AttackMode | null): AttackMode | null =>
      m && (!this.w.meleeOnly || m.melee || m.kind === 'natural' || m.kind === 'unarmed') ? m : null;
    this.active = ok(attackModeOf(self));
    this.other = ok(attackModeOf(self, otherSlot(self)));
    this.second = ok(secondaryModeOf(self));
    this.primary = isDry(this.active) && !isDry(this.other) ? this.other : (this.active ?? this.other);
  }

  skill(c: Combatant, m: AttackMode): number {
    const key = `${c.id}|${m.skill}`;
    let v = this.skillCache.get(key);
    if (v === undefined) {
      v = skillValue(c.character, m.skill);
      this.skillCache.set(key, v);
    }
    return v;
  }

  idx(p: Point): number {
    return p.y * this.map.width + p.x;
  }

  nearestEnemyCheb(p: Point): number {
    let best = Infinity;
    for (const e of this.enemies) best = Math.min(best, cheb(p, e.pos));
    return best;
  }

  /**
   * Путь до ближайшего врага. Если до врагов не дойти (стена, провал) или они дальше поля, расстояние
   * одинаково для всех таких клеток — нет смысла «подходить» к стене.
   */
  enemyDist(p: Point): number {
    const d = this.enemyField[this.idx(p)] ?? Infinity;
    return Number.isFinite(d) ? d : FIELD_LIMIT * 2;
  }

  /** Чем может бить враг: активное оружие и (за 1 ОД) второе. */
  modesOf(e: Combatant): { mode: AttackMode; switchAp: number }[] {
    let list = this.enemyModes.get(e.id);
    if (!list) {
      list = [];
      const a = attackModeOf(e);
      if (a) list.push({ mode: a, switchAp: 0 });
      const o = attackModeOf(e, otherSlot(e));
      if (o) list.push({ mode: o, switchAp: SWITCH_AP });
      const s = secondaryModeOf(e);
      if (s) list.push({ mode: s, switchAp: 0 });
      this.enemyModes.set(e.id, list);
    }
    return list;
  }

  /** Ожидаемый урон по себе за один ход врагов, если стоять на клетке P (без учёта их перемещения стрелков). */
  danger(p: Point): number {
    const key = this.idx(p);
    const cached = this.dangerCache.get(key);
    if (cached !== undefined) return cached;
    const me = p.x === this.self.pos.x && p.y === this.self.pos.y ? this.self : this.standing;
    let total = 0;
    for (const e of this.enemies) {
      if (e.faction === 'hostile' && !e.aware) continue;
      let best = 0;
      for (const { mode: m, switchAp } of this.modesOf(e)) {
        let ap = e.maxAp - switchAp;
        if (m.usesAmmo && m.loaded <= 0) {
          if (m.reserve <= 0) continue;
          ap -= RELOAD_AP;
        }
        let params: HitParams | null;
        if (m.melee) {
          const gap = Math.max(0, cheb(e.pos, p) - m.range);
          if (gap > 0 && isStationary(e)) continue;
          ap -= gap * stepCost(e);
          params = meleeParams(this.state, e, m, me, { skill: this.skill(e, m), dodgeBonus: 0 });
        } else {
          params = hitParams(this.state, this.map, e, m, e.pos, me, p, { skill: this.skill(e, m), dodgeBonus: 0 });
        }
        let attacks = Math.floor(ap / m.apCost);
        if (!params || attacks <= 0) continue;
        if (m.usesAmmo) attacks = Math.min(attacks, Math.max(m.loaded, Math.min(m.magazine, m.reserve)));
        const hit = chanceOf(params) / 100;
        best = Math.max(best, hit * damageEstimate(this.state, e, m, me).avg * Math.min(attacks, MAX_THREAT_ATTACKS));
      }
      total += best;
    }
    this.dangerCache.set(key, total);
    return total;
  }

  /** Насколько хороша клетка сама по себе. */
  position(p: Point): number {
    const key = this.idx(p);
    const cached = this.posCache.get(key);
    if (cached !== undefined) return cached;
    const { w } = this;
    const near = this.nearestEnemyCheb(p);
    const path = this.enemyDist(p);
    // Отмеченный удар противника и урон зон (§5.10): с таких клеток уходят.
    const hazard = cellHazard(this.state, this.self, p);
    let v: number;
    if (this.fleeing) {
      v = -2 * this.danger(p) + Math.min(path, 30) + (isEscape(this.map, p) ? 6 : 0);
    } else {
      v = -w.danger * this.danger(p);
      const m = this.primary;
      const melee = !m || m.melee || w.meleeOnly;
      const desired = melee ? 1 : Math.max(1, Math.round(m.range * w.rangeFraction));
      // Стрелок за углом: дальность не помогает, пока цель не на линии огня, — идёт к ней, а не ждёт ход за ходом.
      const reach = melee || this.seesAny(p) ? desired : 1;
      v -= w.approach * Math.max(0, path - reach);
      if (!melee && m && w.keepRange > 0) {
        const lo = Math.max(2, Math.floor(m.range * 0.4));
        const hi = Math.max(lo, m.range);
        v -= w.keepRange * (near < lo ? lo - near : near > hi ? near - hi : 0);
      }
      if (w.backline > 0) v -= 0.8 * Math.max(0, w.backline - near);
      if (w.healAlly > 0 && this.items.some((i) => i.heal > 0)) {
        const hurt = this.mostWoundedAlly();
        if (hurt) v -= 0.3 * w.healAlly * Math.max(0, cheb(p, hurt.pos) - 1);
      }
    }
    v -= 1.5 * hazard;
    this.posCache.set(key, v);
    return v;
  }

  /** С клетки P есть линия огня хоть на одного врага. */
  private seesAny(p: Point): boolean {
    return this.enemies.some((e) => lineOfFire(this.map, p, e.pos).clear);
  }

  mostWoundedAlly(): Combatant | undefined {
    let best: Combatant | undefined;
    let frac = 0.85;
    for (const a of this.allies) {
      const f = a.hp / Math.max(1, a.maxHp);
      if (f < frac) {
        frac = f;
        best = a;
      }
    }
    return best;
  }

  /**
   * Чего стоит задеть остальных атакой по площади из `p` в `at`: урон противникам минус двойной урон себе и своим.
   * `chance` — общий шанс (у взрыва), иначе бросок на каждого оценивается отдельно.
   */
  private splash(m: AttackMode, p: Point, at: Point, primary: string, chance?: number): number {
    const t = m.traits;
    if (!t.area && !t.chain && !t.cloud) return 0;
    // Себя на клетке P: копия с новой позицией, чтобы collateral видел её и в списке участников.
    const me = { ...this.self, pos: p };
    const state = { ...this.state, combatants: { ...this.state.combatants, [me.id]: me } };
    let v = 0;
    for (const o of collateral(state, this.map, me, t, p, at, primary)) {
      let k = chance ?? 0;
      if (chance === undefined) {
        const hp = hitParams(this.state, this.map, this.self, m, p, o, o.pos, { skill: this.skill(this.self, m) });
        k = hp ? chanceOf(hp) / 100 : 0;
      } else if (!t.cloud) k *= BLAST_FALLOFF;
      const dmg = Math.min(damageEstimate(this.state, this.self, m, o).avg, o.hp) * k;
      v += isHostile(this.self, o) ? dmg : -2 * dmg;
    }
    return v;
  }

  /** Атаки с клетки P на `ap` ОД: смена оружия/перезарядка при необходимости, лучшая цель и режим. */
  attacks(p: Point, ap: number): Activity {
    let best: Activity = NOTHING;
    const consider = (a: Activity): void => {
      if (a.value > best.value) best = a;
    };
    const attackW = this.w.attack * (this.fleeing ? 0.3 : 1);
    for (const [mode, switchAp, alt] of [[this.active, 0, false], [this.other, SWITCH_AP, false], [this.second, 0, true]] as const) {
      if (!mode) continue;
      const variants: { ap: number; loaded: number; reload: boolean }[] = [{ ap: ap - switchAp, loaded: mode.loaded, reload: false }];
      if (mode.usesAmmo && mode.reserve > 0 && mode.loaded < mode.magazine) {
        variants.push({ ap: ap - switchAp - RELOAD_AP, loaded: Math.min(mode.magazine, mode.loaded + mode.reserve), reload: true });
      }
      for (const v of variants) {
        if (v.ap < 0) continue;
        const firstOf = (attack: Action): Action =>
          switchAp > 0 ? { type: 'switchWeapon' } : v.reload ? { type: 'reload' } : attack;
        const overhead = switchAp + (v.reload ? RELOAD_AP : 0);
        // Перезарядка без немедленной атаки: полезна, если ОД остаются без дела.
        if (v.reload) {
          const value = (mode.loaded <= 0 ? 1.5 : 0.4) * (switchAp > 0 ? 0.5 : 1);
          consider({ value, first: firstOf({ type: 'reload' }), used: overhead, label: `перезарядка ${mode.name}` });
        }
        for (const t of this.enemies) {
          const params = hitParams(this.state, this.map, this.self, mode, p, t, t.pos, { skill: this.skill(this.self, mode) });
          if (!params) continue;
          const opts: { cost: number; ammo: number; hit: number; shots: number; aimed?: BodyPart; burst?: boolean }[] = [
            { cost: mode.apCost, ammo: 1, hit: chanceOf(params), shots: 1 },
          ];
          for (const part of AIM_PARTS) {
            opts.push({ cost: mode.apCost + AIMED_EXTRA_AP, ammo: 1, hit: chanceOf(params, part), shots: 1, aimed: part });
          }
          if (mode.burst) {
            const bp = hitParams(this.state, this.map, this.self, mode, p, t, t.pos, { skill: this.skill(this.self, mode), burst: true });
            if (bp) opts.push({ cost: mode.burst.apCost, ammo: mode.burst.shots, hit: chanceOf(bp), shots: mode.burst.shots, burst: true });
          }
          for (const o of opts) {
            let n = Math.floor(v.ap / o.cost);
            if (mode.usesAmmo) n = Math.min(n, Math.floor(v.loaded / o.ammo));
            if (n <= 0) continue;
            const per = (o.hit / 100) * damageEstimate(this.state, this.self, mode, t, o.aimed).value * o.shots;
            const dealt = Math.min(n * per, t.hp);
            const side = n * this.splash(mode, p, t.pos, t.id, mode.traits.area?.shape === 'blast' ? 1 : undefined);
            // Добивание ценнее: убитый враг больше не стреляет.
            const value = attackW * (dealt + 4 * (dealt / Math.max(1, t.hp)) ** 2 + side);
            const attack: Action = { type: 'attack', target: t.id };
            if (o.aimed) attack.aimed = o.aimed;
            if (o.burst) attack.burst = true;
            if (alt) attack.alt = true;
            consider({
              value,
              first: firstOf(attack),
              used: overhead + n * o.cost,
              label: `${n}× ${o.burst ? 'очередь' : o.aimed ? `прицельно (${o.aimed})` : 'атака'} ${mode.name} → ${t.id} (${o.hit}%)`,
            });
          }
        }
      }
    }
    return best;
  }

  /** Лучшая активность на клетке P: атаки, лечение, граната (+ добор атак). */
  activity(p: Point, ap: number): Activity {
    let best = this.attacks(p, ap);
    const { w, self } = this;
    const consider = (head: { value: number; cost: number; first: Action; label: string }): void => {
      const rest = this.attacks(p, ap - head.cost);
      const value = head.value + rest.value;
      if (value > best.value) best = { value, first: head.first, used: head.cost + rest.used, label: rest.first ? `${head.label}, затем ${rest.label}` : head.label };
    };
    const hpFrac = self.hp / Math.max(1, self.maxHp);
    for (const item of this.items) {
      if (item.apCost > ap) continue;
      if (item.heal > 0) {
        if (hpFrac < w.healSelfBelow || (this.fleeing && hpFrac < 0.5)) {
          const healed = Math.min(item.heal, self.maxHp - self.hp);
          consider({ value: healed * (1 + 2 * (1 - hpFrac)) * 0.8, cost: item.apCost, first: { type: 'useItem', itemUid: item.uid }, label: `лечится (${item.defId})` });
        }
        if (w.healAlly > 0) {
          for (const a of this.allies) {
            const f = a.hp / Math.max(1, a.maxHp);
            if (f >= 0.9 || cheb(p, a.pos) > 1) continue;
            const healed = Math.min(item.heal, a.maxHp - a.hp);
            consider({
              value: healed * (1 + 2 * (1 - f)) * w.healAlly, cost: item.apCost,
              first: { type: 'useItem', itemUid: item.uid, target: a.id }, label: `лечит ${a.id} (${item.defId})`,
            });
          }
        }
      } else if (item.throwable && w.grenade > 0 && !this.fleeing) {
        const m = item.throwable;
        if (m.traits.placed) continue;
        for (const t of this.enemies) {
          const params = hitParams(this.state, this.map, self, m, p, t, t.pos, { skill: this.skill(self, m) });
          if (!params) continue;
          const side = this.splash(m, p, t.pos, t.id, 1);
          let gain = Math.min(damageEstimate(this.state, self, m, t).avg, t.hp) + side;
          const hits = side > 0 ? 2 : 1;
          // Облако травит не один ход, но из него выходят.
          if (m.traits.cloud) gain *= 1.5;
          // Граната тратится: по одиночной цели — только если она заметно лучше выстрела.
          if (hits < 2) gain *= 0.5;
          const value = w.grenade * (chanceOf(params) / 100) * gain;
          if (value <= 0) continue;
          consider({ value, cost: item.apCost, first: { type: 'useItem', itemUid: item.uid, target: t.id }, label: `бросает ${item.defId} → ${t.id}` });
        }
      }
    }
    return best;
  }

  dodge(apLeft: number): number {
    return this.w.dodgeValue * Math.min(2, Math.max(0, apLeft));
  }
}

/** Все кандидатные действия с оценками (без шума). */
export function evaluate(state: CombatState, map: CombatMap, selfId: CombatantId): Candidate[] {
  const self = state.combatants[selfId];
  if (!self || !self.alive || self.ap <= 0) return [{ action: { type: 'endTurn' }, score: 0, label: 'нет ОД' }];
  // Враг, не знающий об игроке (внезапность, потерял из виду), не действует.
  if (self.faction === 'hostile' && !self.aware) return [{ action: { type: 'endTurn' }, score: 0, label: 'не знает о противнике' }];
  const ctx = new Ctx(state, map, self);
  if (ctx.enemies.length === 0) return [{ action: { type: 'endTurn' }, score: 0, label: 'врагов нет' }];

  const out: Candidate[] = [];
  const ap = self.ap;
  const here = self.pos;

  if (ctx.fleeing && self.faction === 'player' && isEscape(map, here)) {
    out.push({ action: { type: 'flee' }, score: FLEE_SCORE, label: 'сбегает с края карты' });
  }

  const mul = stepCost(self);
  const stand = standUpCost(self);
  const free = freeStepsOf(self);
  const maxSteps = ctx.stationary ? 0 : Math.max(0, Math.floor((ap - stand) / mul) + free);
  const reach = reachable(map, here, maxSteps, ctx.pass);
  const moveAp = (i: number): number => {
    const s = reach.steps[i] as number;
    return s > 0 ? Math.max(0, s - free) * mul + stand : 0;
  };
  const pointOf = (i: number): Point => ({ x: i % map.width, y: Math.floor(i / map.width) });

  // План 1: дойти до клетки (или остаться), затем лучшая активность.
  for (const i of reach.cells) {
    const p = pointOf(i);
    const cost = moveAp(i);
    const left = ap - cost;
    const act = ctx.activity(p, left);
    const score = ctx.position(p) + act.value + ctx.dodge(left - act.used) - MOVE_PENALTY * cost;
    // Не `cost === 0`: у рывка (`dash`) первые шаги бесплатны, но до клетки всё равно надо дойти.
    if (reach.steps[i] === 0) {
      out.push({ action: act.first ?? { type: 'endTurn' }, score, label: act.first ? act.label : 'завершает ход' });
      if (act.first) out.push({ action: { type: 'endTurn' }, score: ctx.position(p) + ctx.dodge(ap), label: 'завершает ход' });
    } else {
      out.push({ action: { type: 'move', path: pathTo(reach, i) }, score, label: `идёт на (${p.x},${p.y}): ${act.label}` });
    }
  }

  // План 2: действовать отсюда, затем отойти на лучшую клетку на остаток ОД.
  const now = ctx.activity(here, ap);
  if (now.first && !ctx.stationary) {
    const rest = ap - now.used;
    let bestPos = -Infinity;
    let bestAt = here;
    for (const i of reach.cells) {
      const cost = moveAp(i);
      if (cost > rest) continue;
      const p = pointOf(i);
      const v = ctx.position(p) + ctx.dodge(rest - cost) - MOVE_PENALTY * cost;
      if (v > bestPos) {
        bestPos = v;
        bestAt = p;
      }
    }
    out.push({ action: now.first, score: now.value + bestPos, label: `${now.label}, затем на (${bestAt.x},${bestAt.y})` });
  }

  // Пригнуться, если стоять под огнём стрелков всё равно придётся.
  if (!hasStatus(self, 'prone') && ap >= CROUCH_AP && ctx.w.crouch && !ctx.fleeing) {
    const prone: Combatant = { ...self, statuses: [...self.statuses, { id: 'prone' }] };
    let gain = 0;
    for (const e of ctx.enemies) {
      if (e.faction === 'hostile' && !e.aware) continue;
      const m = attackModeOf(e);
      if (!m || m.melee) continue;
      const opts = { skill: ctx.skill(e, m), dodgeBonus: 0 };
      const now0 = hitParams(state, map, e, m, e.pos, self, here, opts);
      const now1 = hitParams(state, map, e, m, e.pos, prone, here, opts);
      if (!now0 || !now1) continue;
      const attacks = Math.min(MAX_THREAT_ATTACKS, Math.floor(e.maxAp / m.apCost));
      gain += ((chanceOf(now0) - chanceOf(now1)) / 100) * damageEstimate(state, e, m, self).avg * attacks;
    }
    // Лёжа уязвимее в ближнем бою: если враг-рукопашник рядом, не ложимся.
    const meleeNear = ctx.enemies.some((e) => attackModeOf(e)?.melee && cheb(e.pos, here) <= e.maxAp);
    if (gain > 0 && !meleeNear) {
      out.push({ action: { type: 'crouch' }, score: ctx.position(here) + ctx.w.danger * gain + ctx.dodge(ap - CROUCH_AP), label: 'пригибается' });
    }
  }
  return out;
}

/** Выбор лучшего кандидата с небольшим детерминированным шумом. */
export function choose(cands: readonly Candidate[], rng: Rng): Candidate {
  let best: Candidate | undefined;
  let bestScore = -Infinity;
  for (const c of cands) {
    const s = c.score + rng.next() * NOISE;
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best ?? { action: { type: 'endTurn' }, score: 0, label: 'завершает ход' };
}
