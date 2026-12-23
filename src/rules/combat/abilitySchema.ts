/**
 * Проверка полей боевых возможностей EnemyDef (§5.10, docs/enemies.md). Не роняет загрузку:
 * неизвестное поле или кривые параметры — предупреждение (в dev — console.warn), а сама возможность
 * у такого врага отключается (поле удаляется из определения). Ошибки «старых» полей — в enemies.ts.
 */
import { attackTraitErrors, findItemDef } from '../../model/content';
import { ENEMY_SPRITES } from './sprites';

type Raw = Record<string, unknown>;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPos = (v: unknown): v is number => isNum(v) && v > 0;
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isRange = (v: unknown): boolean => isObj(v) && isNum(v.min) && isNum(v.max) && v.min <= v.max && v.min >= 0;
const DAMAGE_TYPES = ['normal', 'fire', 'explosive', 'electric', 'poison'];
const AI_PROFILES = ['aggressive', 'tactical', 'coward', 'beast', 'support', 'sniper', 'brute', 'turret'];
const optDamageType = (v: unknown): boolean => v === undefined || DAMAGE_TYPES.includes(v as string);
const optPos = (v: unknown): boolean => v === undefined || isPos(v);
const optNum = (v: unknown): boolean => v === undefined || isNum(v);
export const isTint = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

/** Поля EnemyDef, известные движку (старые и новые). Остальное — предупреждение. */
export const BASE_FIELDS = new Set([
  'id', 'name', 'sprite', 'level', 'faction', 'ai', 'attributes', 'skills', 'maxHp', 'naturalAttack', 'equipment',
  'armor', 'lootTable', 'ammoDrop', 'xp', 'sight', 'immobile', 'mechanical', 'onHit',
  // Описательные поля контента (движок не читает, но они законны).
  'description', 'notes', 'chapter', 'family', 'role', 'boss', 'essential', 'ap',
  // Пометки контента глав: движок их не исполняет (см. docs/enemies.md, «Чего движок не делает»).
  'finalBoss', 'flying', 'newSprite', 'immuneRad',
]);

type Check = (v: unknown) => string | null;

const zone = (v: unknown, periodic: boolean): string | null => {
  if (!isObj(v)) return 'объект';
  if (!isNum(v.radius) || v.radius < 0) return 'radius ≥ 0';
  if (!isPos(v.turns)) return 'turns > 0';
  if (!optNum(v.damage) || !optDamageType(v.damageType) || !optNum(v.hit)) return 'damage/damageType/hit';
  if (v.damage === undefined && v.hit === undefined) return 'нужен damage или hit';
  if (periodic && !isPos(v.every)) return 'every > 0';
  if (periodic && (!optPos(v.range) || !optPos(v.first) || (v.on !== undefined && v.on !== 'target' && v.on !== 'self'))) return 'range/first/on';
  return null;
};
const summon = (v: unknown): string | null => {
  if (!isObj(v) || !isStr(v.enemy) || !isPos(v.every)) return '{ enemy, every }';
  if (!optPos(v.count) || !optPos(v.max) || !optPos(v.first)) return 'count/max/first > 0';
  if (!optPos(v.phase)) return 'phase > 0';
  if (v.hpFraction !== undefined && (!isPos(v.hpFraction) || (v.hpFraction as number) > 1)) return 'hpFraction 0..1';
  return null;
};
const aura = (v: unknown): string | null =>
  isObj(v) && isPos(v.radius) && isNum(v.hit) && (v.affects === 'allies' || v.affects === 'enemies') ? null : '{ radius, hit, affects: allies|enemies }';

export const ABILITY_CHECKS: Record<string, Check> = {
  tint: (v) => (isTint(v) ? null : '"#rrggbb"'),
  aura: (v) => (Array.isArray(v) ? (v.map(aura).find((x) => x) ?? (v.length ? null : 'пустой список')) : aura(v)),
  repair: (v) => (isObj(v) && isPos(v.amount) && optPos(v.range) && optPos(v.apCost) ? null : '{ amount, range?, apCost? }'),
  ambush: (v) => (isObj(v) && isPos(v.reveal) ? null : '{ reveal }'),
  stealth: (v) => (isObj(v) && isPos(v.reveal) ? null : '{ reveal }'),
  summon,
  build: summon,
  net: (v) => (isObj(v) && isPos(v.range) && isPos(v.apLoss) && optPos(v.uses) && optPos(v.apCost) ? null : '{ range, apLoss, uses?, apCost? }'),
  pull: (v) => (isObj(v) && isPos(v.range) && isPos(v.every) && optPos(v.apCost) ? null : '{ range, every, apCost? }'),
  knockback: (v) => (isObj(v) && isPos(v.cells) ? null : '{ cells }'),
  lifesteal: (v) => (isPos(v) && (v as number) <= 2 ? null : 'число 0..2'),
  evasion: (v) => (isPos(v) && (v as number) <= 90 ? null : 'число 1..90'),
  deathCloud: (v) => zone(v, false),
  zone: (v) => zone(v, true),
  burrow: (v) => (isObj(v) && isPos(v.every) && isNum(v.radius) && isRange(v.damage) && optDamageType(v.damageType) ? null : '{ every, radius, damage{min,max}, damageType? }'),
  phases: (v) => {
    if (!Array.isArray(v) || v.length === 0) return 'непустой список';
    let prev = 1;
    for (const [i, p] of v.entries()) {
      if (!isObj(p) || !isPos(p.hpBelow) || (p.hpBelow as number) >= 1) return `phases[${i}].hpBelow 0..1`;
      if ((p.hpBelow as number) > prev) return 'фазы — по убыванию hpBelow';
      prev = p.hpBelow as number;
      if (p.ai !== undefined && !AI_PROFILES.includes(p.ai as string)) return `phases[${i}].ai`;
      if (!optPos(p.ap) || (p.heal !== undefined && !isPos(p.heal))) return `phases[${i}].ap/heal`;
      if (p.sprite !== undefined && (!isStr(p.sprite) || !ENEMY_SPRITES[p.sprite])) return `phases[${i}].sprite: нет кадра`;
      if (p.tint !== undefined && !isTint(p.tint)) return `phases[${i}].tint`;
      if (p.armor !== undefined && (!isObj(p.armor) || !isNum(p.armor.threshold) || !isObj(p.armor.resist))) return `phases[${i}].armor`;
      if (p.spawn !== undefined && (!Array.isArray(p.spawn) || !p.spawn.every(isStr))) return `phases[${i}].spawn`;
      if ((p.log !== undefined && !isStr(p.log)) || (p.name !== undefined && !isStr(p.name))) return `phases[${i}].log/name`;
      if (p.attack !== undefined && (!isObj(p.attack) || !isRange(p.attack.damage) || !isPos(p.attack.apCost) || !isPos(p.attack.range))) return `phases[${i}].attack`;
    }
    return null;
  },
  guardedBy: (v) => (isObj(v) && isStr(v.enemy) && (v.hp === undefined || (isPos(v.hp) && (v.hp as number) <= 1)) ? null : '{ enemy, hp? 0..1 }'),
  telegraph: (v) =>
    isObj(v) && isPos(v.every) && isNum(v.radius) && isPos(v.range) && isRange(v.damage) && optDamageType(v.damageType) && optPos(v.first)
      ? null
      : '{ every, radius, range, damage{min,max}, damageType?, first? }',
  mines: (v) =>
    isObj(v) && isPos(v.every) && isRange(v.damage) && optDamageType(v.damageType) && optPos(v.detectPer) && optPos(v.max) && (v.detectItem === undefined || isStr(v.detectItem))
      ? null
      : '{ every, damage{min,max}, damageType?, detectPer?, detectItem?, max? }',
  priorityTarget: (v) => (typeof v === 'boolean' ? null : 'true/false'),
  weakPoints: (v) =>
    Array.isArray(v) && v.length > 0 && v.every((w) => isObj(w) && w.part === 'legs' && isPos(w.apLoss)) ? null : '[{ part: "legs", apLoss }]',
  callsHelp: (v) => (isObj(v) && isStr(v.enemy) && optPos(v.turn) ? null : '{ enemy, turn? }'),
  waterArc: (v) => (isObj(v) && isPos(v.radius) ? null : '{ radius }'),
  glow: (v) => (typeof v === 'boolean' ? null : 'true/false'),
  hpMod: (v) => (isObj(v) && isStr(v.when) && isNum(v.pct) && v.pct > -100 ? null : '{ when, pct }'),
  dash: (v) => (isObj(v) && isPos(v.cells) ? null : '{ cells }'),
  cloak: (v) => (isObj(v) && isPos(v.every) && optPos(v.turns) ? null : '{ every, turns? }'),
  mark: (v) => (isObj(v) && isNum(v.hit) && optPos(v.range) ? null : '{ hit, range? }'),
  decoys: (v) => (isObj(v) && isPos(v.count) && optPos(v.uses) && optPos(v.first) ? null : '{ count, uses?, first? }'),
  shield: (v) => (isObj(v) && isPos(v.reduction) && (v.reduction as number) < 1 ? null : '{ reduction 0..1 }'),
  nonLethal: (v) =>
    typeof v === 'boolean' || (isObj(v) && (v.loot === undefined || typeof v.loot === 'boolean') && (v.flag === undefined || isStr(v.flag)))
      ? null
      : 'true или { loot?, flag? }',
  scale: (v) => (isNum(v) && v > 0 && v <= 4 ? null : 'число 0..4'),
  alpha: (v) => (isNum(v) && v > 0 && v <= 1 ? null : 'число 0..1'),
  secondaryAttack: (v) => {
    if (!isObj(v) || !isStr(v.name) || !isRange(v.damage) || !DAMAGE_TYPES.includes(v.damageType as string) || !isPos(v.apCost) || !isPos(v.range))
      return '{ name, damage{min,max}, damageType, apCost, range, shots?, fromPhase? }';
    if (!optPos(v.shots) || !optNum(v.fromPhase)) return 'shots/fromPhase';
    return attackTraitErrors(v)[0] ?? null;
  },
  blind: (v) => (isObj(v) && isPos(v.range) && isPos(v.every) && isPos(v.per) && isPos(v.turns) ? null : '{ range, every, per, turns }'),
  ignoresStorm: (v) => (typeof v === 'boolean' ? null : 'true/false'),
  radOnHit: (v) => (isPos(v) ? null : 'число > 0'),
  throws: (v) => (isStr(v) && !!findItemDef(v) ? null : 'id метательного предмета'),
  heals: (v) => (v === 'humans' || v === true ? null : '"humans" или true'),
  slowOnHit: (v) => (isObj(v) && isPos(v.apLoss) ? null : '{ apLoss }'),
  allyUnit: (v) => (typeof v === 'boolean' || isObj(v) ? null : 'true или { when… } (условие — дело главы)'),
};

export const ABILITY_FIELDS: readonly string[] = Object.keys(ABILITY_CHECKS);

const half = (size: unknown): number => (isNum(size) ? Math.max(0, Math.floor((size - 1) / 2)) : 1);
const pct = (v: unknown): number | undefined => (isNum(v) ? v / 100 : undefined);
function rename(o: Raw, from: string, to: string): void {
  if (o[from] !== undefined && o[to] === undefined) o[to] = o[from];
  delete o[from];
}

/**
 * Синонимы параметров, которыми уже написаны content/enemies/chN.json, → каноническая схема docs/enemies.md.
 * Меняет объект на месте. Канонические имена имеют приоритет.
 */
export function normalizeAbilities(o: Raw): void {
  const nat = isObj(o.naturalAttack) ? o.naturalAttack : undefined;
  const auraOne = (a: unknown): unknown => {
    if (!isObj(a)) return a;
    const r: Raw = { ...a };
    rename(r, 'value', 'hit');
    if (r.affects === undefined && r.target !== undefined) r.affects = r.target === 'allies' ? 'allies' : 'enemies';
    delete r.kind;
    delete r.target;
    return r;
  };
  if (o.aura !== undefined) o.aura = Array.isArray(o.aura) ? o.aura.map(auraOne) : auraOne(o.aura);
  for (const k of ['ambush', 'stealth'])
    if (isObj(o[k])) rename(o[k] as Raw, 'revealRange', 'reveal');
  for (const k of ['summon', 'build']) {
    const v = o[k];
    if (!isObj(v)) continue;
    if (v.afterTurns !== undefined) {
      if (v.every === undefined) v.every = v.afterTurns;
      rename(v, 'afterTurns', 'first');
    }
    if (v.minHpPct !== undefined) rename(v, 'minHpPct', 'hpFraction'), (v.hpFraction = pct(v.hpFraction));
  }
  if (isObj(o.net)) rename(o.net, 'perBattle', 'uses');
  if (isObj(o.evasion) && isNum(o.evasion.value)) o.evasion = o.evasion.value;
  if (isObj(o.mark)) rename(o.mark, 'hitBonus', 'hit');
  if (isObj(o.dash)) rename(o.dash, 'freeCells', 'cells');
  if (isObj(o.mines)) {
    rename(o.mines, 'visibleAtPer', 'detectPer');
    rename(o.mines, 'visibleWith', 'detectItem');
    if (o.mines.every === undefined) o.mines.every = 2;
  }
  if (isObj(o.deathCloud) && o.deathCloud.radius === undefined) o.deathCloud.radius = half(o.deathCloud.size);
  // Зона на клетках: `cellZone` (с every — периодическая; без — каждый ход у цели, как термит).
  if (isObj(o.cellZone) && o.zone === undefined) {
    const z = o.cellZone;
    const r: Raw = { radius: z.radius ?? half(z.size), turns: z.turns, every: z.every ?? 1 };
    const dmg = z.damage ?? z.damagePerTurn;
    if (dmg !== undefined) r.damage = dmg;
    if (z.damageType !== undefined) r.damageType = z.damageType;
    if (isNum(z.hitPenalty)) r.hit = -Math.abs(z.hitPenalty);
    else if (z.hit !== undefined) r.hit = z.hit;
    if (z.range !== undefined) r.range = z.range;
    o.zone = r;
    delete o.cellZone;
    if (isObj(o.area)) delete o.area; // площадь плевка = площадь зоны
  }
  if (isObj(o.blind) && isNum(o.blind.perception)) rename(o.blind, 'perception', 'per'), (o.blind.per = Math.abs(o.blind.per as number));
  if (isObj(o.secondaryAttack)) {
    const s = o.secondaryAttack;
    delete s.name_en;
    // «phase: 2» считает исходное состояние первой фазой: это phases[0].
    if (isNum(s.phase)) (s.fromPhase = Math.max(0, s.phase - 2)), delete s.phase;
    if (isStr(s.shape)) (s.area = { shape: s.shape, size: s.size ?? 3 }), delete s.shape, delete s.size;
    // Артиллерия с предупреждением — это telegraph, а не обычная атака.
    if (s.telegraph && isObj(o.telegraph)) {
      const t = o.telegraph;
      t.damage ??= s.damage;
      t.damageType ??= s.damageType;
      t.range ??= s.range;
      t.radius ??= half(s.area);
      delete o.secondaryAttack;
    } else if (isNum(s.area)) s.area = { shape: 'blast', size: half(s.area) };
  }
  if (isObj(o.burrow)) {
    const b = o.burrow;
    rename(b, 'everyTurns', 'every');
    rename(b, 'emergeDamage', 'damage');
    if (b.radius === undefined) b.radius = half(b.area);
    delete b.area;
  }
  // Телеграф без параметров: удар естественной атакой по 3×3 раз в 2 хода (`area: {size, every}` — площадь).
  if (isObj(o.telegraph)) {
    const t = o.telegraph;
    if (isObj(o.area)) {
      if (t.radius === undefined) t.radius = half(o.area.size);
      if (t.every === undefined && isNum(o.area.every)) t.every = o.area.every;
      delete o.area;
    }
    delete t.turns;
    if (t.every === undefined) t.every = 2;
    if (t.radius === undefined) t.radius = 1;
    if (t.range === undefined) t.range = isNum(nat?.range) && nat.range > 1 ? nat.range : isNum(o.sight) ? o.sight : 10;
    if (t.damage === undefined && nat && isRange(nat.damage)) t.damage = nat.damage;
    if (t.damageType === undefined && nat?.damageType !== undefined) t.damageType = nat.damageType;
  }
  if (Array.isArray(o.phases)) {
    let list = o.phases as unknown[];
    // Форма «пулы ОЗ»: [{phase:1, hp}, {phase:2, hp}, …] — первый элемент = исходное состояние,
    // порог k-й фазы = доля ОЗ, оставшаяся на фазы k…n.
    const pools = list.every((p) => isObj(p) && isNum(p.hp) && p.hpBelow === undefined && p.atHpPct === undefined);
    if (pools && list.length > 1) {
      const hp = list.map((p) => (p as Raw).hp as number);
      const total = hp.reduce((a, b) => a + b, 0);
      list = list.slice(1).map((p, i) => ({ ...(p as Raw), hpBelow: hp.slice(i + 1).reduce((a, b) => a + b, 0) / total }));
    }
    o.phases = list.map((p) => {
      if (!isObj(p)) return p;
      const r: Raw = { ...p };
      if (r.hpBelow === undefined && isNum(r.atHpPct)) r.hpBelow = (r.atHpPct as number) / 100;
      delete r.atHpPct;
      delete r.phase;
      delete r.hp;
      // Атака фазы без цены/дальности наследует их у естественной атаки.
      if (isObj(r.attack) && nat) r.attack = { apCost: nat.apCost, range: nat.range, damageType: nat.damageType, ...r.attack };
      return r;
    });
  }
}

/**
 * Проверить возможности врага. Возвращает предупреждения; кривые возможности удаляются из объекта
 * (враг остаётся «статблоком» без этой механики), неизвестные поля не трогаются.
 */
export function sanitizeAbilities(o: Raw, where: string): string[] {
  const warns: string[] = [];
  normalizeAbilities(o);
  for (const key of Object.keys(o)) {
    if (BASE_FIELDS.has(key)) continue;
    const check = ABILITY_CHECKS[key];
    if (!check) {
      warns.push(`${where}: неизвестное поле «${key}» — движок его не знает`);
      continue;
    }
    const why = check(o[key]);
    if (why) {
      warns.push(`${where}: ${key} — ${why}; возможность отключена`);
      delete o[key];
    }
  }
  return warns;
}
