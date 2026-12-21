import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { newCharacter } from '../src/model/character';
import { addItem, equip, syncUidCounter } from '../src/model/inventory';
import { startingKit } from '../src/model/session';
import type { PlayerState } from '../src/model/types';
import { startCombat } from '../src/rules/combat/engine';
import { createEnemy, createPlayerCombatant, PLAYER_ID } from '../src/rules/combat/enemies';
import {
  affordablePath,
  applyArmor,
  armorFor,
  critChance,
  critEffects,
  hitChance,
  HIT_BASE,
  meleeDamageBonus,
  moveCost,
  previewAttack,
  rollDamage,
} from '../src/rules/combat/rules';
import type { Combatant, CombatMap } from '../src/rules/combat/types';

class SeqRng extends Rng {
  constructor(private seq: number[]) {
    super(1);
  }
  override next(): number {
    return this.seq.length > 0 ? (this.seq.shift() as number) : 0.5;
  }
}

function grid(rows: string[]): CombatMap {
  const h = rows.length;
  const w = rows[0]!.length;
  const at = (x: number, y: number): string => (x >= 0 && y >= 0 && x < w && y < h ? rows[y]![x]! : '#');
  return {
    width: w, height: h,
    isWalkable: (x, y) => at(x, y) === '.',
    isOpaque: (x, y) => at(x, y) === '#',
    coverAt: (x, y) => (at(x, y) === '#' ? 2 : at(x, y) === 'b' ? 1 : 0),
  };
}

function player(): PlayerState {
  syncUidCounter([]);
  const c = newCharacter('Тест');
  c.attributes = { str: 6, agi: 7, end: 6, per: 6, int: 5, cha: 5 };
  c.tagSkills = ['improvised', 'melee', 'medicine'];
  c.hp = 38;
  return { character: c, inventory: startingKit(c) };
}

const OPEN = grid(['............', '............', '............', '............']);

function setup(enemies: [string, number, number][], map = OPEN, ps = player()) {
  const p = createPlayerCombatant(ps, { x: 1, y: 1 });
  const es = enemies.map(([id, x, y], i) => createEnemy(id, { x, y }, new Rng(1), i));
  const { state } = startCombat([p, ...es], map, new Rng(7), { surprise: false });
  return { state, p, es, ps };
}

describe('hitChance (spec 6.4)', () => {
  it('пример из формулы: всё по нулям — шанс равен навыку + база', () => {
    expect(hitChance({ skill: 60, accuracy: 0, per: 5, distance: 3, range: 6, cover: 0 })).toBe(60 + HIT_BASE);
  });

  it('все слагаемые', () => {
    // 30 + 50 + 5 + 3·(7−5) − 4·(8−6) − 20 − 15 − 10 + 20 = 58
    expect(hitChance({ skill: 50, accuracy: 5, per: 7, distance: 8, range: 6, cover: 1, part: 'leftArm', dodge: 10, modifier: 20 })).toBe(58);
    // полное укрытие −40, глаза −50
    expect(hitChance({ skill: 100, accuracy: 0, per: 5, distance: 1, range: 1, cover: 2, part: 'eyes' })).toBe(40);
    // ноги −10, голова −30
    expect(hitChance({ skill: 70, accuracy: 0, per: 5, distance: 1, range: 5, cover: 0, part: 'rightLeg' })).toBe(90);
    expect(hitChance({ skill: 70, accuracy: 0, per: 5, distance: 1, range: 5, cover: 0, part: 'head' })).toBe(70);
  });

  it('кламп 5..95', () => {
    expect(hitChance({ skill: 200, accuracy: 20, per: 10, distance: 1, range: 10, cover: 0 })).toBe(95);
    expect(hitChance({ skill: 10, accuracy: -10, per: 1, distance: 30, range: 5, cover: 2, part: 'eyes', dodge: 10 })).toBe(5);
  });
});

describe('урон и броня (spec 6.5)', () => {
  it('порог и сопротивление, минимум 1', () => {
    expect(applyArmor(10, 2, 0.25)).toBe(6);
    expect(applyArmor(10, 0, 0)).toBe(10);
    expect(applyArmor(3, 5, 0)).toBe(1);
    expect(applyArmor(10, 0, 0.9)).toBe(1);
    expect(applyArmor(10, 0, -0.5)).toBe(15);
  });

  it('бросок с бонусом Силы и критом', () => {
    // next=0 → min; 4 + 1 (бонус) = 5; ×2 = 10; порог 2 → 8; ×(1−0.5) = 4
    expect(rollDamage(new SeqRng([0]), { min: 4, max: 10, bonus: 1, critMult: 2, threshold: 2, resist: 0.5 })).toBe(4);
    // next≈1 → max
    expect(rollDamage(new SeqRng([0.9999]), { min: 4, max: 10 })).toBe(10);
  });

  it('бонус Силы ближнего боя', () => {
    expect(meleeDamageBonus(5)).toBe(0);
    expect(meleeDamageBonus(8)).toBe(3);
    expect(meleeDamageBonus(2)).toBe(0);
  });

  it('броня цели: нагрудник и каска на голову, природная броня', () => {
    const { es } = setup([['raider_boss', 5, 1], ['mutant_brute', 6, 2]]);
    const boss = es[0]!;
    // куртка из шин: порог 1, normal 0.1; каска: порог 1, normal 0.1
    expect(armorFor(boss, 'torso', 'normal')).toEqual({ threshold: 1, resist: 0.1 });
    const head = armorFor(boss, 'head', 'normal');
    expect(head.threshold).toBe(2);
    expect(head.resist).toBeCloseTo(0.2);
    expect(armorFor(es[1]!, 'torso', 'normal')).toEqual({ threshold: 2, resist: 0.15 });
  });
});

describe('криты', () => {
  it('шанс: Восп + Лов/2, бонус прицела по части тела', () => {
    const { state, p } = setup([['raider_knife', 2, 1]]);
    expect(critChance(state, p)).toBe(6 + 3);
    expect(critChance(state, p, 'eyes')).toBe(9 + 30);
    expect(critChance(state, p, 'head')).toBe(9 + 20);
  });

  it('эффекты по частям тела', () => {
    expect(critEffects('torso', new Rng(1)).map((s) => s.id)).toEqual(['bleeding']);
    expect(critEffects('leftArm', new Rng(1)).map((s) => s.id)).toEqual(['crippledArm']);
    expect(critEffects('rightLeg', new SeqRng([0])).map((s) => s.id)).toEqual(['crippledLeg', 'prone']);
    expect(critEffects('rightLeg', new SeqRng([0.9])).map((s) => s.id)).toEqual(['crippledLeg']);
    expect(critEffects('head', new SeqRng([0.9])).map((s) => s.id)).toEqual(['stunned']);
    expect(critEffects('eyes', new Rng(1)).map((s) => s.id)).toEqual(['stunned', 'crippledHead']);
  });
});

describe('previewAttack', () => {
  it('одиночный, прицельный (+2 ОД), шансы по частям тела убывают', () => {
    const { state } = setup([['raider_knife', 5, 1]]);
    const pv = previewAttack(state, OPEN, PLAYER_ID, 'raider_knife-0');
    expect(pv.allowed).toBe(true);
    expect(pv.apCost).toBe(4); // самопал
    expect(pv.distance).toBe(4);
    // база 30 + самодельное 2·7+2·5+20 = 44, точность −10, Восп 6 → +3: 67
    expect(pv.hitChance).toBe(67);
    const aimed = previewAttack(state, OPEN, PLAYER_ID, 'raider_knife-0', { aimed: 'head' });
    expect(aimed.apCost).toBe(6);
    expect(aimed.hitChance).toBe(37);
    const a = pv.aimedChances;
    expect(a.torso).toBeGreaterThan(a.leftLeg);
    expect(a.leftLeg).toBeGreaterThan(a.leftArm);
    expect(a.leftArm).toBeGreaterThan(a.head);
    expect(a.head).toBeGreaterThanOrEqual(a.eyes);
    expect(pv.expectedDamage).toEqual({ min: 4, max: 10 });
  });

  it('укрытие у цели снижает шанс на 20, стена — нет линии огня', () => {
    const withBarrel = grid(['............', '....b.......', '............']);
    const { state } = setup([['raider_knife', 5, 1]], withBarrel);
    const pv = previewAttack(state, withBarrel, PLAYER_ID, 'raider_knife-0');
    expect(pv.cover).toBe(1);
    expect(pv.hitChance).toBe(47);
    const wall = grid(['............', '...#........', '............']);
    const s2 = setup([['raider_knife', 5, 1]], wall).state;
    expect(previewAttack(s2, wall, PLAYER_ID, 'raider_knife-0')).toMatchObject({ allowed: false, reason: 'Нет линии огня' });
  });

  it('очередь: только у автоматического оружия, стоимость из burst, без прицела', () => {
    const ps = player();
    const smg = addItem(ps.inventory, 'smg', 1, { loaded: 24 });
    equip(ps.inventory, smg.uid, 'weapon1');
    const { state } = setup([['raider_knife', 5, 1]], OPEN, ps);
    const pv = previewAttack(state, OPEN, PLAYER_ID, 'raider_knife-0', { burst: true });
    expect(pv).toMatchObject({ allowed: true, apCost: 6 });
    expect(pv.expectedDamage.max).toBe(11 * 5);
    expect(previewAttack(state, OPEN, PLAYER_ID, 'raider_knife-0', { burst: true, aimed: 'head' }).allowed).toBe(false);
    const s2 = setup([['raider_knife', 5, 1]]).state;
    expect(previewAttack(s2, OPEN, PLAYER_ID, 'raider_knife-0', { burst: true })).toMatchObject({ allowed: false, reason: 'Оружие не стреляет очередями' });
  });

  it('ближний бой: только соседняя клетка, бонус Силы в уроне', () => {
    const { state, p } = setup([['raider_knife', 5, 1]]);
    p.inventory.activeWeapon = 'weapon2'; // бита (профиль «ближний бой»)
    expect(previewAttack(state, OPEN, PLAYER_ID, 'raider_knife-0')).toMatchObject({ allowed: false, reason: 'Слишком далеко' });
    p.pos = { x: 4, y: 1 };
    const pv = previewAttack(state, OPEN, PLAYER_ID, 'raider_knife-0');
    expect(pv.allowed).toBe(true);
    expect(pv.cover).toBe(0);
    expect(pv.expectedDamage).toEqual({ min: 5 + 1, max: 11 + 1 });
  });

  it('без патронов и без ОД', () => {
    const { state, p } = setup([['raider_knife', 5, 1]]);
    const gun = p.inventory.items.find((s) => s.defId === 'zip_gun')!;
    gun.loaded = 0;
    expect(previewAttack(state, OPEN, PLAYER_ID, 'raider_knife-0')).toMatchObject({ allowed: false, reason: 'Нет патронов' });
    gun.loaded = 1;
    p.ap = 3;
    expect(previewAttack(state, OPEN, PLAYER_ID, 'raider_knife-0')).toMatchObject({ allowed: false, reason: 'Не хватает ОД' });
  });

  it('естественная атака зверя и уклонение цели', () => {
    const { state, p, es } = setup([['mad_dog', 2, 1]]);
    const dog = es[0]!;
    const before = previewAttack(state, OPEN, dog.id, PLAYER_ID);
    expect(before).toMatchObject({ allowed: true, apCost: 3 });
    p.dodgeBonus = 10;
    expect(previewAttack(state, OPEN, dog.id, PLAYER_ID).hitChance).toBe(before.hitChance - 10);
  });
});

describe('moveCost (spec 6.3)', () => {
  const path = [{ x: 2, y: 1 }, { x: 3, y: 2 }, { x: 4, y: 2 }];

  it('шаг — 1 ОД, стартовая клетка пропускается, покалеченная нога ×2, лёжа +1', () => {
    const { state, p } = setup([['raider_knife', 8, 3]]);
    expect(moveCost(state, PLAYER_ID, path)).toBe(3);
    expect(moveCost(state, PLAYER_ID, [{ x: 1, y: 1 }, ...path])).toBe(3);
    expect(moveCost(state, PLAYER_ID, [])).toBe(0);
    p.statuses.push({ id: 'crippledLeg' });
    expect(moveCost(state, PLAYER_ID, path)).toBe(6);
    p.statuses.push({ id: 'prone' });
    expect(moveCost(state, PLAYER_ID, path)).toBe(7);
  });

  it('турель не ходит; affordablePath режет путь по ОД', () => {
    const { state, p, es } = setup([['auto_turret', 8, 3]]);
    expect(moveCost(state, es[0]!.id, [{ x: 8, y: 2 }])).toBe(Infinity);
    p.ap = 2;
    expect(affordablePath(state, PLAYER_ID, path)).toEqual(path.slice(0, 2));
    p.statuses.push({ id: 'crippledLeg' } as Combatant['statuses'][number]);
    expect(affordablePath(state, PLAYER_ID, path)).toEqual(path.slice(0, 1));
  });
});
