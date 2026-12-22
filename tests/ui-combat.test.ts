import { describe, expect, it } from 'vitest';
import type { AttackPreview, BodyPart } from '../src/rules/combat/types';
import { BODY_PARTS } from '../src/rules/combat/types';
import { combatEvents } from '../src/ui/combatEvents';
import { hudState } from '../src/ui/events';
import { ATTACK_PANEL_W, COMBAT_ROW_GAP, COMBAT_ROW_H, QUEUE_GAP, QUEUE_H, QUEUE_MAX_W, QUEUE_MIN_W, QUEUE_MORE_W, fitSilhouette, mapInsets, queueWindow, stackColumn } from '../src/ui/combat/layout';
import { CREATURES, SPRITE_CREATURE, creatureFor, silhouette } from '../src/ui/combat/silhouettes';
import { allEnemyDefs, getEnemyDef } from '../src/rules/combat/enemies';
import {
  applyCombatInput,
  chanceText,
  combatUi,
  coverLine,
  damageLine,
  initialCombatState,
  isPlayerTurn,
  outcomeText,
  partLabel,
  beltLabel,
  resetCombatUi,
} from '../src/ui/combat/state';
import { hpLine, isLowHp } from '../src/ui/segments';
import { addItem, emptyInventory, equip } from '../src/model/inventory';

const preview = (patch: Partial<AttackPreview> = {}): AttackPreview => ({
  allowed: true,
  apCost: 4,
  hitChance: 67,
  aimedChances: { torso: 67, head: 37, eyes: 17, leftArm: 52, rightArm: 52, leftLeg: 57, rightLeg: 57 },
  expectedDamage: { min: 3, max: 8 },
  cover: 1,
  distance: 4,
  ...patch,
});

describe('ui/combat state', () => {
  it('вход в бой, ходы и выход: ход игрока, раунды, сброс по выходу', () => {
    const s = initialCombatState();
    applyCombatInput(s, { type: 'combatMode', on: true });
    expect(s.active).toBe(true);
    expect(isPlayerTurn(s)).toBe(false); // до первого хода кнопки погашены
    applyCombatInput(s, { type: 'turn', info: { who: 'p', isPlayer: true, round: 1 } });
    expect(isPlayerTurn(s)).toBe(true);
    applyCombatInput(s, { type: 'targetSelected', target: { targetId: 'r', name: 'Крыса', hp: 12, maxHp: 20, preview: preview() } });
    expect(s.target?.name).toBe('Крыса');
    // чужой ход закрывает панель атаки
    applyCombatInput(s, { type: 'turn', info: { who: 'r', isPlayer: false, round: 1 } });
    expect(isPlayerTurn(s)).toBe(false);
    expect(s.target).toBeNull();
    applyCombatInput(s, { type: 'turn', info: { who: 'p', isPlayer: true, round: 3 } });
    expect(s.round).toBe(3);
    expect(s.stats.rounds).toBe(3);
    applyCombatInput(s, { type: 'combatEnd', outcome: 'victory', xp: 25 });
    applyCombatInput(s, { type: 'combatMode', on: false });
    expect(s.active).toBe(false);
    expect(s.turn).toBeNull();
    expect(s.order).toEqual([]);
    expect(s.lastOutcome).toEqual({ outcome: 'victory', xp: 25 });

    // второй бой: раунды копятся в статистике, счётчик раунда начинается заново
    applyCombatInput(s, { type: 'combatMode', on: true });
    applyCombatInput(s, { type: 'turn', info: { who: 'p', isPlayer: true, round: 1 } });
    expect(s.stats).toEqual({ fights: 2, rounds: 4 });
    expect(s.round).toBe(1);
  });

  it('шина боя обновляет общее состояние и ОД в HUD (вне боя — скрыт)', () => {
    resetCombatUi();
    combatEvents.emit('combatMode', true);
    combatEvents.emit('playerAp', { ap: 7, maxAp: 9 });
    expect(hudState.ap).toEqual({ current: 7, max: 9 });
    combatEvents.emit('order', [{ id: 'p', name: 'Вы', hp: 20, maxHp: 30, isPlayer: true, current: true }]);
    expect(combatUi.order).toHaveLength(1);
    combatEvents.emit('combatMode', false);
    expect(hudState.ap).toBeNull();
    expect(combatUi.active).toBe(false);
    resetCombatUi();
    expect(combatUi.stats).toEqual({ fights: 0, rounds: 0 });
  });

  it('подписи панели атаки', () => {
    expect(chanceText(67)).toBe('67%');
    expect(chanceText(66.6)).toBe('67%');
    expect(chanceText(Number.NaN)).toBe('0%');
    expect(chanceText(140)).toBe('100%');
    expect(coverLine(1)).toBe('УКРЫТИЕ: ПОЛОВИННОЕ');
    expect(coverLine(0)).toBe('УКРЫТИЕ: НЕТ');
    expect(damageLine({ min: 3, max: 8 })).toBe('УРОН 3–8');
    expect(damageLine({ min: 5, max: 5 })).toBe('УРОН 5');
  });

  it('итог боя: опыт, бегство; смерть плашки не даёт', () => {
    expect(outcomeText('victory', 40)).toBe('БОЙ ОКОНЧЕН · +40 ОПЫТА');
    expect(outcomeText('victory', 0)).toBe('БОЙ ОКОНЧЕН');
    expect(outcomeText('fled', 0)).toBe('ВЫ СБЕЖАЛИ');
    expect(outcomeText('defeat', 0)).toBeNull();
  });

  it('части тела: у человека и зверя свои имена, шанс в подписи', () => {
    expect(partLabel('head', 'human', 37)).toBe('ГОЛОВА 37%');
    expect(partLabel('leftArm', 'beast', 52)).toBe('ЛАПА ПЕР.Л 52%');
    // подпись влезает в кнопку прицела (140 px при 16 px шрифте ≈ 17 символов)
    for (const creature of CREATURES) {
      for (const part of BODY_PARTS) expect(partLabel(part, creature, 95).length).toBeLessThanOrEqual(16);
    }
  });
});

describe('ui/combat layout', () => {
  it('очередь: все влезают — в исходном порядке и не шире максимума', () => {
    const w = queueWindow(3, 1, 760);
    expect(w.indices).toEqual([0, 1, 2]);
    expect(w.hidden).toBe(0);
    expect(w.plateW).toBe(QUEUE_MAX_W);
  });

  it('очередь: на узком экране — текущий первым, дальше по кругу, остальные в «+N»', () => {
    const avail = 400;
    const w = queueWindow(8, 6, avail);
    expect(w.indices[0]).toBe(6);
    expect(w.indices[1]).toBe(7);
    expect(w.indices[2]).toBe(0);
    expect(w.hidden).toBe(8 - w.indices.length);
    const rowW = w.indices.length * w.plateW + (w.indices.length - 1) * QUEUE_GAP + QUEUE_GAP + QUEUE_MORE_W;
    expect(rowW).toBeLessThanOrEqual(avail);
    expect(w.plateW).toBeGreaterThanOrEqual(QUEUE_MIN_W);
  });

  it('очередь на 812×375 (строка ≈ 778 px): до 8 участников в одну строку', () => {
    const w = queueWindow(8, 0, 778);
    expect(w.hidden).toBe(0);
    expect(w.indices.length * w.plateW + 7 * QUEUE_GAP).toBeLessThanOrEqual(778);
    expect(queueWindow(0, -1, 778).indices).toEqual([]);
  });

  it('силуэты: у каждой части есть точка внутри фигуры и кнопка в одной из колонок', () => {
    for (const creature of CREATURES) {
      const s = silhouette(creature);
      const inColumns: BodyPart[] = [...s.columns.left, ...s.columns.right];
      expect([...inColumns].sort()).toEqual([...BODY_PARTS].sort());
      for (const part of BODY_PARTS) {
        const a = s.anchors[part];
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x).toBeLessThanOrEqual(s.w);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeLessThanOrEqual(s.h);
      }
    }
  });

  it('у каждого врага силуэт своего вида', () => {
    const unknown = allEnemyDefs().filter((d) => !SPRITE_CREATURE[d.sprite.replace(/^enemy-/, '')]);
    expect(unknown.map((d) => `${d.id}: ${d.sprite}`)).toEqual([]);
    const of = (id: string) => creatureFor(getEnemyDef(id));
    expect(['security_bot', 'auto_turret', 'bunker_drone', 'mad_dog', 'giant_rat', 'raider_gunner', 'ch6_acolyte', 'ch6_book_mite'].map(of)).toEqual([
      'robot', 'turret', 'drone', 'beast', 'rat', 'human', 'human', 'bug',
    ]);
  });

  it('силуэт вписывается в прямоугольник по центру с сохранением пропорций', () => {
    const s = silhouette('human');
    const f = fitSilhouette(s, { x: 100, y: 50, w: 300, h: 200 });
    expect(f.scale).toBe(1);
    expect(f.x).toBe(200);
    expect(f.y).toBe(50);
  });

  it('колонка кнопок: тянется к желаемым высотам, но без наложений и в границах', () => {
    const ys = stackColumn([10, 20, 300], 48, 6, 0, 280);
    expect(ys[0]).toBe(24);
    expect(ys[1]).toBe(78);
    expect(ys[2]).toBe(256);
    // все четыре кнопки прижаты к низу — сдвигаются вверх
    const down = stackColumn([270, 270, 270, 270], 48, 6, 0, 280);
    for (let i = 1; i < down.length; i++) expect((down[i] ?? 0) - (down[i - 1] ?? 0)).toBeGreaterThanOrEqual(54);
    expect(down[3]).toBe(256);
    expect(down[0]).toBeGreaterThanOrEqual(24);
    // не влезают — равномерно по высоте
    const tight = stackColumn([0, 0, 0, 0, 0], 48, 6, 0, 200);
    expect(tight[0]).toBe(24);
    expect(tight[4]).toBe(176);
  });

  it('подпись слота пояса: имя в ширину, количество второй строкой, пустой слот', () => {
    const inv = emptyInventory();
    equip(inv, addItem(inv, 'stim', 2).uid, 'belt1');
    equip(inv, addItem(inv, 'molotov', 1).uid, 'belt3');
    expect(beltLabel(inv, 0, 10)).toEqual({ text: 'СТИМУЛЯТОР\n×2', empty: false });
    expect(beltLabel(inv, 1, 10)).toEqual({ text: 'ПУСТО', empty: true });
    expect(beltLabel(inv, 2, 6).text).toHaveLength(6);
    expect(beltLabel(undefined, 0, 6).empty).toBe(true);
  });
});

describe('ОЗ в карточке цели', () => {
  it('hpLine: «ОЗ 12/20», округление и зажим', () => {
    expect(hpLine('ОЗ', 12, 20)).toBe('ОЗ 12/20');
    expect(hpLine('ОЗ', 12.6, 20)).toBe('ОЗ 13/20');
    expect(hpLine('ОЗ', -3, 20)).toBe('ОЗ 0/20');
    expect(hpLine('ОЗ', 25, 20)).toBe('ОЗ 20/20');
  });

  it('isLowHp: порог ≤ 30 %', () => {
    expect(isLowHp(6, 20)).toBe(true);
    expect(isLowHp(7, 20)).toBe(false);
    expect(isLowHp(0, 20)).toBe(true);
    expect(isLowHp(5, 0)).toBe(false);
  });
});

describe('поля карты под интерфейс', () => {
  const safe = { top: 5, right: 10, left: 30 };
  it('в бою крайние клетки выходят из-под очереди и кнопок, вне боя — только из-под выреза экрана', () => {
    const m = mapInsets(true, safe);
    expect(m.top).toBeGreaterThan(safe.top + 6 + QUEUE_H);
    expect(m.bottom).toBeGreaterThan(COMBAT_ROW_GAP + COMBAT_ROW_H);
    expect(m.right).toBeGreaterThan(safe.right + ATTACK_PANEL_W);
    expect(m.left).toBe(30);
    expect(mapInsets(false, safe)).toEqual({ top: 5, right: 10, bottom: 0, left: 30 });
  });
});
