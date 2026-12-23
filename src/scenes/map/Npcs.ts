/**
 * NPC на локальной карте (spec 9, M4): спрайты из листа CobraLad, видны в поле зрения, лёгкое
 * покачивание (один общий таймер, без твина на каждого), подпись имени, когда игрок рядом.
 * Клетка NPC непроходима для пути игрока и брожения врагов.
 *
 * Разговор: `scene.launch('Dialogue', { npcId, knot })` (m4-story) → после `dialogueEnded`
 * квестам уходит `{ type: 'talk', npcId }`. Без диалога или окна диалога — реплика в лог.
 * Торговля — окно `Trade`, доска объявлений — окно `Board`.
 * Нападение превращает NPC во врага `combatAs` (в списке врагов карты), а его фракцию — во враждебную.
 */
import Phaser from 'phaser';
import { hashSeed, Rng } from '../../core/rng';
import { addRep, getFlag, getGame, hasGame, locationDiff, setFlag } from '../../model/game';
import type { NpcPlacement } from '../../model/gameState';
import { findNpcDef, type NpcContentDef } from '../../npcs/content';
import { ensurePlacements, npcGone, START_LOCATION } from '../../npcs/placement';
import { campSpots } from '../../worldgen/camp';
import { notifyQuests } from '../../npcs/questLink';
import { npcSprite } from '../../npcs/sprites';
import { canAffordPeace, makePeace, PEACE_PRICE, peaceOffered } from '../../npcs/peace';
import { tradeRefused } from '../../npcs/prices';
import { notifyPlayerChanged } from '../../model/session';
import { findPath } from '../../rules/pathfinding';
import { storyEvents } from '../../story/events';
import { hasKnot } from '../../story';
import { combatEvents } from '../../ui/combatEvents';
import { log } from '../../ui/events';
import type { NpcMenuAction, NpcMenuData } from '../../ui/trade/NpcMenuScene';
import { t, tRecord } from '../../core/i18n';
import { isWalkable, type MapData, type Point } from '../../worldgen/types';
import { cellCenter } from './CombatFx';
import { enemyFromSpawn } from './combatApi';
import type { MapEnemies, MapEnemy } from './Enemies';
import type { FogOfWar } from './FogOfWar';
import { storyNpcKnot } from '../../world/zones';
import { ensureSheetSprite } from './tileset';

export const DIALOGUE_SCENE = 'Dialogue';
export const TRADE_SCENE = 'Trade';
export const BOARD_SCENE = 'Board';
export const NPC_MENU_SCENE = 'NpcMenu';

/** Окна NPC поверх карты: пока открыто любое, карта не реагирует на ввод. */
export const NPC_OVERLAYS = [DIALOGUE_SCENE, TRADE_SCENE, BOARD_SCENE, NPC_MENU_SCENE] as const;

/** Подпись имени видна на этом расстоянии (клетки, Чебышёв). */
const LABEL_RANGE = 4;
/** Насколько ухудшается репутация фракции за нападение: сразу ниже порога торговли. */
const ATTACK_REP_PENALTY = 60;
/** Флаг «NPC стал врагом» — при следующем входе он сразу враг. */
export const hostileFlag = (npcId: string): string => `npcHostile:${npcId}`;
/** groupId врага, в которого превратился NPC. */
export const NPC_GROUP_PREFIX = 'npc:';

export interface MapNpc {
  def: NpcContentDef;
  place: NpcPlacement;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  /** Фаза покачивания, чтобы NPC не качались в такт. */
  phase: number;
  baseY: number;
}

export interface NpcsHost {
  readonly map: MapData;
  readonly locationId: string;
  readonly enemies: MapEnemies;
  /** Клетку нельзя занять NPC при размещении (контейнеры, враги). */
  blocked?(x: number, y: number): boolean;
  /** Клетка игрока (для подписей и пути). */
  playerCell(): Point;
  /** Начать бой с врагом (вне боя). */
  attack(enemy: MapEnemy): void;
  /** Идёт ли бой. */
  inCombat(): boolean;
  /** Пересчитать видимость (после превращения NPC во врага). */
  refreshFov(): void;
}

export class MapNpcs {
  readonly list: MapNpc[] = [];
  private readonly offs: (() => void)[] = [];
  private bobTime = 0;
  /** С кем сейчас идёт разговор (для talk после закрытия окна диалога). */
  private talkingTo?: string;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: NpcsHost,
    private readonly depth: number,
  ) {
    if (!hasGame()) return;
    const game = getGame();
    const spots = host.map.kind === 'camp' ? campSpots(host.map) : [];
    const placements = ensurePlacements(game, host.locationId, host.map, spots, host.blocked);
    for (const place of placements) {
      const def = findNpcDef(place.npcId);
      if (!def) continue;
      if (getFlag(hostileFlag(def.id)) === true && def.combatAs) {
        this.toEnemy(def, place, true);
        continue;
      }
      this.list.push(this.makeSprite(def, place));
    }

    // Связь с окном диалога (m4-story): конец разговора → квесты; торговля и бой из ink.
    this.offs.push(
      storyEvents.on('dialogueEnded', (ref) => {
        const npcId = ref.npcId ?? this.talkingTo;
        this.talkingTo = undefined;
        if (npcId && this.byId(npcId)) notifyQuests({ type: 'talk', npcId, knot: ref.knot, deliver: false });
        this.dropGone();
      }),
      storyEvents.on('tradeRequested', ({ npcId }) => {
        const npc = this.byId(npcId);
        if (npc) this.trade(npc);
      }),
      storyEvents.on('combatRequested', ({ npcId }) => {
        const npc = npcId ? this.byId(npcId) : undefined;
        if (npc) this.attack(npc, true);
      }),
      combatEvents.on('combatEnd', () => this.afterCombat()),
    );
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.bob, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  private makeSprite(def: NpcContentDef, place: NpcPlacement): MapNpc {
    const tex = ensureSheetSprite(this.scene, `map-${def.sprite}`, npcSprite(def.sprite), def.kind === 'board' ? '#6a5a40' : '#4a7a5a');
    const p = cellCenter(place);
    const sprite = this.scene.add.image(p.x, p.y, tex).setDepth(this.depth).setVisible(false);
    const label = this.scene.add
      .text(p.x, p.y - 9, def.name, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '6px',
        fontStyle: 'bold',
        color: def.kind === 'board' ? '#ffd890' : '#d8f0c0',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 1)
      .setResolution(8)
      .setDepth(this.depth + 0.05)
      .setVisible(false);
    const phase = new Rng(hashSeed(def.id)).next() * Math.PI * 2;
    return { def, place, sprite, label, phase, baseY: p.y };
  }

  /** Лёгкое покачивание: смещение на полпикселя арта, только видимым и только людям. */
  private bob(_t: number, delta: number): void {
    this.bobTime += delta;
    for (const n of this.list) {
      if (!n.sprite.visible || n.def.kind === 'board') continue;
      const s = Math.sin(this.bobTime / 520 + n.phase);
      n.sprite.y = n.baseY - (s > 0.3 ? 0.5 : 0);
    }
  }

  /** Кто по сюжету ушёл (условие `when` в zones.json стало ложным) — исчезает сразу после разговора. */
  private dropGone(): void {
    if (!hasGame()) return;
    const g = getGame();
    for (const n of this.list.filter((x) => npcGone(x.def.id, this.host.locationId, g.flags))) {
      this.list.splice(this.list.indexOf(n), 1);
      n.sprite.destroy();
      n.label.destroy();
      g.npcs = g.npcs.filter((p) => p !== n.place);
    }
  }

  byId(npcId: string): MapNpc | undefined {
    return this.list.find((n) => n.def.id === npcId);
  }

  at(p: Point): MapNpc | undefined {
    return this.list.find((n) => n.place.x === p.x && n.place.y === p.y);
  }

  occupied(x: number, y: number): boolean {
    return this.list.some((n) => n.place.x === x && n.place.y === y);
  }

  /** Видимость по туману и подписи по близости к игроку. */
  updateVisibility(fog: FogOfWar, player: Point): void {
    for (const n of this.list) {
      const vis = fog.isVisible(n.place.x, n.place.y);
      n.sprite.setVisible(vis);
      const near = Math.max(Math.abs(n.place.x - player.x), Math.abs(n.place.y - player.y)) <= LABEL_RANGE;
      n.label.setVisible(vis && near);
    }
  }

  /** Игрок может говорить с NPC: стоит рядом (8 направлений). */
  isNear(n: MapNpc, p: Point): boolean {
    return Math.max(Math.abs(n.place.x - p.x), Math.abs(n.place.y - p.y)) <= 1;
  }

  /** Путь к ближайшей свободной клетке рядом с NPC; null — не подойти. */
  pathTo(n: MapNpc, from: Point, passable: (x: number, y: number) => boolean): { path: Point[]; goal: Point } | null {
    if (this.isNear(n, from)) return { path: [], goal: from };
    const map = this.host.map;
    let best: { path: Point[]; goal: Point } | null = null;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = n.place.x + dx;
        const y = n.place.y + dy;
        if ((!dx && !dy) || !isWalkable(map, x, y) || !passable(x, y)) continue;
        const path = findPath(map, from, { x, y }, { passable });
        if (path && (!best || path.length < best.path.length)) best = { path, goal: { x, y } };
      }
    return best;
  }

  /** Повернуть спрайт NPC к игроку. */
  face(n: MapNpc, player: Point): void {
    if (player.x !== n.place.x) n.sprite.setFlipX(player.x < n.place.x);
  }

  // ── Действия ─────────────────────────────────────────────────────

  /** Основное действие по тапу: доска — объявления, человек — разговор. */
  interact(n: MapNpc): void {
    if (n.def.kind === 'board') return this.openBoard(n);
    this.talk(n);
  }

  talk(n: MapNpc): void {
    const knot = storyNpcKnot(this.host.locationId, n.def.id) ?? n.def.dialogue;
    // Узла ещё нет в ink (сюжет пишется) — реплика в лог, как без диалога.
    if (knot && hasKnot(knot) && this.scene.scene.manager.getScene(DIALOGUE_SCENE)) {
      this.talkingTo = n.def.id;
      this.scene.scene.launch(DIALOGUE_SCENE, { npcId: n.def.id, knot });
      return;
    }
    this.say(n);
    notifyQuests({ type: 'talk', npcId: n.def.id });
    // Торговец без диалога (Мирон с дороги, Скоба с рынка): тап — сразу к товару.
    if (this.canTrade(n)) this.trade(n);
  }

  /** Реплика в лог: по очереди из списка, чтобы повторный тап говорил другое. */
  say(n: MapNpc): void {
    const lines = n.def.lines ?? [];
    if (lines.length === 0) {
      log(t('npc.log.silent', { name: n.def.name }));
      return;
    }
    const key = `npcLine:${n.def.id}`;
    const i = Number(getFlag(key) ?? 0) || 0;
    log(`${n.def.name}: «${lines[i % lines.length]}»`);
    setFlag(key, (i + 1) % lines.length);
  }

  /**
   * Меню долгого тапа: что можно сделать с NPC. `go` — подойти к NPC и выполнить действие
   * (нападение — сразу, без подхода).
   */
  openMenu(n: MapNpc, go: (act: (n: MapNpc) => void) => void): void {
    const actions: NpcMenuAction[] = [];
    if (n.def.kind === 'board') actions.push({ label: t('npc.read'), run: () => go((x) => this.openBoard(x)) });
    else actions.push({ label: t('npc.talk'), run: () => go((x) => this.talk(x)) });
    if (this.canTrade(n)) actions.push({ label: t('npc.trade'), run: () => go((x) => this.trade(x)) });
    if (this.canAttack(n)) actions.push({ label: t('npc.attack'), run: () => this.attack(n), danger: true });
    const data: NpcMenuData = { title: n.def.name, subtitle: n.def.title, actions };
    if (this.scene.scene.manager.getScene(NPC_MENU_SCENE)) this.scene.scene.launch(NPC_MENU_SCENE, data);
    else go((x) => this.interact(x));
  }

  canTrade(n: MapNpc): boolean {
    return !!n.def.trader;
  }

  trade(n: MapNpc): void {
    if (!n.def.trader) return;
    const rep = getGame().factions[n.def.faction] ?? 0;
    if (tradeRefused(rep)) {
      this.refuseTrade(n, rep);
      return;
    }
    if (!this.scene.scene.manager.getScene(TRADE_SCENE)) return;
    this.scene.scene.launch(TRADE_SCENE, { npcId: n.def.id });
  }

  /** Отказ торговать: назвать причину, а Ржавые готовы взять отступные. */
  private refuseTrade(n: MapNpc, rep: number): void {
    const args = { name: n.def.name, faction: factionName(n.def.faction), rep, price: PEACE_PRICE };
    if (!peaceOffered(n.def.faction)) {
      log(t('npc.log.refuseTrade', args));
      return;
    }
    log(t(canAffordPeace() ? 'npc.log.peaceOffer' : 'npc.log.peacePoor', args));
    if (!canAffordPeace() || !this.scene.scene.manager.getScene(NPC_MENU_SCENE)) return;
    const pay = (): void => {
      if (!makePeace(n.def.faction)) return;
      log(t('npc.log.peaceDone', args));
      notifyPlayerChanged();
      this.trade(n);
    };
    const data: NpcMenuData = { title: n.def.name, subtitle: t('npc.peace.title', args), actions: [{ label: t('npc.peace.pay', args), run: pay }] };
    this.scene.scene.launch(NPC_MENU_SCENE, data);
  }

  openBoard(n: MapNpc): void {
    if (!this.scene.scene.manager.getScene(BOARD_SCENE)) {
      log(t('npc.log.boardEmpty'));
      return;
    }
    this.scene.scene.launch(BOARD_SCENE, { npcId: n.def.id });
  }

  canAttack(n: MapNpc): boolean {
    return n.def.kind === 'person' && !n.def.essential && !!n.def.combatAs;
  }

  /**
   * Нападение: NPC становится врагом `combatAs` с тем же именем и спрайтом, фракция — враждебной.
   * Вне боя сразу начинается бой; в бою враг вступит в него по обычным правилам (заметил игрока).
   */
  attack(n: MapNpc, fromDialogue = false): void {
    if (!this.canAttack(n)) {
      log(t(n.def.essential ? 'npc.log.essential' : 'npc.log.pointless', { name: n.def.name }));
      return;
    }
    this.list.splice(this.list.indexOf(n), 1);
    n.sprite.destroy();
    n.label.destroy();
    setFlag(hostileFlag(n.def.id), true);
    const rep = addRep(n.def.faction, -ATTACK_REP_PENALTY);
    if (!fromDialogue) log(t('npc.log.hostile', { name: n.def.name }));
    if (rep <= -50) log(t('npc.log.factionHostile', { faction: factionName(n.def.faction) }));
    const enemy = this.toEnemy(n.def, n.place, false);
    this.host.refreshFov();
    if (enemy && !this.host.inCombat()) this.host.attack(enemy);
  }

  /** Создать врага из NPC и добавить в список врагов карты. */
  private toEnemy(def: NpcContentDef, place: NpcPlacement, atLoad: boolean): MapEnemy | undefined {
    if (!def.combatAs) return undefined;
    let c;
    try {
      c = enemyFromSpawn(def.combatAs, place, `npc-${def.id}`);
    } catch (e) {
      console.warn('Не удалось превратить NPC во врага', def.id, e);
      return undefined;
    }
    c.name = def.name;
    c.aware = !atLoad;
    const tex = ensureSheetSprite(this.scene, `map-${def.sprite}`, npcSprite(def.sprite));
    const p = cellCenter(place);
    // Тот же слой, что у врагов (глубина NPC = глубина врагов).
    const sprite = this.scene.add.image(p.x, p.y, tex).setDepth(this.depth).setVisible(false);
    const enemy: MapEnemy = { c, groupId: `${NPC_GROUP_PREFIX}${def.id}`, home: { x: place.x, y: place.y }, sprite, moving: false };
    this.host.enemies.list.push(enemy);
    return enemy;
  }

  /** После боя: убитые NPC-враги — в LocationDiff.killed (npcId), чтобы не вернулись. */
  private afterCombat(): void {
    if (!hasGame()) return;
    const diff = locationDiff(this.host.locationId);
    for (const e of this.host.enemies.list) {
      if (e.c.alive || !e.groupId.startsWith(NPC_GROUP_PREFIX)) continue;
      const npcId = e.groupId.slice(NPC_GROUP_PREFIX.length);
      if (!diff.killed.includes(npcId)) diff.killed.push(npcId);
    }
  }

  destroy(): void {
    this.offs.forEach((f) => f());
    this.offs.length = 0;
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.bob, this);
    for (const n of this.list) {
      n.sprite.destroy();
      n.label.destroy();
    }
    this.list.length = 0;
  }
}

const FACTION_NAMES: Readonly<Record<string, string>> = tRecord({
  settlers: 'quest.faction.settlers',
  order: 'quest.faction.order',
  rust: 'quest.faction.rust',
  voice: 'quest.faction.voice',
  woken: 'quest.faction.woken',
  drifters: 'quest.faction.drifters',
});

export function factionName(id: string): string {
  return FACTION_NAMES[id] ?? id;
}

/** Локация, в которой сейчас карта: текущая из GameState, без игры — `start`. */
export function currentLocationId(): string {
  return (hasGame() && getGame().currentLocation) || START_LOCATION;
}
