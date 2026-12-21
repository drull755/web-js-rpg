/**
 * NPC из `content/npcs/*.json` (spec 9): описание по контракту `NpcDef` (src/model/gameState.ts)
 * плюс поля для карты — роль, реплики для лога и вид объекта (доска объявлений — «NPC» без диалога).
 * Файл может содержать один объект или массив. Ошибки контента бросаются при загрузке модуля.
 * Чистый TS, без Phaser.
 */
import { localize, t } from '../core/i18n';
import type { NpcDef } from '../model/gameState';
import { allLootTables } from '../model/content';
import { allEnemyDefs } from '../rules/combat/enemies';

/** Вид объекта на карте: человек или доска объявлений. */
export type NpcKind = 'person' | 'board';

export interface NpcContentDef extends NpcDef {
  kind: NpcKind;
  /** Роль для подписи: «торговка», «наставник». */
  title?: string;
  /** Короткие реплики в лог, если диалога нет (или окно диалога недоступно). */
  lines?: string[];
}

const npcFiles = import.meta.glob('../../content/npcs/*.json', { eager: true, import: 'default' });

type Raw = Record<string, unknown>;
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Разбор и проверка; экспортирован для тестов. Враги для combatAs проверяются через `enemyExists`. */
export function parseNpcFiles(
  files: Record<string, unknown>,
  lootTables: ReadonlySet<string>,
  enemyExists?: (id: string) => boolean,
): { defs: Map<string, NpcContentDef>; errors: string[] } {
  const defs = new Map<string, NpcContentDef>();
  const errors: string[] = [];
  for (const [path, data] of Object.entries(files)) {
    const file = path.replace(/^.*content\//, 'content/');
    for (const obj of (Array.isArray(data) ? data : [data]) as Raw[]) {
      const where = `${file}: ${String(obj?.id ?? '?')}`;
      if (typeof obj !== 'object' || obj === null) {
        errors.push(`${file}: ожидался объект`);
        continue;
      }
      if (!isStr(obj.id)) errors.push(`${where}: нет id`);
      if (!isStr(obj.name)) errors.push(`${where}: нет name`);
      if (!isStr(obj.sprite)) errors.push(`${where}: нет sprite`);
      if (!isStr(obj.faction)) errors.push(`${where}: нет faction`);
      const kind = (obj.kind ?? 'person') as NpcKind;
      if (kind !== 'person' && kind !== 'board') errors.push(`${where}: неизвестный kind «${String(obj.kind)}»`);
      if (obj.dialogue !== undefined && !isStr(obj.dialogue)) errors.push(`${where}: dialogue должен быть строкой`);
      if (obj.lines !== undefined && (!Array.isArray(obj.lines) || !obj.lines.every(isStr)))
        errors.push(`${where}: lines должен быть массивом строк`);
      const trader = obj.trader as Raw | undefined;
      if (trader !== undefined) {
        if (!isStr(trader.lootTable)) errors.push(`${where}: trader.lootTable не задан`);
        else if (!lootTables.has(trader.lootTable)) errors.push(`${where}: нет лут-таблицы «${trader.lootTable}»`);
        if (typeof trader.money !== 'number' || trader.money < 0) errors.push(`${where}: trader.money должен быть ≥ 0`);
      }
      if (obj.combatAs !== undefined && (!isStr(obj.combatAs) || (enemyExists && !enemyExists(obj.combatAs))))
        errors.push(`${where}: нет врага «${String(obj.combatAs)}» для combatAs`);
      if (isStr(obj.id)) {
        if (defs.has(obj.id)) errors.push(`${where}: повторный id`);
        defs.set(obj.id, localize('npcs', obj.id, { ...(obj as unknown as NpcContentDef), kind }, ['name', 'title', 'lines']));
      }
    }
  }
  return { defs, errors };
}

const enemyIds = new Set(allEnemyDefs().map((e) => e.id));
const parsed = parseNpcFiles(npcFiles, new Set(allLootTables().map((t) => t.id)), (id) => enemyIds.has(id));
if (parsed.errors.length > 0) throw new Error(`Ошибки NPC (${parsed.errors.length}):\n- ${parsed.errors.join('\n- ')}`);
const db = parsed.defs;

export function getNpcDef(id: string): NpcContentDef {
  const d = db.get(id);
  if (!d) throw new Error(`Неизвестный NPC: «${id}»`);
  return d;
}

/** Откуда брать NPC, которых нет в content/npcs (актёры квестов); ставит src/npcs/questLink.ts. */
let fallback: ((id: string) => NpcContentDef | undefined) | undefined;

export function setNpcFallback(fn: ((id: string) => NpcContentDef | undefined) | undefined): void {
  fallback = fn;
}

export function findNpcDef(id: string): NpcContentDef | undefined {
  return db.get(id) ?? fallback?.(id);
}

/** Спрайт врага из QuestActor.sprite → кадр NPC (у актёров свои листы не заведены). */
const ACTOR_SPRITE: Record<string, string> = { scavenger: 'npc-villager-3', raider_medic: 'npc-villager-2' };

/**
 * NPC из актёра квеста (QuestDef.actors: пропавший, получатель груза): человек без диалога,
 * не essential — его можно убить (квест узнает об этом по kill с npcId).
 */
export function actorNpcDef(a: { id: string; name: string; sprite: string; faction: string }): NpcContentDef {
  return {
    id: a.id,
    name: a.name,
    sprite: ACTOR_SPRITE[a.sprite] ?? 'npc-villager-1',
    faction: a.faction,
    kind: 'person',
    combatAs: enemyIds.has(a.sprite) ? a.sprite : 'scavenger',
    lines: [t('npc.actor.line')],
  };
}

export function allNpcDefs(): NpcContentDef[] {
  return [...db.values()];
}
