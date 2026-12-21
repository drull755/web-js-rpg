import Phaser from 'phaser';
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
import { drawPlayer, drawWorld, fitWorld, type WorldView } from '../world/render';
import { BIOME_NAMES, KIND_NAMES, WORLD_STRINGS as S, formatHours, formatTime } from '../world/strings';
import { createEncounterLocation, SIGHT_RADIUS, travelStep, type Encounter } from '../world/travel';
import { enterLocation } from './map/Transitions';
import { powerOn } from '../fx/transition';
import { WorldFx } from '../fx/world';
import * as quests from '../quests';
import { locName } from '../world/names';

const FRAME_TEXTURE = 'ui-world-bezel';
/** Пауза между шагами по клеткам, мс. */
const STEP_MS = 230;
const PANEL_W = 232;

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
  private labels: Phaser.GameObjects.Text[] = [];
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

  constructor() {
    super('WorldMap');
  }

  init(): void {
    this.selected = undefined;
    this.path = [];
    this.traveling = false;
    this.dialog = undefined;
    this.message = undefined;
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
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onPointer, this);
    this.input.keyboard?.on('keydown-ESC', () => this.askMenu());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      removeBack();
      offTheme();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
      this.input.off(Phaser.Input.Events.POINTER_UP, this.onPointer, this);
      this.stopTravel();
      this.crt?.destroy();
      this.crt = undefined;
    });
    this.rebuild();
    powerOn(this);
    if (import.meta.env.DEV) (globalThis as Record<string, unknown>).__worldMap = this;
  }

  // ── Вёрстка ───────────────────────────────────────────────────────

  private rebuild(): void {
    this.dialog?.destroy();
    this.dialog = undefined;
    this.crt?.destroy();
    this.children.removeAll(true);
    this.labels = [];
    this.panel = [];
    fitCamera(this);
    const { screen, crt } = buildTerminalFrame(this, FRAME_TEXTURE, 1977);
    this.crt = crt;
    const w = getGame().world;

    const pad = 10;
    const panelW = Math.min(PANEL_W, Math.floor(screen.w * 0.34));
    const area: Rect = { x: screen.x + pad, y: screen.y + pad, w: screen.w - panelW - pad * 3, h: screen.h - pad * 2 };
    const cell = fitWorld(w, area.w, area.h);
    this.view = {
      cell,
      x: Math.round(area.x + (area.w - cell * w.width) / 2),
      y: Math.round(area.y + (area.h - cell * w.height) / 2),
    };
    this.panelRect = { x: screen.x + screen.w - panelW - pad, y: screen.y + pad, w: panelW, h: screen.h - pad * 2 };

    this.mapGfx = this.add.graphics();
    this.playerGfx = this.add.graphics();
    this.tweens.add({ targets: this.playerGfx, alpha: 0.4, duration: 520, yoyo: true, repeat: -1 });
    const p = theme.phosphor;
    this.add
      .rectangle(this.view.x - 1, this.view.y - 1, cell * w.width + 2, cell * w.height + 2)
      .setOrigin(0)
      .setStrokeStyle(1, p.dim.num);
    this.add.rectangle(this.panelRect.x - pad / 2, this.panelRect.y, 1, this.panelRect.h, p.dim.num).setOrigin(0);
    this.fx?.destroy();
    this.fx = new WorldFx(this, this.view);
    this.redraw();
  }

  /** Перерисовать карту, подписи и панель. */
  private redraw(): void {
    const w = getGame().world;
    drawWorld(this.mapGfx, w, this.view, { selected: this.selected, path: this.path });
    drawPlayer(this.playerGfx, this.view, w.px, w.py);
    this.fx?.setPath(this.path);
    this.fx?.setTracked(this.trackedCell());
    this.drawLabels();
    this.drawPanel();
  }

  private drawLabels(): void {
    for (const l of this.labels) l.destroy();
    this.labels = [];
    const w = getGame().world;
    const p = theme.phosphor;
    const s = this.view.cell;
    const right = this.view.x + s * w.width;
    for (const def of Object.values(w.locations)) {
      if (!def.discovered || def.id.includes(':')) continue;
      const isSel = this.selected && this.selected.x === def.wx && this.selected.y === def.wy;
      const color = isSel ? p.bright.css : p.main.css;
      const t = makeTermText(this, 0, 0, locName(def), { fontSize: `${FONT_SIZE.small}px`, color, backgroundColor: p.screen.css });
      // Подпись справа от значка; если не влезает — слева.
      let x = this.view.x + (def.wx + 1) * s + 2;
      if (x + t.width > right) x = this.view.x + def.wx * s - 2 - t.width;
      const y = this.view.y + def.wy * s + s / 2 - t.height / 2;
      t.setPosition(Math.round(x), Math.round(y)).setAlpha(isSel ? 1 : 0.85);
      glowShadow(t, color);
      this.labels.push(t);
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
    if (atPlayer) push(`${S.here}`, p.bright.css);
    if (!cell.revealed) push(S.unknown);
    else {
      if (loc) {
        push(locName(loc), p.bright.css);
        push(`${KIND_NAMES[loc.kind]}, ${loc.visited ? S.visited : S.notVisited}`, p.dim.css);
      }
      push(`${BIOME_NAMES[cell.biome]} · ${S.danger} ${loc?.danger ?? cell.danger}`);
    }
    if (!atPlayer) {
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
    } else if (this.path.length) {
      action = () => this.startTravel();
    }
    const act = new TermButton(this, r.x, by - btnH - gap, r.w, btnH, label, () => action?.(), FONT_SIZE.large);
    act.setEnabled(!!action).setSelected(!!action && !this.traveling);
    this.panel.push(act);
  }

  // ── Ввод ──────────────────────────────────────────────────────────

  private onPointer(ptr: Phaser.Input.Pointer): void {
    if (this.dialog?.isOpen) return;
    const w = getGame().world;
    const cam = this.cameras.main;
    const pt = cam.getWorldPoint(ptr.x, ptr.y);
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
    this.path = c.x === w.px && c.y === w.py ? [] : (findWorldPath(w, { x: w.px, y: w.py }, c) ?? []);
    this.redraw();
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
      this.path = findWorldPath(w, { x: w.px, y: w.py }, this.selected) ?? [];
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
