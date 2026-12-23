/**
 * Пошаговый бой на локальной карте (spec 6.1, 6.2, 6.7). Владеет CombatState, гоняет движок
 * (через combatApi), проигрывает CombatEvent анимациями (CombatFx) и общается с UI боя через шину
 * `combatEvents`. Сцена карты отдаёт сюда тапы, пока бой идёт, и получает обратно позицию игрока,
 * пересчёт поля зрения и трупы-контейнеры.
 *
 * Ввод блокируется (busy), пока проигрываются анимации и пока ходит ИИ.
 */
import Phaser from 'phaser';
import { t as tr, tRecord } from '../../core/i18n';
import { hashSeed, Rng } from '../../core/rng';
import { getPlayer, notifyPlayerChanged } from '../../model/session';
import { findPath } from '../../rules/pathfinding';
import type { Action, BodyPart, CombatEvent, CombatMap, CombatState, Combatant, CombatantId, StatusId } from '../../rules/combat/types';
import { combatEvents } from '../../ui/combatEvents';
import { creatureFor } from '../../ui/combat/silhouettes';
import { log, uiEvents } from '../../ui/events';
import { Ground, type MapData, type Point } from '../../worldgen/types';
import { CombatFx, cellCenter, dur } from './CombatFx';
import { getItemDef, isWeapon } from '../../model/content';
import { activeWeapon, findStack } from '../../model/inventory';
import { addRadiation, radiationLevel, tickEffects } from '../../model/effects';
import { attackCells, collateral } from '../../rules/combat/area';
import { exposedCells } from '../../rules/combat/exposure';
import { getEnemyDef, isMechanical } from '../../rules/combat/enemies';
import { dustPreset } from '../../fx/particles';
import type { MapEnemies, MapEnemy } from './Enemies';
import * as api from './combatApi';
import { notifyQuests } from '../../npcs/questLink';
import { canStun } from '../../rules/combat/engine';
import { MERCY_FLAG, nonLethalDef } from '../../rules/combat/abilities';
import { sideOf } from '../../rules/combat/types';
import { getFlag, setFlag } from '../../model/game';
import { AbilityOverlay } from './AbilityOverlay';
import { ALLY_JOIN_RADIUS } from './Allies';

/** Что контроллеру нужно от сцены карты. */
export interface CombatHost {
  readonly map: MapData;
  readonly danger: number;
  readonly enemies: MapEnemies;
  readonly playerSprite: Phaser.GameObjects.Image;
  playerCell(): Point;
  setPlayerCell(p: Point): void;
  /** Пересчитать туман и видимость врагов из клетки игрока. */
  updateFov(origin: Point): void;
  isVisible(p: Point): boolean;
  /** Камера карты: false — бой забирает камеру (плавные панорамы), true — вернуть слежение за игроком. */
  followPlayer(on: boolean): void;
  /** Тело врага стало контейнером. */
  addCorpse(enemy: MapEnemy, loot: api.CorpseLoot | undefined): void;
}

const STATUS_NAMES: Readonly<Record<StatusId, string>> = tRecord({
  bleeding: 'combat.fx.bleeding',
  poisoned: 'combat.fx.poisoned',
  stunned: 'combat.fx.stunned',
  crippledArm: 'combat.fx.crippledArm',
  crippledLeg: 'combat.fx.crippledLeg',
  crippledHead: 'combat.fx.crippledHead',
  prone: 'combat.fx.prone',
  blinded: 'combat.fx.blinded',
});

/** Пауза между действиями ИИ, мс (при 1×). */
const AI_PAUSE = 260;
/** Страховка от бесконечного цикла ИИ: действий за один ход. */
const MAX_AI_ACTIONS = 24;
const PATH_DEPTH = 1.9;

/** Debug-хуки (только dev): god mode, ускорение; ставятся модулем src/debug. */
export interface CombatDebugHooks {
  beforeApply?(s: CombatState): void;
  afterFinish?(player: Combatant): void;
}

export class CombatController {
  /** Только dev: см. src/debug. */
  static debug?: CombatDebugHooks;
  private state?: CombatState;
  private cmap: CombatMap;
  private rng: Rng;
  private readonly fx: CombatFx;
  /** Идёт анимация или ход ИИ — тапы и кнопки игнорируются. */
  private busy = false;
  private target?: CombatantId;
  private preview?: { goal: Point; path: Point[] };
  /** Режим броска: предмет с пояса и выбранная клетка (второй тап по ней — применить). */
  private throwing?: { uid: string; cell?: Point };
  /** Клетки, которые накроет выбранная атака. */
  private readonly areaGfx: Phaser.GameObjects.Graphics;
  private readonly pathGfx: Phaser.GameObjects.Graphics;
  private readonly pathText: Phaser.GameObjects.Text;
  private readonly offs: (() => void)[] = [];
  private combatCount = 0;
  /** Текущее действие — взрывчатка: атака проигрывается броском и взрывом. */
  private explosive = false;
  private dead = false;
  /** Клетки возможностей (§5.10): отмеченные удары, зоны, мины. */
  private readonly overlay: AbilityOverlay;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: CombatHost,
  ) {
    this.cmap = api.combatMap(host.map);
    this.rng = new Rng(hashSeed(host.map.seed, 'combat'));
    this.fx = new CombatFx(scene, (id) => this.sprite(id));
    this.overlay = new AbilityOverlay(scene);
    this.pathGfx = scene.add.graphics().setDepth(PATH_DEPTH);
    this.areaGfx = scene.add.graphics().setDepth(PATH_DEPTH - 0.01);
    this.pathText = scene.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '7px',
        fontStyle: 'bold',
        color: '#ffe080',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(PATH_DEPTH + 0.05)
      .setResolution(8)
      .setVisible(false);

    const on = <K extends Parameters<typeof combatEvents.on>[0]>(k: K, fn: Parameters<typeof combatEvents.on<K>>[1]) =>
      this.offs.push(combatEvents.on(k, fn));
    on('attack', (p) => this.playerAttack(p.aimed, p.burst, p.stun));
    on('endTurn', () => this.playerAction({ type: 'endTurn' }));
    on('reload', () => this.playerAction({ type: 'reload' }));
    on('switchWeapon', () => this.playerAction({ type: 'switchWeapon' }));
    on('crouch', () => this.playerAction({ type: 'crouch' }));
    on('useBelt', (slot) => this.useBelt(slot));
    on('flee', () => this.flee());
    on('cancelTarget', () => this.selectTarget(undefined));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  get active(): boolean {
    return !!this.state && !this.state.over;
  }

  /**
   * Бой начат и ещё не разобран до конца: включает доигрывание анимаций и finish() после state.over,
   * когда `active` уже false. Для сценариев (туториал), которым нельзя вмешиваться в это окно.
   */
  get engaged(): boolean {
    return !!this.state || this.dead;
  }

  /** Ввод карты заблокирован (бой идёт и сейчас не ход игрока, или проигрывается анимация, или игрок мёртв). */
  get inputLocked(): boolean {
    return this.dead || (this.active && (this.busy || !this.isPlayerTurn()));
  }

  private get player(): Combatant | undefined {
    return this.state?.combatants[api.PLAYER_ID];
  }

  private isPlayerTurn(): boolean {
    const s = this.state;
    return !!s && !s.over && api.currentCombatant(s)?.id === api.PLAYER_ID;
  }

  // ── Вне боя: кто заметил игрока ─────────────────────────────────

  /**
   * Проверка, заметил ли кто-то игрока (после шага игрока или врага). Если да — бой.
   * `only` — проверить одного врага (он только что сдвинулся).
   */
  checkNoticed(only?: MapEnemy): boolean {
    if (this.active || this.dead) return false;
    if (!only) this.outsideStep();
    const me = this.playerSnapshot();
    const list = only ? [only] : this.host.enemies.alive();
    const noticed = list.filter((e) => e.c.alive && api.checkAwareness(e.c, me, this.cmap, this.rng));
    if (noticed.length === 0) return false;
    for (const e of noticed) e.c.aware = true;
    const first = noticed[0]!;
    log(tr('combat.log.spotted', { name: first.c.name }));
    void this.begin(noticed, false);
    return true;
  }

  /** Шаг игрока вне боя — ход для препаратов; радиоактивная лужа под ногами облучает. */
  private outsideStep(): void {
    const c = getPlayer().character;
    const gone = tickEffects(c);
    for (const item of gone) log(tr('combat.log.effectGone', { item }));
    const p = this.host.playerCell();
    const before = radiationLevel(c);
    const wet = this.host.map.ground[p.y * this.host.map.width + p.x] === Ground.ToxicPuddle;
    if (wet) addRadiation(c, 1);
    if (radiationLevel(c) > before) log(tr('map.radiation'));
    if (wet || gone.length) notifyPlayerChanged();
  }

  /** Игрок тапнул по врагу вне боя: атака, внезапная, если враг не знает об игроке. */
  attackFromPeace(enemy: MapEnemy): void {
    if (this.active || this.dead) return;
    const surprise = !enemy.c.aware;
    log(tr(surprise ? 'combat.log.attackSurprise' : 'combat.log.attackOpen', { name: enemy.c.name }));
    void this.begin([enemy], surprise, enemy.c.id);
  }

  /** Сценарная волна (src/scenes/map/Scenario.ts): враги знают об игроке и нападают сразу. */
  ambush(list: MapEnemy[]): void {
    if (this.active || this.dead || list.length === 0) return;
    for (const e of list) e.c.aware = true;
    log(tr('combat.log.spotted', { name: list[0]!.c.name }));
    void this.begin(list, false);
  }

  /** Игрок вне боя, для проверок (позиция — текущая клетка). */
  private playerSnapshot(): Combatant {
    return api.playerCombatant(getPlayer(), this.host.playerCell());
  }

  // ── Начало и конец ─────────────────────────────────────────────

  private async begin(initiators: MapEnemy[], surprise: boolean, attackTarget?: CombatantId): Promise<void> {
    this.busy = true;
    this.dead = false;
    this.combatCount++;
    const me = this.playerSnapshot();
    // Втягиваются группы инициаторов и все, кто видит игрока.
    const groups = new Set(initiators.map((e) => e.groupId));
    const joined = this.host.enemies
      .alive()
      .filter((e) =>
        e.c.faction === 'player_ally'
          ? Math.max(Math.abs(e.c.pos.x - me.pos.x), Math.abs(e.c.pos.y - me.pos.y)) <= ALLY_JOIN_RADIUS
          : groups.has(e.groupId) || initiators.includes(e) || api.canSee(e.c, me.pos, this.cmap),
      );
    for (const e of joined) {
      // При внезапной атаке враги узнают об игроке только после внезапного хода (это решает движок).
      if (!surprise) e.c.aware = true;
      this.host.enemies.snap(e);
    }
    this.host.followPlayer(false);
    combatEvents.emit('combatMode', true);
    const { state, events } = api.start(me, joined.map((e) => e.c), this.cmap, this.rng, surprise);
    this.state = state;
    await this.play(events);
    this.busy = false;
    if (attackTarget && this.isPlayerTurn()) {
      this.selectTarget(attackTarget);
      const pv = this.target ? api.preview(this.state, this.cmap, api.PLAYER_ID, this.target) : undefined;
      if (pv?.allowed) await this.playerAttack();
    }
    await this.loop();
  }

  private async finish(): Promise<void> {
    const s = this.state;
    if (!s) return;
    this.clearPreview();
    this.selectTarget(undefined);
    this.fx.statuses.clear();
    this.overlay.clear();
    const outcome = s.outcome ?? 'victory';
    const rewards = api.rewards(s, this.host.map.seed, this.host.danger);
    // Трупы — контейнеры.
    let stunned = 0;
    for (const c of Object.values(s.combatants)) {
      delete c.hidden;
      if (c.id === api.PLAYER_ID || c.alive) continue;
      const e = this.host.enemies.byId(c.id);
      if (e) this.host.addCorpse(e, rewards.corpses[c.id]);
      // Союзники, ложные копии и призванные — не «убийства» для квестов.
      if (sideOf(c.faction) === 'player' || c.ab?.decoyOf || c.ab?.summonedBy) continue;
      // Оглушённый (nonLethal): счётчик милосердия (§4.2 mercy_score) и, если задан, флаг главы.
      if (c.downed) {
        stunned++;
        const extra = nonLethalDef(c)?.flag;
        for (const f of extra ? [MERCY_FLAG, extra] : [MERCY_FLAG]) setFlag(f, Number(getFlag(f) ?? 0) + 1);
        continue;
      }
      // Квесты (M4): убит враг; NPC, превращённый во врага, — с его npcId (groupId `npc:<id>`).
      notifyQuests({ type: 'kill', enemyDefId: c.enemyDefId ?? '', npcId: e?.groupId.startsWith('npc:') ? e.groupId.slice(4) : undefined });
    }
    if (stunned > 0) log(tr('combat.log.mercy', { n: stunned }));
    // Состояние игрока обратно в модель.
    const p = s.combatants[api.PLAYER_ID];
    if (import.meta.env.DEV && p) CombatController.debug?.afterFinish?.(p);
    if (p) api.syncPlayer(getPlayer(), p);
    if (rewards.xp > 0 && outcome === 'victory') {
      const gained = api.grantXp(getPlayer(), rewards.xp);
      if (gained > 0) log(tr('combat.log.levelUp', { level: getPlayer().character.level }));
    }
    notifyPlayerChanged();
    combatEvents.emit('combatEnd', { outcome, xp: outcome === 'victory' ? rewards.xp : 0 });
    if (outcome === 'defeat') {
      this.dead = true;
      combatEvents.emit('combatMode', false);
      combatEvents.emit('playerDied', undefined);
      return;
    }
    // Выжившие враги, если игрок сбежал, остаются настороже.
    for (const e of this.host.enemies.alive()) this.host.enemies.snap(e);
    this.state = undefined;
    this.shooters.clear();
    combatEvents.emit('combatMode', false);
    this.host.followPlayer(true);
    this.host.updateFov(this.host.playerCell());
  }

  // ── Цикл ходов ─────────────────────────────────────────────────

  /** Крутит ходы ИИ, пока не дойдёт до игрока или бой не кончится. */
  private async loop(): Promise<void> {
    const s = this.state;
    if (!s) return;
    this.busy = true;
    let guard = 0;
    while (!s.over && !this.isPlayerTurn() && guard++ < 500) {
      const cur = api.currentCombatant(s);
      if (!cur) break;
      if (!cur.alive) {
        await this.apply({ type: 'endTurn' });
        continue;
      }
      await this.aiTurn(cur);
    }
    if (s.over) {
      this.busy = false;
      await this.finish();
      return;
    }
    this.busy = false;
    this.emitPlayerTurn();
  }

  private async aiTurn(self: Combatant): Promise<void> {
    const s = this.state!;
    const turnRound = s.round;
    const e = this.host.enemies.byId(self.id);
    if (e && this.host.isVisible(self.pos)) this.panTo(self.pos);
    for (let n = 0; n < MAX_AI_ACTIONS; n++) {
      if (s.over || api.currentCombatant(s)?.id !== self.id || s.round !== turnRound) return;
      let action: Action;
      try {
        action = api.decide(s, this.cmap, self, this.rng);
      } catch (err) {
        console.warn('ИИ упал, конец хода', err);
        action = { type: 'endTurn' };
      }
      const before = api.currentCombatant(s)?.id;
      const events = await this.apply(action);
      // Действие не прошло (ошибка) — не крутимся, завершаем ход.
      if (action.type !== 'endTurn' && events.every((ev) => ev.type === 'error')) {
        await this.apply({ type: 'endTurn' });
        return;
      }
      if (action.type === 'endTurn' || api.currentCombatant(s)?.id !== before) return;
      await this.fx.wait(AI_PAUSE);
    }
    await this.apply({ type: 'endTurn' });
  }

  private emitPlayerTurn(): void {
    const s = this.state;
    const p = this.player;
    if (!s || !p) return;
    this.panTo(p.pos);
    combatEvents.emit('turn', { who: p.id, isPlayer: true, round: s.round });
    this.emitAp(p.ap, p.maxAp);
    this.emitOrder();
    // Цель могла уйти из вида или умереть; превью — пересчитать (ОД изменились).
    if (this.target) this.selectTarget(this.target);
  }

  /** ОД игрока для HUD вместе с признаком «можно сбежать» (кнопка «БЕЖАТЬ»). */
  /** Кто выстрелил из темноты и пока виден (rules/combat/exposure.ts). */
  private readonly shooters = new Set<CombatantId>();

  /** Клетки, которые туман должен открыть из-за выстрелов. */
  exposed(): Point[] {
    return this.state && this.shooters.size ? exposedCells(this.state, this.cmap, this.shooters) : [];
  }

  private hideShooters(): void {
    if (!this.shooters.size) return;
    this.shooters.clear();
    this.host.updateFov(this.host.playerCell());
  }

  /** Статусы, подпись которых уже всплывала: `${id}:${status}`. */
  private readonly shownStatuses = new Set<string>();

  private emitAp(ap: number, maxAp: number): void {
    const canFlee = this.state ? api.canFlee(this.state, this.cmap).allowed : false;
    combatEvents.emit('playerAp', { ap, maxAp, canFlee });
  }

  private emitOrder(): void {
    const s = this.state;
    if (!s) return;
    const curId = s.over ? undefined : api.currentCombatant(s)?.id;
    combatEvents.emit(
      'order',
      s.order
        .map((id) => s.combatants[id])
        .filter((c): c is Combatant => !!c && c.alive)
        .map((c) => ({ id: c.id, name: c.name, hp: c.hp, maxHp: c.maxHp, isPlayer: c.id === api.PLAYER_ID, current: c.id === curId })),
    );
  }

  // ── Действия игрока ────────────────────────────────────────────

  /** Тап по клетке в бою: враг — цель, клетка — путь (второй тап — идти). */
  onTap(cell: Point): void {
    if (!this.active || this.inputLocked) return;
    const s = this.state!;
    if (this.throwing) {
      this.throwTap(cell);
      return;
    }
    const enemy = Object.values(s.combatants).find(
      (c) => c.alive && c.id !== api.PLAYER_ID && c.pos.x === cell.x && c.pos.y === cell.y && !c.hidden && !c.ab?.burrowed,
    );
    // Союзник (allyUnit) — не цель и не клетка для пути.
    if (enemy && sideOf(enemy.faction) === 'player') return;
    if (enemy && this.host.isVisible(enemy.pos)) {
      this.clearPreview();
      if (this.target === enemy.id) void this.playerAttack();
      else this.selectTarget(enemy.id);
      return;
    }
    const pv = this.preview;
    if (pv && pv.goal.x === cell.x && pv.goal.y === cell.y) {
      this.clearPreview();
      void this.playerAction({ type: 'move', path: pv.path });
      return;
    }
    this.showPath(cell);
  }

  private showPath(goal: Point): void {
    const s = this.state!;
    const p = this.player!;
    this.clearPreview();
    const occupied = (x: number, y: number) =>
      Object.values(s.combatants).some((c) => c.alive && c.id !== p.id && c.pos.x === x && c.pos.y === y);
    const path = findPath(this.host.map, p.pos, goal, { passable: (x, y) => !occupied(x, y), maxNodes: 4000 });
    if (!path || path.length === 0) return;
    const cost = api.moveCost(s, p.id, path);
    const affordable = cost <= p.ap;
    this.preview = { goal, path };
    const g = this.pathGfx;
    let spent = 0;
    for (let i = 0; i < path.length; i++) {
      spent = api.moveCost(s, p.id, path.slice(0, i + 1));
      const ok = spent <= p.ap;
      const c = cellCenter(path[i]!);
      g.fillStyle(ok ? 0xffd060 : 0xc04030, i === path.length - 1 ? 0.55 : 0.35);
      g.fillRect(c.x - 3, c.y - 3, 6, 6);
    }
    const end = cellCenter(goal);
    g.lineStyle(1, affordable ? 0xffd060 : 0xc04030, 0.9);
    g.strokeRect(end.x - 7.5, end.y - 7.5, 15, 15);
    this.pathText
      .setText(tr('combat.apCost', { ap: cost }))
      .setColor(affordable ? '#ffe080' : '#ff7060')
      .setPosition(end.x, end.y - 8)
      .setVisible(true);
  }

  private clearPreview(): void {
    this.preview = undefined;
    this.throwing = undefined;
    this.areaGfx.clear();
    this.pathGfx.clear();
    this.pathText.setVisible(false);
  }

  // ── Бросок и площадь ───────────────────────────────────────────

  /** Подсветить клетки: оранжевые — накроет, красные — накроет вас или своих, серые — применить нельзя. */
  private drawArea(cells: readonly Point[], allowed: boolean): void {
    const g = this.areaGfx;
    g.clear();
    for (const p of cells) {
      const own = Object.values(this.state?.combatants ?? {}).some((c) => c.alive && sideOf(c.faction) === 'player' && c.pos.x === p.x && c.pos.y === p.y);
      const color = !allowed ? 0x909090 : own ? 0xff3020 : 0xff9020;
      const c = cellCenter(p);
      g.fillStyle(color, own ? 0.5 : 0.3).fillRect(c.x - 8, c.y - 8, 16, 16);
      g.lineStyle(1, color, 0.9).strokeRect(c.x - 7.5, c.y - 7.5, 15, 15);
    }
  }

  /** Площадь активного оружия по выбранной цели. */
  private drawWeaponArea(): void {
    if (this.throwing) return;
    this.areaGfx.clear();
    const s = this.state;
    const me = this.player;
    const t = this.target ? s?.combatants[this.target] : undefined;
    const w = me && activeWeapon(me.inventory);
    const def = w && getItemDef(w.defId);
    if (!s || !me || !t || !this.isPlayerTurn() || !def || !isWeapon(def)) return;
    const cells = def.chain ? [t.pos, ...collateral(s, this.cmap, me, def, me.pos, t.pos, t.id).map((c) => c.pos)] : attackCells(this.cmap, me.pos, t.pos, def);
    if (cells.length) this.drawArea(cells, api.preview(s, this.cmap, me.id, t.id).allowed);
  }

  /** Взять гранату, мину или заряд с пояса: дальше — выбор клетки. */
  private startThrow(uid: string): void {
    const again = this.throwing?.uid === uid;
    const at = this.target ? this.state?.combatants[this.target]?.pos : undefined;
    this.clearPreview();
    if (again) {
      log(tr('combat.throw.cancel'));
      this.drawWeaponArea();
      return;
    }
    const st = this.player && findStack(this.player.inventory, uid);
    if (!st) return;
    // Карточка цели закрывает часть карты и съедает тапы — на время броска её нет.
    this.selectTarget(undefined);
    this.throwing = { uid };
    log(tr('combat.throw.pick', { item: getItemDef(st.defId).name }));
    if (at) this.throwTap(at);
  }

  private throwTap(cell: Point): void {
    const s = this.state!;
    const me = this.player!;
    const th = this.throwing!;
    const pv = api.previewItemAt(s, this.cmap, me.id, th.uid, cell);
    if (th.cell && th.cell.x === cell.x && th.cell.y === cell.y) {
      if (!pv.allowed) {
        log(pv.reason ?? tr('combat.err.cantThrow'));
        return;
      }
      void this.playerAction({ type: 'useItem', itemUid: th.uid, cell });
      return;
    }
    th.cell = cell;
    const def = getItemDef(findStack(me.inventory, th.uid)!.defId);
    const cells = isWeapon(def) ? attackCells(this.cmap, me.pos, cell, def) : [];
    this.drawArea(cells.length ? cells : [cell], pv.allowed);
    const c = cellCenter(cell);
    this.pathText
      .setText(pv.allowed ? tr('combat.throw.chance', { n: pv.hitChance, ap: pv.apCost }) : (pv.reason ?? ''))
      .setColor(pv.allowed ? '#ffe080' : '#ff7060')
      .setPosition(c.x, c.y - 8)
      .setVisible(true);
  }

  private selectTarget(id: CombatantId | undefined): void {
    const s = this.state;
    const t = id && s ? s.combatants[id] : undefined;
    if (!s || !t || !t.alive || !this.host.isVisible(t.pos) || t.hidden || sideOf(t.faction) === 'player') {
      if (this.target !== undefined) combatEvents.emit('targetSelected', null);
      this.target = undefined;
      this.highlightTarget();
      this.drawWeaponArea();
      return;
    }
    this.target = t.id;
    this.highlightTarget();
    const def = t.enemyDefId ? getEnemyDef(t.enemyDefId) : undefined;
    const creature = def ? creatureFor(def) : 'human';
    const me = this.player;
    combatEvents.emit('targetSelected', {
      targetId: t.id, name: t.name, hp: t.hp, maxHp: t.maxHp, preview: api.preview(s, this.cmap, api.PLAYER_ID, t.id), creature,
      canStun: !!me && canStun(me, t),
    });
    this.drawWeaponArea();
  }

  private highlightTarget(): void {
    for (const e of this.host.enemies.list) {
      if (!e.c.alive) continue;
      if (e.c.id === this.target) e.sprite.setTint(0xffb0a0);
      // Союзный отряд — с зеленцой, чтобы не путать с врагами (свой оттенок вида — в текстуре).
      else if (e.c.faction === 'player_ally') e.sprite.setTint(0xc0ffc0);
      else e.sprite.clearTint();
    }
  }

  private async playerAttack(aimed?: BodyPart, burst?: boolean, stun?: boolean): Promise<void> {
    if (!this.target) return;
    await this.playerAction({ type: 'attack', target: this.target, aimed, burst, stun });
  }

  private async useBelt(slot: number): Promise<void> {
    const p = this.player;
    if (!p) return;
    const key = (['belt1', 'belt2', 'belt3'] as const)[slot] ?? (['belt1', 'belt2', 'belt3'] as const)[slot - 1];
    const uid = key ? p.inventory.equipped[key] : undefined;
    if (!uid) {
      log(tr('combat.log.beltEmpty'));
      return;
    }
    const def = getItemDef(findStack(p.inventory, uid)?.defId ?? '');
    if (isWeapon(def)) {
      if (this.active && !this.inputLocked) this.startThrow(uid);
      return;
    }
    await this.playerAction({ type: 'useItem', itemUid: uid });
  }

  private async flee(): Promise<void> {
    const s = this.state;
    if (!s || this.inputLocked) return;
    const r = api.canFlee(s, this.cmap);
    if (!r.allowed) {
      log(r.reason ?? tr('combat.log.cantFlee'));
      return;
    }
    await this.playerAction({ type: 'flee' });
  }

  private async playerAction(action: Action): Promise<void> {
    if (!this.active || this.inputLocked) return;
    this.busy = true;
    this.clearPreview();
    await this.apply(action);
    if (action.type === 'useItem') notifyPlayerChanged(); // мина и заряд уходят с пояса без события itemUsed
    this.busy = false;
    const s = this.state;
    if (!s) return;
    if (s.over) {
      await this.finish();
      return;
    }
    if (this.isPlayerTurn()) {
      const p = this.player!;
      this.emitAp(p.ap, p.maxAp);
      if (this.target) this.selectTarget(this.target);
      return;
    }
    this.hideShooters(); // ход игрока кончился — у него был шанс ответить
    this.selectTarget(this.target); // снимет, если цель умерла
    await this.loop();
  }

  // ── Движок и проигрывание событий ──────────────────────────────

  private async apply(action: Action): Promise<CombatEvent[]> {
    const s = this.state!;
    let events: CombatEvent[];
    if (import.meta.env.DEV) CombatController.debug?.beforeApply?.(s);
    const actor = api.currentCombatant(s);
    this.explosive = !!actor && isExplosiveAction(actor, action);
    try {
      events = api.apply(s, this.cmap, action, this.rng);
    } catch (err) {
      console.error('Движок боя упал', action, err);
      events = [{ type: 'error', log: tr('combat.log.failed') }];
    }
    await this.play(events);
    this.explosive = false;
    if (!s.over) this.pullIn();
    return events;
  }

  /**
   * Враги вне боя, которые заметили игрока (видят его и прошли проверку), или чья группа уже дерётся
   * и видит игрока, вступают в бой: в конец очереди, ходят со следующего круга.
   */
  private pullIn(): void {
    const s = this.state;
    const p = this.player;
    if (!s || !p || !p.alive || s.round === 0) return;
    const fighting = new Set(
      this.host.enemies.list.filter((e) => s.combatants[e.c.id]?.alive).map((e) => e.groupId),
    );
    for (const e of this.host.enemies.alive()) {
      if (s.combatants[e.c.id]) continue;
      if (e.c.faction === 'player_ally') {
        if (Math.max(Math.abs(e.c.pos.x - p.pos.x), Math.abs(e.c.pos.y - p.pos.y)) > ALLY_JOIN_RADIUS) continue;
        e.c.aware = true;
        e.c.dodgeBonus = 0;
        s.combatants[e.c.id] = e.c;
        s.order.push(e.c.id);
        continue;
      }
      const sees = api.canSee(e.c, p.pos, this.cmap);
      if (!sees) continue;
      if (!fighting.has(e.groupId) && !api.checkAwareness(e.c, p, this.cmap, this.rng)) continue;
      e.c.aware = true;
      e.c.dodgeBonus = 0;
      this.host.enemies.snap(e);
      s.combatants[e.c.id] = e.c;
      s.order.push(e.c.id);
      fighting.add(e.groupId);
      log(tr('combat.log.joins', { name: e.c.name }));
    }
    this.emitOrder();
  }

  private async play(events: readonly CombatEvent[]): Promise<void> {
    for (let i = 0; i < events.length; i++) await this.playOne(events[i]!, events, i);
  }

  /** Атака `i` не попала: до следующей атаки нет попадания по той же цели. */
  private static missed(events: readonly CombatEvent[], i: number): boolean {
    const a = events[i];
    if (a?.type !== 'attack') return false;
    for (let k = i + 1; k < events.length; k++) {
      const e = events[k]!;
      if (e.type === 'attack') break;
      if (e.type === 'hit' && e.who === a.who) return false;
    }
    return true;
  }

  /** Пыль из-под ног на клетке, если её видно. */
  private dust(p: Point): void {
    if (!this.host.isVisible(p)) return;
    const c = cellCenter(p);
    this.fx.particles.emit(dustPreset(c.x, c.y + 6));
  }

  private sprite(id: CombatantId): Phaser.GameObjects.Image | undefined {
    if (id === api.PLAYER_ID) return this.host.playerSprite;
    return this.host.enemies.byId(id)?.sprite;
  }

  private posOf(id: CombatantId): Point | undefined {
    return this.state?.combatants[id]?.pos;
  }

  /** Событие видно игроку: участник в поле зрения (или это сам игрок). */
  private seen(id: CombatantId): boolean {
    const p = this.posOf(id);
    return id === api.PLAYER_ID || (!!p && this.host.isVisible(p));
  }

  private async playOne(ev: CombatEvent, all: readonly CombatEvent[] = [ev], index = 0): Promise<void> {
    if ('log' in ev && ev.log) log(ev.log);
    const s = this.state;
    switch (ev.type) {
      case 'combatStart':
        await this.fx.wait(300);
        break;
      case 'turnStart': {
        const c = s?.combatants[ev.who];
        if (c) combatEvents.emit('turn', { who: c.id, isPlayer: c.id === api.PLAYER_ID, round: ev.round });
        this.emitOrder();
        break;
      }
      case 'moved': {
        const spr = this.sprite(ev.who);
        if (!spr) break;
        if (ev.who === api.PLAYER_ID) {
          await this.fx.walk(
            spr,
            ev.path,
            (p) => {
              this.host.setPlayerCell(p);
              this.host.updateFov(p);
              this.panTo(p, 120);
            },
            (p) => this.dust(p),
          );
        } else {
          const e = this.host.enemies.byId(ev.who);
          const visibleAny = ev.path.some((p) => this.host.isVisible(p));
          if (visibleAny && e) {
            await this.fx.walk(
              spr,
              ev.path,
              (p) => {
                spr.setVisible(this.host.isVisible(p));
                if (this.host.isVisible(p)) this.panTo(p, 120);
              },
              (p) => this.dust(p),
            );
          }
          if (e) this.host.enemies.snap(e);
          this.host.updateFov(this.host.playerCell());
        }
        break;
      }
      case 'attack': {
        if (ev.who === api.PLAYER_ID) notifyPlayerChanged(); // патроны в магазине — HUD оружия
        const from = this.posOf(ev.who);
        const to = this.posOf(ev.target);
        const spr = this.sprite(ev.who);
        const shooter = s?.combatants[ev.who];
        if (from && shooter && sideOf(shooter.faction) !== 'player' && this.seen(ev.target) && !this.seen(ev.who)) {
          this.shooters.add(ev.who);
          this.host.updateFov(this.host.playerCell());
          if (this.seen(ev.who)) {
            log(tr('combat.log.exposed', { name: shooter.name }));
            this.panTo(from);
            await this.fx.wait(380);
          }
        }
        if (!from || !to || !spr || !(this.seen(ev.who) || this.seen(ev.target))) break;
        const dist = Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y));
        const miss = CombatController.missed(all, index);
        if (this.explosive) {
          // Взрыв по площади придёт своим событием `blast` — туда, куда граната упала на самом деле.
          const blast = blastAfter(all, index);
          await this.fx.lob(from, blast ?? to);
          if (!blast) await this.fx.explosion(to);
        } else if (dist <= 1) await this.fx.lunge(spr, to);
        else await this.fx.shot(from, to, ev.shots, miss);
        break;
      }
      case 'miss': {
        const to = this.posOf(ev.target);
        if (to && this.seen(ev.target)) await this.fx.miss(to);
        break;
      }
      case 'hit': {
        const to = this.posOf(ev.target);
        const tc = s?.combatants[ev.target];
        if (to && this.seen(ev.target))
          await this.fx.damage(to, ev.damage, {
            crit: ev.crit,
            from: this.posOf(ev.who),
            sprite: this.sprite(ev.target),
            mechanical: !!tc && isMechanical(tc),
            isPlayer: ev.target === api.PLAYER_ID,
          });
        this.highlightTarget(); // вспышка попадания сбросила тинт цели
        break;
      }
      case 'hpChanged':
        if (ev.who === api.PLAYER_ID) uiEvents.emit('hp', { current: ev.hp, max: ev.maxHp });
        else if (ev.who === this.target) this.selectTarget(this.target); // карточка цели покажет новые ОЗ
        this.emitOrder();
        break;
      case 'apChanged':
        if (ev.who === api.PLAYER_ID) {
          this.emitAp(ev.ap, ev.maxAp);
        }
        break;
      case 'status': {
        const at = this.posOf(ev.target);
        const key = `${ev.target}:${ev.status}`;
        // тик кровотечения/яда тоже приходит как added — подпись показываем только при появлении статуса
        this.fx.statuses.set(ev.target, ev.status, ev.added);
        if (!ev.added) this.shownStatuses.delete(key);
        else if (!this.shownStatuses.has(key)) {
          this.shownStatuses.add(key);
          if (at && this.seen(ev.target)) void this.fx.status(at, STATUS_NAMES[ev.status], ev.target === api.PLAYER_ID);
        }
        break;
      }
      case 'death': {
        const spr = this.sprite(ev.who);
        if (ev.who === this.target) this.selectTarget(undefined);
        this.fx.statuses.clear(ev.who);
        if (spr) {
          spr.clearTint();
          if (this.seen(ev.who)) await this.fx.death(spr, ev.who !== api.PLAYER_ID);
          else {
            spr.setAngle(90).setTint(0x40362e);
          }
        }
        this.emitOrder();
        break;
      }
      case 'ability':
        await this.playAbility(ev);
        break;
      case 'weaponSwitched':
      case 'reload':
      case 'gear':
      case 'itemUsed':
        if (ev.who === api.PLAYER_ID) {
          const p = this.player;
          if (p) api.syncPlayer(getPlayer(), p);
          notifyPlayerChanged();
        }
        await this.fx.wait(150);
        break;
      case 'turnEnd':
      case 'combatEnd':
      case 'error':
        break;
    }
  }

  // ── Боевые возможности (§5.10) ─────────────────────────────────

  /** Синхронизировать карту с состоянием: новые участники, кадр/оттенок, видимость, клетки. */
  private syncAbilities(): void {
    const s = this.state;
    if (!s) return;
    for (const c of Object.values(s.combatants)) {
      if (c.id === api.PLAYER_ID) continue;
      let e = this.host.enemies.byId(c.id);
      if (!e) {
        e = this.host.enemies.addCombatant(c, c.ab?.summonedBy ? `summon:${c.ab.summonedBy}` : c.ab?.decoyOf ? `decoy:${c.ab.decoyOf}` : `spawn:${c.id}`);
      }
      this.host.enemies.restyle(e);
      this.host.enemies.snap(e);
    }
    this.host.updateFov(this.host.playerCell());
    this.highlightTarget();
    this.overlay.draw(s, this.player, (p) => this.host.isVisible(p));
  }

  private async playAbility(ev: Extract<CombatEvent, { type: 'ability' }>): Promise<void> {
    this.syncAbilities();
    const at = this.posOf(ev.who);
    switch (ev.kind) {
      case 'blast':
      case 'mineBlast':
        if (ev.at && this.host.isVisible(ev.at)) await this.fx.explosion(ev.at);
        break;
      case 'phase': {
        const spr = this.sprite(ev.who);
        if (at && this.seen(ev.who)) {
          this.panTo(at);
          if (spr) {
            spr.setTintFill(0xffffff);
            await this.fx.wait(140);
            spr.clearTint();
          }
          await this.fx.status(at, tr('combat.ab.phaseFx'), false);
        }
        this.emitOrder();
        break;
      }
      case 'summon':
      case 'build':
      case 'decoys':
      case 'emerge':
      case 'reveal':
        if (at && this.seen(ev.who)) await this.fx.wait(220);
        this.emitOrder();
        break;
      case 'telegraph':
      case 'burrow':
        if (at && this.seen(ev.who)) await this.fx.wait(320);
        break;
      case 'vanish':
        this.sprite(ev.who)?.setVisible(false);
        this.emitOrder();
        break;
      default:
        break;
    }
  }

  // ── Камера ─────────────────────────────────────────────────────

  private panTo(p: Point, ms = 380): void {
    const cam = this.scene.cameras.main;
    const c = cellCenter(p);
    const d = dur(ms);
    if (d <= 0) cam.centerOn(c.x, c.y);
    else cam.pan(c.x, c.y, d, 'Sine.easeInOut', true);
  }

  /** Только dev: текущее состояние боя и карта боя (для src/debug). */
  debugInfo(): { state?: CombatState; cmap: CombatMap } {
    return { state: this.state, cmap: this.cmap };
  }

  /** Только dev: убить всех врагов и закончить ход — бой завершится победой. */
  debugKillAll(): void {
    const s = this.state;
    if (!import.meta.env.DEV || !s || s.over) return;
    for (const c of Object.values(s.combatants)) {
      if (c.id === api.PLAYER_ID || !c.alive) continue;
      c.hp = 0;
      c.alive = false;
    }
    if (this.isPlayerTurn()) void this.playerAction({ type: 'endTurn' });
  }

  destroy(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
    this.overlay.destroy();
  }
}

/** Куда упал заряд атаки `i`: ближайшее событие взрыва до следующей атаки. */
function blastAfter(events: readonly CombatEvent[], i: number): Point | undefined {
  for (let k = i + 1; k < events.length; k++) {
    const e = events[k]!;
    if (e.type === 'attack') return undefined;
    if (e.type === 'ability' && (e.kind === 'blast' || e.kind === 'zone') && e.at) return e.at;
  }
  return undefined;
}

/** Действие — бросок взрывчатки или выстрел оружием со взрывным уроном. */
function isExplosiveAction(c: Combatant, action: Action): boolean {
  try {
    const stack = action.type === 'useItem' ? findStack(c.inventory, action.itemUid) : action.type === 'attack' ? activeWeapon(c.inventory) : undefined;
    if (!stack) return false;
    const def = getItemDef(stack.defId);
    return isWeapon(def) && (def.skill === 'explosives' || def.damageType === 'explosive');
  } catch {
    return false;
  }
}
