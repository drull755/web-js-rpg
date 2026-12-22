/**
 * Акт 1 целиком, headless (без Phaser): новая игра на нескольких сидах мира, настоящие рантаймы ink
 * и квестов, глобальная карта, генератор локальных карт, размещение NPC и POI, спавн врагов.
 * Карта заменена событиями `notify` (вход в локацию, убийство, подбор, проверка навыка у объекта),
 * как их шлёт LocalMapScene.
 *
 * Три сборки персонажа проходят разные ветки: ключ-карта (Орден / Ржавые / взлом) и развязка
 * (разоблачить / шантаж / сговор), плюс все побочные квесты своими способами. Четвёртая — чисто
 * сюжетный путь силовыми вариантами (жетоны, угроза Косу, сгоревший замок и тревога).
 *
 * M7: персонаж берёт перк на 3-м уровне и закупается у торговцев по пути (броня, ствол, стимуляторы,
 * патроны); у пульта охраны бункера каждая сборка выбирает свой исход (отключить Стража, перенацелить
 * турели). Перед боссом — серия боёв на настоящем движке и ИИ этим самым персонажем: шанс победы.
 * Тест фиксирует цели баланса (уровень у бункера, шанс против босса, деньги, длительность) и печатает
 * таблицу прогрессии и экономики ([act1], [act1-economy]).
 */
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { addXp, levelEvents, newCharacter, skillValue, canInvestSkillPoint, investSkillPoint } from '../src/model/character';
import { findItemDef } from '../src/model/content';
import { clearGame, getFlag, getGame, getRep, newGame, setCurrentLocation, setGame, setWorldGenerator } from '../src/model/game';
import type { LocationDef, QuestPoi } from '../src/model/gameState';
import { addItem, countItem, stackWeight, totalWeight } from '../src/model/inventory';
import { derivedStats } from '../src/model/character';
import { openContainer, rollLoot } from '../src/model/loot';
import { startingKit } from '../src/model/session';
import type { AttributeId, Character, ContainerState, SkillId } from '../src/model/types';
import { findNpcDef } from '../src/npcs/content';
import '../src/npcs/questLink';
import { executeDeal, loadShop, priceContext } from '../src/npcs/shop';
import { ensurePlacements } from '../src/npcs/placement';
import { getQuestState, manualQuestDefs, notify, questStatus, startQuest } from '../src/quests';
import { getQuestDef } from '../src/quests/registry';
import type { QuestDef } from '../src/quests/types';
import { getEnemyDef } from '../src/rules/combat/enemies';
import { choose, currentView, endDialogue, hasKnot, startDialogue, type DialogueView } from '../src/story';
import { setStoryBridge } from '../src/story/bridge';
import { loadHandmade, handmadeNpcSpots } from '../src/maps/handmade';
import { findWorldPath, generateWorld, START_ID, travelStep, cellIndex } from '../src/world';
import { encounterChance } from '../src/world/travel';
import { reachableFrom } from '../src/world/generate';
import { locationSpawnsEnemies, placeLocationPois, poiContainers, pickPoiCheck, poiDoneFlag, poiSkills } from '../src/world/pois';
import { HUB_ID, installStoryReveals, STORY_LOCATION_IDS, uninstallStoryReveals } from '../src/world/story';
import { allZoneStoryLocations } from '../src/world/zones';
import { ALARM_GROUP, BOSS_GROUP, STORY_ALARMS, storyEnemyEffects, storySpawns } from '../src/world/storySpawns';
import { LevelUpDraft, perkPointsAvailable } from '../src/model/leveling';
import { buyPrice } from '../src/npcs/prices';
import { aggregate, equipBest, fight as simFight, snapshotPlayer, winRate } from './sim';
import { sellPrice, sellable } from '../src/npcs/prices';
import { campSpots, generateLocation } from '../src/worldgen';
import { distanceField } from '../src/worldgen/common';
import { locationContainers } from '../src/worldgen/containers';
import { locationSpawns, type EnemySpawn } from '../src/worldgen/spawn';
import { idx, isWalkable, type MapData, type Point } from '../src/worldgen/types';

const SEEDS = [42, 7, 2077, 31337, 555];
/** Боёв с боссом в серии на каждый прогон. */
const BOSS_FIGHTS = 30;

// ── Сборки персонажа ────────────────────────────────────────────────

interface Build {
  name: string;
  attrs: Partial<Record<AttributeId, number>>;
  tags: SkillId[];
  /** Куда вкладывать очки при повышении: по порядку до цели, остаток — в последний навык. */
  plan: [SkillId, number][];
  /** Перк 3-го уровня: первый доступный из списка. */
  perks: string[];
}

const BUILDS: Record<string, Build> = {
  talker: {
    name: 'Говорун: Орден, разоблачение',
    attrs: { cha: 8, int: 6, agi: 6 },
    tags: ['speech', 'barter', 'lightGuns'],
    plan: [['speech', 60], ['barter', 55], ['lightGuns', 100]],
    perks: ['steady_hand', 'haggler'],
  },
  shadow: {
    name: 'Тень: Ржавые, шантаж',
    attrs: { agi: 8, per: 6, cha: 6 },
    tags: ['stealth', 'lightGuns', 'survival'],
    plan: [['stealth', 50], ['survival', 45], ['barter', 50], ['lightGuns', 100]],
    perks: ['steady_hand', 'trailblazer'],
  },
  tech: {
    name: 'Техник: взлом, сговор',
    attrs: { int: 8, per: 6, str: 6 },
    tags: ['electronics', 'repair', 'medicine'],
    plan: [['electronics', 60], ['medicine', 50], ['repair', 60], ['lightGuns', 100]],
    perks: ['quick_study', 'field_medic'],
  },
  brute: {
    name: 'Боец: жетоны, угроза Косу, сломанный замок',
    attrs: { str: 8, end: 7 },
    tags: ['melee', 'lightGuns', 'repair'],
    plan: [['lightGuns', 45], ['repair', 50], ['melee', 60], ['lightGuns', 100]],
    perks: ['tough', 'steady_hand'],
  },
};

function makeCharacter(b: Build): Character {
  const c = newCharacter(b.name);
  for (const [a, v] of Object.entries(b.attrs)) c.attributes[a as AttributeId] = v;
  c.tagSkills = [...b.tags];
  c.hp = 9999;
  return c;
}

function spendPoints(c: Character, b: Build): void {
  for (let guard = 0; c.unspentSkillPoints > 0 && guard < 500; guard++) {
    const step = b.plan.find(([s, target]) => skillValue(c, s) < target && canInvestSkillPoint(c, s));
    const skill = step?.[0] ?? b.plan[b.plan.length - 1]![0];
    if (!investSkillPoint(c, skill)) break;
  }
  for (const p of b.perks) {
    if (perkPointsAvailable(c) <= 0) break;
    const d = new LevelUpDraft(c);
    if (d.selectPerk(p)) d.commit();
  }
}

// ── Покупки ─────────────────────────────────────────────────────────

/** Что берёт игрок у любого торговца, по убыванию важности. `have` — уже есть не хуже. */
interface Want {
  item: string;
  have: (r: Run) => boolean;
  /** Сколько штук (патроны, стимуляторы) — добрать до. */
  upTo?: number;
}

const ARMOR_RANK: Record<string, number> = { tire_jacket: 1, leather_armor: 2, sign_plate: 3, riot_vest: 4 };
const armorRank = (r: Run): number => Math.max(0, ...Object.keys(ARMOR_RANK).filter((a) => r.items(a) > 0).map((a) => ARMOR_RANK[a]!));
const WANTS: Want[] = [
  { item: 'stim', have: (r) => r.items('stim') >= 2, upTo: 2 },
  { item: 'leather_armor', have: (r) => armorRank(r) >= 2 },
  { item: 'hunting_rifle', have: (r) => r.items('hunting_rifle') > 0 },
  { item: 'ammo_rifle', have: (r) => r.items('hunting_rifle') === 0 || r.items('ammo_rifle') >= 30, upTo: 30 },
  { item: 'sign_plate', have: (r) => armorRank(r) >= 3 },
  { item: 'stim', have: (r) => r.items('stim') >= 4, upTo: 4 },
  { item: 'riot_vest', have: (r) => armorRank(r) >= 4 },
  { item: 'medkit', have: (r) => r.items('medkit') >= 2, upTo: 2 },
  { item: 'tire_jacket', have: (r) => armorRank(r) >= 1 },
  { item: 'hard_hat', have: (r) => r.items('hard_hat') + r.items('gas_mask') > 0 },
  { item: 'ammo_9mm', have: (r) => r.items('pistol') + r.items('smg') === 0 || r.items('ammo_9mm') >= 40, upTo: 40 },
  { item: 'grenade', have: (r) => r.items('grenade') >= 2, upTo: 2 },
  { item: 'bandage', have: (r) => r.items('bandage') >= 3, upTo: 3 },
];

// ── Грубые константы времени (реальные минуты игрока) ───────────────

const TIME = {
  /** Клетка глобальной карты: тап, анимация, иногда встреча. */
  worldCell: 0.15,
  /** Первый вход в локацию: дойти до цели, осмотреться. */
  firstVisit: 4,
  revisit: 1.5,
  /** Хаб: пройти от NPC к NPC. */
  hubVisit: 2,
  fightGroup: 2.5,
  dialogue: 1.5,
  container: 0.15,
  /** Встреча на глобальной карте: доля засад ≈ 40 %, бой как у группы. */
  encounterFight: 3,
};

// ── Прогон ──────────────────────────────────────────────────────────

interface Here {
  def: LocationDef;
  map: MapData;
  dist: Int32Array;
  containers: ContainerState[];
  spawns: EnemySpawn[];
}

interface Progress {
  level: number;
  xp: number;
  money: number;
  best: string;
  xpBy: Record<string, number>;
}

class Run {
  readonly c: Character;
  here?: Here;
  readonly killed = new Map<string, Set<number>>();
  readonly looted = new Set<string>();
  readonly visited = new Set<string>();
  readonly xpBy = { quests: 0, combat: 0 };
  readonly time = { world: 0, local: 0, fights: 0, dialogues: 0, loot: 0 };
  worldCells = 0;
  worldMinutes = 0;
  fights = 0;
  kills = 0;
  dialogues = 0;
  encounterRisk = 0;
  atBunker?: Progress;
  beforeBoss?: Progress;
  readonly bought: string[] = [];
  readonly log: string[] = [];
  /** Деньги по источникам: квесты и диалоги, контейнеры, трупы; потрачено у торговцев. */
  readonly moneyBy = { quests: 0, containers: 0, corpses: 0, sold: 0, spent: 0 };
  /** Деньги на вехах: после пролога, после доклада о вышке, у бункера, в конце. */
  readonly moneyAt: Record<string, number> = {};
  /** Потрачено у торговцев к вехе. */
  readonly spentAt: Record<string, number> = {};
  spentBy(stage: string): number {
    return this.spentAt[stage] ?? this.moneyBy.spent;
  }
  /** Что торговец мог предложить из WANTS (было на прилавке и по карману) на каждом визите. */
  readonly shopVisits: { npc: string; stage: string; wanted: string[]; affordable: string[] }[] = [];
  /** Шанс победы над боссом (серия боёв этим персонажем) и исход пульта охраны. */
  boss?: { chance: number; pure: number; mode: string };
  private readonly offLevel: () => void;

  constructor(
    readonly seed: number,
    readonly build: Build,
  ) {
    setWorldGenerator(generateWorld);
    installStoryReveals();
    this.c = makeCharacter(build);
    const inv = startingKit(this.c);
    newGame({ character: this.c, inventory: inv }, seed);
    setStoryBridge(null);
    this.offLevel = levelEvents.on('levelUp', ({ character }) => spendPoints(character, build));
    this.enter(START_ID);
  }

  dispose(): void {
    this.offLevel();
  }

  get game() {
    return getGame();
  }

  money(): number {
    return this.game.player.inventory.money;
  }

  items(id: string): number {
    return countItem(this.game.player.inventory, id);
  }

  skill(s: SkillId): number {
    return skillValue(this.c, s);
  }

  /** Лучшее огнестрельное оружие в инвентаре (по цене). */
  bestWeapon(): string {
    let best = { id: '-', value: 0 };
    for (const st of this.game.player.inventory.items) {
      const d = findItemDef(st.defId);
      if (d?.kind === 'weapon' && (d as { skill?: string }).skill === 'lightGuns' && d.value > best.value) best = { id: d.id, value: d.value };
    }
    return best.id;
  }

  snapshot(): Progress {
    return { level: this.c.level, xp: this.c.xp, money: this.money(), best: this.bestWeapon(), xpBy: { ...this.xpBy } };
  }

  // ── Глобальная карта ──

  travel(id: string): void {
    const w = this.game.world;
    const def = w.locations[id];
    expect(def, `локация ${id} существует`).toBeDefined();
    expect(def!.discovered, `${id} открыта на глобальной карте`).toBe(true);
    expect(w.cells[cellIndex(w, def!.wx, def!.wy)]!.revealed, `${id}: клетка видна`).toBe(true);
    setCurrentLocation(undefined);
    this.here = undefined;
    const path = findWorldPath(w, { x: w.px, y: w.py }, { x: def!.wx, y: def!.wy });
    expect(path, `${id} достижима по глобальной карте`).not.toBeNull();
    for (const cell of path!) {
      const r = travelStep(this.game, cell, { encounters: false });
      this.worldMinutes += r.minutes;
      this.worldCells++;
      const c = w.cells[cellIndex(w, cell.x, cell.y)]!;
      if (!c.locationId) this.encounterRisk += encounterChance(c.danger);
    }
    this.time.world += path!.length * TIME.worldCell;
    this.enter(id);
  }

  // ── Локация ──

  enter(id: string): void {
    const g = this.game;
    const def = g.world.locations[id]!;
    setCurrentLocation(id);
    def.discovered = true;
    def.visited = true;
    const handmade = def.handmadeMap ? loadHandmade(def.handmadeMap) : undefined;
    const map = handmade ? handmade.map : generateLocation({ kind: def.kind, seed: def.seed, width: def.width, height: def.height, danger: def.danger });
    placeLocationPois(def, map);
    const boxes = poiContainers(def, map);
    const boxCells = new Set(boxes.map((b) => idx(map, b.x, b.y)));
    const containers = [...locationContainers(map, def.danger).filter((c) => !boxCells.has(idx(map, c.x, c.y))), ...boxes];
    const base = locationSpawnsEnemies(def, handmade?.spawns) ? locationSpawns(map, def.danger, map.seed) : [];
    const quests = [...manualQuestDefs(), ...g.quests.map((q) => getQuestDef(q.id)).filter((d): d is QuestDef => !!d)];
    const blocked = (x: number, y: number): boolean => containers.some((c) => c.x === x && c.y === y) || !!def.pois?.some((p) => p.x === x && p.y === y);
    const extra = locationSpawnsEnemies(def, handmade?.spawns) ? storySpawns(def, map, base, quests, blocked) : [];
    const spawns = [...base, ...extra];
    ensurePlacements(g, id, map, map.kind === 'camp' ? campSpots(map) : []);
    this.here = { def, map, dist: distanceField(map, map.entrance), containers, spawns };
    const first = !this.visited.has(id);
    this.visited.add(id);
    this.time.local += id === HUB_ID ? TIME.hubVisit : first ? TIME.firstVisit : TIME.revisit;
    notify({ type: 'enterLocation', locationId: id });
  }

  /** Клетка (или соседняя, если сама занята объектом) достижима от входа. */
  reachable(p: Point): boolean {
    const h = this.here!;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = p.x + dx;
        const y = p.y + dy;
        if (x < 0 || y < 0 || x >= h.map.width || y >= h.map.height) continue;
        if (h.dist[idx(h.map, x, y)]! >= 0 && isWalkable(h.map, x, y)) return true;
      }
    return false;
  }

  /** Как сцена после квестовых событий: новые POI текущей локации — сразу на карту. */
  syncPois(): void {
    const h = this.here;
    if (!h) return;
    const placed = placeLocationPois(h.def, h.map, (x, y) => h.containers.some((c) => c.x === x && c.y === y));
    for (const b of poiContainers({ ...h.def, pois: placed }, h.map)) if (!h.containers.some((c) => c.id === b.id)) h.containers.push(b);
    if (placed.some((p) => p.type === 'npc')) ensurePlacements(this.game, h.def.id, h.map);
    h.dist = distanceField(h.map, h.map.entrance);
  }

  // ── Диалоги ──

  private pick(v: DialogueView, text: string): DialogueView {
    const c = v.choices.find((ch) => ch.text.includes(text));
    if (!c) throw new Error(`[${this.build.name}, сид ${this.seed}] нет варианта «${text}» среди: ${v.choices.map((ch) => ch.text).join(' | ')}`);
    expect(c.disabled, `«${c.text}» доступен`).toBeFalsy();
    return choose(c.index);
  }

  private converse(knot: string, npcId: string | undefined, picks: string[]): DialogueView {
    const before = this.c.xp;
    const m0 = this.money();
    let v = startDialogue(knot, npcId);
    for (const p of picks) {
      expect(v.ended, `${knot}: разговор не закончился раньше «${p}»`).toBe(false);
      v = this.pick(v, p);
    }
    const last = v;
    endDialogue();
    this.xpBy.quests += this.c.xp - before;
    this.moneyBy.quests += this.money() - m0;
    this.dialogues++;
    this.time.dialogues += TIME.dialogue;
    return last;
  }

  /** Поговорить с NPC текущей локации. */
  talk(npcId: string, ...picks: string[]): DialogueView {
    const h = this.here!;
    const place = this.game.npcs.find((p) => p.npcId === npcId && p.locationId === h.def.id);
    expect(place, `${npcId} стоит в ${h.def.id}`).toBeDefined();
    expect(this.reachable(place!), `${npcId} достижим в ${h.def.id}`).toBe(true);
    const def = findNpcDef(npcId)!;
    const before = this.c.xp;
    if (!def.dialogue || !hasKnot(def.dialogue)) {
      // Без узла ink: реплика в лог (Npcs.talk) и событие квестам.
      expect(picks, `${npcId}: без диалога выборов нет`).toEqual([]);
      notify({ type: 'talk', npcId });
      this.xpBy.quests += this.c.xp - before;
      this.syncPois();
      return { knot: '', lines: [], choices: [], ended: true };
    }
    const v = this.converse(def.dialogue, npcId, picks);
    // Npcs.ts: конец разговора → квестам talk (доставка, отчёт).
    const b2 = this.c.xp;
    const m2 = this.money();
    notify({ type: 'talk', npcId, knot: def.dialogue });
    this.xpBy.quests += this.c.xp - b2;
    this.moneyBy.quests += this.money() - m2;
    void before;
    this.syncPois();
    return v;
  }

  private poi(id: string): QuestPoi & Point {
    const h = this.here!;
    const p = h.def.pois?.find((q) => q.id === id);
    expect(p, `POI ${id} есть в ${h.def.id}`).toBeDefined();
    expect(p!.x !== undefined && p!.y !== undefined, `POI ${id} размещён`).toBe(true);
    expect(this.reachable(p as Point), `POI ${id} достижим`).toBe(true);
    return p as QuestPoi & Point;
  }

  /** Объект POI: сюжетный (узел ink) — разговор, иначе проверка навыка из цели квеста. */
  use(id: string, ...picks: string[]): boolean {
    const h = this.here!;
    const p = this.poi(id);
    expect(p.type).toBe('object');
    expect(getFlag(poiDoneFlag(h.def.id, id)), `${id} ещё не пройден`).toBeFalsy();
    if (hasKnot(id)) {
      this.converse(id, undefined, picks);
      this.syncPois();
      this.syncStory();
      return true;
    }
    const s = pickPoiCheck(id, (sk) => this.skill(sk));
    expect(s, `у ${id} есть проверка навыка`).toBeDefined();
    const ok = s!.ok;
    expect(ok, `${id}: ${s!.skill} ${s!.value} ≥ ${s!.min}`).toBe(true);
    const before = this.c.xp;
    const m0 = this.money();
    notify({ type: 'skillCheck', skill: s!.skill, target: id, ok });
    this.xpBy.quests += this.c.xp - before;
    this.moneyBy.quests += this.money() - m0;
    this.syncPois();
    return ok;
  }

  /** Забрать предмет из тайника POI. */
  loot(id: string): void {
    const p = this.poi(id);
    expect(p.type).toBe('container');
    const box = this.here!.containers.find((c) => c.id === `poi:${id}`);
    expect(box, `тайник ${id} на карте`).toBeDefined();
    expect(box!.items?.length, `в тайнике ${id} лежит ${p.itemId}`).toBeGreaterThan(0);
    this.takeAll(box!);
  }

  private takeAll(box: ContainerState): void {
    const before = this.c.xp;
    const inv = this.game.player.inventory;
    for (const st of box.items ?? []) {
      addItem(inv, st.defId, st.count);
      notify({ type: 'pickup', itemId: st.defId, count: st.count });
    }
    inv.money += box.money ?? 0;
    this.moneyBy.containers += box.money ?? 0;
    box.items = [];
    box.money = 0;
    this.looted.add(`${this.here!.def.id}:${box.id}`);
    this.time.loot += TIME.container;
    this.xpBy.quests += this.c.xp - before;
    this.dropOverload();
  }

  /**
   * Перегруз: игрок бросает самое дешёвое за килограмм, пока не влезет в переносимый вес
   * (без этого прогон таскал бы весь хлам на продажу, а доход был бы выдуман).
   */
  dropOverload(): void {
    const inv = this.game.player.inventory;
    const cap = derivedStats(this.c).carryWeight;
    const keep = new Set(['bunker_keycard', 'stim', 'medkit', 'bandage', 'hunting_rifle', 'ammo_rifle', 'grenade']);
    while (totalWeight(inv) > cap) {
      const cand = inv.items
        .filter((st) => {
          const d = findItemDef(st.defId)!;
          return d.kind !== 'quest' && !keep.has(d.id) && stackWeight(st) > 0;
        })
        .map((st) => ({ st, k: (findItemDef(st.defId)!.value * st.count) / stackWeight(st) }))
        .sort((a, b) => a.k - b.k)[0];
      if (!cand) break;
      const per = stackWeight(cand.st) / cand.st.count;
      const n = Math.min(cand.st.count, Math.max(1, Math.ceil((totalWeight(inv) - cap) / per)));
      cand.st.count -= n;
      if (cand.st.count <= 0) inv.items.splice(inv.items.indexOf(cand.st), 1);
    }
  }

  /** Обыскать все обычные контейнеры локации (лут, жетоны). Запертые — только с отмычкой не считаем. */
  scavenge(share = 0.5): void {
    const h = this.here!;
    const list = h.containers.filter((c) => !c.id.startsWith('poi:') && !c.locked && !this.looted.has(`${h.def.id}:${c.id}`));
    const rng = new Rng(hashSeed(this.seed, 'scavenge', h.def.id));
    for (const c of list) {
      if (!rng.chance(share)) continue;
      const opened = openContainer(c, h.map.seed, h.def.danger);
      this.takeAll(opened);
    }
  }

  // ── Торговля ──

  /** Купить у торговца текущей локации первое из списка, что есть в продаже и по карману. */
  buy(npcId: string, wanted: string[]): string | undefined {
    const h = this.here!;
    expect(this.game.npcs.some((p) => p.npcId === npcId && p.locationId === h.def.id), `${npcId} стоит в ${h.def.id}`).toBe(true);
    const npc = findNpcDef(npcId)!;
    const shop = loadShop(this.game, npc);
    const ctx = priceContext(this.game.player, getRep(npc.faction));
    for (const id of wanted) {
      const st = shop.items.find((x) => x.defId === id);
      if (!st) continue;
      const deal = executeDeal(shop, this.game.player.inventory, new Map([[st.uid, st.count]]), new Map(), ctx);
      if (deal) {
        this.bought.push(`${id} за ${deal.balance}`);
        this.moneyBy.spent += deal.balance;
        return id;
      }
    }
    return undefined;
  }

  /**
   * Закупка у торговца текущей локации по списку WANTS: берёт всё нужное, что есть и по карману
   * (оставляя запас на ключ-карту, если её ещё нет). Пишет, что было на прилавке и что было по карману.
   */
  shop(npcId: string, stage: string): void {
    const h = this.here!;
    expect(this.game.npcs.some((p) => p.npcId === npcId && p.locationId === h.def.id), `${npcId} стоит в ${h.def.id}`).toBe(true);
    const npc = findNpcDef(npcId)!;
    const shop = loadShop(this.game, npc);
    const ctx = priceContext(this.game.player, getRep(npc.faction));
    this.sellJunk(shop, ctx);
    const wanted = new Set<string>();
    const affordable = new Set<string>();
    for (const w of WANTS) {
      const st = shop.items.find((x) => x.defId === w.item && x.count > 0);
      if (!st) continue;
      if (w.have(this)) continue;
      wanted.add(w.item);
      const def = findItemDef(w.item)!;
      const unit = buyPrice(def, st, ctx);
      const need = w.upTo ? Math.max(1, w.upTo - this.items(w.item)) : 1;
      const reserve = this.items('bunker_keycard') || getFlag('act1_bunker_open') ? 0 : 90;
      const n = Math.min(st.count, need, Math.floor((this.money() - reserve) / unit));
      if (n <= 0) continue;
      affordable.add(w.item);
      const deal = executeDeal(shop, this.game.player.inventory, new Map([[st.uid, n]]), new Map(), ctx);
      if (deal) {
        this.bought.push(`${w.item}×${n} за ${deal.balance}`);
        this.moneyBy.spent += deal.balance;
      }
    }
    this.shopVisits.push({ npc: npcId, stage, wanted: [...wanted], affordable: [...affordable] });
    this.time.dialogues += TIME.dialogue;
  }

  /**
   * Продать хлам, как сделал бы игрок: всё, кроме того, что надел бы (equipBest), патронов к этому,
   * лечения, гранат, отмычек и трёх порций еды и воды. Дорогое — первым, пока у торговца есть деньги.
   */
  private sellJunk(shop: ReturnType<typeof loadShop>, ctx: ReturnType<typeof priceContext>): void {
    const inv = this.game.player.inventory;
    const probe = structuredClone(inv);
    equipBest(this.c, probe);
    const worn = new Set(Object.values(probe.equipped));
    const wornAmmo = new Set(
      [...worn].map((u) => inv.items.find((s) => s.uid === u)).map((s) => (s ? (findItemDef(s.defId) as unknown as { ammo?: string }).ammo : undefined)),
    );
    const keepIds = new Set(['grenade', 'lockpicks', 'stim', 'bandage', 'antirad', 'serum', 'zoya_moonshine']);
    const offers: { uid: string; n: number; price: number }[] = [];
    for (const st of inv.items) {
      const d = findItemDef(st.defId)!;
      if (!sellable(d) || worn.has(st.uid) || d.kind === 'note' || keepIds.has(d.id)) continue;
      if (wornAmmo.has(d.id)) continue;
      let n = st.count;
      if (d.id === 'canned_food' || d.id === 'water') n = Math.max(0, st.count - 3);
      else if (d.kind === 'consumable') continue;
      const price = sellPrice(d, st, ctx);
      if (n > 0 && price > 0) offers.push({ uid: st.uid, n, price });
    }
    offers.sort((a, b) => b.price - a.price);
    let room = shop.money;
    const sell = new Map<string, number>();
    for (const o of offers) {
      const n = Math.min(o.n, Math.floor(room / o.price));
      if (n <= 0) continue;
      sell.set(o.uid, n);
      room -= n * o.price;
    }
    if (sell.size === 0) return;
    const deal = executeDeal(shop, inv, new Map(), sell, ctx);
    if (deal) this.moneyBy.sold += -deal.balance;
  }

  /** Как сцена после смены сюжетного флага: волна тревоги встаёт, отключённый босс и турели убираются. */
  syncStory(): void {
    const h = this.here;
    if (!h) return;
    const base = h.spawns.filter((s) => !s.groupId.startsWith('story:') && !s.groupId.startsWith('quest:'));
    const quests = [...manualQuestDefs(), ...this.game.quests.map((q) => getQuestDef(q.id)).filter((d): d is QuestDef => !!d)];
    const blocked = (x: number, y: number): boolean => h.containers.some((c) => c.x === x && c.y === y) || !!h.def.pois?.some((p) => p.x === x && p.y === y);
    const all = [...base, ...storySpawns(h.def, h.map, base, quests, blocked)];
    for (let i = h.spawns.length; i < all.length; i++) h.spawns.push(all[i]!);
    const fx = storyEnemyEffects(h.def, h.spawns);
    const dead = this.killed.get(h.def.id) ?? new Set<number>();
    this.killed.set(h.def.id, dead);
    for (const i of fx.remove) dead.add(i);
    this.bossHp = fx.hpCap.find((c) => h.spawns[c.index]?.groupId === BOSS_GROUP)?.hp;
  }

  bossHp?: number;

  /** Серия боёв с боссом этим персонажем (снаряжение — лучшее из инвентаря). */
  bossChance(n = BOSS_FIGHTS, hp: number | null = this.bossHp ?? null): number {
    const make = snapshotPlayer(this.c, this.game.player.inventory);
    const enemy = this.here!.spawns.find((s) => s.groupId === BOSS_GROUP)!.enemyDefId;
    const a = aggregate(Array.from({ length: n }, (_, i) => simFight(hashSeed(this.seed, i), [enemy], make, { minX: 14, maxX: 19, enemyHp: [hp ?? undefined] })));
    return winRate(a);
  }

  // ── Бой ──

  alive(type?: string): number[] {
    const h = this.here!;
    const dead = this.killed.get(h.def.id) ?? new Set<number>();
    return h.spawns.map((s, i) => ({ s, i })).filter(({ s, i }) => !dead.has(i) && (!type || s.enemyDefId === type)).map(({ i }) => i);
  }

  /** Убить врагов (всех или count нужного типа). Опыт, лут трупа, событие kill. */
  fight(opts: { type?: string; count?: number; boss?: boolean; group?: string } = {}): void {
    const h = this.here!;
    let list = this.alive(opts.type);
    if (opts.group) list = list.filter((i) => h.spawns[i]!.groupId === opts.group);
    else if (opts.boss) list = list.filter((i) => h.spawns[i]!.groupId === BOSS_GROUP);
    else if (!opts.type) list = list.filter((i) => h.spawns[i]!.groupId !== BOSS_GROUP);
    const n = opts.count ?? list.length;
    expect(list.length, `${h.def.id}: врагов ${opts.type ?? ''} ≥ ${n}`).toBeGreaterThanOrEqual(n);
    const dead = this.killed.get(h.def.id) ?? new Set<number>();
    this.killed.set(h.def.id, dead);
    const groups = new Set<string>();
    const inv = this.game.player.inventory;
    for (const i of list.slice(0, n)) {
      const s = h.spawns[i]!;
      const e = getEnemyDef(s.enemyDefId);
      dead.add(i);
      groups.add(s.groupId);
      const before = this.c.xp;
      addXp(this.c, e.xp ?? 0);
      this.xpBy.combat += this.c.xp - before;
      const loot = rollLoot(e.lootTable ?? 'corpse_empty', new Rng(hashSeed(this.seed, 'corpse', h.def.id, i)), h.def.danger);
      inv.money += loot.money;
      this.moneyBy.corpses += loot.money;
      for (const st of loot.items) addItem(inv, st.defId, st.count);
      this.dropOverload();
      this.kills++;
      const b2 = this.c.xp;
      notify({ type: 'kill', enemyDefId: s.enemyDefId });
      this.xpBy.quests += this.c.xp - b2;
    }
    this.fights += groups.size;
    this.time.fights += groups.size * TIME.fightGroup;
  }

  /**
   * Зачистить локацию (кроме босса) и обыскать половину контейнеров. Скрытный персонаж
   * (Скрытность ≥ 50) обходит каждую вторую группу: стычки для него — по желанию.
   */
  clear(): void {
    const h = this.here!;
    const left = this.alive().filter((i) => h.spawns[i]!.groupId !== BOSS_GROUP);
    if (this.skill('stealth') >= 50) {
      const groups = [...new Set(left.map((i) => h.spawns[i]!.groupId))].filter((_, k) => k % 2 === 0);
      for (const g of groups) this.fight({ group: g });
    } else if (left.length) this.fight();
    this.scavenge();
  }

  estimateMinutes(): number {
    const enc = this.encounterRisk * 0.4 * TIME.encounterFight;
    return this.time.world + this.time.local + this.time.fights + this.time.dialogues + this.time.loot + enc;
  }
}

// ── Сценарии ────────────────────────────────────────────────────────

const runs: Run[] = [];
let active: Run | undefined;

function begin(seed: number, build: Build): Run {
  active?.dispose();
  const r = new Run(seed, build);
  active = r;
  runs.push(r);
  return r;
}

afterEach(() => {
  if (currentView()) endDialogue();
  active?.dispose();
  active = undefined;
  setStoryBridge(null);
  uninstallStoryReveals();
  clearGame();
  setWorldGenerator(null);
});

/** Общий пролог: стартовый лагерь, насос у Расти, переход в Колодец, Вик и вышка. */
function prologue(r: Run): void {
  // Обучение (m7-tutorial) пропускаем: «бывалый» получает обрез и сразу к делу.
  r.talk('mentor_rusty', 'Бывал. Сам разберусь.', 'Где я?', 'С чего мне начать?', 'Пойду я.');
  // Отказ, потом согласие: выдача квеста не должна сгорать после «Не сейчас».
  r.talk('mentor_rusty', 'Чем я могу помочь поселению?', 'Не сейчас.', 'Пойду я.');
  expect(questStatus('q_water_pump')).toBe('none');
  r.talk('mentor_rusty', 'Чем я могу помочь поселению?', 'Я схожу.', 'Пойду я.');
  expect(questStatus('q_water_pump')).toBe('active');
  expect(r.items('garage_key')).toBe(1);
  r.talk('villager_mila', 'Ты будто кого-то ждёшь', 'Не сейчас.', 'Бывай.');
  r.talk('villager_mila', 'Ты будто кого-то ждёшь', 'Найду.', 'Бывай.');
  r.talk('villager_bors', 'Помощь нужна?', 'Займусь.', 'Бывай.');
  expect(questStatus('q_missing_scav')).toBe('active');
  expect(questStatus('q_rat_nest')).toBe('active');
  for (const l of ['collapsed_mall', 'rat_cellar', 'old_garage']) expect(r.game.world.locations[l]?.discovered, `${l} на карте`).toBe(true);
  r.shop('trader_jay', 'пролог');
  r.moneyAt['пролог'] = r.money();
  r.travel(HUB_ID);
  for (const npc of ['elder_marta', 'radio_vik', 'scribe_ilya', 'broker_kos', 'guard_bogdan', 'medic_lena', 'farmer_gleb', 'kid_sanya', 'barkeep_zoya']) {
    const p = r.game.npcs.find((n) => n.npcId === npc && n.locationId === HUB_ID);
    expect(p, `${npc} в хабе`).toBeDefined();
    expect(handmadeNpcSpots('hub_well')[npc], `${npc} на своей метке`).toEqual({ x: p!.x, y: p!.y });
  }
  expect(r.game.world.locations.radio_tower!.discovered).toBe(false);
  r.talk('radio_vik', 'Что за сигнал', 'Тебе нужна помощь?', 'Не сейчас.', 'Бывай.');
  expect(questStatus('main_01_signal')).toBe('none');
  r.talk('radio_vik', 'Тебе нужна помощь?', 'Схожу на вышку.', 'Бывай.');
  expect(questStatus('main_01_signal')).toBe('active');
  expect(r.game.world.locations.radio_tower!.discovered, 'вышка открылась после выдачи main_01').toBe(true);
  expect(r.items('antenna_coil')).toBe(1);
}

/** Побочные квесты хаба: взять у всех. */
function takeSideQuests(r: Run): void {
  r.talk('guard_bogdan', 'не спал', 'Сделаю.', 'Бывай.');
  r.talk('medic_lena', 'озабоченно', 'Принесу.', 'Пойду.');
  r.talk('farmer_gleb', 'Что с посевами', 'Схожу', 'Пойду.');
  r.talk('barkeep_zoya', 'недовольна', 'Помогу.', 'Бывай.');
  for (const q of ['side_bogdan_night', 'side_lena_meds', 'side_gleb_crops', 'side_zoya_debt']) expect(questStatus(q), q).toBe('active');
  for (const l of ['side_north_pass', 'side_pharmacy', 'side_poison_spring', 'side_toll_road'])
    expect(r.game.world.locations[l]?.discovered, `${l} появилась на карте`).toBe(true);
}

/** Квесты жителей стартового лагеря: крысы (срок 5 дней) и пропавший мусорщик. */
function villagerQuests(r: Run, filinAlive: boolean): void {
  r.travel('rat_cellar');
  r.fight({ type: 'giant_rat', count: 4 });
  expect(getQuestState('q_rat_nest')?.stage).toBe('return');
  r.clear();
  r.travel('collapsed_mall');
  if (filinAlive) r.talk('scav_filin');
  else r.loot('filin_remains');
  r.clear();
  r.travel(START_ID);
  r.talk('villager_bors', 'Бывай.');
  expect(getQuestState('q_rat_nest')?.status).toBe('completed');
  r.talk('villager_mila', 'Бывай.');
  expect(getQuestState('q_missing_scav')?.outcome).toBe(filinAlive ? 'alive' : 'dead');
}

function towerReport(r: Run): void {
  r.travel(HUB_ID);
  r.talk('radio_vik', 'Антенна на месте.', 'Бывай.');
  expect(questStatus('main_01_signal')).toBe('completed');
  expect(questStatus('main_02_bunker')).toBe('active');
  expect(r.game.world.locations.signal_bunker!.discovered, 'бункер открылся после пеленга').toBe(true);
  r.shop('broker_kos', 'вышка');
  r.shop('medic_lena', 'вышка');
  r.moneyAt['вышка'] = r.money();
}

/**
 * Бункер: дверь, пульт охраны (`security` — выборы у пульта, если сборка умеет), зачистка, босс.
 * Шанс против босса — серия боёв этим персонажем: `pure` — целый босс, `chance` — с учётом пульта.
 */
function bunker(r: Run, door: () => void, security?: string[]): void {
  if (r.here?.def.id === HUB_ID) {
    r.shop('broker_kos', 'бункер');
    r.shop('medic_lena', 'бункер');
  }
  r.moneyAt['бункер'] = r.money();
  r.spentAt['бункер'] = r.moneyBy.spent;
  r.travel('signal_bunker');
  const boss = r.here!.spawns.filter((s) => s.groupId === BOSS_GROUP);
  expect(boss.map((s) => s.enemyDefId), 'босс в бункере').toEqual(['boss_signal_warden']);
  expect(r.reachable(boss[0]!.pos)).toBe(true);
  r.atBunker = r.snapshot();
  door();
  expect(questStatus('main_02_bunker')).toBe('completed');
  expect(questStatus('main_03_truth')).toBe('active');
  if (security) r.use('act1_bunker_security', ...security);
  r.clear();
  r.beforeBoss = r.snapshot();
  const off = !!getFlag('act1_warden_offline');
  const pure = r.bossChance(BOSS_FIGHTS, null);
  const chance = off ? 1 : r.bossHp !== undefined ? r.bossChance() : pure;
  r.boss = { chance, pure, mode: off ? 'отключён' : r.bossHp !== undefined ? 'ранен турелями' : 'бой' };
  if (off) expect(r.alive().filter((i) => r.here!.spawns[i]!.groupId === BOSS_GROUP), 'отключённого Стража нет на карте').toEqual([]);
  else r.fight({ boss: true });
  r.use('act1_bunker_note');
  expect(getFlag('clue_bunker_note')).toBe(true);
}

function confront(r: Run, ...picks: string[]): void {
  expect(getQuestState('main_03_truth')?.stage).toBe('confront');
  r.travel(HUB_ID);
  r.talk('elder_marta', ...picks);
  expect(questStatus('main_03_truth')).toBe('completed');
  expect(getFlag('act1_done')).toBe(true);
  r.moneyAt['финал'] = r.money();
}

function sideDone(): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const q of ['side_bogdan_night', 'side_lena_meds', 'side_gleb_crops', 'side_sanya_runaway', 'side_zoya_debt', 'side_zoya_still', 'q_water_pump'])
    out[q] = getQuestState(q)?.status === 'completed' ? getQuestState(q)?.outcome : getQuestState(q)?.status;
  return out;
}

// Говорун: вышка разговором, побочные квесты речью и боем, карта Ордена по обещанию, разоблачение.
function talkerPath(r: Run): void {
  prologue(r);
  takeSideQuests(r);
  r.talk('kid_sanya', 'Что ты слушаешь', 'Подумай про Колодец');
  expect(getQuestState('side_sanya_runaway')?.outcome).toBe('stayed');
  r.talk('barkeep_zoya', 'Что с долгом', 'Поторговаться');
  expect(getQuestState('side_zoya_debt')?.outcome).toBe('haggled');
  r.talk('barkeep_zoya', 'ещё что-то', 'Принесу.', 'Бывай.');

  r.travel('radio_tower');
  r.use('act1_tower_antenna', 'договориться', 'Поставить катушку Вика', 'Осмотреть железный ящик', 'Спуститься.');
  expect(getQuestState('main_01_signal')?.stage).toBe('report');
  r.clear();
  towerReport(r);

  r.talk('medic_lena', 'Где искать аптеку', 'Ржавые могут', 'Заплачу 80');
  expect(getQuestState('side_lena_meds')?.outcome).toBe('bought');

  r.travel('side_north_pass');
  r.fight({ type: 'raider_knife', count: 3 });
  expect(getQuestState('side_bogdan_night')?.outcome).toBe('raid_repelled');
  r.clear();

  r.travel('side_poison_spring');
  r.fight({ type: 'acid_beetle', count: 2 });
  r.clear();

  r.travel('side_cactus_flats');
  for (const id of ['cactus_1', 'cactus_2', 'cactus_3']) r.loot(id);
  r.clear();

  villagerQuests(r, true);
  r.talk('trader_jay', 'запчасти для насоса', 'По рукам.', 'В другой раз.');
  r.talk('villager_bors', 'Бывай.');
  expect(getQuestState('q_water_pump')?.outcome).toBe('rust_deal');

  r.travel(HUB_ID);
  r.talk('farmer_gleb', 'Пойду.');
  expect(getQuestState('side_gleb_crops')?.outcome).toBe('cleared');
  r.talk('barkeep_zoya', 'Бывай.');
  expect(getQuestState('side_zoya_still')?.outcome).toBe('delivered');

  r.talk('scribe_ilya', 'Что Орден знает о Голосе?', 'Мне нужна ключ-карта', 'Чего хочет Орден', 'Договорились', 'Не буду мешать.');
  r.talk('broker_kos', 'Где Ржавые держат торговлю?', 'Бывай.');
  expect(r.items('bunker_keycard')).toBe(1);
  r.travel('order_archive');
  r.use('act1_archive_plan');
  r.clear();
  // Последняя закупка перед бункером — у оружейника Ржавых.
  r.travel('rust_market');
  expect(r.here!.spawns, 'на рынке Ржавых не нападают').toEqual([]);
  r.shop('rust_gunsmith', 'бункер');

  bunker(r, () => r.use('act1_bunker_door', 'Вставить ключ-карту'));
  r.use('act1_bunker_core', 'Скопировать память', 'Уйти.');
  r.travel(HUB_ID);
  r.talk('scribe_ilya', 'память станции', 'Не буду мешать.');
  expect(getFlag('act1_order_got_data')).toBe(true);
  confront(r, 'поговорить о «Роднике»', 'Рассказать о капсулах', 'Разоблачить');
  expect(getFlag('act1_choice')).toBe('expose');
}

// Тень: прокрасться, расследования навыками, карта у Коса за 90, шантаж журналом.
function shadowPath(r: Run): void {
  prologue(r);
  takeSideQuests(r);
  r.talk('kid_sanya', 'Что ты слушаешь', 'Не моё дело.', 'Бывай.');
  expect(questStatus('side_sanya_runaway')).toBe('none');
  // Уговор без Красноречия проваливается, но квест стартует — дальше можно отпустить с рацией.
  r.talk('kid_sanya', 'Что ты слушаешь', 'Подумай про Колодец', 'Вот рация');
  expect(getQuestState('side_sanya_runaway')?.outcome).toBe('released');
  // Самогон берётся, пока долг ещё висит: кактусовые отмели — в том же походе.
  r.talk('barkeep_zoya', 'Пока я со сборщиком', 'Принесу.', 'Бывай.');
  expect(questStatus('side_zoya_still')).toBe('active');

  r.travel('radio_tower');
  r.use('act1_tower_antenna', 'Обойти лагерь', 'Поставить катушку Вика', 'Осмотреть железный ящик', 'Спуститься.');
  expect(getFlag('act1_tower_sneak')).toBe(true);
  r.clear();
  towerReport(r);

  r.travel('side_north_pass');
  r.use('gate_tracks');
  r.clear();
  r.travel('side_pharmacy');
  r.loot('pharmacy_safe');
  r.clear();
  r.travel('side_poison_spring');
  r.use('spring_source');
  r.clear();
  r.travel('side_cactus_flats');
  r.use('cactus_patch');
  expect(getQuestState('side_zoya_still')?.outcome).toBe('brewed');
  r.clear();
  r.travel('side_toll_road');
  r.fight({ type: 'raider_gunner', count: 2 });
  expect(getQuestState('side_zoya_debt')?.outcome).toBe('beaten');
  r.clear();
  r.travel('old_garage');
  r.loot('garage_pump_parts');
  r.clear();

  villagerQuests(r, false);
  r.talk('villager_bors', 'Бывай.');
  expect(getQuestState('q_water_pump')?.outcome).toBe('garage');

  r.travel(HUB_ID);
  r.talk('guard_bogdan', 'Я нашёл', 'отработает');
  expect(getQuestState('side_bogdan_night')?.outcome).toBe('culprit_spared');
  r.talk('medic_lena', 'Пойду.');
  expect(getQuestState('side_lena_meds')?.outcome).toBe('found');
  r.talk('farmer_gleb', 'Пойду.');
  expect(getQuestState('side_gleb_crops')?.outcome).toBe('channel');
  r.talk('broker_kos', 'Где Ржавые держат торговлю?', 'Мне нужна ключ-карта', 'Давай честно', 'Беру за 90', 'Бывай.');
  expect(r.items('bunker_keycard')).toBe(1);
  expect(r.game.world.locations.rust_market!.discovered).toBe(true);
  bunker(r, () => r.use('act1_bunker_door', 'Вставить ключ-карту'));
  r.use('act1_bunker_core', 'Уйти.');
  confront(r, 'поговорить о «Роднике»', 'журнал с вышки', 'Шантаж');
  expect(getFlag('act1_choice')).toBe('blackmail');
}

// Техник: бой у вышки, проводы Сани, насос руками, взлом двери, сговор.
function techPath(r: Run): void {
  prologue(r);
  takeSideQuests(r);
  r.talk('kid_sanya', 'Что ты слушаешь', 'схожу на холм');
  expect(getQuestState('side_sanya_runaway')?.stage).toBe('hill');
  r.talk('barkeep_zoya', 'Пока я со сборщиком', 'Принесу.', 'Бывай.');

  r.travel('radio_tower');
  r.use('act1_tower_antenna', 'Разобраться силой');
  expect(getFlag('act1_tower_hostile')).toBe(true);
  r.fight({ count: 3 });
  expect(getQuestState('main_01_signal')?.stage).toBe('fix');
  r.use('act1_tower_antenna', 'Поставить катушку Вика', 'Осмотреть железный ящик', 'Спуститься.');
  r.clear();
  towerReport(r);

  r.talk('guard_bogdan', 'Осмотреть засов');
  expect(getQuestState('side_bogdan_night')?.stage).toBe('culprit');
  r.talk('guard_bogdan', 'Я нашёл', 'Гнать');
  expect(getQuestState('side_bogdan_night')?.outcome).toBe('culprit_exposed');

  villagerQuests(r, true);
  r.travel('side_antenna_hill');
  r.use('hill_mast');
  r.clear();
  r.travel('side_pharmacy');
  r.loot('pharmacy_safe');
  r.clear();
  r.travel('side_poison_spring');
  r.use('spring_source');
  r.clear();
  r.travel('side_cactus_flats');
  for (const id of ['cactus_1', 'cactus_2', 'cactus_3']) r.loot(id);
  r.clear();

  r.travel(START_ID);
  r.use('old_pump_machine');
  expect(getQuestState('q_water_pump')?.outcome).toBe('repaired');

  r.travel(HUB_ID);
  r.talk('kid_sanya', 'Я вернулся', 'Сказать правду');
  expect(getQuestState('side_sanya_runaway')?.outcome).toBe('told_truth');
  r.talk('medic_lena', 'Пойду.');
  r.talk('farmer_gleb', 'Пойду.');
  expect(getQuestState('side_gleb_crops')?.outcome).toBe('filter');
  r.talk('barkeep_zoya', 'Что с долгом', 'Заплатить');
  expect(getQuestState('side_zoya_debt')?.outcome).toBe('paid');
  r.talk('barkeep_zoya', 'Бывай.');
  expect(getQuestState('side_zoya_still')?.outcome).toBe('delivered');

  bunker(r, () => r.use('act1_bunker_door', 'Вскрыть панель'), ['режим обслуживания']);
  expect(getFlag('main_02_bunker_outcome')).toBe('hack');
  expect(getFlag('act1_warden_offline')).toBe(true);
  r.use('act1_bunker_core', 'Выключить передатчик', 'Проверить ближайшую капсулу', 'Уйти.');
  confront(r, 'поговорить о «Роднике»', 'Рассказать о капсулах', 'Сговор');
  expect(getFlag('act1_choice')).toBe('conspire');
}

// Боец: откуп жетонами, угроза Косу, проваленный взлом → карта, припугнуть сборщика.
function brutePath(r: Run): void {
  prologue(r);
  r.talk('barkeep_zoya', 'недовольна', 'Помогу.', 'Бывай.');
  r.talk('guard_bogdan', 'не спал', 'Сделаю.', 'Бывай.');
  r.travel('radio_tower');
  r.use('act1_tower_antenna', 'тридцать жетонов', 'Поставить катушку Вика', 'Спуститься.');
  r.clear();
  towerReport(r);
  r.talk('barkeep_zoya', 'Что с долгом', 'Припугнуть');
  expect(getQuestState('side_zoya_debt')?.outcome).toBe('scared');
  r.travel('side_north_pass');
  r.fight({ type: 'raider_knife', count: 3 });
  r.clear();
  r.travel('signal_bunker');
  r.use('act1_bunker_door', 'Вскрыть панель');
  expect(getFlag('act1_door_burned')).toBe(true);
  expect(questStatus('main_02_bunker')).toBe('active');
  r.travel(HUB_ID);
  r.talk('broker_kos', 'Мне нужна ключ-карта', 'разнесу твой прилавок', 'Бывай.');
  expect(getRep('rust')).toBeLessThan(0);
  bunker(r, () => {
    // Сгоревший замок поднял тревогу: у входа ждёт волна охраны.
    expect(getFlag('act1_bunker_alarm')).toBe(true);
    expect(r.here!.spawns.filter((s) => s.groupId === ALARM_GROUP).map((s) => s.enemyDefId)).toEqual(STORY_ALARMS.signal_bunker!.enemies);
    r.fight({ group: ALARM_GROUP });
    r.use('act1_bunker_door', 'Вставить ключ-карту');
  }, ['Перекинуть провода']);
  expect(getFlag('main_02_bunker_outcome')).toBe('rust');
  expect(getFlag('act1_turrets_turned')).toBe(true);
  r.use('act1_bunker_core', 'Уйти.');
  confront(r, 'поговорить о «Роднике»', 'Рассказать о капсулах', 'Разоблачить');
}

// ── Тесты ───────────────────────────────────────────────────────────

describe('мир акта 1 на разных сидах', () => {
  for (const seed of SEEDS) {
    it(`сид ${seed}: сюжетные локации достижимы, NPC хаба на метках`, () => {
      const w = generateWorld(seed);
      const reach = reachableFrom(w, w.px, w.py);
      for (const id of [HUB_ID, ...STORY_LOCATION_IDS]) {
        const l = w.locations[id]!;
        expect(reach[cellIndex(w, l.wx, l.wy)], `${id} достижима`).toBe(1);
      }
      expect(w.locations[HUB_ID]!.discovered).toBe(true);
      for (const id of STORY_LOCATION_IDS) expect(w.locations[id]!.discovered, `${id} скрыта до сюжета`).toBe(false);
    });
  }
});

const PATHS: [string, Build, (r: Run) => void, number[]][] = [
  ['talker', BUILDS.talker!, talkerPath, SEEDS],
  ['shadow', BUILDS.shadow!, shadowPath, SEEDS],
  ['tech', BUILDS.tech!, techPath, SEEDS],
  ['brute', BUILDS.brute!, brutePath, [SEEDS[0]!]],
];

describe('прохождение акта 1', () => {
  for (const [key, build, path, seeds] of PATHS)
    for (const seed of seeds)
      it(`${build.name}, сид ${seed}`, () => {
        const r = begin(seed, build);
        path(r);
        const at = r.atBunker!;
        const where = `${build.name}, сид ${seed}`;
        expect(at.level, `${where}: уровень у бункера`).toBeGreaterThanOrEqual(GOALS.levelAtBunker.min);
        expect(at.level, `${where}: уровень у бункера`).toBeLessThanOrEqual(GOALS.levelAtBunker.max);
        expect(r.boss!.chance, `${where}: шанс против босса (${r.boss!.mode})`).toBeGreaterThanOrEqual(GOALS.bossChance);
        expect(r.moneyAt['бункер']! + r.spentBy('бункер'), `${where}: заработано к бункеру`).toBeGreaterThanOrEqual(GOALS.earnedByBunker);
        expect(r.moneyAt['бункер'], `${where}: не потрачено у бункера`).toBeLessThanOrEqual(GOALS.moneyAtBunker);
        const min = r.estimateMinutes();
        const lim = key === 'brute' ? GOALS.storyMinutes : GOALS.fullMinutes;
        expect(min, `${where}: длительность, мин`).toBeGreaterThanOrEqual(lim.min);
        expect(min, `${where}: длительность, мин`).toBeLessThanOrEqual(lim.max);
        if (key !== 'brute') {
          const sides = sideDone();
          for (const [q, o] of Object.entries(sides)) {
            if (q === 'q_water_pump' || key !== 'brute') expect(getQuestState(q)?.status, `${q}: ${o}`).toBe('completed');
          }
          r.log.push(JSON.stringify(sides));
        }
      }, 60_000);
});

/** Цели баланса M7 (spec 18, M6–M7): уровень у бункера, шанс против босса, деньги, длительность. */
const GOALS = {
  /** Уровень на входе в бункер: сюжетный путь — от 3, с побочками — не выше 4. */
  levelAtBunker: { min: 3, max: 4 },
  /** Шанс победы над боссом (с учётом пульта охраны) у каждого пути. */
  bossChance: 0.5,
  /** Полное прохождение с побочками, минуты: каждый прогон и среднее по всем (≈ 2.5–3 ч). */
  fullMinutes: { min: 150, max: 195, mean: 185 },
  /** Только сюжет. */
  storyMinutes: { min: 80, max: 130 },
  /** К бункеру заработано (осталось + потрачено) не меньше — хватает на броню и лечение. */
  earnedByBunker: 350,
  /** Не потрачено у входа в бункер — не больше: деньгам есть куда уйти. */
  moneyAtBunker: 900,
};

afterAll(() => {
  const rows = runs
    .filter((r) => r.atBunker)
    .map((r) => {
      const p = r.atBunker!;
      const b = r.boss;
      return `${r.build.name.padEnd(46)} сид ${String(r.seed).padEnd(6)} ур ${p.level} xp ${String(p.xp).padEnd(5)} (квесты ${p.xpBy.quests}, бой ${p.xpBy.combat}) жетоны ${String(p.money).padEnd(4)} оружие ${p.best.padEnd(14)} | перед боссом ур ${r.beforeBoss?.level}, босс ${b ? `${Math.round(b.chance * 100)} % (${b.mode}; бой с целым ${Math.round(b.pure * 100)} %)` : '-'} | итог ур ${r.c.level}, боёв ${r.fights}, убито ${r.kills}, диалогов ${r.dialogues}, клеток ${r.worldCells}, ≈${Math.round(r.estimateMinutes())} мин [мир ${r.time.world.toFixed(0)} лок ${r.time.local.toFixed(0)} бой ${r.time.fights.toFixed(0)} диал ${r.time.dialogues.toFixed(0)} лут ${r.time.loot.toFixed(0)} встр ${(r.encounterRisk * 0.4 * TIME.encounterFight).toFixed(0)}]`;
    });
  if (rows.length) console.log(`[act1] прогрессия на входе в бункер, босс и итог прохождения\n${rows.join('\n')}`);
  const eco = runs
    .filter((r) => r.atBunker)
    .map((r) => {
      const m = r.moneyBy;
      const at = Object.entries(r.moneyAt).map(([k, v]) => `${k} ${v}`).join(', ');
      const visits = r.shopVisits.map((v) => `${v.npc}@${v.stage}: ${[v.affordable.join('+'), v.wanted.filter((w) => !v.affordable.includes(w)).map((w) => `нет денег: ${w}`).join('+')].filter(Boolean).join(' ') || '(нечего брать)'}`).join('; ');
      return `${r.build.name.slice(0, 28).padEnd(28)} сид ${String(r.seed).padEnd(6)} доход: квесты ${m.quests}, контейнеры ${m.containers}, трупы ${m.corpses}, продажа ${m.sold}; потрачено ${m.spent} | ${at}\n    куплено: ${r.bought.join(', ') || '—'}\n    визиты: ${visits}`;
    });
  if (eco.length) console.log(`[act1-economy] деньги по источникам, на вехах и покупки\n${eco.join('\n')}`);
});

describe('итог прохождений', () => {
  it('средняя длительность полного прохождения ≈ 2.5–3 ч', () => {
    const full = runs.filter((r) => r.atBunker && r.build !== BUILDS.brute);
    if (full.length < 3) return; // запущен отдельный прогон (-t)
    const mean = full.reduce((s, r) => s + r.estimateMinutes(), 0) / full.length;
    expect(mean).toBeGreaterThanOrEqual(GOALS.fullMinutes.min);
    expect(mean).toBeLessThanOrEqual(GOALS.fullMinutes.mean);
  });
});

// ── Квесты: выдача и выполнимость целей (статически) ───────────────

interface NodeFs {
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string, opts: { recursive: true }): string[];
}
const fsName = 'node:fs';
const fs = (await import(/* @vite-ignore */ fsName)) as NodeFs;
const STORY_DIR = new URL('../content/story/', import.meta.url).pathname;
const inkSource = fs
  .readdirSync(STORY_DIR, { recursive: true })
  .filter((f) => f.endsWith('.ink') && !f.startsWith('en/'))
  .map((f) => fs.readFileSync(STORY_DIR + f, 'utf8'))
  .join('\n');

describe('квесты акта 1: выдача и цели', () => {
  const defs = manualQuestDefs();
  const effects = (d: QuestDef) => [
    ...(d.onStart ?? []),
    ...(d.onComplete ?? []),
    ...Object.values(d.outcomes ?? {}).flatMap((o) => o.effects ?? []),
    ...d.stages.flatMap((s) => s.onEnter ?? []),
  ];
  const allEffects = defs.flatMap(effects);
  // Главы 2–10: флаги отрядов и боссов, предметы в точках — из content/world/zones.json.
  const zoneLocs = allZoneStoryLocations();
  // Флаг с собранным именем: set_flag("ch3_way_" + way, true).
  const inkPrefixes = [...inkSource.matchAll(/set_flag\("(\w{5,})" \+/g)].map((m) => m[1]!);
  // ch8_tower_clear ставит сценарий карты (src/world/scenarios.ts, onWin).
  const zoneFlags = new Set([...zoneLocs.flatMap((l) => [l.boss?.deadFlag, ...(l.forces ?? []).map((f) => f.clearedFlag)]), 'ch8_tower_clear']);

  for (const d of defs)
    it(`${d.id}: кто-то выдаёт, все цели выполнимы`, () => {
      const started = inkSource.includes(`start_quest("${d.id}")`) || allEffects.some((e) => e.type === 'startQuest' && e.quest === d.id) || !!d.autoStart;
      expect(started, `${d.id}: нет start_quest в ink и startQuest в квестах`).toBe(true);
      const locs = new Set([...Object.keys(d.locations ?? {}), HUB_ID, START_ID, ...STORY_LOCATION_IDS]);
      for (const s of d.stages)
        for (const o of s.objectives) {
          const where = `${d.id}/${s.id}/${o.id}`;
          if (o.type === 'flag')
            expect(
              inkSource.includes(`set_flag("${o.flag}"`) || new RegExp(`VAR ${o.flag}\\b`).test(inkSource) || allEffects.some((e) => e.type === 'flag' && e.flag === o.flag) || zoneFlags.has(o.flag) || inkPrefixes.some((p) => o.flag.startsWith(p)),
              `${where}: флаг ${o.flag} никто не ставит`,
            ).toBe(true);
          if (o.type === 'talk') expect(findNpcDef(o.npc), `${where}: NPC ${o.npc}`).toBeDefined();
          if (o.type === 'fetch') {
            const inBox = defs.some((q) => Object.values(q.locations ?? {}).some((l) => (l.pois ?? []).some((p) => p.itemId === o.item)));
            const inZone = zoneLocs.some((l) => (l.pois ?? []).some((p) => p.itemId === o.item));
            const fromInk = inkSource.includes(`give_item("${o.item}"`);
            expect(inBox || inZone || fromInk, `${where}: ${o.item} негде взять`).toBe(true);
            if (o.deliverTo) expect(findNpcDef(o.deliverTo), `${where}: получатель ${o.deliverTo}`).toBeDefined();
          }
          if (o.type === 'skill') {
            const poi = Object.values(d.locations ?? {}).flatMap((l) => l.pois ?? []).find((p) => p.id === o.target);
            expect(poi?.type, `${where}: объект ${o.target} в локациях квеста`).toBe('object');
          }
          if (o.type === 'goto' || (o.type === 'kill' && o.location)) expect(locs.has(o.location!), `${where}: локация ${o.location}`).toBe(true);
          if (o.type === 'kill' && o.enemyType) expect(() => getEnemyDef(o.enemyType!), `${where}: враг ${o.enemyType}`).not.toThrow();
        }
    });

  it('объект с двумя проверками (источник у Глеба): карта берёт ту, что проходит', () => {
    begin(SEEDS[0]!, BUILDS.shadow!);
    startQuest('side_gleb_crops');
    notify({ type: 'enterLocation', locationId: 'side_poison_spring' });
    expect(poiSkills('spring_source').map((c) => c.skill).sort()).toEqual(['medicine', 'survival']);
    const pick = pickPoiCheck('spring_source', (sk) => (sk === 'survival' ? 48 : 20));
    expect(pick).toMatchObject({ skill: 'survival', ok: true });
    const fail = pickPoiCheck('spring_source', (sk) => (sk === 'medicine' ? 45 : 10));
    expect(fail).toMatchObject({ skill: 'medicine', ok: false });
  });
});

describe('отказ от квеста не сжигает выдачу', () => {
  const offers: [string, string, string, string, string, string][] = [
    [START_ID, 'mentor_rusty', 'Чем я могу помочь поселению?', 'Не сейчас.', 'Я схожу.', 'q_water_pump'],
    [START_ID, 'villager_mila', 'Ты будто кого-то ждёшь', 'Не сейчас.', 'Найду.', 'q_missing_scav'],
    [START_ID, 'villager_bors', 'Помощь нужна?', 'Не сейчас.', 'Займусь.', 'q_rat_nest'],
    [HUB_ID, 'radio_vik', 'Тебе нужна помощь?', 'Не сейчас.', 'Схожу на вышку.', 'main_01_signal'],
    [HUB_ID, 'guard_bogdan', 'не спал', 'Не моя ночь.', 'Сделаю.', 'side_bogdan_night'],
    [HUB_ID, 'medic_lena', 'озабоченно', 'Сейчас не могу.', 'Принесу.', 'side_lena_meds'],
    [HUB_ID, 'farmer_gleb', 'Что с посевами', 'Сам разбирайся.', 'Схожу', 'side_gleb_crops'],
    [HUB_ID, 'barkeep_zoya', 'недовольна', 'Сама разбирайся.', 'Помогу.', 'side_zoya_debt'],
    [HUB_ID, 'kid_sanya', 'Что ты слушаешь', 'Не моё дело.', 'схожу на холм', 'side_sanya_runaway'],
  ];
  for (const [loc, npc, offer, refuse, accept, quest] of offers)
    it(`${npc}: «${refuse}», потом «${accept}»`, () => {
      const r = begin(SEEDS[2]!, BUILDS.brute!);
      if (loc !== START_ID) r.travel(loc);
      // Первый разговор с Расти — вопрос об обучении (m7-tutorial): пропускаем.
      if (npc === 'mentor_rusty') r.talk(npc, 'Бывал. Сам разберусь.', 'Пойду я.');
      r.talk(npc, offer, refuse);
      expect(questStatus(quest)).toBe('none');
      r.talk(npc, offer, refuse);
      r.talk(npc, offer, accept);
      expect(questStatus(quest)).toBe('active');
    });
});

// ── Диалоги без тупиков: случайные прогулки по всем NPC ────────────

const TALKERS = [
  'mentor_rusty', 'trader_jay', 'villager_mila', 'villager_bors', 'villager_kesha',
  'elder_marta', 'radio_vik', 'scribe_ilya', 'broker_kos', 'guard_bogdan', 'medic_lena', 'farmer_gleb', 'kid_sanya', 'barkeep_zoya',
];
const OBJECT_KNOTS = ['act1_tower_antenna', 'act1_bunker_door', 'act1_bunker_security', 'act1_bunker_note', 'act1_bunker_core', 'act1_archive_plan'];

/** Случайная прогулка по разговору: ни ошибок ink, ни экранов, где нечего выбрать. */
function walk(knot: string, npcId: string | undefined, rng: Rng, maxSteps = 40): string | undefined {
  let v = startDialogue(knot, npcId);
  for (let step = 0; step < maxSteps && !v.ended; step++) {
    const open = v.choices.filter((c) => !c.disabled);
    if (open.length === 0) return `${knot}: все варианты закрыты: ${v.choices.map((c) => c.text).join(' | ')}`;
    v = choose(open[rng.int(0, open.length - 1)]!.index);
  }
  endDialogue();
  return undefined;
}

describe('диалоги акта 1: варианты не ведут в никуда', () => {
  const stages: [string, Build, (r: Run) => void][] = [
    ['новая игра', BUILDS.brute!, () => {}],
    ['после пролога', BUILDS.talker!, (r) => prologue(r)],
    ['середина: квесты взяты', BUILDS.tech!, (r) => { prologue(r); takeSideQuests(r); }],
    ['после акта', BUILDS.shadow!, (r) => shadowPath(r)],
  ];
  for (const [label, build, setup] of stages)
    it(`${label}: 25 прогулок по каждому NPC и объекту`, () => {
      const r = begin(SEEDS[1]!, build);
      setup(r);
      const snap = structuredClone(getGame());
      const problems: string[] = [];
      const rng = new Rng(hashSeed('walk', label));
      for (const knot of [...TALKERS, ...OBJECT_KNOTS]) {
        const npc = TALKERS.includes(knot) ? findNpcDef(knot) : undefined;
        for (let i = 0; i < 25; i++) {
          // Новый объект игры → история ink грузится из его inkState (посещения, одноразовые варианты).
          setGame(structuredClone(snap));
          try {
            const err = walk(npc?.dialogue ?? knot, npc?.id, rng);
            if (err) problems.push(err);
          } catch (e) {
            problems.push(`${knot}: ${(e as Error).message}`);
            if (currentView()) endDialogue();
          }
        }
      }
      expect([...new Set(problems)]).toEqual([]);
    }, 120_000);
});
