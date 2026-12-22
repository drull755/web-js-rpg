/**
 * Геометрия атак по площади и отбор тех, кого они заденут: взрыв, конус, прямая, дуга, облако.
 * Одни и те же функции зовут движок, ИИ и подсветка клеток на карте. Чистый TS, без Phaser.
 *
 * Свои тоже попадают под взрыв, конус и прямую (взрыв задевает и самого бросившего); нейтралов площадь не трогает —
 * случайно начать драку с жителями гранатой нельзя.
 */
import type { AttackTraits } from '../../model/types';
import type { Point } from '../../worldgen/types';
import { chebyshev, lineOfFire } from '../los';
import { opposed, squareCells } from './abilities';
import { isMechanical } from './enemies';
import type { Combatant, CombatMap, CombatState } from './types';

/** Урон взрыва вне центральной клетки. */
export const BLAST_FALLOFF = 0.6;
/** Дуга перескакивает на врагов не дальше стольких клеток от основной цели. */
export const CHAIN_RANGE = 4;
/** Раствор конуса: косинус половины угла (≈ 37°). */
const CONE_COS = 0.8;
/** Радиус подрыва заложенного заряда. */
export const CHARGE_RADIUS = 1;

const inside = (map: CombatMap, x: number, y: number): boolean => x >= 0 && y >= 0 && x < map.width && y < map.height;
const has = (cells: readonly Point[], p: Point): boolean => cells.some((c) => c.x === p.x && c.y === p.y);

/** Клетки взрыва: квадрат радиуса `r`, куда от центра есть прямая (стены закрывают). */
export function blastCells(map: CombatMap, center: Point, r: number): Point[] {
  return squareCells(map, center, r).filter((c) => lineOfFire(map, center, c).clear);
}

function coneCells(map: CombatMap, from: Point, to: Point, size: number): Point[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return [];
  return squareCells(map, from, size).filter((c) => {
    const cx = c.x - from.x;
    const cy = c.y - from.y;
    const cl = Math.hypot(cx, cy);
    return cl > 0 && (cx * dx + cy * dy) / (cl * len) >= CONE_COS && lineOfFire(map, from, c).clear;
  });
}

function lineCells(map: CombatMap, from: Point, to: Point, size: number): Point[] {
  const d = chebyshev(from, to);
  if (d === 0) return [];
  const out: Point[] = [];
  for (let i = 1; i <= size; i++) {
    const p = { x: from.x + Math.round(((to.x - from.x) * i) / d), y: from.y + Math.round(((to.y - from.y) * i) / d) };
    if (!inside(map, p.x, p.y) || map.isOpaque(p.x, p.y) || !lineOfFire(map, from, p).clear) break;
    out.push(p);
  }
  return out;
}

/** Клетки, которые накроет атака из `from` в `to`; пусто — атака бьёт только цель. */
export function attackCells(map: CombatMap, from: Point, to: Point, t: AttackTraits): Point[] {
  if (t.placed === 'charge') return blastCells(map, to, CHARGE_RADIUS);
  if (t.placed === 'mine') return blastCells(map, to, t.area?.size ?? 0);
  if (t.cloud) return blastCells(map, to, t.cloud.radius);
  switch (t.area?.shape) {
    case 'blast': return blastCells(map, to, t.area.size);
    case 'cone': return coneCells(map, from, to, t.area.size);
    case 'line': return lineCells(map, from, to, t.area.size);
    default: return [];
  }
}

/** Действует ли атака на эту цель (оружие «только по машинам»). */
export function affects(t: AttackTraits, target: Combatant): boolean {
  return !t.machineOnly || isMechanical(target);
}

/** Множитель урона по цели (машины). */
export function targetMult(t: AttackTraits, target: Combatant): number {
  return t.machineMult !== undefined && isMechanical(target) ? t.machineMult : 1;
}

/** Конус и прямая бьют только до своей длины: за ней цель недостижима. */
export function beyondArea(t: AttackTraits, distance: number): boolean {
  return (t.area?.shape === 'cone' || t.area?.shape === 'line') && distance > t.area.size;
}

/** Кого, кроме основной цели, заденет атака `a` из `from` в точку `to`. */
export function collateral(state: CombatState, map: CombatMap, a: Combatant, t: AttackTraits, from: Point, to: Point, primary?: string): Combatant[] {
  const others = Object.values(state.combatants).filter((c) => c.alive && c.id !== primary && c.faction !== 'neutral' && !c.ab?.invulnerable && affects(t, c));
  if (t.chain) {
    return others
      .filter((c) => opposed(a, c) && !c.hidden && chebyshev(c.pos, to) <= CHAIN_RANGE && lineOfFire(map, to, c.pos).clear)
      .sort((x, y) => chebyshev(x.pos, to) - chebyshev(y.pos, to) || (x.id < y.id ? -1 : 1))
      .slice(0, t.chain - 1);
  }
  const cells = attackCells(map, from, to, t);
  if (cells.length === 0) return [];
  const blast = t.area?.shape === 'blast' || !!t.cloud || !!t.placed;
  return others.filter((c) => {
    if (c.id === a.id) return blast && has(cells, from);
    return has(cells, c.pos);
  });
}
