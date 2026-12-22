/**
 * Бот сквозного прогона (глава 1 → эпилог), headless: настоящие мир, карты, ink, квесты, спавн и отряды.
 * Сюжета не знает: обходит доступные локации, говорит со всеми (сначала ещё не выбранные реплики),
 * трогает объекты, обыскивает, побеждает врагов. Навыки — настоящие, от заработанного опыта: ветки,
 * закрытые для сборки, закрыты и боту. Исход боя не моделируется (победа) — баланс боёв меряется отдельно.
 * Не тест: импортируется из *.test.ts и скриптов.
 */
import { hashSeed, Rng } from '../src/core/rng';
import { addXp, canInvestSkillPoint, derivedStats, investSkillPoint, levelEvents, newCharacter, skillValue } from '../src/model/character';
import { findItemDef } from '../src/model/content';
import { addRep, clearGame, getFlag, getGame, newGame, setCurrentLocation, setFlag } from '../src/model/game';
import type { LocationDef } from '../src/model/gameState';
import { addItem, countItem, stackWeight, totalWeight } from '../src/model/inventory';
import { LevelUpDraft, perkPointsAvailable } from '../src/model/leveling';
import { openContainer, rollLoot } from '../src/model/loot';
import { startingKit } from '../src/model/session';
import type { AttributeId, Character, ContainerState, SkillId } from '../src/model/types';
import { loadHandmade } from '../src/maps/handmade';
import { findNpcDef } from '../src/npcs/content';
import { ensurePlacements } from '../src/npcs/placement';
import { notifyQuests } from '../src/npcs/questLink';
import { activeQuests, getQuestState, pendingDeliveries, pendingReports } from '../src/quests';
import { currentStage, isObjectiveDone } from '../src/quests/engine';
import { turninFallback } from '../src/quests/turnin';
import { getEnemyDef } from '../src/rules/combat/enemies';
import { choose, currentView, deliveryReply, endDialogue, hasKnot, startDialogue, storyEvents, type DialogueView } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { cellIndex, findWorldPath, START_ID, travelStep } from '../src/world';
import { installWorldGenerator } from '../src/world/newGame';
import { locationSpawnsEnemies, pickPoiCheck, placeLocationPois, poiContainers, poiDoneFlag } from '../src/world/pois';
import { HUB_ID } from '../src/world/story';
import { scenarioFor } from '../src/world/scenarios';
import { activeForces } from '../src/world/storyForces';
import { knownQuestDefs, storyEnemyEffects, storySpawns } from '../src/world/storySpawns';
import { storyNpcKnot, zoneOfStoryLocation } from '../src/world/zones';
import { isLocationLocked, locationZone, lockedCellMask } from '../src/world/zoneState';
import { campSpots, generateLocation } from '../src/worldgen';
import { distanceField } from '../src/worldgen/common';
import { chapterContainers, locationContainers } from '../src/worldgen/containers';
import { defaultSpawnTable, locationSpawns, zoneSpawnTable, type EnemySpawn } from '../src/worldgen/spawn';
import { idx, isWalkable, type MapData, type Point } from '../src/worldgen/types';

export interface BotBuild {
  name: string;
  attrs: Partial<Record<AttributeId, number>>;
  tags: SkillId[];
  /** Навыки по важности: каждый — до 110, по очереди шагами (`plan`), остаток — в последний. */
  plan: [SkillId, number][];
}

export const BOT_BUILDS: Record<string, BotBuild> = {
  talker: {
    name: 'говорун',
    attrs: { cha: 8, int: 7 },
    tags: ['speech', 'barter', 'lightGuns'],
    plan: [['speech', 60], ['lightGuns', 50], ['speech', 80], ['barter', 60], ['lightGuns', 80], ['speech', 120], ['lightGuns', 120], ['medicine', 100]],
  },
  tech: {
    name: 'техник',
    attrs: { int: 9, per: 6 },
    tags: ['electronics', 'repair', 'lightGuns'],
    plan: [['electronics', 60], ['repair', 50], ['lightGuns', 60], ['electronics', 90], ['repair', 80], ['lightGuns', 90], ['electronics', 120], ['repair', 120], ['lockpick', 120]],
  },
  shadow: {
    name: 'тень',
    attrs: { agi: 8, per: 7 },
    tags: ['stealth', 'lockpick', 'survival'],
    plan: [['stealth', 60], ['lockpick', 60], ['survival', 50], ['lightGuns', 50], ['stealth', 90], ['lockpick', 90], ['survival', 90], ['stealth', 120], ['lightGuns', 120]],
  },
  brute: {
    name: 'боец',
    attrs: { str: 8, end: 8 },
    tags: ['melee', 'lightGuns', 'medicine'],
    plan: [['lightGuns', 60], ['melee', 60], ['lightGuns', 90], ['melee', 90], ['lightGuns', 120], ['melee', 120], ['medicine', 120]],
  },
};

interface Place {
  map: MapData;
  dist: Int32Array;
  containers: ContainerState[];
  spawns: EnemySpawn[];
  dead: Set<number>;
  ordinary: EnemySpawn[];
}

export interface ChapterMark {
  chapter: number;
  day: number;
  level: number;
  xpQuests: number;
  xpCombat: number;
  money: number;
  kills: number;
  sweeps: number;
  outcome?: string;
}

export interface BotResult {
  seed: number;
  build: string;
  gender: 'm' | 'f';
  marks: ChapterMark[];
  /** Где встал: глава, стадия и невыполненные цели главного квеста. */
  stuck?: string;
  problems: string[];
  ending?: string;
  variant?: string;
  leftover: string[];
}

export const MAIN_QUEST: Record<number, string> = {
  2: 'ch2_main_broadcast', 3: 'ch3_main_hook', 4: 'ch4_main_backwater', 5: 'ch5_main_dustwall', 6: 'ch6_main_letter',
  7: 'ch7_main_alarm', 8: 'ch8_main_cradle', 9: 'ch9_main_choir', 10: 'ch10_main_on_air',
};
const ACT1 = ['main_01_signal', 'main_02_bunker', 'main_03_truth'];

const HOSTILE = (id: string): string => `npcHostile:${id}`;

export class Bot {
  readonly c: Character;
  readonly rng: Rng;
  readonly problems = new Set<string>();
  readonly marks: ChapterMark[] = [];
  readonly xp = { quests: 0, combat: 0 };
  /** Учёт по главам: опыт и деньги по источникам (`глава:источник`). */
  readonly ledger: Record<string, number> = {};
  private now = 1;
  private count(what: string, n: number): void {
    const k = `${this.now}:${what}`;
    this.ledger[k] = (this.ledger[k] ?? 0) + n;
  }
  kills = 0;
  /** Сколько раз реплика выбрана в этой игре: новые — первыми. */
  private readonly picked = new Map<string, number>();
  private readonly places = new Map<string, Place>();
  private readonly deadNpcs = new Set<string>();
  private here?: LocationDef;
  private readonly offs: (() => void)[] = [];
  private pendingFight = false;
  readonly trail: string[] = [];
  /** Последний разговор по узлу: реплики и выборы (для разбора тупиков). */
  readonly lastTalk = new Map<string, string[]>();

  constructor(
    readonly seed: number,
    readonly build: BotBuild,
    readonly gender: 'm' | 'f',
  ) {
    installWorldGenerator();
    this.rng = new Rng(hashSeed('bot', seed, build.name, gender));
    const c = newCharacter('Бот', gender);
    for (const [a, v] of Object.entries(build.attrs)) c.attributes[a as AttributeId] = v;
    c.tagSkills = [...build.tags];
    c.hp = 9999;
    newGame({ character: c, inventory: startingKit(c) }, seed);
    this.c = getGame().player.character;
    setStoryBridge(null);
    setFlag('tut:skip', true);
    this.offs.push(
      levelEvents.on('levelUp', () => this.spend()),
      storyEvents.on('combatRequested', ({ npcId }) => {
        this.pendingFight = true;
        if (npcId) this.attack(npcId);
      }),
    );
    this.enter(START_ID);
  }

  dispose(): void {
    if (currentView()) endDialogue();
    this.offs.forEach((f) => f());
    setStoryBridge(null);
    clearGame();
  }

  private spend(): void {
    const c = this.c;
    for (let guard = 0; c.unspentSkillPoints > 0 && guard < 900; guard++) {
      const s = this.build.plan.find(([id, target]) => skillValue(c, id) < target && canInvestSkillPoint(c, id))?.[0];
      if (!s || !investSkillPoint(c, s)) break;
    }
    for (const p of ['steady_hand', 'tough', 'quick_study', 'haggler']) {
      if (perkPointsAvailable(c) <= 0) break;
      const d = new LevelUpDraft(c);
      if (d.selectPerk(p)) d.commit();
    }
  }

  private shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.rng.int(0, i);
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  }

  private problem(s: string): void {
    this.problems.add(s);
  }

  // ── Карта мира ──

  /** Можно ли сейчас дойти до локации. */
  canTravel(def: LocationDef): boolean {
    return def.discovered && !isLocationLocked(getGame().world, getGame().flags, def);
  }

  travel(id: string): boolean {
    const g = getGame();
    const def = g.world.locations[id];
    if (!def || !this.canTravel(def)) return false;
    if (this.here?.id === id) {
      this.refresh();
      return true;
    }
    const path = findWorldPath(g.world, { x: g.world.px, y: g.world.py }, { x: def.wx, y: def.wy }, lockedCellMask(g.world, g.flags) as never);
    if (!path) {
      this.problem(`${id}: открыта, но пути по карте мира нет`);
      return false;
    }
    setCurrentLocation(undefined);
    for (const cell of path) travelStep(g, cell, { encounters: false });
    this.enter(id);
    return true;
  }

  // ── Локация ──

  private place(): Place {
    return this.places.get(this.here!.id)!;
  }

  private enter(id: string): void {
    const g = getGame();
    const def = g.world.locations[id]!;
    this.here = def;
    setCurrentLocation(id);
    def.discovered = true;
    def.visited = true;
    const zone = locationZone(g.world, def);
    if (!this.places.has(id)) {
      const hand = def.handmadeMap ? loadHandmade(def.handmadeMap) : undefined;
      const map = hand ? hand.map : generateLocation({ kind: def.kind, seed: def.seed, width: def.width, height: def.height, danger: def.danger, preset: def.preset } as never);
      placeLocationPois(def, map);
      const boxes = poiContainers(def, map);
      const cells = new Set(boxes.map((b) => idx(map, b.x, b.y)));
      const containers = [...chapterContainers(locationContainers(map, def.danger), zone?.chapter).filter((c) => !cells.has(idx(map, c.x, c.y))), ...boxes];
      const table = zoneSpawnTable({ zoneId: zone?.id, locationName: def.name, flags: g.flags }) || defaultSpawnTable();
      const ordinary = locationSpawnsEnemies(def, hand?.spawns) ? locationSpawns(map, def.danger, map.seed, table) : [];
      this.places.set(id, { map, dist: distanceField(map, map.entrance), containers, spawns: [], ordinary, dead: new Set() });
    }
    this.refresh();
  }

  /** Как сцена после событий: новые POI, жители по условиям, сюжетные враги. */
  private refresh(): void {
    const g = getGame();
    const def = this.here!;
    const p = this.place();
    placeLocationPois(def, p.map, (x, y) => p.containers.some((c) => c.x === x && c.y === y));
    for (const b of poiContainers(def, p.map)) if (!p.containers.some((c) => c.id === b.id)) p.containers.push(b);
    ensurePlacements(g, def.id, p.map, p.map.kind === 'camp' ? campSpots(p.map) : []);
    p.dist = distanceField(p.map, p.map.entrance);
    const hand = def.handmadeMap ? loadHandmade(def.handmadeMap) : undefined;
    if (locationSpawnsEnemies(def, hand?.spawns)) {
      const blocked = (x: number, y: number): boolean => p.containers.some((c) => c.x === x && c.y === y) || !!def.pois?.some((q) => q.x === x && q.y === y);
      const was = new Map(p.spawns.map((s, i) => [`${s.groupId}:${s.enemyDefId}:${s.pos.x}:${s.pos.y}`, p.dead.has(i)]));
      p.spawns = [...p.ordinary, ...storySpawns(def, p.map, p.ordinary, knownQuestDefs(), blocked)];
      p.dead = new Set(p.spawns.flatMap((s, i) => (was.get(`${s.groupId}:${s.enemyDefId}:${s.pos.x}:${s.pos.y}`) ? [i] : [])));
      const fx = storyEnemyEffects(def, p.spawns);
      for (const i of [...fx.remove, ...(fx.leave ?? [])]) p.dead.add(i);
    }
  }

  private reachable(q: Point): boolean {
    const p = this.place();
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = q.x + dx;
        const y = q.y + dy;
        if (x < 0 || y < 0 || x >= p.map.width || y >= p.map.height) continue;
        if (p.dist[idx(p.map, x, y)]! >= 0 && isWalkable(p.map, x, y)) return true;
      }
    return false;
  }

  // ── Опыт ──

  private gain<T>(kind: 'quests' | 'combat', fn: () => T): T {
    const before = this.c.xp;
    const r = fn();
    this.xp[kind] += this.c.xp - before;
    return r;
  }

  // ── Диалоги ──

  private talkTo(knot: string, npcId?: string): void {
    try {
      this.gain('quests', () => {
        let v: DialogueView = startDialogue(knot, npcId);
        const deliver = (): void => {
          if (!npcId) return;
          const qs = new Set([...pendingDeliveries(npcId), ...pendingReports(npcId)].map((d) => d.questId));
          if (qs.size === 0) return;
          notifyQuests({ type: 'talk', npcId });
          v = deliveryReply([...qs], turninFallback);
        };
        deliver();
        const said: string[] = [v.lines.join(' '), v.choices.map((c) => (c.disabled ? '×' : '') + c.text).join(' | ')];
        this.lastTalk.set(knot, said);
        const limit = 10 + this.rng.int(0, 14);
        for (let i = 0; !v.ended; i++) {
          const open = v.choices.filter((c) => !c.disabled);
          if (open.length === 0) {
            this.problem(`${knot}: все реплики закрыты, выйти нельзя (${v.choices.map((c) => c.text).join(' | ').slice(0, 160)})`);
            break;
          }
          if (i > 150) {
            this.problem(`${knot}: разговор не заканчивается`);
            break;
          }
          const key = (t: string): string => `${knot}:${t.slice(0, 40)}`;
          const exits = open.filter((c) => c.exit);
          let pool = open;
          if (i >= limit && exits.length) pool = exits;
          else {
            // новые реплики — первыми; выход — когда новых нет
            const talk = open.filter((c) => !c.exit);
            const fresh = talk.filter((c) => !this.picked.has(key(c.text)));
            const okFresh = fresh.filter((c) => !c.check || c.check.ok);
            if (okFresh.length || fresh.length) pool = okFresh.length ? okFresh : fresh;
            else if (exits.length && this.rng.chance(0.35)) pool = exits;
            else if (talk.length) {
              const least = Math.min(...talk.map((c) => this.picked.get(key(c.text)) ?? 0));
              pool = this.rng.chance(0.7) ? talk.filter((c) => (this.picked.get(key(c.text)) ?? 0) === least) : talk;
            }
          }
          const c = this.rng.pick(pool);
          this.picked.set(key(c.text), (this.picked.get(key(c.text)) ?? 0) + 1);
          said.push(`> ${c.text}`);
          v = choose(c.index);
          deliver();
        }
        endDialogue();
        if (npcId && !this.deadNpcs.has(npcId)) notifyQuests({ type: 'talk', npcId, knot, deliver: false });
      });
    } catch (e) {
      this.problem(`${knot}: ${(e as Error).message.slice(0, 200)}`);
      if (currentView()) endDialogue();
    }
    this.refresh();
  }

  private talkAll(): void {
    const g = getGame();
    const id = this.here!.id;
    const list = this.shuffle(g.npcs.filter((n) => n.locationId === id && !this.deadNpcs.has(n.npcId)).map((n) => ({ ...n })));
    for (const n of list) {
      // разговор мог увести или убить остальных
      if (this.deadNpcs.has(n.npcId) || !g.npcs.some((p) => p.npcId === n.npcId && p.locationId === id)) continue;
      const def = findNpcDef(n.npcId);
      if (!def || def.kind === 'board') continue;
      if (!this.reachable(n)) {
        this.problem(`${n.npcId}: стоит в ${id}, но к нему не пройти`);
        continue;
      }
      const knot = storyNpcKnot(id, n.npcId) ?? def.dialogue;
      if (knot && hasKnot(knot)) this.talkTo(knot, n.npcId);
      else {
        if (knot) this.problem(`${n.npcId}: нет узла ink ${knot}`);
        this.gain('quests', () => notifyQuests({ type: 'talk', npcId: n.npcId }));
      }
      this.fightForced();
    }
  }

  private useObjects(): void {
    const def = this.here!;
    for (const q of this.shuffle([...(def.pois ?? [])])) {
      if (q.type !== 'object' || q.x === undefined || getFlag(poiDoneFlag(def.id, q.id))) continue;
      if (!this.reachable(q as Point)) {
        this.problem(`${def.id}: к объекту ${q.id} не пройти`);
        continue;
      }
      if (hasKnot(q.id)) {
        this.talkTo(q.id);
        this.fightForced();
        continue;
      }
      const s = pickPoiCheck(q.id, (sk) => skillValue(this.c, sk));
      if (!s) {
        this.problem(`${def.id}: объект ${q.id} ни к чему не привязан`);
        continue;
      }
      if (!s.ok) continue;
      setFlag(poiDoneFlag(def.id, q.id), true);
      this.gain('quests', () => notifyQuests({ type: 'skillCheck', skill: s.skill, target: q.id, ok: true }));
      this.refresh();
    }
  }

  // ── Лут ──

  private take(items: { defId: string; count: number }[], money: number): void {
    const inv = getGame().player.inventory;
    inv.money += money;
    for (const st of items) {
      addItem(inv, st.defId, st.count);
      this.gain('quests', () => notifyQuests({ type: 'pickup', itemId: st.defId, count: st.count }));
    }
    this.dropOverload();
  }

  private lootAll(): void {
    const def = this.here!;
    const p = this.place();
    for (const c of [...p.containers]) {
      if (c.items && c.items.length === 0) continue;
      const quest = c.id.startsWith('poi:');
      if (quest && !this.reachable(c)) this.problem(`${def.id}: к тайнику ${c.id} не пройти`);
      if (!quest && !this.rng.chance(0.5)) {
        c.items = [];
        continue;
      }
      const o = quest ? c : openContainer(c, p.map.seed, def.danger);
      const items = [...(o.items ?? [])];
      const money = o.money ?? 0;
      c.items = [];
      c.money = 0;
      this.count('$boxes', money);
      this.take(items, money);
    }
    this.refresh();
  }

  /** Лишнее по весу продаётся за треть цены: деньги бота — грубая верхняя оценка дохода игрока. */
  private dropOverload(): void {
    const inv = getGame().player.inventory;
    const cap = derivedStats(this.c).carryWeight * 0.8;
    while (totalWeight(inv) > cap) {
      const st = inv.items
        .filter((s) => ['weapon', 'armor', 'ammo', 'consumable'].includes(findItemDef(s.defId)!.kind) && stackWeight(s) > 0 && !/^ch\d+_/.test(s.defId))
        .sort((a, b) => findItemDef(a.defId)!.value / stackWeight(a) - findItemDef(b.defId)!.value / stackWeight(b))[0];
      if (!st) break;
      const gain = Math.floor((findItemDef(st.defId)!.value * st.count) / 3);
      this.count('$sold', gain);
      inv.money += gain;
      inv.items.splice(inv.items.indexOf(st), 1);
    }
  }

  // ── Бой ──

  private slay(enemyDefId: string, salt: string | number, npcId?: string): void {
    const e = getEnemyDef(enemyDefId);
    this.kills++;
    this.gain('combat', () => addXp(this.c, e.xp ?? 0));
    this.count(`xp:${enemyDefId}`, e.xp ?? 0);
    this.count(`kill:${enemyDefId}`, 1);
    this.count(`xpAt:${this.here!.id}`, e.xp ?? 0);
    const loot = rollLoot(e.lootTable ?? 'corpse_empty', new Rng(hashSeed(this.seed, 'corpse', this.here!.id, salt)), this.here!.danger);
    this.count('$corpses', loot.money);
    this.take(loot.items, loot.money);
    this.gain('quests', () => notifyQuests({ type: 'kill', enemyDefId, npcId }));
  }

  /** Нападение на жителя: как MapNpcs.attack + победа. */
  private attack(npcId: string): void {
    const def = findNpcDef(npcId);
    if (!def || def.kind !== 'person' || def.essential || !def.combatAs || this.deadNpcs.has(npcId)) return;
    this.deadNpcs.add(npcId);
    setFlag(HOSTILE(npcId), true);
    addRep(def.faction, -60);
    this.slay(def.combatAs, npcId, npcId);
  }

  /** Отряды по флагам: пришли — разбиты. */
  private fightForces(share: number): void {
    const id = this.here!.id;
    for (let guard = 0; guard < 12; guard++) {
      const f = activeForces(id).find((x) => !this.done.has(`${id}:${x.id}`));
      if (!f) return;
      if (!this.rng.chance(share)) return;
      this.done.add(`${id}:${f.id}`);
      f.enemies.forEach((e, i) => this.slay(e, `${f.id}:${i}`));
      if (f.clearedFlag) this.gain('quests', () => setFlag(f.clearedFlag!, true));
      this.refresh();
    }
  }
  private readonly done = new Set<string>();

  /** Волны сценария (осада Колодца, вышка Вика): вышла по флагу — отбита. */
  private fightWaves(): void {
    const sc = scenarioFor(this.here!.id);
    for (const [flag, wave] of Object.entries(sc?.waves ?? {})) {
      if (!getFlag(flag)) continue;
      const w = wave(getGame().flags);
      w?.enemies.forEach((e, i) => this.slay(e, `${w.id}:${i}`));
      setFlag(flag, false);
      if (w) this.gain('quests', () => sc!.onWin?.(flag, getGame().flags, setFlag));
      this.refresh();
    }
  }

  private fightForced(): void {
    this.fightWaves();
    if (!this.pendingFight) return;
    this.pendingFight = false;
    this.fightForces(1);
  }

  private fightAll(share: number, boss: boolean): void {
    this.fightForces(share);
    const p = this.place();
    const groups = [...new Set(p.spawns.map((s) => s.groupId))];
    for (const g of groups) {
      if (!this.rng.chance(g === 'story:boss' ? (boss ? 1 : share * 0.5) : share)) continue;
      const list = p.spawns.map((s, i) => ({ s, i })).filter(({ s, i }) => s.groupId === g && !p.dead.has(i));
      for (const { s, i } of list) {
        if (p.dead.has(i)) continue;
        p.dead.add(i);
        this.slay(s.enemyDefId, i);
      }
    }
    this.refresh();
    this.fightForces(share);
  }

  // ── Ход прогона ──

  private visit(id: string, share: number, boss: boolean): void {
    if (!this.travel(id)) return;
    this.trail.push(id);
    const steps = this.shuffle<() => void>([() => this.talkAll(), () => this.useObjects(), () => this.fightAll(share, boss), () => this.lootAll()]);
    for (const s of steps) s();
  }

  /** Локации обхода: своя глава, хаб и места активных целей. */
  private targets(chapter: number, wide: boolean): string[] {
    const w = getGame().world;
    const out = new Set<string>();
    for (const l of Object.values(w.locations)) {
      if (!this.canTravel(l)) continue;
      const z = zoneOfStoryLocation(l.id);
      if (z ? z.chapter === chapter || wide : l.id === HUB_ID || l.id === START_ID || (chapter === 1 && !/^loc_/.test(l.id)) || (l.pois?.length ?? 0) > 0) out.add(l.id);
    }
    return this.shuffle([...out]);
  }

  private fingerprint(): string {
    const g = getGame();
    return `${g.quests.map((q) => `${q.id}:${q.status}:${q.stage}`).join()}|${Object.keys(g.flags).filter((k) => !/^(xpcheck|shop|npcLine)/.test(k)).length}`;
  }

  describeMain(chapter: number): string {
    const ids = chapter === 1 ? ACT1 : [MAIN_QUEST[chapter]!];
    for (const id of ids) {
      const q = getQuestState(id);
      if (q?.status === 'completed') continue;
      if (!q) return `${id}: не начат`;
      const st = currentStage(q);
      return `${id} [${q.status}] стадия «${q.stage}»: ${(st?.objectives ?? []).filter((o) => !isObjectiveDone(q, o)).map((o) => o.id).join(', ')}`;
    }
    return 'главный квест выполнен, флаг главы не стоит';
  }

  /** Пройти главу; false — встал. */
  chapter(n: number, maxIdle = 9): boolean {
    this.now = n;
    let idle = 0;
    let sweeps = 0;
    let last = this.fingerprint();
    const over = (): boolean => (n === 10 ? !!getFlag('ch10_done') : !!getFlag(`ch${n}_done`));
    while (!over() && idle < maxIdle && sweeps < 40) {
      sweeps++;
      // сначала мирно, потом силой: так ходят оба пути
      const share = idle > 3 ? 1 : 0.25 + 0.15 * sweeps;
      for (const id of this.targets(n, idle > 2)) {
        this.visit(id, Math.min(1, share), idle > 1);
        if (over()) break;
      }
      const now = this.fingerprint();
      idle = now === last ? idle + 1 : 0;
      last = now;
    }
    const g = getGame();
    const main = n === 1 ? 'main_03_truth' : MAIN_QUEST[n]!;
    this.marks.push({ chapter: n, day: g.time.day, level: this.c.level, xpQuests: this.xp.quests, xpCombat: this.xp.combat, money: g.player.inventory.money, kills: this.kills, sweeps, outcome: getQuestState(main)?.outcome });
    return over();
  }

  /** Доделать побочные перед финалом: обходить всё, пока что-то меняется. */
  finishSides(maxIdle = 6): void {
    let idle = 0;
    let last = this.fingerprint();
    for (let i = 0; i < 30 && idle < maxIdle; i++) {
      for (const id of this.targets(9, true)) this.visit(id, 1, true);
      const now = this.fingerprint();
      idle = now === last ? idle + 1 : 0;
      last = now;
    }
  }

  run(until = 10, sides = false): BotResult {
    let stuck: string | undefined;
    for (let n = 1; n <= until; n++) {
      if (n === 10 && sides) this.finishSides();
      if (!this.chapter(n)) {
        stuck = `глава ${n}: ${this.describeMain(n)}`;
        break;
      }
    }
    return {
      seed: this.seed,
      build: this.build.name,
      gender: this.gender,
      marks: this.marks,
      stuck,
      problems: [...this.problems],
      ending: getFlag('ending') as string | undefined,
      variant: getFlag('ending_variant') as string | undefined,
      leftover: activeQuests().map((q) => `${q.id}:${q.stage}`),
    };
  }

  has(item: string): number {
    return countItem(getGame().player.inventory, item);
  }

  cell(id: string): boolean {
    const w = getGame().world;
    const l = w.locations[id]!;
    return w.cells[cellIndex(w, l.wx, l.wy)]!.revealed;
  }
}
