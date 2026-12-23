/**
 * Оверлей туториала (M7): терминальная плашка-подсказка с рамкой вокруг того, на что она указывает
 * (кнопка HUD, клетка карты, NPC, враг, подпись на глобальной карте), и мягкая постоянная рамка
 * вокруг текущей цели обучения. Сцена запущена всё время и встаёт поверх остальных, только пока
 * показывает плашку; без плашки у неё нет интерактивных объектов — ввод уходит сценам ниже.
 *
 * Игровой код почти не трогается: события берутся из шин (gameEvents, combatEvents, storyEvents,
 * playerEvents, levelEvents), открытые окна — опросом менеджера сцен, данные карты —
 * LocalMapScene.tutorialApi(). Здесь же «руки» сценария: ящик в сарае и учебная крыса.
 */
import Phaser from 'phaser';
import { onTap } from '../ui/tap';
import { t, tk } from '../core/i18n';
import { levelEvents } from '../model/character';
import { findItemDef } from '../model/content';
import { gameEvents, getFlag, getGame, hasGame, setFlag } from '../model/game';
import type { GameState } from '../model/gameState';
import { isOverloaded, makeUid } from '../model/inventory';
import { getPlayer, hasPlayer, playerEvents } from '../model/session';
import type { ContainerState } from '../model/types';
import { cssSize, fitCamera, getSafeArea } from '../platform/display';
import { currentView, storyEvents } from '../story';
import { combatEvents } from '../ui/combatEvents';
import { QUEUE_H } from '../ui/combat/InitiativeBar';
import { FONT_SIZE, hudHeight, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';
import { addLocationPoi } from '../world/pois';
import { locName } from '../world/names';
import { TutorialDirector, type HintContext, type HintDef, type HintTarget } from './director';
import { gameTutorialEnv } from './env';
import type { ScreenRect, TutorialMapApi } from './mapApi';
import type { Point } from '../worldgen/types';
import {
  FLAG,
  START_LOCATION,
  TUT_AMMO,
  TUT_AMMO_COUNT,
  TUT_RAT,
  TUT_RAT_GROUP,
  TUT_SHED_CONTAINER,
  TUT_SHED_POI,
  TUT_TOOLBOX,
  TUT_WEAPON,
} from './state';
import { tutorialSettings } from './settings';

export const TUTORIAL_SCENE = 'Tutorial';

/** Сколько мс контекст должен простоять, прежде чем показать плашку (окна успевают разложиться). */
const SHOW_DELAY = 450;
/** Плашку закрыть можно не раньше (случайный тап сразу после появления не считается). */
const MIN_SHOW_MS = 350;
/** Пауза после закрытия перед следующей подсказкой в том же контексте: не сыпать их подряд. */
const HINT_GAP_MS = 3500;
const PLAQUE_MAX_W = 470;
const PAD = 10;

/** Окна поверх карты, при которых карта — не текущий контекст. */
const MAP_OVERLAYS = ['Board', 'NpcMenu', 'Confirm'];

interface MapLike extends Phaser.Scene {
  tutorialApi?: () => TutorialMapApi | undefined;
}

export class TutorialScene extends Phaser.Scene {
  readonly director = new TutorialDirector(gameTutorialEnv);
  private plaque?: Phaser.GameObjects.Container;
  private blocker?: Phaser.GameObjects.Zone;
  private frame!: Phaser.GameObjects.Graphics;
  private marker!: Phaser.GameObjects.Graphics;
  private wave!: Phaser.GameObjects.Text;
  private shown?: { def: HintDef; at: number; layoutKey: string };
  private candidate?: { id: string; since: number };
  private lastDismiss?: { context: HintContext; at: number };
  private lastGame?: GameState;
  private mapToken?: unknown;
  private active = new Set<string>();
  private pdaTab?: string;
  private pulse = 0;
  private lastWorldAction = 0;

  /** Подсказка на экране: плашка о квесте занимает то же место и ждёт. */
  get busy(): boolean {
    return !!this.shown;
  }

  constructor() {
    super({ key: TUTORIAL_SCENE, active: false });
  }

  create(): void {
    fitCamera(this);
    this.frame = this.add.graphics().setDepth(10);
    this.marker = this.add.graphics().setDepth(5);
    this.wave = makeTermText(this, 0, 0, '!', { fontSize: `${FONT_SIZE.large}px`, fontStyle: 'bold', color: theme.phosphor.bright.css })
      .setOrigin(0.5, 1)
      .setDepth(6)
      .setVisible(false);
    this.wave.setStroke('#000000', 4);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this));

    const d = this.director;
    const offs = [
      gameEvents.on('questChanged', () => d.on({ type: 'questChanged' })),
      storyEvents.on('dialogueEnded', (ref) => d.on({ type: 'dialogueEnded', npcId: ref.npcId })),
      combatEvents.on('combatMode', (on) => on && d.on({ type: 'combatStart' })),
      combatEvents.on('targetSelected', (info) => info && d.on({ type: 'targetSelected' })),
      combatEvents.on('playerAp', ({ ap, maxAp }) => d.on({ type: 'playerTurn', ap, maxAp })),
      combatEvents.on('turn', ({ isPlayer, round }) => isPlayer && d.on({ type: 'round', round })),
      levelEvents.on('levelUp', () => hasGame() && d.on({ type: 'levelUp' })),
      playerEvents.on('changed', () => this.onPlayerChanged()),
      tutorialSettings.events.on('changed', () => this.hidePlaque()),
      gameEvents.on('flagChanged', ({ name }) => name === FLAG.hints && this.hidePlaque()),
    ];
    this.events.once(Phaser.Scenes.Events.DESTROY, () => offs.forEach((off) => off()));

    // Ящик в сарае наполняется при первом открытии (данные окна приходят до его create()).
    const container = this.scene.get('Container');
    container?.events.on(Phaser.Scenes.Events.READY, (_sys: unknown, data?: { container?: ContainerState }) => this.fillShed(data?.container));
    const pda = this.scene.get('Pda');
    pda?.events.on(Phaser.Scenes.Events.READY, (_sys: unknown, data?: { tab?: string }) => (this.pdaTab = data?.tab ?? 'stat'));
    pda?.events.on('tab', (tab: string) => {
      this.pdaTab = tab;
      d.on({ type: 'pdaOpened', tab });
    });
  }

  override update(time: number): void {
    if (!hasGame()) {
      this.lastGame = undefined;
      this.hidePlaque();
      this.clearMarks();
      return;
    }
    const g = getGame();
    if (g !== this.lastGame) {
      // Новая игра или загрузка сохранения.
      this.lastGame = g;
      this.mapToken = undefined;
      this.director.reset();
      this.hidePlaque();
    }
    this.trackScenes();
    const api = this.mapApi();
    if (api) this.trackMap(api, time);
    const ctx = this.context(api);

    // Плашка: показанная — держим, пока контекст тот же; иначе ждём кандидата.
    if (this.shown) {
      if (this.shown.def.context !== ctx || !this.director.relevant(this.shown.def.id)) this.hidePlaque();
      else {
        this.drawFrame(this.shown.def, api);
        this.relayout(api);
      }
    }
    const banner = this.scene.isActive('UI') && (this.scene.get('UI') as unknown as { questBanner?: { visible: boolean } }).questBanner?.visible;
    if (!this.shown && ctx && !banner) {
      const def = this.director.pick(ctx);
      if (!def) this.candidate = undefined;
      else if (this.candidate?.id !== def.id) this.candidate = { id: def.id, since: time };
      else if (time - this.candidate.since >= SHOW_DELAY && !this.inGap(ctx, time)) this.showPlaque(def, api, time);
    }
    this.drawObjective(api, ctx);
    if (this.shown) this.keepOnTop();
  }

  // ── События окон ────────────────────────────────────────────────

  /** Открытие и закрытие окон — по смене активности сцен. */
  private trackScenes(): void {
    const keys = ['Container', 'Trade', 'Pda', 'WorldMap', 'Dialogue'];
    for (const k of keys) {
      const on = this.scene.isActive(k);
      const was = this.active.has(k);
      if (on === was) continue;
      if (on) this.active.add(k);
      else this.active.delete(k);
      const d = this.director;
      if (k === 'Container') d.on(on ? { type: 'containerOpened' } : { type: 'containerClosed' });
      else if (k === 'Trade' && on) d.on({ type: 'tradeOpened' });
      else if (k === 'Pda' && on) d.on({ type: 'pdaOpened', tab: this.pdaTab });
      else if (k === 'WorldMap' && on) d.on({ type: 'worldMap' });
    }
    if (this.active.has('Dialogue')) {
      const v = currentView();
      if (v?.choices.some((c) => c.check)) this.director.on({ type: 'dialogueView', hasCheck: true });
    }
  }

  private onPlayerChanged(): void {
    if (!hasGame() || !hasPlayer()) return;
    const p = getPlayer();
    this.director.on({ type: 'inventoryChanged' });
    if (isOverloaded(p.character, p.inventory)) this.director.on({ type: 'overloaded' });
  }

  private mapApi(): TutorialMapApi | undefined {
    const map = this.scene.get('LocalMap') as MapLike | null;
    if (!map || (!this.scene.isActive('LocalMap') && !this.scene.isPaused('LocalMap'))) return undefined;
    return map.tutorialApi?.();
  }

  /** Новая карта готова; «руки» сценария (ящик, крыса) — когда карта свободна. */
  private trackMap(api: TutorialMapApi, time: number): void {
    if (this.mapToken !== api.mapRef) {
      this.mapToken = api.mapRef;
      this.director.on({ type: 'mapReady' });
    }
    if (!this.scene.isActive('LocalMap') || time - this.lastWorldAction < 300) return;
    this.lastWorldAction = time;
    if (api.locationId !== START_LOCATION || api.inCombat()) return;
    if (this.director.needsShed()) this.ensureShed(api);
    if (this.director.needsRat() && !api.enemyCell(TUT_RAT_GROUP) && !this.overlayOpen()) {
      const at = api.freeCellNear(4, 6) ?? api.freeCellNear(3, 10);
      if (at && api.spawnEnemy(TUT_RAT, at, TUT_RAT_GROUP)) this.director.on({ type: 'questChanged' });
    }
  }

  /** Ящик с инструментами: POI с координатами рядом с игроком (дальше он стоит там же при каждом входе). */
  private ensureShed(api: TutorialMapApi): void {
    const def = getGame().world.locations[START_LOCATION];
    if (!def) return;
    let poi = def.pois?.find((p) => p.id === TUT_SHED_POI);
    if (!poi) {
      const at = api.freeCellNear(3, 6) ?? api.freeCellNear(2, 12);
      if (!at) return;
      addLocationPoi(START_LOCATION, { id: TUT_SHED_POI, type: 'container', itemId: TUT_TOOLBOX, x: at.x, y: at.y });
      poi = def.pois?.find((p) => p.id === TUT_SHED_POI);
    }
    if (poi && !api.containerCell(TUT_SHED_CONTAINER)) api.spawnPoiCrate(poi);
  }

  /** В ящике, кроме инструментов, — обрез с патронами (один раз). */
  private fillShed(c: ContainerState | undefined): void {
    if (!c || c.id !== TUT_SHED_CONTAINER || !hasGame() || getFlag(FLAG.shedFilled)) return;
    (c.items ??= []).push({ uid: makeUid(), defId: TUT_WEAPON, count: 1 }, { uid: makeUid(), defId: TUT_AMMO, count: TUT_AMMO_COUNT });
    setFlag(FLAG.shedFilled, true);
  }

  private overlayOpen(): boolean {
    return ['Container', 'Dialogue', 'Trade', 'Pda', 'LevelUp', ...MAP_OVERLAYS].some((k) => this.scene.isActive(k));
  }

  /** Что сейчас на экране сверху. */
  private context(api: TutorialMapApi | undefined): HintContext | undefined {
    const on = (k: string) => this.scene.isActive(k);
    if (on('LevelUp')) return 'levelup';
    if (on('Dialogue')) return 'dialogue';
    if (on('Trade')) return 'trade';
    if (on('Container')) return 'container';
    if (on('Pda')) return 'pda';
    if (on('WorldMap')) return MAP_OVERLAYS.some(on) ? undefined : 'world';
    if (api && on('LocalMap')) {
      if (api.inCombat()) return 'combat';
      return MAP_OVERLAYS.some(on) ? undefined : 'map';
    }
    return undefined;
  }

  // ── Цели на экране ──────────────────────────────────────────────

  /** Клетка цели на карте (для целей на карте). */
  private targetCell(target: HintTarget, api: TutorialMapApi | undefined): Point | undefined {
    if (!api) return undefined;
    switch (target.kind) {
      case 'npc':
        return api.npcCell(target.id);
      case 'exit':
        return api.nearestExit();
      case 'enemy':
        return api.enemyCell(target.group);
      case 'container':
        return api.containerCell(target.id);
      default:
        return undefined;
    }
  }

  /**
   * Прямоугольник цели на экране (CSS px) или undefined (цели сейчас нет). Цель на карте за краем
   * экрана: clamp — прижать к краю (там стрелка), иначе undefined.
   */
  private targetRect(target: HintTarget | undefined, api: TutorialMapApi | undefined, clamp = false): ScreenRect | undefined {
    if (!target) return undefined;
    switch (target.kind) {
      case 'npc':
      case 'exit':
      case 'enemy':
      case 'container': {
        const p = this.targetCell(target, api);
        if (!p || !api) return undefined;
        const r = api.cellRect(p);
        const v = api.viewRect();
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        if (cx >= v.x && cx <= v.x + v.w && cy >= v.y && cy <= v.y + v.h) return r;
        if (!clamp) return undefined;
        const m = 16;
        return { x: Phaser.Math.Clamp(cx, v.x + m, v.x + v.w - m) - m, y: Phaser.Math.Clamp(cy, v.y + m, v.y + v.h - m) - m, w: m * 2, h: m * 2 };
      }
      case 'text': {
        const text = target.item ? findItemDef(target.item)?.name : target.key ? tk(target.key) : undefined;
        return text ? findTextRect(this.scene.get(target.scene), text, !!target.item) : undefined;
      }
      case 'worldLoc': {
        const def = getGame().world.locations[target.id];
        return def ? findTextRect(this.scene.get('WorldMap'), locName(def), false) : undefined;
      }
    }
  }

  // ── Плашка ──────────────────────────────────────────────────────

  private showPlaque(def: HintDef, api: TutorialMapApi | undefined, time: number): void {
    this.hidePlaque();
    const { width: W, height: H } = cssSize(this);
    const safe = getSafeArea();
    const p = theme.phosphor;
    const w = Math.min(W - safe.left - safe.right - 24, PLAQUE_MAX_W);
    const title = makeTermText(this, PAD, PAD, `> ${t('tut.title')}`, { fontSize: `${FONT_SIZE.small}px`, color: p.bright.css, fontStyle: 'bold' });
    const body = makeTermText(this, PAD, title.y + title.height + 4, tk(`tut.hint.${def.id}`), {
      fontSize: `${FONT_SIZE.body}px`,
      color: p.main.css,
      wordWrap: { width: w - PAD * 2, useAdvancedWrap: true },
      lineSpacing: 2,
    });
    const foot = makeTermText(this, w - PAD, body.y + body.height + 6, t('tut.tap'), { fontSize: `${FONT_SIZE.small}px`, color: p.dim.css }).setOrigin(1, 0);
    const h = foot.y + foot.height + PAD;
    const bg = this.add.graphics();
    bg.fillStyle(p.screen.num, 0.94).fillRect(0, 0, w, h);
    bg.lineStyle(2, p.main.num, 1).strokeRect(1, 1, w - 2, h - 2);
    bg.lineStyle(1, p.dim.num, 1).strokeRect(5, 5, w - 10, h - 10);
    const box = this.add.container(0, 0, [bg, title, body, foot]).setDepth(20).setSize(w, h);
    const pos = this.placePlaque(def, w, h, this.targetRect(def.target, api, true), W, H, this.avoidRects(def, api));
    box.setPosition(pos.x, pos.y);
    box.setAlpha(0);
    this.tweens.add({ targets: box, alpha: 1, duration: 160 });
    this.plaque = box;

    // Тап в любом месте закрывает подсказку (до этого ввод не уходит сцене ниже).
    this.blocker = this.add.zone(0, 0, W, H).setOrigin(0).setDepth(15).setInteractive();
    onTap(this.blocker, () => this.dismiss());
    this.shown = { def, at: time, layoutKey: `${W}x${H}` };
    this.keepOnTop();
  }

  /** Только что закрыли подсказку в этом же контексте — следующую чуть позже. */
  private inGap(ctx: HintContext, time: number): boolean {
    const l = this.lastDismiss;
    return !!l && l.context === ctx && time - l.at < HINT_GAP_MS;
  }

  /** На карте плашка по возможности не закрывает игрока и учебную крысу. */
  private avoidRects(def: HintDef, api: TutorialMapApi | undefined): ScreenRect[] {
    if (!api || (def.context !== 'map' && def.context !== 'combat')) return [];
    const out: ScreenRect[] = [];
    const add = (c: { x: number; y: number } | undefined) => {
      const r = c && api.cellRect(c);
      if (r) out.push(r);
    };
    add(api.playerCell());
    add(api.enemyCell(TUT_RAT_GROUP));
    // Панель атаки (шанс, урон) — её и объясняет подсказка, закрывать нельзя. Поле приватное у UIScene,
    // читаем только для раскладки.
    const panel = (this.scene.get('UI') as unknown as { attackPanel?: { visible: boolean; bounds: ScreenRect } }).attackPanel;
    if (def.context === 'combat' && panel?.visible) out.push(panel.bounds);
    return out;
  }

  /** Камера сдвинулась (наезд на игрока, бой) — переложить плашку, чтобы она не закрыла цель. */
  private relayout(api: TutorialMapApi | undefined): void {
    const box = this.plaque;
    const s = this.shown;
    if (!box || !s || this.tweens.isTweening(box)) return;
    const { width: W, height: H } = cssSize(this);
    const pos = this.placePlaque(s.def, box.width, box.height, this.targetRect(s.def.target, api, true), W, H, this.avoidRects(s.def, api));
    if (Math.abs(pos.x - box.x) > 4 || Math.abs(pos.y - box.y) > 4) box.setPosition(pos.x, pos.y);
  }

  /** Плашка не закрывает цель: цель внизу — плашка сверху, и наоборот; по возможности не закрывает и avoid. */
  private placePlaque(
    def: HintDef,
    w: number,
    h: number,
    target: ScreenRect | undefined,
    W: number,
    H: number,
    avoid: ScreenRect[] = [],
  ): { x: number; y: number } {
    const safe = getSafeArea();
    const mapCtx = def.context === 'map' || def.context === 'combat';
    const topY = safe.top + 8 + (def.context === 'combat' ? QUEUE_H + 6 : 0);
    const bottomY = (mapCtx ? H - hudHeight(H) : H - safe.bottom) - h - 8;
    let x = Math.round((W - w) / 2);
    let y = topY;
    if (target) {
      const cy = target.y + target.h / 2;
      y = cy < H * 0.45 ? Math.max(topY, bottomY) : topY;
      const overlaps = (yy: number) => !(target.x + target.w < x || target.x > x + w || target.y + target.h < yy || target.y > yy + h);
      if (overlaps(y)) {
        const other = y === topY ? Math.max(topY, bottomY) : topY;
        if (!overlaps(other)) y = other;
        else x = target.x + target.w / 2 < W / 2 ? Math.min(W - w - 8, target.x + target.w + 12) : Math.max(8, target.x - w - 12);
      }
    }
    // Игрок и враг: если плашка их закрывает, а на другой стороне свободно (и цель не мешает) — перенести.
    const hit = (r: ScreenRect, xx: number, yy: number) => !(r.x + r.w < xx || r.x > xx + w || r.y + r.h < yy || r.y > yy + h);
    if (avoid.some((r) => hit(r, x, y))) {
      const other = y === topY ? Math.max(topY, bottomY) : topY;
      const left = safe.left + 8;
      const right = W - safe.right - w - 8;
      const tries = [
        { x, y: other },
        { x: left, y },
        { x: right, y },
        { x: left, y: other },
        { x: right, y: other },
      ];
      const ok = tries.find((c) => !avoid.some((r) => hit(r, c.x, c.y)) && !(target && hit(target, c.x, c.y)));
      if (ok) ({ x, y } = ok);
    }
    return { x: Math.round(x), y: Math.round(y) };
  }

  private dismiss(): void {
    const s = this.shown;
    if (!s || this.time.now - s.at < MIN_SHOW_MS) return;
    this.director.dismiss(s.def.id);
    this.lastDismiss = { context: s.def.context, at: this.time.now };
    this.hidePlaque();
  }

  private hidePlaque(): void {
    this.plaque?.destroy();
    this.plaque = undefined;
    this.blocker?.destroy();
    this.blocker = undefined;
    this.shown = undefined;
    this.candidate = undefined;
    this.frame?.clear();
  }

  private keepOnTop(): void {
    const scenes = this.scene.manager.getScenes(true);
    if (scenes[scenes.length - 1] !== this) this.scene.bringToTop();
  }

  private onResize(): void {
    fitCamera(this);
    if (this.shown) {
      const def = this.shown.def;
      this.hidePlaque();
      this.candidate = { id: def.id, since: -Infinity };
    }
  }

  // ── Рамки ───────────────────────────────────────────────────────

  /** Рамка вокруг цели показанной подсказки — пульсирует. */
  private drawFrame(def: HintDef, api: TutorialMapApi | undefined): void {
    this.frame.clear();
    const r = this.targetRect(def.target, api);
    if (!r) return;
    this.pulse = (this.pulse + 1) % 60;
    const a = 0.55 + 0.45 * Math.abs(Math.sin((this.pulse / 60) * Math.PI));
    const p = theme.phosphor;
    const pad = 4;
    const x = r.x - pad;
    const y = r.y - pad;
    const w = r.w + pad * 2;
    const h = r.h + pad * 2;
    this.frame.lineStyle(2, p.bright.num, a).strokeRect(x, y, w, h);
    corners(this.frame, x - 3, y - 3, w + 6, h + 6, Math.min(10, w / 3), p.main.num, a);
  }

  /** Постоянная мягкая рамка вокруг цели обучения (и «!» над Расти, пока с ним не говорили). */
  private drawObjective(api: TutorialMapApi | undefined, ctx: HintContext | undefined): void {
    this.marker.clear();
    this.wave.setVisible(false);
    if (!api || (ctx !== 'map' && ctx !== 'combat')) return;
    const target = this.director.objective();
    if (!target || (ctx === 'combat' && target.kind !== 'enemy')) return;
    const cell = this.targetCell(target, api);
    if (!cell) return;
    const r = api.cellRect(cell);
    const view = api.viewRect();
    const p = theme.phosphor;
    const t = this.time.now / 1000;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const inside = cx >= view.x && cx <= view.x + view.w && cy >= view.y && cy <= view.y + view.h;
    if (inside) {
      const a = 0.35 + 0.3 * Math.abs(Math.sin(t * 2.5));
      corners(this.marker, r.x - 3, r.y - 3, r.w + 6, r.h + 6, Math.min(8, r.w / 3), p.bright.num, a);
      if (target.kind === 'npc' && this.director.objectiveIsGreeting()) {
        this.wave.setPosition(r.x + r.w + 6, r.y + r.h - Math.abs(Math.sin(t * 4)) * 4).setVisible(true);
      }
      return;
    }
    // Цель за краем экрана — стрелка у края в её сторону.
    const m = 16;
    const ex = Phaser.Math.Clamp(cx, view.x + m, view.x + view.w - m);
    const ey = Phaser.Math.Clamp(cy, view.y + m, view.y + view.h - m);
    const ang = Math.atan2(cy - ey, cx - ex);
    const s = 9;
    const a = 0.6 + 0.4 * Math.abs(Math.sin(t * 3));
    this.marker.fillStyle(p.bright.num, a);
    this.marker.fillTriangle(
      ex + Math.cos(ang) * s,
      ey + Math.sin(ang) * s,
      ex + Math.cos(ang + 2.4) * s,
      ey + Math.sin(ang + 2.4) * s,
      ex + Math.cos(ang - 2.4) * s,
      ey + Math.sin(ang - 2.4) * s,
    );
  }

  private clearMarks(): void {
    this.marker?.clear();
    this.wave?.setVisible(false);
  }
}

/** Уголки рамки. */
function corners(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, len: number, color: number, alpha: number): void {
  g.lineStyle(2, color, alpha);
  g.lineBetween(x, y, x + len, y).lineBetween(x, y, x, y + len);
  g.lineBetween(x + w, y, x + w - len, y).lineBetween(x + w, y, x + w, y + len);
  g.lineBetween(x, y + h, x + len, y + h).lineBetween(x, y + h, x, y + h - len);
  g.lineBetween(x + w, y + h, x + w - len, y + h).lineBetween(x + w, y + h, x + w, y + h - len);
}

/** Видим ли объект (с учётом родительских контейнеров). */
function shownOnScreen(o: Phaser.GameObjects.GameObject): boolean {
  let cur: Phaser.GameObjects.GameObject | null = o;
  while (cur) {
    const v = cur as unknown as { visible?: boolean; alpha?: number };
    if (v.visible === false || v.alpha === 0) return false;
    cur = (cur as unknown as { parentContainer?: Phaser.GameObjects.Container }).parentContainer ?? null;
  }
  return true;
}

/**
 * Найти на сцене текст (кнопку) и вернуть его прямоугольник на экране. У кнопки (контейнера с
 * подписью) берётся весь контейнер. contains — подпись содержит текст (строка предмета в списке).
 */
export function findTextRect(scene: Phaser.Scene | null, text: string, contains: boolean): ScreenRect | undefined {
  if (!scene || !scene.sys.isActive()) return undefined;
  const want = text.trim().toUpperCase();
  // Строка предмета: название целым словом («Обрез», но не «Обрезки»).
  const esc = want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const word = new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, 'u');
  let found: Phaser.GameObjects.Text | undefined;
  const walk = (list: Phaser.GameObjects.GameObject[]): void => {
    for (const o of list) {
      if (found) return;
      if (o instanceof Phaser.GameObjects.Text) {
        const s = o.text.trim().toUpperCase();
        if ((contains ? word.test(s) : s === want) && shownOnScreen(o)) found = o;
      } else if (o instanceof Phaser.GameObjects.Container) walk(o.list);
    }
  };
  walk(scene.children.list);
  if (!found) return undefined;
  const parent = found.parentContainer;
  const btn = parent && parent.list.length <= 4 && parent.width > 0 ? parent : undefined;
  const b = (btn ?? found).getBounds();
  return { x: b.x, y: b.y, w: b.width, h: b.height };
}
