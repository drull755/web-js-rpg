/**
 * Переходы «ЭЛТ-включение / выключение» между глобальной картой и локациями. Отдельная сцена
 * поверх всех (своя камера в CSS px, не зависит от зума карты): выключение сжимает картинку в
 * яркую горизонтальную линию, затем в точку; включение — наоборот, из линии в весь экран.
 * Между ними экран держится чёрным, пока следующая сцена не позовёт powerOn (или не выйдет время).
 * Эффекты выключены — переходы мгновенные.
 */
import Phaser from 'phaser';
import { fitCamera } from '../platform/display';
import { gameSettings } from '../ui/settings';

export const TRANSITION_SCENE = 'FxTransition';

const OFF_MS = 260;
const ON_MS = 300;
/** Сколько держать чёрный экран, если следующая сцена так и не позвала powerOn. */
const HOLD_MAX_MS = 700;

type Mode = 'idle' | 'off' | 'hold' | 'on';

/** Доля открытой картинки (0..1) и ширина линии (0..1) в момент `t` (0..1) выключения. */
export function powerOffShape(t: number): { open: number; line: number } {
  const k = Math.min(1, Math.max(0, t));
  // 0..0.7 — сжатие по вертикали, 0.7..1 — линия сжимается в точку
  if (k < 0.7) return { open: 1 - easeIn(k / 0.7), line: 1 };
  return { open: 0, line: k >= 1 ? 0 : 1 - easeIn((k - 0.7) / 0.3) };
}

/** Включение — выключение задом наперёд. */
export function powerOnShape(t: number): { open: number; line: number } {
  return powerOffShape(1 - Math.min(1, Math.max(0, t)));
}

const easeIn = (x: number): number => x * x;

export class TransitionScene extends Phaser.Scene {
  private gfx!: Phaser.GameObjects.Graphics;
  private mode: Mode = 'idle';
  private t = 0;
  private then?: () => void;
  /** create() отработал — можно рисовать. */
  ready = false;

  constructor() {
    super(TRANSITION_SCENE);
  }

  create(): void {
    fitCamera(this);
    this.gfx = this.add.graphics();
    this.mode = 'idle';
    this.ready = true;
    const onResize = () => fitCamera(this);
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.ready = false;
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
    });
  }

  get busy(): boolean {
    return this.mode === 'off';
  }

  startOff(then: () => void): void {
    this.mode = 'off';
    this.t = 0;
    this.then = then;
    this.scene.bringToTop();
  }

  startOn(): void {
    this.mode = 'on';
    this.t = 0;
    this.scene.bringToTop();
  }

  override update(_time: number, delta: number): void {
    if (this.mode === 'idle') return;
    this.t += delta;
    const g = this.gfx.clear();
    const dpr = this.cameras.main.zoom || 1;
    const W = this.scale.width / dpr;
    const H = this.scale.height / dpr;
    if (this.mode === 'off') {
      const k = this.t / OFF_MS;
      this.draw(g, W, H, powerOffShape(k), k);
      if (k >= 1) {
        this.mode = 'hold';
        this.t = 0;
        const fn = this.then;
        this.then = undefined;
        fn?.();
        this.scene.bringToTop();
      }
    } else if (this.mode === 'hold') {
      g.fillStyle(0x000000, 1).fillRect(0, 0, W, H);
      if (this.t >= HOLD_MAX_MS) this.startOn();
    } else {
      const k = this.t / ON_MS;
      this.draw(g, W, H, powerOnShape(k), 1 - k);
      if (k >= 1) {
        this.mode = 'idle';
        g.clear();
      }
    }
  }

  private draw(g: Phaser.GameObjects.Graphics, W: number, H: number, s: { open: number; line: number }, glow: number): void {
    const cy = Math.round(H / 2);
    const half = Math.round((H / 2) * s.open);
    g.fillStyle(0x000000, 1);
    g.fillRect(0, 0, W, cy - half);
    g.fillRect(0, cy + half, W, H - cy - half);
    if (s.open <= 0) {
      // линия → точка
      const lw = Math.max(2, Math.round(W * s.line));
      g.fillRect(0, cy - 2, W, 4);
      g.fillStyle(0xeaffef, 0.9).fillRect(Math.round((W - lw) / 2), cy - 1, lw, 2);
      return;
    }
    // яркие края «луча» и лёгкая засветка картинки
    g.fillStyle(0xeaffef, 0.85).fillRect(0, cy - half - 1, W, 2).fillRect(0, cy + half - 1, W, 2);
    if (glow > 0) g.fillStyle(0xffffff, 0.12 * Math.min(1, glow)).fillRect(0, cy - half, W, half * 2);
  }
}

function overlay(scene: Phaser.Scene): TransitionScene {
  const mgr = scene.scene.manager;
  let s = mgr.getScene(TRANSITION_SCENE) as TransitionScene | null;
  if (!s) s = mgr.add(TRANSITION_SCENE, TransitionScene, false) as TransitionScene;
  if (!mgr.isActive(TRANSITION_SCENE)) mgr.run(TRANSITION_SCENE);
  return s;
}

/**
 * Выключить экран и затем выполнить `then` (смену сцены). Повторный вызов во время выключения
 * игнорируется. Без эффектов — `then` сразу.
 */
export function powerOff(scene: Phaser.Scene, then: () => void): void {
  if (!gameSettings.fx) {
    then();
    return;
  }
  const s = overlay(scene);
  if (!s.ready) {
    // сцена только что запущена — create() отработает в этом же шаге менеджера
    scene.time.delayedCall(0, () => (s.busy ? undefined : s.startOff(then)));
    return;
  }
  if (s.busy) return;
  s.startOff(then);
}

/** Включить экран (новая сцена готова). */
export function powerOn(scene: Phaser.Scene): void {
  if (!gameSettings.fx) {
    const s = scene.scene.manager.getScene(TRANSITION_SCENE) as TransitionScene | null;
    if (s?.ready) s.startOn();
    return;
  }
  const s = overlay(scene);
  if (!s.ready) {
    scene.time.delayedCall(0, () => s.startOn());
    return;
  }
  s.startOn();
}
