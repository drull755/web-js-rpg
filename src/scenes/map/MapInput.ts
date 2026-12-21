/**
 * Жесты на карте (spec 10.1, 10.2): тап / ЛКМ, долгий тап / ПКМ, перетаскивание одним пальцем, щипок, колесо.
 * Отличает тап от перетаскивания по порогу сдвига. Касания, начатые в зоне HUD (низ экрана),
 * не обрабатываются. Клавиатура (WASD/стрелки) — опрос через `heldDirection()`.
 */
import Phaser from 'phaser';
import { getDpr } from '../../platform/display';
import { DRAG_THRESHOLD, HUD_HEIGHT_RATIO, LONG_PRESS_MS, PINCH_STEP } from './constants';

export interface MapInputHandlers {
  /** Тап в точке экрана (координаты canvas). */
  onTap(screenX: number, screenY: number): void;
  /** Долгий тап (удержание без сдвига) или ПКМ в точке экрана. Тапа после него не будет. */
  onLongPress(screenX: number, screenY: number): void;
  /** Начало перетаскивания камеры. */
  onDragStart(): void;
  /** Сдвиг камеры на (dx, dy) пикселей canvas. */
  onDrag(dx: number, dy: number): void;
  /** Шаг зума: +1 — ближе, -1 — дальше. */
  onZoomStep(dir: 1 | -1): void;
}

interface Touch {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  /** Таймер долгого тапа. */
  timer?: Phaser.Time.TimerEvent;
  /** Долгий тап уже сработал — отпускание не считается тапом. */
  long?: boolean;
}

const KEY_DIRS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

/** Сколько коротких нажатий клавиш запоминается, пока персонаж ещё идёт. */
const MAX_QUEUED_STEPS = 3;

/** Минимальный интервал между шагами зума колесом (тачпады шлют десятки событий). */
const WHEEL_COOLDOWN_MS = 180;

export class MapInput {
  private readonly touches = new Map<number, Touch>();
  private dragging = false;
  /** В жесте участвовало больше одного пальца — тапа не будет до полного отпускания. */
  private multi = false;
  private pinchBase = 0;
  private lastWheel = 0;
  /** Короткие нажатия (вниз и вверх между кадрами) не теряются: каждое — один шаг. */
  private readonly tapped: { dx: number; dy: number }[] = [];
  private readonly keys?: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly handlers: MapInputHandlers,
  ) {
    const input = scene.input;
    input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
    input.on(Phaser.Input.Events.POINTER_WHEEL, this.onWheel, this);
    input.mouse?.disableContextMenu(); // ПКМ — осмотр

    const kb = input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      this.keys = kb.addKeys(
        { up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D },
        false,
      ) as MapInput['keys'];
      kb.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.onKeyDown, this);
    }

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /** Направление удерживаемых клавиш движения или null. */
  heldDirection(): { dx: number; dy: number } | null {
    const k = this.keys;
    if (!k) return null;
    const dx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    const dy = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      this.tapped.length = 0;
      return { dx, dy };
    }
    return this.tapped.shift() ?? null;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.repeat) return; // автоповтор — это удержание, его ведёт опрос isDown
    const dir = KEY_DIRS[e.code];
    if (dir && this.tapped.length < MAX_QUEUED_STEPS) this.tapped.push({ dx: dir[0], dy: dir[1] });
  }

  /** Верхняя граница зоны HUD в пикселях canvas. */
  hudTop(): number {
    return this.scene.scale.height * (1 - HUD_HEIGHT_RATIO);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (p.y >= this.hudTop()) return; // зона HUD — не наша
    if (!p.wasTouch && p.button === 2) {
      this.handlers.onLongPress(p.x, p.y);
      return;
    }
    if (p.button !== 0 && !p.wasTouch) return; // СКМ не используется
    const t: Touch = { startX: p.x, startY: p.y, lastX: p.x, lastY: p.y };
    this.touches.set(p.id, t);
    if (this.touches.size >= 2) {
      this.multi = true;
      this.dragging = false;
      this.pinchBase = this.pinchDistance();
      this.cancelLongPress();
      return;
    }
    t.timer = this.scene.time.delayedCall(LONG_PRESS_MS, () => {
      t.timer = undefined;
      if (this.dragging || this.multi || this.touches.get(p.id) !== t) return;
      t.long = true;
      this.handlers.onLongPress(t.startX, t.startY);
    });
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const t = this.touches.get(p.id);
    if (!t) return;
    const dx = p.x - t.lastX;
    const dy = p.y - t.lastY;
    t.lastX = p.x;
    t.lastY = p.y;

    if (this.touches.size >= 2) {
      const dist = this.pinchDistance();
      if (this.pinchBase > 0 && dist > 0) {
        const ratio = dist / this.pinchBase;
        if (ratio >= PINCH_STEP) {
          this.handlers.onZoomStep(1);
          this.pinchBase = dist;
        } else if (ratio <= 1 / PINCH_STEP) {
          this.handlers.onZoomStep(-1);
          this.pinchBase = dist;
        }
      }
      return;
    }
    if (this.multi) return; // остался один палец после щипка — не двигаем камеру рывком

    if (!this.dragging) {
      const moved = Math.hypot(p.x - t.startX, p.y - t.startY) / getDpr();
      if (moved < DRAG_THRESHOLD) return;
      if (t.long) return; // после осмотра палец не двигает камеру до отпускания
      this.dragging = true;
      this.cancelLongPress();
      this.handlers.onDragStart();
      this.handlers.onDrag(p.x - t.startX, p.y - t.startY); // догоняем порог, чтобы карта не «прыгала»
      return;
    }
    this.handlers.onDrag(dx, dy);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const t = this.touches.get(p.id);
    if (!t) return;
    this.touches.delete(p.id);
    t.timer?.remove();
    if (!this.dragging && !this.multi && !t.long) this.handlers.onTap(t.startX, t.startY);
    if (this.touches.size === 0) {
      this.dragging = false;
      this.multi = false;
    } else if (this.touches.size === 1) {
      this.pinchBase = 0;
    }
  }

  private onWheel(p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number): void {
    if (p.y >= this.hudTop() || dy === 0) return;
    const now = this.scene.time.now;
    if (now - this.lastWheel < WHEEL_COOLDOWN_MS) return;
    this.lastWheel = now;
    this.handlers.onZoomStep(dy < 0 ? 1 : -1);
  }

  private cancelLongPress(): void {
    for (const t of this.touches.values()) {
      t.timer?.remove();
      t.timer = undefined;
    }
  }

  private pinchDistance(): number {
    const [a, b] = [...this.touches.values()];
    return a && b ? Math.hypot(a.lastX - b.lastX, a.lastY - b.lastY) : 0;
  }

  private destroy(): void {
    const input = this.scene.input;
    input.off(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
    input.off(Phaser.Input.Events.POINTER_WHEEL, this.onWheel, this);
    input.keyboard?.off(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.onKeyDown, this);
    this.cancelLongPress();
    this.touches.clear();
  }
}
