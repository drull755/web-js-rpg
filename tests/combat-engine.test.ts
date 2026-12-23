import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '../src/core/rng';
import { newCharacter } from '../src/model/character';
import { getLootTable } from '../src/model/content';
import { countItem, syncUidCounter } from '../src/model/inventory';
import { startingKit } from '../src/model/session';
import type { PlayerState } from '../src/model/types';
import {
  applyAction,
  canSee,
  checkAwareness,
  currentCombatant,
  DROP_CHANCE,
  endCombatRewards,
  fleeAllowed,
  isCombatOver,
  startCombat,
} from '../src/rules/combat/engine';
import {
  allEnemyDefs,
  createEnemy,
  createPlayerCombatant,
  getEnemyDef,
  isImmobile,
  PLAYER_ID,
  rollSpawnGroup,
} from '../src/rules/combat/enemies';
import { previewAttack } from '../src/rules/combat/rules';
import { ENEMY_SPRITES } from '../src/rules/combat/sprites';
import type { Action, CombatEvent, CombatMap, CombatState } from '../src/rules/combat/types';
import { chebyshev } from '../src/rules/los';

/** Rng с заданной последовательностью next(); потом — 0.5. */
class SeqRng extends Rng {
  constructor(private seq: number[]) {
    super(1);
  }
  override next(): number {
    return this.seq.length > 0 ? (this.seq.shift() as number) : 0.5;
  }
}
const HIT = 0; // d100 = 1
const MISS = 0.999; // d100 = 100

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
const MAP = grid(Array.from({ length: 8 }, () => '................'));

function playerState(): PlayerState {
  syncUidCounter([]);
  const c = newCharacter('Тест');
  c.attributes = { str: 6, agi: 7, end: 6, per: 6, int: 5, cha: 5 };
  c.tagSkills = ['improvised', 'melee', 'medicine'];
  c.hp = 38;
  return { character: c, inventory: startingKit(c) };
}

function setup(enemies: [string, number, number][], opts: { surprise?: boolean; playerPos?: { x: number; y: number }; rng?: Rng } = {}) {
  const ps = playerState();
  const p = createPlayerCombatant(ps, opts.playerPos ?? { x: 1, y: 1 });
  const es = enemies.map(([id, x, y], i) => createEnemy(id, { x, y }, new Rng(1), i));
  const { state, events } = startCombat([p, ...es], MAP, opts.rng ?? new Rng(3), { surprise: opts.surprise ?? false });
  return { state, events, p, es, ps };
}

/** Передать ход игроку: всем остальным — endTurn. */
function toPlayer(state: CombatState): void {
  for (let i = 0; i < 20 && currentCombatant(state)?.id !== PLAYER_ID; i++) applyAction(state, MAP, new Rng(1), { type: 'endTurn' });
}

const types = (ev: CombatEvent[]): string[] => ev.map((e) => e.type);

describe('контент врагов', () => {
  it('10 типов, у каждого есть кадр спрайта, таблицы лута существуют', () => {
    const defs = allEnemyDefs();
    expect(defs.length).toBeGreaterThanOrEqual(8);
    expect(defs.length).toBeLessThanOrEqual(120);
    for (const d of defs) {
      expect(ENEMY_SPRITES[d.sprite], d.id).toBeDefined();
      if (d.lootTable) expect(() => getLootTable(d.lootTable!)).not.toThrow();
      expect(d.equipment.length > 0 || d.naturalAttack, `${d.id}: нечем атаковать`).toBeTruthy();
    }
    const profiles = new Set(defs.map((d) => d.ai));
    for (const p of ['aggressive', 'tactical', 'coward', 'beast', 'support']) expect(profiles.has(p as never), p).toBe(true);
  });

  it('createEnemy: навыки из данных, оружие заряжено и надето, броня на месте', () => {
    const boss = createEnemy('raider_boss', { x: 3, y: 4 }, new Rng(1), 'a');
    expect(boss.id).toBe('raider_boss-a');
    expect(boss.hp).toBe(38);
    expect(boss.maxAp).toBe(5 + 3);
    const w = boss.inventory.items.find((s) => s.uid === boss.inventory.equipped.weapon1)!;
    expect(w.defId).toBe('sawed_off');
    expect(w.loaded).toBe(2);
    expect(boss.inventory.equipped.body).toBeDefined();
    expect(boss.inventory.equipped.head).toBeDefined();
    expect(countItem(boss.inventory, 'ammo_shell')).toBe(6);
    expect(isImmobile(createEnemy('auto_turret', { x: 0, y: 0 }, new Rng(1), 1))).toBe(true);
  });

  it('спавн-группы 1–4 врага на любой опасности, детерминированы', () => {
    for (let d = 0; d <= 10; d++)
      for (let s = 0; s < 200; s++) {
        const g = rollSpawnGroup(d, new Rng(hashSeed(d, s)));
        expect(g.length).toBeGreaterThanOrEqual(1);
        expect(g.length).toBeLessThanOrEqual(4);
        for (const id of g) expect(() => getEnemyDef(id)).not.toThrow();
        expect(rollSpawnGroup(d, new Rng(hashSeed(d, s)))).toEqual(g);
      }
  });
});

describe('начало боя', () => {
  it('очередь по инициативе (Лов + Восп), игрок — те же объекты модели', () => {
    // псина 8+6 = 14, игрок 7+6 = 13, рейдер 6+4 = 10
    const { state, events, ps } = setup([['raider_knife', 6, 1], ['mad_dog', 8, 3]]);
    expect(state.order).toEqual(['mad_dog-1', PLAYER_ID, 'raider_knife-0']);
    expect(state.round).toBe(1);
    expect(types(events).slice(0, 3)).toEqual(['combatStart', 'turnStart', 'apChanged']);
    expect(state.combatants[PLAYER_ID]!.character).toBe(ps.character);
    expect(state.combatants[PLAYER_ID]!.inventory).toBe(ps.inventory);
    expect(Object.values(state.combatants).every((c) => c.aware)).toBe(true);
  });

  it('внезапный ход: раунд 0 только игрок, враги не знают; затем раунд 1 по инициативе', () => {
    const { state, es } = setup([['mad_dog', 8, 3]], { surprise: true });
    expect(state.round).toBe(0);
    expect(currentCombatant(state)!.id).toBe(PLAYER_ID);
    expect(es[0]!.aware).toBe(false);
    expect(isCombatOver(state)).toBe(false);
    // Бонус внезапности: +20 к попаданию.
    const surprised = previewAttack(state, MAP, PLAYER_ID, es[0]!.id).hitChance;
    const ev = applyAction(state, MAP, new Rng(1), { type: 'endTurn' });
    expect(state.round).toBe(1);
    expect(ev.find((e) => e.type === 'turnStart')).toMatchObject({ who: 'mad_dog-0', round: 1 });
    expect(previewAttack(state, MAP, PLAYER_ID, es[0]!.id).hitChance).toBe(surprised - 20);
  });
});

describe('ОД и действия', () => {
  it('движение тратит ОД; ошибки не меняют состояние', () => {
    const { state, p } = setup([['raider_knife', 10, 5]]);
    toPlayer(state);
    const ev = applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 2, y: 1 }, { x: 3, y: 2 }, { x: 4, y: 2 }] });
    expect(types(ev)).toEqual(['moved', 'apChanged']);
    expect(p.pos).toEqual({ x: 4, y: 2 });
    expect(p.ap).toBe(5);
    const bad = applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 6, y: 2 }] });
    expect(bad).toEqual([{ type: 'error', log: 'Путь с разрывом' }]);
    const far = Array.from({ length: 6 }, (_, i) => ({ x: 5 + i, y: 2 }));
    expect(applyAction(state, MAP, new Rng(1), { type: 'move', path: far })).toEqual([{ type: 'error', log: 'Не хватает ОД' }]);
    expect(p.pos).toEqual({ x: 4, y: 2 });
    expect(p.ap).toBe(5);
  });

  it('выстрел тратит патрон в модели игрока, без патронов — ошибка, перезарядка из рюкзака', () => {
    const { state, p, es, ps } = setup([['raider_knife', 5, 1]]);
    toPlayer(state);
    const gun = ps.inventory.items.find((s) => s.defId === 'zip_gun')!;
    const ammoBefore = countItem(ps.inventory, 'ammo_scrap');
    // d100 попадания, часть тела (торс), d100 крита (нет), урон (max)
    const ev = applyAction(state, MAP, new SeqRng([HIT, 0, MISS, 0.9999]), { type: 'attack', target: es[0]!.id });
    expect(types(ev)).toEqual(['apChanged', 'attack', 'hit', 'hpChanged']);
    expect(ev.find((e) => e.type === 'hit')).toMatchObject({ damage: 10, crit: false, part: 'torso' });
    expect(es[0]!.hp).toBe(8);
    expect(es[0]!.character.hp).toBe(8);
    expect(gun.loaded).toBe(0);
    expect(p.ap).toBe(4);
    expect(applyAction(state, MAP, new Rng(1), { type: 'attack', target: es[0]!.id })).toEqual([{ type: 'error', log: 'Нет патронов' }]);
    const r = applyAction(state, MAP, new Rng(1), { type: 'reload' });
    expect(types(r)).toEqual(['reload', 'apChanged']);
    expect(gun.loaded).toBe(1);
    expect(countItem(ps.inventory, 'ammo_scrap')).toBe(ammoBefore - 1);
    expect(p.ap).toBe(2);
    expect(applyAction(state, MAP, new Rng(1), { type: 'reload' })).toEqual([{ type: 'error', log: 'Магазин полон' }]);
  });

  it('урон по игроку синхронизируется в PlayerState', () => {
    const { state, ps, es } = setup([['mad_dog', 2, 1]]);
    expect(currentCombatant(state)!.id).toBe(es[0]!.id);
    const ev = applyAction(state, MAP, new SeqRng([HIT, 0, MISS, 0.9999]), { type: 'attack', target: PLAYER_ID });
    expect(ev.find((e) => e.type === 'hit')).toMatchObject({ damage: 6 });
    expect(ps.character.hp).toBe(32);
    expect(ev.find((e) => e.type === 'hpChanged')).toEqual({ type: 'hpChanged', who: PLAYER_ID, hp: 32, maxHp: 38 });
  });

  it('аптечка с пояса: лечение с бонусом Медицины, предмет расходуется', () => {
    const { state, p, ps } = setup([['raider_knife', 10, 5]]);
    toPlayer(state);
    p.hp = 10;
    const stim = ps.inventory.items.find((s) => s.defId === 'stim')!;
    const ev = applyAction(state, MAP, new Rng(1), { type: 'useItem', itemUid: stim.uid });
    expect(types(ev)).toEqual(['itemUsed', 'hpChanged', 'apChanged']);
    // Медицина 5+10+6+20 = 41 → +20 %: 25 → 30
    expect(p.hp).toBe(38);
    expect(ps.character.hp).toBe(38);
    expect(p.ap).toBe(8 - 2);
    expect(countItem(ps.inventory, 'stim')).toBe(1);
  });

  it('пригнуться — 1 ОД и prone; движение лёжа встаёт за +1 ОД', () => {
    const { state, p } = setup([['raider_knife', 10, 5]]);
    toPlayer(state);
    const ev = applyAction(state, MAP, new Rng(1), { type: 'crouch' });
    expect(types(ev)).toEqual(['status', 'apChanged']);
    expect(p.statuses.map((s) => s.id)).toEqual(['prone']);
    const mv = applyAction(state, MAP, new Rng(1), { type: 'move', path: [{ x: 2, y: 1 }] });
    expect(mv[0]).toMatchObject({ type: 'status', status: 'prone', added: false });
    expect(mv.find((e) => e.type === 'moved')).toMatchObject({ apSpent: 2 });
    expect(p.ap).toBe(8 - 1 - 2);
  });

  it('смена оружия — 1 ОД', () => {
    const { state, p } = setup([['raider_knife', 10, 5]]);
    toPlayer(state);
    applyAction(state, MAP, new Rng(1), { type: 'switchWeapon' });
    expect(p.inventory.activeWeapon).toBe('weapon2');
    expect(p.ap).toBe(7);
  });
});

describe('ходы, уклонение и состояния', () => {
  it('неиспользованные ОД (до 2) → уклонение, сброс в начале своего хода', () => {
    const { state, p } = setup([['raider_knife', 10, 5]]);
    toPlayer(state);
    p.ap = 5;
    applyAction(state, MAP, new Rng(1), { type: 'endTurn' });
    expect(p.dodgeBonus).toBe(10);
    toPlayer(state);
    expect(p.dodgeBonus).toBe(0);
    p.ap = 1;
    applyAction(state, MAP, new Rng(1), { type: 'endTurn' });
    expect(p.dodgeBonus).toBe(5);
  });

  it('кровотечение тикает в начале хода и проходит', () => {
    const { state, p } = setup([['raider_knife', 10, 5]]);
    toPlayer(state);
    p.statuses.push({ id: 'bleeding', turnsLeft: 2, tickDamage: 2 });
    applyAction(state, MAP, new Rng(1), { type: 'endTurn' });
    const ev: CombatEvent[] = [];
    for (let i = 0; i < 5 && currentCombatant(state)?.id !== PLAYER_ID; i++) ev.push(...applyAction(state, MAP, new Rng(1), { type: 'endTurn' }));
    expect(ev.find((e) => e.type === 'status' && e.status === 'bleeding')).toMatchObject({ added: true });
    expect(p.hp).toBe(36);
    expect(p.statuses[0]?.turnsLeft).toBe(1);
    applyAction(state, MAP, new Rng(1), { type: 'endTurn' });
    const ev2: CombatEvent[] = [];
    for (let i = 0; i < 5 && currentCombatant(state)?.id !== PLAYER_ID; i++) ev2.push(...applyAction(state, MAP, new Rng(1), { type: 'endTurn' }));
    expect(p.hp).toBe(34);
    expect(ev2.find((e) => e.type === 'status' && e.status === 'bleeding' && !e.added)).toBeDefined();
    expect(p.statuses).toEqual([]);
  });

  it('оглушение режет ОД вдвое на один ход', () => {
    const { state, p } = setup([['raider_knife', 10, 5]]);
    toPlayer(state);
    p.statuses.push({ id: 'stunned', turnsLeft: 1 });
    applyAction(state, MAP, new Rng(1), { type: 'endTurn' });
    toPlayer(state);
    expect(p.ap).toBe(4);
    expect(p.statuses).toEqual([]);
  });

  it('крит в торс вызывает кровотечение; турель не кровоточит', () => {
    const { state, es } = setup([['raider_boss', 2, 1], ['auto_turret', 1, 2]]);
    toPlayer(state);
    const p = state.combatants[PLAYER_ID]!;
    p.inventory.activeWeapon = 'weapon2';
    // попадание, торс, крит (d100=1), урон min
    applyAction(state, MAP, new SeqRng([HIT, 0, HIT, 0]), { type: 'attack', target: es[0]!.id });
    expect(es[0]!.statuses.map((s) => s.id)).toEqual(['bleeding']);
    applyAction(state, MAP, new SeqRng([HIT, 0, HIT, 0]), { type: 'attack', target: es[1]!.id });
    expect(es[1]!.statuses).toEqual([]);
  });
});

describe('конец боя', () => {
  it('смерть последнего врага → победа с опытом, труп с лутом и снаряжением', () => {
    const { state, es } = setup([['raider_knife', 2, 1]]);
    toPlayer(state);
    es[0]!.hp = 1;
    const ev = applyAction(state, MAP, new SeqRng([HIT, 0, MISS, 0]), { type: 'attack', target: es[0]!.id });
    expect(types(ev).slice(-3)).toEqual(['hpChanged', 'death', 'combatEnd']);
    expect(ev.at(-1)).toMatchObject({ type: 'combatEnd', outcome: 'victory', xp: 40 });
    expect(state).toMatchObject({ over: true, outcome: 'victory' });
    expect(applyAction(state, MAP, new Rng(1), { type: 'endTurn' })).toEqual([{ type: 'error', log: 'Бой окончен' }]);
    const r = endCombatRewards(state, new Rng(5), 2);
    expect(r.xp).toBe(40);
    expect(r.containers).toHaveLength(1);
    const corpse = r.containers[0]!;
    expect(corpse).toMatchObject({ id: 'corpse:raider_knife-0', x: 2, y: 1, name: 'Труп: Рейдер-поножовщик', lootTable: 'corpse_raider' });
    // Нож либо уцелел потрёпанным, либо остался металлолом.
    let kept = 0;
    for (let i = 0; i < 400; i++) {
      const items = endCombatRewards(state, new Rng(i), 2).containers[0]!.items!;
      const knife = items.find((s) => s.defId === 'knife');
      if (!knife) expect(items.some((s) => s.defId === 'scrap_metal')).toBe(true);
      else {
        kept++;
        expect(knife.condition).toBeLessThanOrEqual(60);
      }
    }
    expect(kept / 400).toBeGreaterThan(DROP_CHANCE - 0.1);
    expect(kept / 400).toBeLessThan(DROP_CHANCE + 0.1);
    const shape = (): string[] => endCombatRewards(state).containers.flatMap((c) => c.items!.map((i) => `${i.defId}x${i.count}`));
    expect(shape()).toEqual(shape());
  });

  it('со стрелков с винтовками всегда падает 1–5 патронов 7,62', () => {
    for (const id of ['ch3_hook_rifleman', 'ch6_letter_warden', 'ch7_nabat_trooper', 'ch9_alpine_trooper']) {
      const { state, es } = setup([[id, 2, 1]]);
      es[0]!.alive = false;
      const seen = new Set<number>();
      for (let i = 0; i < 200; i++) {
        const items = endCombatRewards(state, new Rng(i), 5).containers[0]!.items!;
        seen.add(items.filter((s) => s.defId === 'ammo_762').reduce((n, s) => n + s.count, 0));
      }
      expect([...seen].sort(), id).toEqual([1, 2, 3, 4, 5]);
    }
  });

  it('смерть игрока → поражение', () => {
    const { state, ps, es } = setup([['mad_dog', 2, 1]]);
    state.combatants[PLAYER_ID]!.hp = 1;
    const ev = applyAction(state, MAP, new SeqRng([HIT, 0, MISS, 0]), { type: 'attack', target: PLAYER_ID });
    expect(ev.at(-1)).toMatchObject({ type: 'combatEnd', outcome: 'defeat', xp: 0 });
    expect(ps.character.hp).toBe(0);
    expect(es[0]!.alive).toBe(true);
  });

  it('бегство с края карты: свободная атака соседа, outcome fled', () => {
    const { state, es } = setup([['raider_knife', 1, 1]], { playerPos: { x: 0, y: 1 } });
    toPlayer(state);
    expect(fleeAllowed(state, MAP)).toBe(true);
    const ev = applyAction(state, MAP, new SeqRng([MISS]), { type: 'flee' });
    expect(ev[0]).toMatchObject({ type: 'attack', who: es[0]!.id });
    expect(ev.at(-1)).toMatchObject({ type: 'combatEnd', outcome: 'fled' });
    const s2 = setup([['raider_knife', 9, 5]]).state;
    toPlayer(s2);
    expect(fleeAllowed(s2, MAP)).toBe(false);
    expect(applyAction(s2, MAP, new Rng(1), { type: 'flee' })[0]!.type).toBe('error');
  });

  it('враг теряет игрока, если тот ушёл далеко за предел зрения и вне видимости', () => {
    const wall = grid(['........#.......', '........#.......', '........#.......']);
    const ps = playerState();
    const p = createPlayerCombatant(ps, { x: 0, y: 0 });
    const rat = createEnemy('giant_rat', { x: 15, y: 1 }, new Rng(1), 0); // зрение 8
    const { state } = startCombat([p, rat], wall, new Rng(1), { surprise: false });
    expect(canSee(state, wall, rat.id, PLAYER_ID)).toBe(false);
    checkAwareness(state, wall);
    expect(chebyshev(p.pos, rat.pos)).toBeGreaterThan(12);
    expect(rat.aware).toBe(false);
    expect(isCombatOver(state)).toBe(true);
  });
});

describe('детерминизм', () => {
  function run(seed: number): string {
    syncUidCounter([]);
    const ps = playerState();
    const rng = new Rng(seed);
    const p = createPlayerCombatant(ps, { x: 1, y: 3 });
    const es = rollSpawnGroup(3, rng).map((id, i) => createEnemy(id, { x: 8 + i, y: 2 + i }, rng, i));
    const { state, events } = startCombat([p, ...es], MAP, rng, { surprise: false });
    for (let guard = 0; guard < 2000 && !state.over; guard++) {
      const c = currentCombatant(state)!;
      const foe = Object.values(state.combatants).find((o) => o.alive && o.faction !== c.faction);
      let action: Action = { type: 'endTurn' };
      if (foe) {
        const pv = previewAttack(state, MAP, c.id, foe.id);
        if (pv.allowed) action = { type: 'attack', target: foe.id };
        else if (pv.reason === 'Нет патронов') action = { type: 'reload' };
        else if (pv.reason !== 'Не хватает ОД') {
          const dx = Math.sign(foe.pos.x - c.pos.x);
          const dy = Math.sign(foe.pos.y - c.pos.y);
          action = { type: 'move', path: [{ x: c.pos.x + dx, y: c.pos.y + dy }] };
        }
      }
      let ev = applyAction(state, MAP, rng, action);
      if (ev[0]?.type === 'error') ev = applyAction(state, MAP, rng, { type: 'endTurn' });
      events.push(...ev);
    }
    return JSON.stringify(events);
  }

  it('тот же сид — те же события, другой — другие', () => {
    expect(run(42)).toBe(run(42));
    expect(run(7)).toBe(run(7));
    expect(run(42)).not.toBe(run(43));
  });
});
