import Phaser from 'phaser';
import { t } from '../core/i18n';
import { getGame, hasGame, notifyGameChanged } from '../model/game';
import type { LocationDef } from '../model/gameState';
import { pushBackHandler } from '../platform/back';
import { fitCamera } from '../platform/display';
import { glowShadow, type CrtOverlay } from '../ui/crt';
import { buildTerminalFrame } from '../ui/frame';
import type { Rect } from '../ui/metal';
import { TermButton } from '../ui/termkit';
import { charsFit, wrapText } from '../ui/textwrap';
import { FONT_SIZE, MIN_TOUCH, theme } from '../ui/theme';
import { makeTermText } from '../ui/widgets';
import { TermDialog } from '../world/dialog';
import { cellIndex, findWorldPath, inWorld, locationAt, pathMinutes, revealAround, type Cell } from '../world/grid';
import { drawPlayer, drawWorld, fitWorld, type DrawOpts, type WorldView } from '../world/render';
import { hasZones, isCellLocked, lockedCellMask, takeZoneFocus, zoneEvents, zoneName } from '../world/zoneState';
import { zoneAtCell, ZONES, zoneRect, type ZoneDef, type ZoneRect } from '../world/zones';
import { BIOME_NAMES, KIND_NAMES, WORLD_STRINGS as S, formatHours, formatTime } from '../world/strings';
import { fastTravel, fastTravelMinutes } from '../world/fastTravel';
import { createEncounterLocation, SIGHT_RADIUS, travelStep, type Encounter } from '../world/travel';
import { enterLocation } from './map/Transitions';
import { powerOn } from '../fx/transition';
import { WorldFx } from '../fx/world';
import * as quests from '../quests';
import { locName } from '../world/names';
import { placeLabels, type LabelBox } from '../world/labels';

const FRAME_TEXTURE = 'ui-world-bezel';
/** Пауза между шагами по клеткам, мс. */
const STEP_MS = 230;
const PANEL_W = 232;
/** Сдвиг пальца, после которого касание — перетаскивание карты, а не тап, CSS px. */
export const DRAG_THRESHOLD = 8;
/** Масштаб: сторона клетки, CSS px. Нижняя граница — карта целиком в области. */
const MAX_CELL = 40;
const DEFAULT_CELL = 20;
/** Подписи локаций — с такого масштаба (мельче — только у выбранной). */
const LABEL_CELL = 13;
/** Длительность рассеивания тумана над открытой зоной и полёта камеры, мс. */
const FOG_MS = 1600;
const PAN_MS = 700;

/** Масштаб и центр карты между заходами на экран (клетки). */
const camState: { cell?: number; cx?: number; cy?: number } = {};

/** Сторона клетки после масштабирования, в границах [min, max]. */
export function clampCell(cell: number, min: number, max = MAX_CELL): number {
  const c = Math.max(min, Math.min(Math.max(min, max), cell));
  // целые пиксели клетки — чёткие линии сетки (кроме самого мелкого, дробного масштаба)
  return c >= 4 && Math.round(c) >= min ? Math.round(c) : c;
}

/**
 * Левый верхний угол сетки, чтобы карта закрывала область (если больше неё) или стояла по центру
 * (если меньше): перетаскивание не уводит карту за края.
 */
export function clampOrigin(origin: number, size: number, areaStart: number, areaSize: number): number {
  if (size <= areaSize) return Math.round(areaStart + (areaSize - size) / 2);
  return Math.min(areaStart, Math.max(areaStart + areaSize - size, origin));
}

/**
 * Глобальная карта (spec 4.1, 4.2) на экране-люминофоре: сетка клеток с туманом, значки биомов,
 * открытые локации с подписями и игрок. Тап по клетке — путь и его цена во времени, повторный тап
 * или «В ПУТЬ» — идти; каждая клетка тратит время и может дать случайную встречу. Локация в клетке
 * игрока — «ВОЙТИ».
 */
export class WorldMapScene extends Phaser.Scene {
  private view: WorldView = { x: 0, y: 0, cell: 20 };
  private mapGfx!: Phaser.GameObjects.Graphics;
  private playerGfx!: Phaser.GameObjects.Graphics;
  private panel: Phaser.GameObjects.GameObject[] = [];
  private panelRect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private crt?: CrtOverlay;
  private selected?: Cell;
  private path: Cell[] = [];
  private traveling = false;
  private stepTimer?: Phaser.Time.TimerEvent;
  private dialog?: TermDialog;
  private message?: string;
  /** Эффекты карты мира (M7): бегущий огонёк пути, мерцание открытых локаций, метка цели квеста. */
  private fx?: WorldFx;
  /** Область карты на экране (остальное — панель справа). */
  private area: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private mask?: Phaser.Display.Masks.GeometryMask;
  /** Подписи локаций по id (пересоздаются, только когда меняется подпись или выделение). */
  private labelById = new Map<string, { text: Phaser.GameObjects.Text; sel: boolean; name: string }>();
  /** Касание: где началось, сдвиг карты на старте, стало ли перетаскиванием. */
  private touch?: { x: number; y: number; vx: number; vy: number; drag: boolean; id: number };
  private pinch?: { dist: number; cell: number; mx: number; my: number; vx: number; vy: number };
  /** Было ли в этом касании перетаскивание или щипок (тап по отпусканию не засчитывается). */
  private gestured = false;
  private fogFade?: DrawOpts['fogFade'];
  private anim?: Phaser.Tweens.Tween;

  constructor() {
    super('WorldMap');
  }

  init(): void {
    this.selected = undefined;
    this.path = [];
    this.traveling = false;
    this.dialog = undefined;
    this.message = undefined;
    this.labelById = new Map();
    this.touch = undefined;
    this.pinch = undefined;
    this.fogFade = undefined;
    this.anim = undefined;
  }

  create(): void {
    if (!hasGame()) {
      this.scene.start('MainMenu');
      return;
    }
    const w = getGame().world;
    revealAround(w, w.px, w.py, SIGHT_RADIUS);
    const here = locationAt(w, w.px, w.py);
    if (here) this.selected = { x: w.px, y: w.py };

    const removeBack = pushBackHandler(() => this.askMenu());
    const offTheme = theme.events.on('changed', () => this.rebuild());
    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    this.input.addPointer(1); // второй палец — щипок
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onPointer, this);
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, this.onWheel, this);
    const offZone = zoneEvents.on('opened', (z) => {
      takeZoneFocus();
      this.showZone(z);
    });
    this.input.keyboard?.on('keydown-ESC', () => this.askMenu());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
      this.input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
      this.input.off(Phaser.Input.Events.POINTER_UP, this.onPointer, this);
      this.input.off(Phaser.Input.Events.POINTER_WHEEL, this.onWheel, this);
      offZone();
      this.stopTravel();
      this.crt?.destroy();
      this.crt = undefined;
    });
    this.rebuild();
    const focus = takeZoneFocus();
    if (focus) this.showZone(focus);
    powerOn(this);
    if (import.meta.env.DEV) (globalThis as Record<string, unknown>).__worldMap = this;
  }

  // ── Вёрстка ───────────────────────────────────────────────────────

  private rebuild(): void {
    this.dialog?.destroy();
    this.dialog = undefined;
    this.crt?.destroy();
    this.anim?.stop();
    this.anim = undefined;
    this.children.removeAll(true);
    this.labelById = new Map();
    this.panel = [];
    fitCamera(this);
    const { screen, crt } = buildTerminalFrame(this, FRAME_TEXTURE, 1977);
    this.crt = crt;
    const w = getGame().world;

    const pad = 10;
    const panelW = Math.min(PANEL_W, Math.floor(screen.w * 0.34));
    const area: Rect = { x: screen.x + pad, y: screen.y + pad, w: screen.w - panelW - pad * 3, h: screen.h - pad * 2 };
    this.area = area;
    // масштаб и центр — как в прошлый раз, иначе крупно и по игроку
    const cell = clampCell(camState.cell ?? DEFAULT_CELL, this.minCell());
    this.view = { cell, x: 0, y: 0 };
    this.centerOn(camState.cx ?? w.px + 0.5, camState.cy ?? w.py + 0.5);
    this.panelRect = { x: screen.x + screen.w - panelW - pad, y: screen.y + pad, w: panelW, h: screen.h - pad * 2 };

    const maskShape = this.make.graphics({}, false).fillStyle(0xffffff).fillRect(area.x, area.y, area.w, area.h);
    this.mask = maskShape.createGeometryMask();
    this.mapGfx = this.add.graphics().setMask(this.mask);
    this.playerGfx = this.add.graphics().setMask(this.mask);
    this.tweens.add({ targets: this.playerGfx, alpha: 0.4, duration: 520, yoyo: true, repeat: -1 });
    const p = theme.phosphor;
    this.add.rectangle(area.x - 1, area.y - 1, area.w + 2, area.h + 2).setOrigin(0).setStrokeStyle(1, p.dim.num);
    this.add.rectangle(this.panelRect.x - pad / 2, this.panelRect.y, 1, this.panelRect.h, p.dim.num).setOrigin(0);
    this.fx?.destroy();
    this.fx = new WorldFx(this, this.view);
    this.fx.graphics.setMask(this.mask);
    this.redraw();
  }

  // ── Камера карты ──────────────────────────────────────────────────

  /** Самая мелкая клетка: карта целиком в области. */
  private minCell(): number {
    const w = getGame().world;
    return Math.min(DEFAULT_CELL, fitWorld(w, this.area.w, this.area.h));
  }

  /** Поставить клетку (cx, cy) (дробные, в клетках) в центр области. */
  private centerOn(cx: number, cy: number): void {
    const v = this.view;
    v.x = this.area.x + this.area.w / 2 - cx * v.cell;
    v.y = this.area.y + this.area.h / 2 - cy * v.cell;
    this.clampView();
  }

  private clampView(): void {
    const w = getGame().world;
    const v = this.view;
    v.x = clampOrigin(v.x, w.width * v.cell, this.area.x, this.area.w);
    v.y = clampOrigin(v.y, w.height * v.cell, this.area.y, this.area.h);
    camState.cell = v.cell;
    camState.cx = (this.area.x + this.area.w / 2 - v.x) / v.cell;
    camState.cy = (this.area.y + this.area.h / 2 - v.y) / v.cell;
  }

  /** Масштаб вокруг точки экрана (sx, sy): клетка под ней остаётся на месте. */
  private zoomAt(sx: number, sy: number, cell: number): void {
    const v = this.view;
    const next = clampCell(cell, this.minCell());
    if (next === v.cell) return;
    const gx = (sx - v.x) / v.cell;
    const gy = (sy - v.y) / v.cell;
    v.cell = next;
    v.x = sx - gx * next;
    v.y = sy - gy * next;
    this.clampView();
    this.redrawView();
  }

  /** Перерисовка после сдвига или масштаба (без пересоздания панели). */
  private redrawView(): void {
    const w = getGame().world;
    drawWorld(this.mapGfx, w, this.view, this.drawOpts());
    drawPlayer(this.playerGfx, this.view, w.px, w.py);
    this.fx?.setView(this.view);
    this.drawLabels();
  }

  private drawOpts(): DrawOpts {
    const g = getGame();
    return {
      selected: this.selected,
      path: this.path,
      clip: this.area,
      locked: lockedCellMask(g.world, g.flags),
      fogFade: this.fogFade,
      zones: hasZones(g.world) ? ZONES.flatMap((z) => (z.rect ? [z.rect] : [])) : undefined,
    };
  }

  private inArea(x: number, y: number): boolean {
    const a = this.area;
    return x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h;
  }

  /** Открылась зона: камера плавно едет к ней (и отдаляется, чтобы зона влезла), туман рассеивается. */
  private showZone(z: ZoneDef): void {
    if (!this.mapGfx) return;
    const r: ZoneRect = zoneRect(z);
    const from = { cell: this.view.cell, cx: camState.cx ?? 0, cy: camState.cy ?? 0 };
    const fit = Math.min(this.area.w / (r.w + 2), this.area.h / (r.h + 2));
    const to = { cell: clampCell(Math.min(from.cell, fit), this.minCell()), cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
    this.fogFade = z.rect ? { rect: z.rect, progress: 0 } : undefined;
    this.message = t('world.zoneOpened', { name: zoneName(z) });
    this.anim?.stop();
    const state = { t: 0 };
    this.anim = this.tweens.add({
      targets: state,
      t: 1,
      duration: FOG_MS,
      onUpdate: () => {
        const k = Math.min(1, (state.t * FOG_MS) / PAN_MS);
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        this.view.cell = from.cell + (to.cell - from.cell) * e;
        this.centerOn(from.cx + (to.cx - from.cx) * e, from.cy + (to.cy - from.cy) * e);
        if (this.fogFade) this.fogFade.progress = Math.max(0, (state.t * FOG_MS - PAN_MS * 0.6) / (FOG_MS - PAN_MS * 0.6));
        this.redrawView();
      },
      onComplete: () => {
        this.fogFade = undefined;
        this.anim = undefined;
        this.redraw();
      },
    });
  }

  /** Перерисовать карту, подписи и панель. */
  private redraw(): void {
    const w = getGame().world;
    drawWorld(this.mapGfx, w, this.view, this.drawOpts());
    drawPlayer(this.playerGfx, this.view, w.px, w.py);
    this.fx?.setPath(this.path);
    this.fx?.setTracked(this.trackedCell());
    this.drawLabels();
    this.drawPanel();
  }

  /**
   * Подписи открытых локаций в видимой области, без наложений (`placeLabels`): выбранная, цель квеста
   * и хабы — первыми, кому места нет — без подписи. На мелком масштабе — только у выбранной.
   * Text пересоздаётся, только если сменились подпись или выделение.
   */
  private drawLabels(): void {
    const w = getGame().world;
    const p = theme.phosphor;
    const v = this.view;
    const s = v.cell;
    const a = this.area;
    const target = this.trackedCell();
    const boxes: LabelBox[] = [];
    const seen = new Set<string>();
    for (const def of Object.values(w.locations)) {
      if (!def.discovered || def.id.includes(':')) continue;
      const isSel = !!this.selected && this.selected.x === def.wx && this.selected.y === def.wy;
      const cx = v.x + def.wx * s;
      const cy = v.y + def.wy * s;
      const visible = (isSel || s >= LABEL_CELL) && cx + s / 2 > a.x && cx + s / 2 < a.x + a.w && cy + s / 2 > a.y && cy + s / 2 < a.y + a.h;
      if (!visible || this.fogFade) continue;
      seen.add(def.id);
      const name = locName(def);
      let entry = this.labelById.get(def.id);
      if (entry && (entry.sel !== isSel || entry.name !== name)) {
        entry.text.destroy();
        entry = undefined;
      }
      if (!entry) {
        const color = isSel ? p.bright.css : p.main.css;
        const t = makeTermText(this, 0, 0, name, { fontSize: `${FONT_SIZE.small}px`, color, backgroundColor: p.screen.css });
        t.setAlpha(isSel ? 1 : 0.85).setMask(this.mask!);
        glowShadow(t, color);
        entry = { text: t, sel: isSel, name };
        this.labelById.set(def.id, entry);
      }
      const isTarget = !!target && target.x === def.wx && target.y === def.wy;
      const here = w.px === def.wx && w.py === def.wy;
      const priority = isSel ? 5 : isTarget ? 4 : here ? 3 : def.kind === 'camp' ? 2 : def.story ? 1 : 0;
      boxes.push({ id: def.id, x: cx, y: cy, w: entry.text.width, h: entry.text.height, priority, force: isSel });
    }
    const spots = placeLabels(boxes, s, a);
    for (const b of boxes) {
      const at = spots.get(b.id);
      const text = this.labelById.get(b.id)!.text.setVisible(!!at);
      if (at) text.setPosition(at.x, at.y);
    }
    for (const [id, e] of this.labelById) {
      if (seen.has(id)) continue;
      e.text.destroy();
      this.labelById.delete(id);
    }
  }

  private drawPanel(): void {
    for (const o of this.panel) o.destroy();
    this.panel = [];
    const g = getGame();
    const w = g.world;
    const r = this.panelRect;
    const p = theme.phosphor;
    const chars = charsFit(r.w, FONT_SIZE.body);
    const lines: { text: string; color: string }[] = [];
    const push = (text: string, color: string = p.main.css) => {
      for (const l of wrapText(text, chars)) lines.push({ text: l, color });
    };
    push(S.title, p.bright.css);
    push(formatTime(g.time), p.dim.css);
    push('─'.repeat(chars), p.dark.css);

    const sel = this.selected ?? { x: w.px, y: w.py };
    const cell = w.cells[cellIndex(w, sel.x, sel.y)]!;
    const atPlayer = sel.x === w.px && sel.y === w.py;
    const loc = locationAt(w, sel.x, sel.y);
    const locked = isCellLocked(w, g.flags, sel.x, sel.y);
    if (atPlayer) push(`${S.here}`, p.bright.css);
    const reserve = locked && !zoneAtCell(sel.x, sel.y);
    if (locked) {
      push(reserve ? S.reserve : S.zoneLocked, p.bright.css);
      push(reserve ? S.reserveHint : S.zoneLockedHint, p.dim.css);
    } else if (!cell.revealed) push(S.unknown);
    else {
      if (loc) {
        push(locName(loc), p.bright.css);
        push(`${KIND_NAMES[loc.kind]}, ${loc.visited ? S.visited : S.notVisited}`, p.dim.css);
      }
      push(`${BIOME_NAMES[cell.biome]} · ${S.danger} ${loc?.danger ?? cell.danger}`);
    }
    const fast = !atPlayer && !this.traveling && loc ? fastTravelMinutes(g, loc.id) : null;
    if (fast !== null) push(t('world.fastTravel', { time: formatHours(fast) }), p.main.css);
    if (!atPlayer && !locked) {
      if (this.path.length) push(`${S.path}: ${this.path.length} ${S.cells} ${formatHours(pathMinutes(w, { x: w.px, y: w.py }, this.path))}`);
      else push(cell.biome === 'mountains' && cell.revealed ? S.mountains : S.noPath, p.dim.css);
    }
    if (this.message) {
      push('');
      push(this.message, p.bright.css);
    }
    if (!this.selected && !this.message) {
      push('');
      push(S.tapHint, p.dim.css);
    }

    const btnH = MIN_TOUCH;
    const gap = 8;
    const maxLines = Math.max(1, Math.floor((r.h - btnH * 2 - gap * 2) / 20));
    // Цвет у Text один; строки разных цветов — отдельными объектами.
    lines.slice(0, maxLines).forEach((l, i) => {
      const t = glowShadow(makeTermText(this, r.x, r.y + i * 20, l.text, { color: l.color }).setOrigin(0), l.color);
      this.panel.push(t);
    });

    // Кнопки: действие и меню.
    const by = r.y + r.h - btnH;
    const menu = new TermButton(this, r.x, by, r.w, btnH, S.menu, () => this.askMenu());
    this.panel.push(menu);
    let label: string = S.go;
    let action: (() => void) | undefined;
    if (this.traveling) {
      label = S.stop;
      action = () => this.stopTravel(true);
    } else if (atPlayer && loc) {
      label = S.enter;
      action = () => this.enter(loc);
    } else if (fast !== null && loc) {
      // из хаба в открытый хаб — быстрый переход; двойной тап по клетке — обычный путь со встречами
      label = S.fastGo;
      action = () => this.fastTravelTo(loc);
    } else if (this.path.length) {
      action = () => this.startTravel();
    }
    const act = new TermButton(this, r.x, by - btnH - gap, r.w, btnH, label, () => action?.(), FONT_SIZE.large);
    act.setEnabled(!!action).setSelected(!!action && !this.traveling);
    this.panel.push(act);
  }

  // ── Ввод ──────────────────────────────────────────────────────────

  /** Точка указателя в CSS px сцены. */
  private pointAt(ptr: Phaser.Input.Pointer): { x: number; y: number } {
    const pt = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
    return { x: pt.x, y: pt.y };
  }

  /** Два пальца на экране: [первый, второй] или undefined. */
  private twoFingers(): [Phaser.Input.Pointer, Phaser.Input.Pointer] | undefined {
    const down = this.input.manager.pointers.filter((q) => q.isDown);
    return down.length >= 2 ? [down[0]!, down[1]!] : undefined;
  }

  private onDown(ptr: Phaser.Input.Pointer): void {
    if (this.dialog?.isOpen) return;
    const pt = this.pointAt(ptr);
    const two = this.twoFingers();
    if (two) {
      const a = this.pointAt(two[0]);
      const b = this.pointAt(two[1]);
      this.pinch = { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), cell: this.view.cell, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, vx: this.view.x, vy: this.view.y };
      this.touch = undefined;
      this.gestured = true;
      return;
    }
    this.gestured = false;
    this.touch = this.inArea(pt.x, pt.y) ? { x: pt.x, y: pt.y, vx: this.view.x, vy: this.view.y, drag: false, id: ptr.id } : undefined;
  }

  private onMove(ptr: Phaser.Input.Pointer): void {
    if (this.dialog?.isOpen || this.anim) return;
    const two = this.twoFingers();
    if (two && this.pinch) {
      const a = this.pointAt(two[0]);
      const b = this.pointAt(two[1]);
      const pc = this.pinch;
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      // клетка под серединой пальцев на старте щипка остаётся под их серединой
      const gx = (pc.mx - pc.vx) / pc.cell;
      const gy = (pc.my - pc.vy) / pc.cell;
      const cell = clampCell(pc.cell * (dist / pc.dist), this.minCell());
      this.view.cell = cell;
      this.view.x = mx - gx * cell;
      this.view.y = my - gy * cell;
      this.clampView();
      this.redrawView();
      return;
    }
    const t = this.touch;
    if (!t || !ptr.isDown || ptr.id !== t.id) return;
    const pt = this.pointAt(ptr);
    const dx = pt.x - t.x;
    const dy = pt.y - t.y;
    if (!t.drag && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    t.drag = true;
    this.gestured = true;
    this.view.x = t.vx + dx;
    this.view.y = t.vy + dy;
    this.clampView();
    this.redrawView();
  }

  private onWheel(ptr: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number): void {
    if (this.dialog?.isOpen || this.anim) return;
    const pt = this.pointAt(ptr);
    if (!this.inArea(pt.x, pt.y)) return;
    this.zoomAt(pt.x, pt.y, this.view.cell * Math.exp(-dy * 0.0015));
  }

  private onPointer(ptr: Phaser.Input.Pointer): void {
    if (this.dialog?.isOpen) return;
    const touch = this.touch;
    if (this.pinch) {
      // щипок кончается, когда отпущен последний палец
      if (!this.twoFingers()) this.pinch = undefined;
      return;
    }
    this.touch = undefined;
    if (this.gestured || !touch || touch.drag || ptr.id !== touch.id || this.anim) return;
    const w = getGame().world;
    // клетка — по точке касания (дрожание пальца до порога перетаскивания не сдвигает выбор)
    const pt = { x: touch.x, y: touch.y };
    const x = Math.floor((pt.x - this.view.x) / this.view.cell);
    const y = Math.floor((pt.y - this.view.y) / this.view.cell);
    if (!inWorld(w, x, y)) return;
    if (this.traveling) {
      this.stopTravel(true);
      return;
    }
    const same = this.selected && this.selected.x === x && this.selected.y === y;
    if (same && this.path.length) {
      this.startTravel();
      return;
    }
    this.select({ x, y });
  }

  private select(c: Cell): void {
    const w = getGame().world;
    this.selected = c;
    this.message = undefined;
    this.path = c.x === w.px && c.y === w.py ? [] : (findWorldPath(w, { x: w.px, y: w.py }, c, this.lockedMask()) ?? []);
    this.redraw();
  }

  /** Игрок ушёл к краю видимой области — камера за ним. */
  private followPlayer(): void {
    const w = getGame().world;
    const v = this.view;
    const m = v.cell * 2;
    const sx = v.x + (w.px + 0.5) * v.cell;
    const sy = v.y + (w.py + 0.5) * v.cell;
    const a = this.area;
    if (sx < a.x + m || sy < a.y + m || sx > a.x + a.w - m || sy > a.y + a.h - m) this.centerOn(w.px + 0.5, w.py + 0.5);
  }

  private lockedMask(): Uint8Array | undefined {
    const g = getGame();
    return lockedCellMask(g.world, g.flags);
  }

  // ── Путешествие ───────────────────────────────────────────────────

  private startTravel(): void {
    if (this.traveling || this.path.length === 0) return;
    this.traveling = true;
    this.message = S.traveling;
    this.redraw();
    this.stepTimer = this.time.addEvent({ delay: STEP_MS, loop: true, callback: () => this.step() });
  }

  private stopTravel(redraw = false): void {
    this.stepTimer?.remove();
    this.stepTimer = undefined;
    if (!this.traveling) return;
    this.traveling = false;
    if (this.message === S.traveling) this.message = undefined;
    // Путь пересчитываем от новой клетки до той же цели.
    if (this.selected) {
      const w = getGame().world;
      this.path = findWorldPath(w, { x: w.px, y: w.py }, this.selected, this.lockedMask()) ?? [];
    }
    if (redraw) this.redraw();
  }

  private step(): void {
    const next = this.path.shift();
    if (!next) {
      this.arrive();
      return;
    }
    const g = getGame();
    const res = travelStep(g, next);
    notifyGameChanged();
    for (const d of res.discovered) if (!d.id.includes(':')) this.fx?.flickerAt({ x: d.wx, y: d.wy });
    this.followPlayer();
    if (res.discovered.length) this.message = `${S.discovered}: ${res.discovered.map((d) => locName(d)).join(', ')}`;
    if (res.encounter) {
      this.stopTravelKeepPath();
      this.redraw();
      this.showEncounter(res.encounter);
      return;
    }
    if (this.path.length === 0) this.arrive();
    else this.redraw();
  }

  /** Быстрый переход между хабами глав: мгновенно по пути, время тратится, встреч нет. */
  private fastTravelTo(loc: LocationDef): void {
    const g = getGame();
    const res = fastTravel(g, loc.id);
    if (!res) return;
    notifyGameChanged();
    for (const d of res.discovered) if (!d.id.includes(':')) this.fx?.flickerAt({ x: d.wx, y: d.wy });
    this.path = [];
    this.selected = { x: g.world.px, y: g.world.py };
    this.message = t('world.fastArrived', { name: locName(loc), time: formatHours(res.minutes) });
    this.followPlayer();
    this.redraw();
  }

  /** Встреча прерывает путь, но остаток пути помним — «ДАЛЬШЕ» продолжит. */
  private stopTravelKeepPath(): void {
    this.stepTimer?.remove();
    this.stepTimer = undefined;
    this.traveling = false;
  }

  private arrive(): void {
    this.stopTravelKeepPath();
    const w = getGame().world;
    const loc = locationAt(w, w.px, w.py);
    if (loc) {
      this.selected = { x: w.px, y: w.py };
      this.message = `${S.arrived}: ${locName(loc)}`;
    } else if (this.message === S.traveling) this.message = undefined;
    this.path = [];
    this.redraw();
  }

  private showEncounter(enc: Encounter): void {
    const go = () => this.enterEncounter(enc);
    const onward = () => {
      this.dialog = undefined;
      this.message = undefined;
      if (this.path.length) this.startTravel();
      else this.arrive();
    };
    switch (enc.type) {
      case 'ambush':
        this.dialog = new TermDialog(this, { title: S.encounterAmbushTitle, text: S.encounterAmbush, options: [{ label: S.toFight, action: go }] });
        break;
      case 'trader':
        this.dialog = new TermDialog(this, {
          title: S.encounterTraderTitle,
          text: S.encounterTrader,
          options: [
            { label: S.passBy, action: onward },
            { label: S.approach, action: go },
          ],
          cancel: onward,
        });
        break;
      case 'nothing':
        this.dialog = new TermDialog(this, {
          title: S.encounterNothingTitle,
          text: S.encounterNothing,
          options: [
            { label: S.lookAround, action: go },
            { label: S.onward, action: onward },
          ],
          cancel: onward,
        });
        break;
    }
  }

  private enterEncounter(enc: Encounter): void {
    const def = createEncounterLocation(getGame(), enc);
    enterLocation(this, def.id);
  }

  private enter(loc: LocationDef): void {
    this.stopTravel();
    enterLocation(this, loc.id);
  }

  /** Клетка локации отслеживаемого квеста, если она открыта на карте. */
  private trackedCell(): { x: number; y: number } | undefined {
    const id = quests.getTrackedQuest();
    const target = id ? quests.questTarget(id) : undefined;
    const loc = target?.known ? getGame().world.locations[target.locationId] : undefined;
    return loc?.discovered ? { x: loc.wx, y: loc.wy } : undefined;
  }

  private askMenu(): void {
    if (this.dialog?.isOpen) return;
    this.stopTravel(true);
    this.dialog = new TermDialog(this, {
      title: S.menuTitle,
      text: S.menuConfirm,
      options: [
        { label: S.no, action: () => (this.dialog = undefined) },
        { label: S.yes, action: () => this.scene.start('MainMenu') },
      ],
      cancel: () => (this.dialog = undefined),
    });
  }
}
