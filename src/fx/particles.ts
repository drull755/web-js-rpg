/**
 * Пиксельные частицы: кровь, искры, пыль, обломки взрыва. Хранятся в типизированных массивах
 * фиксированной ёмкости (кольцевой буфер: при переполнении затирается самая старая частица),
 * так что за долгий бой память не растёт и сборщику мусора нечего убирать.
 * Симуляция без Phaser — рисует ParticleLayer (src/fx/layer.ts) одним Graphics.
 */

export interface EmitOptions {
  x: number;
  y: number;
  /** Сколько частиц. */
  count: number;
  /** Цвета (выбираются по очереди случайно). */
  colors: readonly number[];
  /** Скорость, px/с: от и до. */
  speed: [number, number];
  /** Направление, радианы, и разброс вокруг него (Math.PI — во все стороны). */
  angle?: number;
  spread?: number;
  /** Время жизни, мс: от и до. */
  life: [number, number];
  /** Ускорение вниз, px/с² (кровь падает, искры — тоже, пыль — нет). */
  gravity?: number;
  /** Торможение: доля скорости, теряемая за секунду (0..1). */
  drag?: number;
  /** Размер в пикселях мира (1 или 2). */
  size?: number;
  /** Разброс точки рождения, px. */
  jitter?: number;
}

/** Генератор случайных чисел [0, 1): Math.random в игре, детерминированный в тестах. */
export type Rand = () => number;

export class ParticleField {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly gravity: Float32Array;
  readonly drag: Float32Array;
  readonly color: Uint32Array;
  readonly size: Uint8Array;
  /** Индекс следующей ячейки кольцевого буфера. */
  private head = 0;
  private alive = 0;

  constructor(
    readonly capacity: number,
    private readonly rand: Rand = Math.random,
  ) {
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.life = new Float32Array(capacity); // 0 — ячейка свободна
    this.gravity = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.color = new Uint32Array(capacity);
    this.size = new Uint8Array(capacity);
  }

  /** Живых частиц. */
  get count(): number {
    return this.alive;
  }

  emit(o: EmitOptions): void {
    const r = this.rand;
    const n = Math.min(o.count, this.capacity);
    const spread = o.spread ?? Math.PI;
    const base = o.angle ?? 0;
    const jitter = o.jitter ?? 0;
    for (let k = 0; k < n; k++) {
      const i = this.head;
      this.head = (this.head + 1) % this.capacity;
      if (this.life[i]! <= 0) this.alive++;
      const a = base + (r() * 2 - 1) * spread;
      const sp = o.speed[0] + r() * (o.speed[1] - o.speed[0]);
      this.x[i] = o.x + (r() * 2 - 1) * jitter;
      this.y[i] = o.y + (r() * 2 - 1) * jitter;
      this.vx[i] = Math.cos(a) * sp;
      this.vy[i] = Math.sin(a) * sp;
      this.age[i] = 0;
      this.life[i] = Math.max(1, o.life[0] + r() * (o.life[1] - o.life[0]));
      this.gravity[i] = o.gravity ?? 0;
      this.drag[i] = o.drag ?? 0;
      this.color[i] = o.colors[Math.floor(r() * o.colors.length)] ?? 0xffffff;
      this.size[i] = o.size ?? 1;
    }
  }

  /** Шаг симуляции на `dtMs` миллисекунд. */
  step(dtMs: number): void {
    if (this.alive === 0) return;
    const dt = Math.min(dtMs, 100) / 1000; // длинный кадр (вкладка в фоне) — без «телепортов»
    for (let i = 0; i < this.capacity; i++) {
      const life = this.life[i]!;
      if (life <= 0) continue;
      const age = this.age[i]! + dtMs;
      if (age >= life) {
        this.life[i] = 0;
        this.alive--;
        continue;
      }
      this.age[i] = age;
      const k = 1 - Math.min(1, this.drag[i]! * dt);
      this.vx[i] = this.vx[i]! * k;
      this.vy[i] = this.vy[i]! * k + this.gravity[i]! * dt;
      this.x[i] = this.x[i]! + this.vx[i]! * dt;
      this.y[i] = this.y[i]! + this.vy[i]! * dt;
    }
  }

  /** Обход живых частиц: координаты, цвет, размер и непрозрачность (гаснет к концу жизни). */
  forEach(fn: (x: number, y: number, color: number, size: number, alpha: number) => void): void {
    if (this.alive === 0) return;
    for (let i = 0; i < this.capacity; i++) {
      const life = this.life[i]!;
      if (life <= 0) continue;
      const left = 1 - this.age[i]! / life;
      fn(this.x[i]!, this.y[i]!, this.color[i]!, this.size[i]!, left < 0.35 ? left / 0.35 : 1);
    }
  }

  clear(): void {
    this.life.fill(0);
    this.alive = 0;
  }
}

// ── Пресеты ──────────────────────────────────────────────────────────

export const FX_COLORS = {
  blood: [0xa01810, 0xc82418, 0x7a100c, 0xe03a24] as const,
  sparks: [0xfff2b0, 0xffd060, 0xffa030, 0xffffff] as const,
  dust: [0xb8a888, 0xa89878, 0xc8bca0] as const,
  fire: [0xfff4c0, 0xffd060, 0xff8a20, 0xd84a10, 0x7a2a10] as const,
  smoke: [0x4a4440, 0x3a3532, 0x5a5450] as const,
  poison: [0x8cd050, 0x5aa030, 0xb8f070] as const,
} as const;

/** Брызги от попадания: кровь для живых, искры для машин. `dir` — направление выстрела. */
export function hitPreset(x: number, y: number, dir: number, mechanical: boolean, crit: boolean): EmitOptions {
  // Брызги вылетают с дальней от стрелка стороны спрайта — так их не закрывает сам персонаж.
  const ox = x + Math.cos(dir) * 4;
  const oy = y + Math.sin(dir) * 4;
  return mechanical
    ? { x: ox, y: oy, count: crit ? 18 : 11, colors: FX_COLORS.sparks, speed: [60, 160], angle: dir, spread: 0.9, life: [160, 380], gravity: 180, drag: 2, jitter: 2 }
    : { x: ox, y: oy, count: crit ? 16 : 10, colors: FX_COLORS.blood, speed: [40, 110], angle: dir, spread: 0.75, life: [260, 560], gravity: 260, drag: 2.5, jitter: 2 };
}

export function dustPreset(x: number, y: number): EmitOptions {
  return { x, y, count: 4, colors: FX_COLORS.dust, speed: [6, 16], angle: -Math.PI / 2, spread: Math.PI * 0.6, life: [220, 420], drag: 4, jitter: 2 };
}

export function explosionPresets(x: number, y: number): EmitOptions[] {
  return [
    { x, y, count: 36, colors: FX_COLORS.fire, speed: [30, 120], spread: Math.PI, life: [180, 480], drag: 4, size: 2, jitter: 3 },
    { x, y, count: 18, colors: FX_COLORS.smoke, speed: [8, 30], angle: -Math.PI / 2, spread: Math.PI * 0.7, life: [500, 900], drag: 2, size: 2, jitter: 5 },
    { x, y, count: 14, colors: FX_COLORS.sparks, speed: [70, 150], spread: Math.PI, life: [150, 350], gravity: 200, drag: 1, jitter: 2 },
  ];
}
