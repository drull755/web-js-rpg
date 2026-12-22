/**
 * Контент врагов (content/enemies/*.json) и создание участников боя: враги из EnemyDef, игрок из PlayerState.
 *
 * Формат EnemyDef — контракт `./types`. Сверх него JSON может содержать (читается только здесь):
 * - `immobile: true` — не ходит (автотурель);
 * - `mechanical: true` — машина: не кровоточит и не травится;
 * - `onHit: { status, chance, tickDamage, turns }` — состояние, которое накладывает попадание естественной атакой
 *   (яд жука, кровотечение от укуса).
 * В `equipment` можно указать количество: `"ammo_scrap*5"`.
 * Навыки (`skills`) задают итоговое значение навыка; атрибуты, которых нет, равны 5.
 * `ap` — явные ОД (иначе от Ловкости).
 * Боевые возможности §5.10 (`tint`, `summon`, `phases`…) — см. docs/enemies.md и ./abilitySchema.ts:
 * кривые и неизвестные поля не роняют загрузку, а дают предупреждение (`enemyContentWarnings()`).
 */
import { localize } from '../../core/i18n';
import { Rng } from '../../core/rng';
import { derivedStats, skillBase } from '../../model/character';
import { findItemDef, getItemDef, isArmor, isConsumable, isWeapon } from '../../model/content';
import { linkGear } from '../../model/effects';
import { addItem, emptyInventory, equip } from '../../model/inventory';
import {
  ATTR_BASE,
  ATTRIBUTES,
  SKILLS,
  type Attributes,
  type Character,
  type DamageType,
  type Inventory,
  type PlayerState,
  type SkillId,
} from '../../model/types';
import type { Point } from '../../worldgen/types';
import { DEFAULT_FOV_RADIUS } from '../fov';
import { sanitizeAbilities } from './abilitySchema';
import { ENEMY_SPRITES } from './sprites';
import type { AiProfile, Combatant, EnemyDef, Faction, StatusId } from './types';

export const PLAYER_ID = 'player';
/** Максимум врагов в группе спавна. */
export const MAX_GROUP = 4;

export interface OnHitEffect {
  status: Extract<StatusId, 'bleeding' | 'poisoned' | 'stunned'>;
  chance: number;
  tickDamage?: number;
  turns: number;
}

/** EnemyDef с полями, которые знает только движок. */
export interface EnemyDefExt extends EnemyDef {
  immobile?: boolean;
  mechanical?: boolean;
  /** Босс: в бою никогда не теряет игрока из виду. */
  boss?: boolean;
  onHit?: OnHitEffect;
  /** Явные ОД (иначе 5 + Лов/2). */
  ap?: number;
}

export interface SpawnGroup {
  weight: number;
  /** Только в локациях этих типов (bunker, cave…); нет поля — везде. */
  kinds?: string[];
  /** Не появляется в локациях этих типов. */
  notKinds?: string[];
  enemies: { id: string; count: { min: number; max: number } }[];
}
export interface SpawnTable {
  danger: number;
  groups: SpawnGroup[];
}

const enemyFiles = import.meta.glob('../../../content/enemies/*.json', { eager: true, import: 'default' });

const FACTIONS: readonly Faction[] = ['player', 'player_ally', 'hostile', 'neutral'];
const AI_PROFILES: readonly AiProfile[] = ['aggressive', 'tactical', 'coward', 'beast', 'support', 'sniper', 'brute', 'turret'];
const DAMAGE_TYPES: readonly DamageType[] = ['normal', 'fire', 'explosive', 'electric', 'poison'];
const ON_HIT: readonly string[] = ['bleeding', 'poisoned', 'stunned'];

type Raw = Record<string, unknown>;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isRange = (v: unknown): v is { min: number; max: number } =>
  typeof v === 'object' && v !== null && isNum((v as Raw).min) && isNum((v as Raw).max) && ((v as Raw).min as number) <= ((v as Raw).max as number);

/** Разбор записи снаряжения `id` или `id*count`. */
export function parseEquipment(entry: string): { id: string; count: number } {
  const m = /^([a-z0-9_]+)(?:\*(\d+))?$/.exec(entry);
  if (!m?.[1]) return { id: entry, count: 0 };
  return { id: m[1], count: m[2] ? parseInt(m[2], 10) : 1 };
}

function checkEnemy(o: Raw, where: string): string[] {
  const e: string[] = [];
  if (!isStr(o.id) || !isStr(o.name) || !isStr(o.sprite)) e.push(`${where}: нужны id, name, sprite`);
  if (isStr(o.sprite) && !ENEMY_SPRITES[o.sprite]) e.push(`${where}: нет кадра «${o.sprite}» в sprites.ts`);
  if (!isNum(o.level) || o.level < 1) e.push(`${where}: level ≥ 1`);
  if (!FACTIONS.includes(o.faction as Faction)) e.push(`${where}: неизвестная фракция`);
  if (!AI_PROFILES.includes(o.ai as AiProfile)) e.push(`${where}: неизвестный профиль ИИ`);
  if (!isNum(o.maxHp) || o.maxHp < 1) e.push(`${where}: maxHp ≥ 1`);
  if (!isNum(o.xp) || o.xp < 0) e.push(`${where}: xp ≥ 0`);
  if (!isNum(o.sight) || o.sight < 1) e.push(`${where}: sight ≥ 1`);
  const attrs = (o.attributes ?? {}) as Raw;
  for (const [k, v] of Object.entries(attrs))
    if (!(ATTRIBUTES as readonly string[]).includes(k) || !isNum(v) || v < 1 || v > 10) e.push(`${where}: атрибут ${k}=${String(v)}`);
  for (const [k, v] of Object.entries((o.skills ?? {}) as Raw))
    if (!(SKILLS as readonly string[]).includes(k) || !isNum(v)) e.push(`${where}: навык ${k}=${String(v)}`);
  if (!Array.isArray(o.equipment)) e.push(`${where}: equipment должен быть массивом`);
  else
    for (const it of o.equipment as unknown[]) {
      const { id, count } = parseEquipment(String(it));
      if (count < 1 || !findItemDef(id)) e.push(`${where}: снаряжение «${String(it)}» не найдено`);
    }
  const na = o.naturalAttack as Raw | undefined;
  if (na !== undefined) {
    if (!isStr(na.name) || !isRange(na.damage) || !DAMAGE_TYPES.includes(na.damageType as DamageType) || !isNum(na.apCost) || !isNum(na.range) || na.range < 1)
      e.push(`${where}: naturalAttack неполная`);
  }
  const ar = o.armor as Raw | undefined;
  if (ar !== undefined && (!isNum(ar.threshold) || typeof ar.resist !== 'object')) e.push(`${where}: armor {threshold, resist}`);
  const oh = o.onHit as Raw | undefined;
  if (oh !== undefined && (!ON_HIT.includes(oh.status as string) || !isNum(oh.chance) || !isNum(oh.turns))) e.push(`${where}: onHit неполный`);
  return e;
}

/** Поля, которые переводятся (`content/i18n/en/enemies.json`). */
function localFields(obj: Raw): string[] {
  const f = ['name', 'naturalAttack.name', 'secondaryAttack.name'];
  if (Array.isArray(obj.phases)) obj.phases.forEach((_, i) => f.push(`phases.${i}.name`, `phases.${i}.log`, `phases.${i}.attack.name`));
  return f;
}

function load(): { enemies: Map<string, EnemyDefExt>; spawns: SpawnTable[]; errors: string[]; warnings: string[] } {
  const enemies = new Map<string, EnemyDefExt>();
  let spawns: SpawnTable[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const [path, data] of Object.entries(enemyFiles)) {
    const file = path.replace(/^.*content\//, 'content/');
    if (file.endsWith('/spawns.json')) {
      spawns = ((data as Raw).tables ?? []) as SpawnTable[];
      continue;
    }
    for (const obj of (Array.isArray(data) ? data : [data]) as Raw[]) {
      const where = `${file}#${String(obj.id)}`;
      const e = checkEnemy(obj, where);
      if (enemies.has(obj.id as string)) e.push(`${where}: повторный id`);
      errors.push(...e);
      warnings.push(...sanitizeAbilities(obj, where));
      if (e.length === 0) enemies.set(obj.id as string, localize('enemies', obj.id as string, obj, localFields(obj)) as unknown as EnemyDefExt);
    }
  }
  // Ссылки возможностей на других врагов.
  for (const d of enemies.values()) {
    const refs = [d.summon?.enemy, d.build?.enemy, d.callsHelp?.enemy, ...(d.phases ?? []).flatMap((p) => p.spawn ?? [])];
    for (const r of refs) if (r !== undefined && !enemies.has(r)) warnings.push(`${d.id}: призывает неизвестного врага «${r}» — возможность не сработает`);
  }
  spawns.sort((a, b) => a.danger - b.danger);
  for (const t of spawns)
    for (const g of t.groups) {
      if (!isNum(g.weight) || g.weight <= 0) errors.push(`spawns danger ${t.danger}: weight > 0`);
      for (const k of ['kinds', 'notKinds'] as const)
        if (g[k] !== undefined && (!Array.isArray(g[k]) || g[k].some((x) => !isStr(x)))) errors.push(`spawns danger ${t.danger}: ${k} — список строк`);
      let max = 0;
      for (const en of g.enemies) {
        if (!enemies.has(en.id)) errors.push(`spawns danger ${t.danger}: нет врага «${en.id}»`);
        if (!isRange(en.count)) errors.push(`spawns danger ${t.danger}: count {min, max}`);
        else max += en.count.max;
      }
      if (max > MAX_GROUP) errors.push(`spawns danger ${t.danger}: в группе до ${max} врагов (> ${MAX_GROUP})`);
    }
  return { enemies, spawns, errors, warnings };
}

const db = load();
if (db.errors.length > 0) throw new Error(`Ошибки контента врагов (${db.errors.length}):\n- ${db.errors.join('\n- ')}`);
if (db.warnings.length > 0 && import.meta.env?.DEV && import.meta.env.MODE !== 'test')
  console.warn(`Предупреждения контента врагов (${db.warnings.length}):\n- ${db.warnings.join('\n- ')}`);

/** Предупреждения загрузки (неизвестные поля, кривые возможности) — для тестов и debug. */
export function enemyContentWarnings(): readonly string[] {
  return db.warnings;
}

/**
 * Добавить или заменить определение врага на лету (debug-меню, тесты). Проверка — как у контента;
 * при ошибке возвращает список ошибок и ничего не меняет.
 */
export function registerEnemyDef(raw: Record<string, unknown>): string[] {
  const obj = structuredClone(raw);
  const where = `runtime#${String(obj.id)}`;
  const e = checkEnemy(obj, where);
  if (e.length > 0) return e;
  const warns = sanitizeAbilities(obj, where);
  db.enemies.set(obj.id as string, obj as unknown as EnemyDefExt);
  return warns;
}

/** Определение врага или undefined (без исключения). */
export function findEnemyDef(id: string): EnemyDefExt | undefined {
  return db.enemies.get(id);
}

export function getEnemyDef(id: string): EnemyDefExt {
  const d = db.enemies.get(id);
  if (!d) throw new Error(`Неизвестный враг: «${id}»`);
  return d;
}

export function allEnemyDefs(): EnemyDefExt[] {
  return [...db.enemies.values()];
}

export function allSpawnTables(): SpawnTable[] {
  return db.spawns;
}

/** Таблица спавна для опасности: последняя с danger ≤ опасности (или первая). */
export function spawnTableFor(danger: number): SpawnTable | undefined {
  let best: SpawnTable | undefined = db.spawns[0];
  for (const t of db.spawns) if (t.danger <= danger) best = t;
  return best;
}

/**
 * Состав группы врагов (id EnemyDef, 1..4 шт.) для опасности локации. `kind` — тип локации (bunker, cave…):
 * группы с `kinds`/`notKinds` фильтруются; без kind берутся только группы без ограничения `kinds`.
 */
export function rollSpawnGroup(danger: number, rng: Rng, kind?: string): string[] {
  const t = spawnTableFor(danger);
  if (!t || t.groups.length === 0) return [];
  const groups = t.groups.filter((g) => (kind === undefined ? !g.kinds : (!g.kinds || g.kinds.includes(kind)) && !g.notKinds?.includes(kind)));
  if (groups.length === 0) return [];
  const total = groups.reduce((s, g) => s + g.weight, 0);
  let r = rng.next() * total;
  let group = groups[groups.length - 1] as SpawnGroup;
  for (const g of groups) {
    r -= g.weight;
    if (r < 0) {
      group = g;
      break;
    }
  }
  const out: string[] = [];
  for (const en of group.enemies) {
    const n = rng.int(en.count.min, en.count.max);
    for (let i = 0; i < n; i++) out.push(en.id);
  }
  if (out.length === 0) {
    const first = group.enemies[0];
    if (first) out.push(first.id);
  }
  return out.slice(0, MAX_GROUP);
}

// ── Участники боя ──────────────────────────────────────────────────

function enemyCharacter(def: EnemyDef): Character {
  const attributes = Object.fromEntries(ATTRIBUTES.map((a) => [a, def.attributes[a] ?? ATTR_BASE])) as Attributes;
  const c: Character = {
    name: def.name,
    gender: 'm',
    level: def.level,
    xp: 0,
    attributes,
    skillInvested: Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<SkillId, number>,
    tagSkills: [],
    traits: [],
    perks: [],
    unspentSkillPoints: 0,
    hp: def.maxHp,
  };
  // Навык из данных — итоговое значение: вложение = цель - база (может быть отрицательным).
  for (const [k, v] of Object.entries(def.skills)) {
    if (v === undefined) continue;
    const s = k as SkillId;
    c.skillInvested[s] = v - skillBase(c, s);
  }
  return c;
}

function enemyInventory(def: EnemyDef): Inventory {
  const inv = emptyInventory();
  let weaponSlot: 'weapon1' | 'weapon2' | null = 'weapon1';
  let belt = 1;
  const carried = [...(def.throws ? [`${def.throws}*2`] : []), ...(def.heals ? ['bandage*2'] : [])];
  for (const entry of [...def.equipment, ...carried]) {
    const { id, count } = parseEquipment(entry);
    const item = getItemDef(id);
    const stack = addItem(inv, id, count, isWeapon(item) && item.magazine > 0 ? { loaded: item.magazine } : {});
    if (isWeapon(item) && item.skill !== 'explosives' && weaponSlot) {
      equip(inv, stack.uid, weaponSlot);
      weaponSlot = weaponSlot === 'weapon1' ? 'weapon2' : null;
    } else if (isArmor(item) && inv.equipped[item.slot] === undefined) {
      equip(inv, stack.uid, item.slot);
    } else if ((isConsumable(item) || (isWeapon(item) && item.skill === 'explosives')) && belt <= 3) {
      equip(inv, stack.uid, `belt${belt}` as 'belt1');
      belt += 1;
    }
  }
  return inv;
}

/**
 * Враг из EnemyDef. id участника — `${defId}-${idSuffix}`. ОД — по Ловкости (spec 5.2), HP — из данных.
 * `rng` зарезервирован под разброс (сейчас враги одного типа одинаковы) — передавайте rng боя.
 */
export function createEnemy(defId: string, pos: Point, rng: Rng, idSuffix: string | number): Combatant {
  void rng;
  const def = getEnemyDef(defId);
  const character = enemyCharacter(def);
  const inventory = enemyInventory(def);
  const ap = def.ap ?? derivedStats(character, inventory).ap;
  const c: Combatant = {
    id: `${defId}-${idSuffix}`,
    name: def.name,
    faction: def.allyUnit === true ? 'player_ally' : def.faction,
    pos: { x: pos.x, y: pos.y },
    hp: def.maxHp,
    maxHp: def.maxHp,
    ap,
    maxAp: ap,
    dodgeBonus: 0,
    statuses: [],
    alive: true,
    aware: false,
    character,
    inventory,
    enemyDefId: def.id,
    ai: def.ai,
    sight: def.sight,
  };
  if (def.naturalAttack) c.naturalAttack = def.naturalAttack;
  if (def.secondaryAttack) c.secondaryAttack = def.secondaryAttack;
  if (def.armor) c.naturalArmor = def.armor;
  if (def.tint) c.tint = def.tint;
  return c;
}

/**
 * Игрок как участник боя. `character` и `inventory` — те же объекты, что в PlayerState:
 * урон, патроны и расходники сразу видны в модели игрока.
 */
export function createPlayerCombatant(player: PlayerState, pos: Point): Combatant {
  linkGear(player.character, player.inventory);
  const ds = derivedStats(player.character, player.inventory);
  return {
    id: PLAYER_ID,
    name: player.character.name,
    faction: 'player',
    pos: { x: pos.x, y: pos.y },
    hp: player.character.hp,
    maxHp: ds.maxHp,
    ap: ds.ap,
    maxAp: ds.ap,
    dodgeBonus: 0,
    statuses: [],
    alive: player.character.hp > 0,
    aware: true,
    character: player.character,
    inventory: player.inventory,
    sight: DEFAULT_FOV_RADIUS,
  };
}

function extDef(c: Combatant): EnemyDefExt | undefined {
  return c.enemyDefId ? db.enemies.get(c.enemyDefId) : undefined;
}

/** Не может ходить (автотурель). */
export function isImmobile(c: Combatant): boolean {
  return extDef(c)?.immobile === true;
}

/** Машина: иммунитет к кровотечению и яду. */
export function isMechanical(c: Combatant): boolean {
  return extDef(c)?.mechanical === true;
}

/** Состояние от попадания естественной атакой. */
export function onHitEffect(c: Combatant): OnHitEffect | undefined {
  return extDef(c)?.onHit;
}
