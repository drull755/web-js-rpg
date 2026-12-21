/**
 * Генератор бункера (spec 4.3): BSP-разбиение на комнаты, коридоры шириной 1–2 между соседями
 * по дереву, роли комнат (склад, казарма, генераторная, лаборатория), шлюз у края карты.
 *
 * Тайлы (пока в контракте нет своих): пол — Asphalt, стены — ConcreteWall, толща породы — BigRock
 * на CrackedEarth, двери — проёмы.
 */
import { Rng } from '../core/rng';
import { carveTo, clampDanger, emptyMap, inward, shuffle, sidePoint, type Side, withRetries } from './common';
import { repairConnectivity } from './grid';
import { Ground, Prop, type GenerateParams, type MapData, type Point } from './types';

export type BunkerRole = 'storage' | 'barracks' | 'generator' | 'lab' | 'hall';

export interface BunkerRoom {
  x: number;
  y: number;
  w: number;
  h: number;
  role: BunkerRole;
}

interface Leaf {
  x: number;
  y: number;
  w: number;
  h: number;
  a?: Leaf;
  b?: Leaf;
  room?: BunkerRoom;
}

const MIN_LEAF = 8;

export function generateBunker(params: GenerateParams): MapData {
  return withRetries(params, 'bunker', (seed) => buildBunker(params, seed).map);
}

/** Сборка бункера с описанием комнат (комнаты нужны тестам и будущему спавну по ролям). */
export function buildBunker(params: GenerateParams, seed: number): { map: MapData; rooms: BunkerRoom[] } {
  const { width: w, height: h } = params;
  const danger = clampDanger(params.danger);
  const rng = new Rng(seed);
  const map = emptyMap(w, h, seed, 'bunker', Ground.CrackedEarth, Prop.BigRock);
  const { ground, props } = map;
  /** 1 — пол (комната или коридор), 2 — коридор (объекты не ставим). */
  const floor = new Uint8Array(w * h);
  const dig = (x: number, y: number, corridor: boolean): void => {
    if (x < 1 || y < 1 || x > w - 2 || y > h - 2) return;
    const i = y * w + x;
    if (!floor[i] || corridor) floor[i] = corridor ? 2 : 1;
  };

  // --- 1. BSP --------------------------------------------------------------------------
  // Отступ 5 от краёв: там помещаются тамбур шлюза (4 клетки) и стена.
  const root: Leaf = { x: 5, y: 5, w: w - 10, h: h - 10 };
  const split = (leaf: Leaf, depth: number): void => {
    const canH = leaf.h >= MIN_LEAF * 2;
    const canV = leaf.w >= MIN_LEAF * 2;
    if ((!canH && !canV) || (depth > 2 && leaf.w * leaf.h < 180 && rng.chance(0.4))) return;
    const vertical = canV && (!canH || leaf.w > leaf.h * 1.25 || (leaf.h <= leaf.w * 1.25 && rng.chance(0.5)));
    if (vertical) {
      const cut = rng.int(MIN_LEAF, leaf.w - MIN_LEAF);
      leaf.a = { x: leaf.x, y: leaf.y, w: cut, h: leaf.h };
      leaf.b = { x: leaf.x + cut, y: leaf.y, w: leaf.w - cut, h: leaf.h };
    } else {
      const cut = rng.int(MIN_LEAF, leaf.h - MIN_LEAF);
      leaf.a = { x: leaf.x, y: leaf.y, w: leaf.w, h: cut };
      leaf.b = { x: leaf.x, y: leaf.y + cut, w: leaf.w, h: leaf.h - cut };
    }
    split(leaf.a, depth + 1);
    split(leaf.b, depth + 1);
  };
  split(root, 0);

  // --- 2. Комнаты в листьях (между стенами соседних комнат — минимум клетка породы) ---------
  const rooms: BunkerRoom[] = [];
  const makeRooms = (leaf: Leaf): void => {
    if (leaf.a && leaf.b) {
      makeRooms(leaf.a);
      makeRooms(leaf.b);
      return;
    }
    const rw = rng.int(Math.max(4, leaf.w - 6), leaf.w - 2);
    const rh = rng.int(Math.max(4, leaf.h - 6), leaf.h - 2);
    const rx = leaf.x + 1 + rng.int(0, leaf.w - 2 - rw);
    const ry = leaf.y + 1 + rng.int(0, leaf.h - 2 - rh);
    const room: BunkerRoom = { x: rx, y: ry, w: rw, h: rh, role: 'hall' };
    leaf.room = room;
    rooms.push(room);
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) dig(x, y, false);
  };
  makeRooms(root);

  // --- 3. Коридоры: соединяем по комнате из каждого поддерева ----------------------------
  const anyRoom = (leaf: Leaf): BunkerRoom => {
    if (leaf.room) return leaf.room;
    return rng.chance(0.5) ? anyRoom(leaf.a!) : anyRoom(leaf.b!);
  };
  const center = (r: BunkerRoom): Point => ({
    x: r.x + rng.int(1, Math.max(1, r.w - 2)),
    y: r.y + rng.int(1, Math.max(1, r.h - 2)),
  });
  const corridor = (a: Point, b: Point, wide: boolean): void => {
    const horizFirst = rng.chance(0.5);
    const corner: Point = horizFirst ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
    for (const [p, q] of [
      [a, corner],
      [corner, b],
    ] as const) {
      const sx = Math.sign(q.x - p.x);
      const sy = Math.sign(q.y - p.y);
      let x = p.x;
      let y = p.y;
      for (;;) {
        dig(x, y, true);
        if (wide) {
          dig(x + (sy !== 0 ? 1 : 0), y + (sx !== 0 ? 1 : 0), true);
          if (x === q.x && y === q.y) dig(x + 1, y + 1, true);
        }
        if (x === q.x && y === q.y) break;
        x += sx;
        y += sy;
      }
    }
  };
  const connect = (leaf: Leaf): void => {
    if (!leaf.a || !leaf.b) return;
    connect(leaf.a);
    connect(leaf.b);
    corridor(center(anyRoom(leaf.a)), center(anyRoom(leaf.b)), rng.chance(0.45));
  };
  connect(root);
  // Пара лишних петель, чтобы бункер не был чистым деревом.
  for (let k = 0; k < Math.min(2, rooms.length - 2); k++) {
    const a = rng.pick(rooms);
    const b = rng.pick(rooms);
    if (a !== b) corridor(center(a), center(b), false);
  }

  // --- 4. Роли комнат ----------------------------------------------------------------
  const roles: BunkerRole[] = ['storage', 'barracks', 'generator', 'lab'];
  const order = shuffle([...rooms], rng);
  order.forEach((r, k) => {
    r.role = k < roles.length ? roles[k]! : rng.pick<BunkerRole>(['storage', 'barracks', 'hall', 'hall', 'generator']);
  });

  // --- 5. Шлюз у края: от края к ближайшей комнате -----------------------------------------
  const side = rng.int(0, 3) as Side;
  const along = side === 0 || side === 2 ? w : h;
  const t = rng.int(6, along - 7);
  const gate = sidePoint(side, t, 0, w, h);
  const dir = inward(side);
  const perp: Point = { x: dir.y, y: dir.x };
  // Тамбур: 3 клетки шириной, 4 в глубину; внутренняя дверь — проём в стене на глубине 4.
  for (let d = 0; d <= 3; d++) {
    for (let o = -1; o <= 1; o++) {
      const x = gate.x + dir.x * d + perp.x * o;
      const y = gate.y + dir.y * d + perp.y * o;
      const i = y * w + x;
      floor[i] = 2;
    }
  }
  const innerDoor: Point = { x: gate.x + dir.x * 4, y: gate.y + dir.y * 4 };
  floor[innerDoor.y * w + innerDoor.x] = 2;
  const entrance: Point = { x: gate.x + dir.x * 2, y: gate.y + dir.y * 2 };

  // Применяем пол; затем коридор от внутренней двери шлюза к ближайшему полу комнат.
  const paintFloor = (): void => {
    for (let i = 0; i < w * h; i++) {
      if (!floor[i]) continue;
      props[i] = Prop.None;
      ground[i] = Ground.Asphalt;
    }
  };
  paintFloor();
  const beyond: Point = { x: innerDoor.x + dir.x, y: innerDoor.y + dir.y };
  const isRoomFloor = (i: number): boolean => floor[i] === 1 || (floor[i] === 2 && !inLock(i));
  const inLock = (i: number): boolean => {
    const x = i % w;
    const y = (i / w) | 0;
    const d = (x - gate.x) * dir.x + (y - gate.y) * dir.y;
    const o = (x - gate.x) * perp.x + (y - gate.y) * perp.y;
    return d >= 0 && d <= 4 && Math.abs(o) <= 1;
  };
  if (!isRoomFloor(beyond.y * w + beyond.x)) {
    carveTo(map, beyond, isRoomFloor, 0, (i) => {
      if (!floor[i]) floor[i] = 2;
    });
  }
  floor[beyond.y * w + beyond.x] = 2;
  // Аварийный лаз (не всегда): узкий ход от другого края к ближайшему полу.
  let hatch: Point | null = null;
  if (rng.chance(0.5)) {
    const hs = ((side + rng.int(1, 3)) % 4) as Side;
    const hl = hs === 0 || hs === 2 ? w : h;
    const hp = sidePoint(hs, rng.int(6, hl - 7), 0, w, h);
    const hd = inward(hs);
    const start: Point = { x: hp.x + hd.x, y: hp.y + hd.y };
    floor[hp.y * w + hp.x] = 2;
    floor[start.y * w + start.x] = 2;
    if (carveTo(map, start, (i) => floor[i] === 1 || (floor[i] === 2 && i !== start.y * w + start.x && i !== hp.y * w + hp.x && !inLock(i)), 0, (i) => {
      if (!floor[i]) floor[i] = 2;
    })) {
      hatch = hp;
    } else {
      floor[hp.y * w + hp.x] = 0;
    }
  }
  paintFloor();
  // Наружная «дверь» шлюза — единственная клетка проёма на краю; остальные клетки края — стена.
  for (let o = -1; o <= 1; o++) {
    if (o === 0) continue;
    const x = gate.x + perp.x * o;
    const y = gate.y + perp.y * o;
    floor[y * w + x] = 0;
  }

  // --- 6. Стены: порода, касающаяся пола (8 соседей), становится бетоном ---------------------
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (floor[i]) continue;
      let touches = false;
      for (let oy = -1; oy <= 1 && !touches; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nx = x + ox;
          const ny = y + oy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (floor[ny * w + nx]) {
            touches = true;
            break;
          }
        }
      }
      props[i] = touches ? Prop.ConcreteWall : Prop.BigRock;
      ground[i] = touches ? Ground.Asphalt : Ground.CrackedEarth;
    }
  }
  // Внутренняя переборка шлюза: стена поперёк на глубине 4 с проёмом посередине.
  for (const o of [-1, 1]) {
    const x = innerDoor.x + perp.x * o;
    const y = innerDoor.y + perp.y * o;
    const i = y * w + x;
    if (floor[i] === 2 && inLock(i)) {
      floor[i] = 0;
      props[i] = Prop.ConcreteWall;
    }
  }

  // --- 7. Обстановка по ролям ---------------------------------------------------------
  const isDoorway = (x: number, y: number): boolean => {
    // Клетка рядом с коридором (вход в комнату) — не загромождаем.
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (floor[(y + oy) * w + (x + ox)] === 2) return true;
      }
    }
    return false;
  };
  const free = (x: number, y: number): boolean => {
    const i = y * w + x;
    return floor[i] === 1 && props[i] === Prop.None && !isDoorway(x, y);
  };
  const put = (x: number, y: number, p: Prop): void => {
    if (free(x, y)) props[y * w + x] = p;
  };
  const alongWalls = (r: BunkerRoom, fn: (x: number, y: number) => void): void => {
    for (let x = r.x; x < r.x + r.w; x++) {
      fn(x, r.y);
      fn(x, r.y + r.h - 1);
    }
    for (let y = r.y + 1; y < r.y + r.h - 1; y++) {
      fn(r.x, y);
      fn(r.x + r.w - 1, y);
    }
  };
  const scatter = (r: BunkerRoom, count: number, pick: () => Prop): void => {
    for (let k = 0; k < count; k++) put(r.x + rng.int(0, r.w - 1), r.y + rng.int(0, r.h - 1), pick());
  };
  const litter = 0.5 + danger / 10;
  for (const r of rooms) {
    const area = r.w * r.h;
    switch (r.role) {
      case 'storage':
        // Стеллажи ящиков вдоль стен и ряды через клетку посередине.
        alongWalls(r, (x, y) => {
          if (rng.chance(0.55)) put(x, y, Prop.Crate);
        });
        for (let y = r.y + 2; y < r.y + r.h - 2; y += 2) {
          for (let x = r.x + 2; x < r.x + r.w - 2; x++) if (rng.chance(0.35)) put(x, y, Prop.Crate);
        }
        break;
      case 'barracks':
        alongWalls(r, (x, y) => {
          if (rng.chance(0.25)) put(x, y, Prop.Debris); // койки и тряпьё
        });
        scatter(r, Math.round(area * 0.06 * litter) + 1, () => (rng.chance(0.55) ? Prop.Bones : Prop.Debris));
        break;
      case 'generator':
        alongWalls(r, (x, y) => {
          if (rng.chance(0.45)) put(x, y, Prop.Barrel);
        });
        scatter(r, Math.round(area * 0.04), () => Prop.Barrel);
        // Протечки топлива.
        for (let k = 0; k < 1 + (danger >> 2); k++) {
          const x = r.x + rng.int(1, r.w - 2);
          const y = r.y + rng.int(1, r.h - 2);
          if (floor[y * w + x] === 1 && props[y * w + x] === Prop.None) ground[y * w + x] = Ground.ToxicPuddle;
        }
        break;
      case 'lab':
        // Рабочие столы и терминалы — ящики вдоль стен; разлитые реагенты.
        alongWalls(r, (x, y) => {
          if (rng.chance(0.4)) put(x, y, Prop.Crate);
        });
        scatter(r, Math.round(area * 0.05), () => (rng.chance(0.5) ? Prop.Debris : Prop.Barrel));
        for (let k = 0; k < 2; k++) {
          const x = r.x + rng.int(1, r.w - 2);
          const y = r.y + rng.int(1, r.h - 2);
          if (floor[y * w + x] === 1 && props[y * w + x] === Prop.None) ground[y * w + x] = Ground.ToxicPuddle;
        }
        break;
      case 'hall':
        scatter(r, Math.round(area * 0.04 * litter), () => rng.pick([Prop.Debris, Prop.Debris, Prop.Bones, Prop.Crate]));
        break;
    }
    // Склад без ящиков или генераторная без бочек (комната вся из проходов) — ставим в углы.
    const need = r.role === 'storage' ? Prop.Crate : r.role === 'generator' ? Prop.Barrel : Prop.None;
    if (need !== Prop.None) {
      let has = false;
      for (let y = r.y; y < r.y + r.h && !has; y++) for (let x = r.x; x < r.x + r.w; x++) if (props[y * w + x] === need) has = true;
      if (!has) {
        for (const [x, y] of [[r.x, r.y], [r.x + r.w - 1, r.y], [r.x, r.y + r.h - 1], [r.x + r.w - 1, r.y + r.h - 1]] as const) {
          const i = y * w + x;
          if (floor[i] === 1 && props[i] === Prop.None) props[i] = need;
        }
      }
    }
    // Битый бетон на полу.
    for (let k = 0; k < Math.round(area * 0.08); k++) {
      const x = r.x + rng.int(0, r.w - 1);
      const y = r.y + rng.int(0, r.h - 1);
      if (ground[y * w + x] === Ground.Asphalt) ground[y * w + x] = Ground.Rubble;
    }
  }
  // Мусор и кости в коридорах изредка (проходимы).
  for (let i = 0; i < w * h; i++) {
    if (floor[i] === 2 && props[i] === Prop.None && !inLock(i) && rng.chance(0.015 * litter)) {
      props[i] = rng.chance(0.5) ? Prop.Bones : Prop.Debris;
    }
  }

  // --- 8. Вход, выходы, связность ----------------------------------------------------
  map.entrance = entrance;
  map.exits = hatch ? [gate, hatch] : [gate];
  props[entrance.y * w + entrance.x] = Prop.None;
  props[gate.y * w + gate.x] = Prop.None;
  ground[gate.y * w + gate.x] = Ground.Asphalt;
  repairConnectivity(map, 6, Prop.Crate);
  return { map, rooms };
}
