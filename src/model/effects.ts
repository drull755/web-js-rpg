/**
 * Временные эффекты персонажа (spec 5.5): действие расходников по ходам, облучение, зависимость от стимуляторов
 * и свойства надетой брони (навыки, защита от бури, облучения и замедления). Чистый TS, без Phaser.
 *
 * Ход: в бою — свой ход персонажа, вне боя — шаг по карте локации или TURN_MINUTES минут игрового времени.
 * Всё хранится в самом Character (необязательные поля), поэтому попадает в сохранение; старые сохранения подходят.
 *
 * Надетую броню правила навыков знают через `linkGear` (персонаж → инвентарь): skillValue(c, …) зовут десятки мест
 * без инвентаря. Связь не хранится и ставится там, где игрока берут из состояния (getPlayer, участник боя).
 */
import { t as tr, tk } from '../core/i18n';
import { findItemDef, isArmor } from './content';
import type { ArmorDef, Character, ConsumableDef, DamageType, Inventory, Modifier } from './types';

/** Минут игрового времени в одном «ходе» вне боя. */
export const TURN_MINUTES = 5;
/** Облучение: предел шкалы и пороги, с которых действуют штрафы. */
export const RAD_MAX = 200;
export const RAD_LEVELS: readonly { from: number; modifiers: Modifier[] }[] = [
  { from: 150, modifiers: [{ target: 'end', add: -2 }, { target: 'str', add: -2 }, { target: 'agi', add: -1 }] },
  { from: 100, modifiers: [{ target: 'end', add: -1 }, { target: 'str', add: -1 }] },
  { from: 50, modifiers: [{ target: 'end', add: -1 }] },
];
/** Облучение само выходит: единица за столько минут. */
export const RAD_DECAY_MINUTES = 120;
/** Ломка длится столько минут (3 суток) после последней дозы. */
export const ADDICTION_MINUTES = 3 * 24 * 60;
/** Штраф ломки: пока есть зависимость и ни один такой препарат не действует. Несколько зависимостей не складываются. */
export const WITHDRAWAL: readonly Modifier[] = [{ target: 'ap', add: -1 }, { target: 'per', add: -1 }];

type Holder = Pick<Character, 'effects' | 'radiation' | 'addictions'>;

// ── Надетая броня ───────────────────────────────────────────────────

const gear = new WeakMap<object, Inventory>();

/** Запомнить, чей это инвентарь: модификаторы надетой брони начинают действовать на персонажа. */
export function linkGear(c: object, inv: Inventory): void {
  gear.set(c, inv);
}

export function wornArmor(inv: Inventory | undefined): ArmorDef[] {
  if (!inv) return [];
  const out: ArmorDef[] = [];
  for (const slot of ['body', 'head'] as const) {
    const uid = inv.equipped[slot];
    if (uid === undefined) continue;
    const st = inv.items.find((s) => s.uid === uid);
    const def = st ? findItemDef(st.defId) : undefined;
    if (def && isArmor(def)) out.push(def);
  }
  return out;
}

const wornBy = (c: object): ArmorDef[] => wornArmor(gear.get(c));

/** На болоте ли персонаж (бонусы водолазного костюма). Ставит карта мира и вход в локацию. */
let swamp = false;
export function setSwamp(v: boolean): void {
  swamp = v;
}

// ── Модификаторы ────────────────────────────────────────────────────

/** Сила облучения 0..3 (0 — без штрафов). */
export function radiationLevel(c: Holder): number {
  const i = RAD_LEVELS.findIndex((l) => (c.radiation ?? 0) >= l.from);
  return i < 0 ? 0 : RAD_LEVELS.length - i;
}

/** Что сейчас отнимает облучение (пусто — ничего). */
export function radiationModifiers(c: Holder): readonly Modifier[] {
  return RAD_LEVELS.find((l) => (c.radiation ?? 0) >= l.from)?.modifiers ?? [];
}

/** Идёт ли ломка: есть зависимость, а препарат сейчас не действует. */
export function inWithdrawal(c: Holder): boolean {
  const ids = Object.keys(c.addictions ?? {});
  return ids.length > 0 && !ids.some((id) => c.effects?.some((e) => e.id === id));
}

/** Модификаторы от временных эффектов, облучения, ломки и надетой брони. */
export function effectModifiers(c: Holder): Modifier[] {
  const out: Modifier[] = [];
  for (const e of c.effects ?? []) if (e.modifiers) out.push(...e.modifiers);
  out.push(...radiationModifiers(c));
  if (inWithdrawal(c)) out.push(...WITHDRAWAL);
  for (const a of wornBy(c)) {
    if (a.modifiers) out.push(...a.modifiers);
    if (a.swampModifiers && swamp) out.push(...a.swampModifiers);
  }
  return out;
}

export function effectThreshold(c: Holder): number {
  return (c.effects ?? []).reduce((s, e) => s + (e.threshold ?? 0), 0);
}

export function effectResist(c: Holder, type: DamageType): number {
  return (c.effects ?? []).reduce((s, e) => s + (e.resist?.[type] ?? 0), 0);
}

/** Не действует замедление холодом: термоброня или грелка. */
export function slowImmune(c: Holder, inv: Inventory): boolean {
  return wornArmor(inv).some((a) => a.slowImmune) || (c.effects ?? []).some((e) => e.slowImmune);
}

/** Штраф бури к обзору с учётом очков: `base` или меньше. */
export function stormSightOf(inv: Inventory, base: number): number {
  return wornArmor(inv).reduce((s, a) => (a.stormSight === undefined ? s : Math.min(s, a.stormSight)), base);
}

// ── Облучение ───────────────────────────────────────────────────────

/** Доля облучения, которую гасят костюм и таблетки, 0..1. */
export function radResist(c: Holder): number {
  let r = 0;
  for (const e of c.effects ?? []) r += e.radResist ?? 0;
  for (const a of wornBy(c)) r += a.radResist ?? 0;
  return Math.max(0, Math.min(1, r));
}

/**
 * Изменить облучение. Прибавка ослабляется защитой; возвращает фактическое изменение.
 * Дробная часть (таблетки на малых дозах) копится, а не теряется.
 */
export function addRadiation(c: Holder, amount: number): number {
  const before = c.radiation ?? 0;
  const d = amount > 0 ? amount * (1 - radResist(c)) : amount;
  const next = Math.max(0, Math.min(RAD_MAX, before + d));
  if (next > 0) c.radiation = next;
  else delete c.radiation;
  return next - before;
}

// ── Время ───────────────────────────────────────────────────────────

/** Прошло `n` ходов: эффекты с вышедшим сроком снимаются. Возвращает имена закончившихся. */
export function tickEffects(c: Holder, n = 1): string[] {
  if (!c.effects?.length || n <= 0) return [];
  const gone: string[] = [];
  for (const e of c.effects) {
    e.turnsLeft -= n;
    if (e.turnsLeft <= 0) gone.push(findItemDef(e.id)?.name ?? tk(`effect.${e.id}`));
  }
  c.effects = c.effects.filter((e) => e.turnsLeft > 0);
  if (c.effects.length === 0) delete c.effects;
  return gone;
}

/** Прошло игровое время вне боя: эффекты, выход облучения, конец зависимостей. */
export function passMinutes(c: Holder, minutes: number): void {
  if (minutes <= 0) return;
  tickEffects(c, minutes / TURN_MINUTES);
  if (c.radiation) addRadiation(c, -minutes / RAD_DECAY_MINUTES);
  if (!c.addictions) return;
  for (const [id, left] of Object.entries(c.addictions)) {
    if (left <= minutes) delete c.addictions[id];
    else c.addictions[id] = left - minutes;
  }
  if (Object.keys(c.addictions).length === 0) delete c.addictions;
}

// ── Приём препарата ─────────────────────────────────────────────────

/**
 * Всё, что делает расходник, кроме лечения ОЗ и состояний боя: временный эффект, облучение, зависимость.
 * Повторный приём продлевает действие, а не складывает его. Возвращает строки для лога.
 */
export function applyConsumableEffects(c: Character, def: ConsumableDef, roll: () => number): string[] {
  const log: string[] = [];
  for (const eff of def.effects) {
    if (eff.radiation) {
      const d = Math.round(addRadiation(c, eff.radiation));
      if (d !== 0) log.push(tr(d < 0 ? 'inv.log.radOut' : 'inv.log.radIn', { n: d }));
    }
    if (eff.durationTurns && (eff.modifiers?.length || eff.threshold || eff.resist || eff.radResist || eff.slowImmune)) {
      const e: NonNullable<Character['effects']>[number] = { id: def.id, turnsLeft: eff.durationTurns };
      if (eff.modifiers) e.modifiers = eff.modifiers.map((m) => ({ ...m }));
      if (eff.threshold) e.threshold = eff.threshold;
      if (eff.resist) e.resist = { ...eff.resist };
      if (eff.radResist) e.radResist = eff.radResist;
      if (eff.slowImmune) e.slowImmune = true;
      c.effects = [...(c.effects ?? []).filter((x) => x.id !== def.id), e];
    }
  }
  if (def.addiction) {
    const had = c.addictions?.[def.id] !== undefined;
    if (had || roll() < def.addiction) {
      (c.addictions ??= {})[def.id] = ADDICTION_MINUTES;
      if (!had) log.push(tr('inv.log.addicted', { item: def.name }));
    }
  }
  return log;
}
