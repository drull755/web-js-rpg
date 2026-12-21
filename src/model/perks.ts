/**
 * Перки (spec 5.4): контент `content/perks/*.json` и запросы эффектов для правил.
 *
 * Эффект перка — данные, а не код по id: правила спрашивают «сколько бонуса к попаданию при такой атаке»
 * и суммируют подходящие эффекты всех взятых перков. Типы эффектов:
 *
 * - `mod`          — постоянный модификатор характеристики (как у черт): `{ target, add }`;
 * - `hit`, `crit`, `damage`, `apCost`, `critMult` — бонусы атаки, опционально с условием `when`;
 * - `dodge`        — прибавка к уклонению цели (против любых атак);
 * - `resist`, `threshold` — сопротивление по типу урона и порог брони;
 * - `statusResist` — шанс не получить состояние (яд, кровотечение);
 * - `heal`         — множитель лечения расходниками (+доля);
 * - `trade`        — прибавка к торговому преимуществу (src/npcs/prices.ts);
 * - `loot`         — дополнительные находки в контейнерах;
 * - `xp`           — множитель получаемого опыта (+доля).
 *
 * Условие атаки `when`: `skill` (навыки оружия), `melee`, `aimed`, `burst`, `minDistance`, `maxDistance`,
 * `machine` (цель — машина), `damageType` (тип урона оружия) —
 * все указанные поля должны совпасть. Требования перка (уровень, атрибуты, навыки) проверяет leveling.ts.
 * Модуль не зависит от character.ts (тот берёт отсюда модификаторы), поэтому работает с перками по id.
 */
import { localize } from '../core/i18n';
import { MODIFIER_TARGETS } from './content';
import { ATTRIBUTES, SKILLS, type AttributeId, type Character, type DamageType, type Modifier, type SkillId } from './types';

export type PerkCategory = 'combat' | 'survival' | 'social' | 'explore';
export const PERK_CATEGORIES: readonly PerkCategory[] = ['combat', 'survival', 'social', 'explore'];

/** Условие для бонусов атаки. Отсутствующее поле — не проверяется. */
export interface AttackCond {
  skill?: SkillId[];
  melee?: boolean;
  aimed?: boolean;
  burst?: boolean;
  minDistance?: number;
  maxDistance?: number;
  /** true — только по машинам, false — только по живым. */
  machine?: boolean;
  damageType?: DamageType[];
}

/** Обстоятельства конкретной атаки, против которых проверяется AttackCond. */
export interface AttackCtx {
  skill: SkillId;
  melee: boolean;
  aimed: boolean;
  burst: boolean;
  distance: number;
  /** Цель — машина (по умолчанию нет). */
  machine?: boolean;
  damageType?: DamageType;
}

/** Состояния, от которых защищает statusResist (те, что накладываются атаками). */
export type ResistibleStatus = 'bleeding' | 'poisoned' | 'stunned' | 'crippledArm' | 'crippledLeg' | 'crippledHead';
const RESISTIBLE: readonly string[] = ['bleeding', 'poisoned', 'stunned', 'crippledArm', 'crippledLeg', 'crippledHead'];

export type PerkEffect =
  | { type: 'mod'; target: Modifier['target']; add: number }
  | { type: 'hit' | 'crit' | 'damage' | 'apCost' | 'critMult'; add: number; when?: AttackCond }
  | { type: 'dodge'; add: number }
  | { type: 'resist'; damageType: DamageType; add: number }
  | { type: 'threshold'; add: number }
  | { type: 'statusResist'; status: ResistibleStatus; chance: number }
  | { type: 'heal'; mult: number }
  | { type: 'trade'; add: number }
  | { type: 'loot'; rolls: number }
  | { type: 'xp'; mult: number };

export interface PerkRequires {
  level?: number;
  attributes?: Partial<Record<AttributeId, number>>;
  skills?: Partial<Record<SkillId, number>>;
}

export interface PerkDef {
  id: string;
  name: string;
  description: string;
  category: PerkCategory;
  requires: PerkRequires;
  effects: PerkEffect[];
}

const perkFiles = import.meta.glob('../../content/perks/*.json', { eager: true, import: 'default' });

const DAMAGE_TYPES: readonly string[] = ['normal', 'fire', 'explosive', 'electric', 'poison'];
const ATTACK_TYPES: readonly string[] = ['hit', 'crit', 'damage', 'apCost', 'critMult'];
const WEAPON_SKILLS: readonly string[] = ['lightGuns', 'heavyGuns', 'improvised', 'melee', 'explosives'];

type Raw = Record<string, unknown>;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

function checkCond(w: unknown, where: string, e: string[]): void {
  if (w === undefined) return;
  if (!isObj(w)) return void e.push(`${where}: when должен быть объектом`);
  for (const [k, v] of Object.entries(w)) {
    if (k === 'skill') {
      if (!Array.isArray(v) || v.some((s) => !WEAPON_SKILLS.includes(s as string))) e.push(`${where}: when.skill — список навыков оружия`);
    } else if (k === 'melee' || k === 'aimed' || k === 'burst') {
      if (typeof v !== 'boolean') e.push(`${where}: when.${k} должен быть boolean`);
    } else if (k === 'machine') {
      if (typeof v !== 'boolean') e.push(`${where}: when.machine должен быть boolean`);
    } else if (k === 'damageType') {
      if (!Array.isArray(v) || v.some((d) => !DAMAGE_TYPES.includes(d as string))) e.push(`${where}: when.damageType — список типов урона`);
    } else if (k === 'minDistance' || k === 'maxDistance') {
      if (!isNum(v)) e.push(`${where}: when.${k} должен быть числом`);
    } else e.push(`${where}: неизвестное условие when.${k}`);
  }
}

function checkEffect(o: Raw, where: string): string[] {
  const e: string[] = [];
  const t = o.type as string;
  if (t === 'mod') {
    if (!MODIFIER_TARGETS.includes(o.target as string)) e.push(`${where}: неизвестная цель модификатора «${String(o.target)}»`);
    if (!isNum(o.add)) e.push(`${where}: mod без числового add`);
  } else if (ATTACK_TYPES.includes(t)) {
    if (!isNum(o.add)) e.push(`${where}: ${t} без числового add`);
    checkCond(o.when, where, e);
  } else if (t === 'dodge' || t === 'threshold' || t === 'trade') {
    if (!isNum(o.add)) e.push(`${where}: ${t} без числового add`);
  } else if (t === 'resist') {
    if (!DAMAGE_TYPES.includes(o.damageType as string)) e.push(`${where}: resist — неизвестный тип урона`);
    if (!isNum(o.add) || o.add <= -1 || o.add >= 1) e.push(`${where}: resist.add в (-1, 1)`);
  } else if (t === 'statusResist') {
    if (!RESISTIBLE.includes(o.status as string)) e.push(`${where}: statusResist — неизвестное состояние`);
    if (!isNum(o.chance) || o.chance <= 0 || o.chance > 1) e.push(`${where}: statusResist.chance в (0, 1]`);
  } else if (t === 'heal' || t === 'xp') {
    if (!isNum(o.mult) || o.mult <= -1) e.push(`${where}: ${t}.mult > -1`);
  } else if (t === 'loot') {
    if (!isNum(o.rolls) || o.rolls < 1 || !Number.isInteger(o.rolls)) e.push(`${where}: loot.rolls — целое ≥ 1`);
  } else e.push(`${where}: неизвестный тип эффекта «${String(t)}»`);
  return e;
}

function checkPerk(o: Raw, where: string): string[] {
  const e: string[] = [];
  if (!isStr(o.id) || !isStr(o.name) || typeof o.description !== 'string') e.push(`${where}: нужны id, name, description`);
  if (!PERK_CATEGORIES.includes(o.category as PerkCategory)) e.push(`${where}: неизвестная категория «${String(o.category)}»`);
  const r = o.requires;
  if (!isObj(r)) e.push(`${where}: нет requires`);
  else {
    if (r.level !== undefined && (!isNum(r.level) || r.level < 1)) e.push(`${where}: requires.level ≥ 1`);
    for (const [k, v] of Object.entries((r.attributes ?? {}) as Raw))
      if (!(ATTRIBUTES as readonly string[]).includes(k) || !isNum(v) || v < 1 || v > 10) e.push(`${where}: requires.attributes.${k}`);
    for (const [k, v] of Object.entries((r.skills ?? {}) as Raw))
      if (!(SKILLS as readonly string[]).includes(k) || !isNum(v) || v < 0 || v > 150) e.push(`${where}: requires.skills.${k}`);
  }
  if (!Array.isArray(o.effects) || o.effects.length === 0) e.push(`${where}: нет effects`);
  else for (const eff of o.effects as unknown[]) e.push(...(isObj(eff) ? checkEffect(eff, where) : [`${where}: эффект не объект`]));
  return e;
}

function load(): { perks: Map<string, PerkDef>; errors: string[] } {
  const perks = new Map<string, PerkDef>();
  const errors: string[] = [];
  for (const [path, data] of Object.entries(perkFiles)) {
    const file = path.replace(/^.*content\//, 'content/');
    for (const obj of (Array.isArray(data) ? data : [data]) as Raw[]) {
      const where = `${file}#${String(obj?.id)}`;
      const e = isObj(obj) ? checkPerk(obj, where) : [`${where}: ожидался объект`];
      if (perks.has(obj.id as string)) e.push(`${where}: повторный id`);
      errors.push(...e);
      if (e.length === 0) perks.set(obj.id as string, localize('perks', obj.id as string, obj, ['name', 'description']) as unknown as PerkDef);
    }
  }
  return { perks, errors };
}

const db = load();
if (db.errors.length > 0) throw new Error(`Ошибки контента перков (${db.errors.length}):\n- ${db.errors.join('\n- ')}`);

export function getPerk(id: string): PerkDef {
  const p = db.perks.get(id);
  if (!p) throw new Error(`Неизвестный перк: «${id}»`);
  return p;
}

export function findPerk(id: string): PerkDef | undefined {
  return db.perks.get(id);
}

export function allPerks(): PerkDef[] {
  return [...db.perks.values()];
}

// ── Запросы эффектов ────────────────────────────────────────────────

/** Все эффекты взятых перков (неизвестные id пропускаются — старое сохранение не ломает игру). */
export function perkEffects(c: Pick<Character, 'perks'>): PerkEffect[] {
  const out: PerkEffect[] = [];
  for (const id of c.perks) {
    const p = db.perks.get(id);
    if (p) out.push(...p.effects);
  }
  return out;
}

/** Постоянные модификаторы перков (эффекты `mod`) — складываются с модификаторами черт. */
export function perkModifiers(c: Pick<Character, 'perks'>): Modifier[] {
  const out: Modifier[] = [];
  for (const e of perkEffects(c)) if (e.type === 'mod') out.push({ target: e.target, add: e.add });
  return out;
}

export function condMatches(w: AttackCond | undefined, a: AttackCtx): boolean {
  if (!w) return true;
  if (w.skill && !w.skill.includes(a.skill)) return false;
  if (w.melee !== undefined && w.melee !== a.melee) return false;
  if (w.aimed !== undefined && w.aimed !== a.aimed) return false;
  if (w.burst !== undefined && w.burst !== a.burst) return false;
  if (w.machine !== undefined && w.machine !== (a.machine === true)) return false;
  if (w.damageType && (a.damageType === undefined || !w.damageType.includes(a.damageType))) return false;
  if (w.minDistance !== undefined && a.distance < w.minDistance) return false;
  if (w.maxDistance !== undefined && a.distance > w.maxDistance) return false;
  return true;
}

/** Бонусы атаки от перков для данных обстоятельств. */
export interface PerkAttackBonus {
  hit: number;
  crit: number;
  damage: number;
  apCost: number;
  critMult: number;
}

export function perkAttackBonus(c: Pick<Character, 'perks'>, a: AttackCtx): PerkAttackBonus {
  const b: PerkAttackBonus = { hit: 0, crit: 0, damage: 0, apCost: 0, critMult: 0 };
  for (const e of perkEffects(c)) {
    if (e.type === 'hit' || e.type === 'crit' || e.type === 'damage' || e.type === 'apCost' || e.type === 'critMult')
      if (condMatches(e.when, a)) b[e.type] += e.add;
  }
  return b;
}

function sumOf(c: Pick<Character, 'perks'>, type: 'dodge' | 'threshold' | 'trade'): number {
  let s = 0;
  for (const e of perkEffects(c)) if (e.type === type) s += e.add;
  return s;
}

/** Прибавка к уклонению. */
export const perkDodge = (c: Pick<Character, 'perks'>): number => sumOf(c, 'dodge');
/** Прибавка к порогу брони. */
export const perkThreshold = (c: Pick<Character, 'perks'>): number => sumOf(c, 'threshold');
/** Прибавка к торговому преимуществу (−0.5..1 в prices.ts). */
export const perkTradeBonus = (c: Pick<Character, 'perks'>): number => sumOf(c, 'trade');

/** Прибавка к сопротивлению по типу урона. */
export function perkResist(c: Pick<Character, 'perks'>, type: DamageType): number {
  let s = 0;
  for (const e of perkEffects(c)) if (e.type === 'resist' && e.damageType === type) s += e.add;
  return s;
}

/** Шанс не получить состояние (0..1); несколько перков складываются как независимые броски. */
export function perkStatusResist(c: Pick<Character, 'perks'>, status: string): number {
  let pass = 1;
  for (const e of perkEffects(c)) if (e.type === 'statusResist' && e.status === status) pass *= 1 - e.chance;
  return 1 - pass;
}

/** Множитель лечения расходниками (1 — без перков). */
export function perkHealMult(c: Pick<Character, 'perks'>): number {
  let m = 1;
  for (const e of perkEffects(c)) if (e.type === 'heal') m += e.mult;
  return m;
}

/** Множитель получаемого опыта (1 — без перков). */
export function perkXpMult(c: Pick<Character, 'perks'>): number {
  let m = 1;
  for (const e of perkEffects(c)) if (e.type === 'xp') m += e.mult;
  return m;
}

/** Дополнительные находки в контейнерах. */
export function perkLootRolls(c: Pick<Character, 'perks'>): number {
  let n = 0;
  for (const e of perkEffects(c)) if (e.type === 'loot') n += e.rolls;
  return n;
}
