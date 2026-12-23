/**
 * Перки и прокачка (spec 5.4): контент, требования, кривая опыта, черновик экрана уровня,
 * эффекты перков в правилах (бой, лечение, торговля, лут, опыт, модификаторы).
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { addXp, derivedStats, levelEvents, newCharacter, skillValue, xpForLevel } from '../src/model/character';
import { addItem, emptyInventory, equip, useConsumable } from '../src/model/inventory';
import {
  canTakePerk,
  attrPointsAvailable,
  LevelUpDraft,
  nextAttrLevel,
  levelUpPending,
  nextPerkLevel,
  PERK_EVERY,
  perkBlocks,
  perkList,
  perkPointsAvailable,
  perkSlotsEarned,
  skillCheckXp,
  takePerk,
} from '../src/model/leveling';
import { openContainer } from '../src/model/loot';
import { allPerks, getPerk, perkAttackBonus, perkHealMult, perkLootRolls, perkResist, perkStatusResist, perkTradeBonus, perkXpMult } from '../src/model/perks';
import type { Character, ContainerState } from '../src/model/types';
import { buyPrice, sellPrice, type PriceContext } from '../src/npcs/prices';
import { getItemDef } from '../src/model/content';
import { attackOf, attackPerks, previewAttack, armorFor, critChance, targetDodge } from '../src/rules/combat/rules';
import { blockText, perkRowState, requirementText } from '../src/ui/levelup/text';
import { enemy, openMap, player, stateOf } from './ai-fixtures';

function hero(level = 1): Character {
  const c = newCharacter('Тест');
  c.attributes = { str: 6, agi: 7, end: 6, per: 7, int: 6, cha: 6 };
  c.tagSkills = ['lightGuns', 'melee', 'medicine'];
  c.hp = derivedStats(c).maxHp;
  if (level > 1) addXp(c, xpForLevel(level));
  return c;
}

describe('перки: контент', () => {
  it('15–30 перков всех четырёх категорий, у каждого есть требования и эффекты', () => {
    const perks = allPerks();
    expect(perks.length).toBeGreaterThanOrEqual(15);
    expect(perks.length).toBeLessThanOrEqual(30);
    expect(new Set(perks.map((p) => p.category))).toEqual(new Set(['combat', 'survival', 'social', 'explore']));
    for (const p of perks) {
      expect(p.effects.length, p.id).toBeGreaterThan(0);
      expect(p.requires.level ?? 1, p.id).toBeGreaterThanOrEqual(PERK_EVERY);
    }
  });

  it('эффекты разных типов: боевые, выживание, социальные, исследование', () => {
    const types = new Set(allPerks().flatMap((p) => p.effects.map((e) => e.type)));
    for (const t of ['hit', 'crit', 'apCost', 'damage', 'mod', 'resist', 'statusResist', 'heal', 'trade', 'loot', 'xp']) expect(types.has(t as never), t).toBe(true);
  });
});

describe('прокачка: уровни и опыт', () => {
  it('кривая XP(n) = 500·n·(n−1)/2', () => {
    expect([1, 2, 3, 4, 5, 6].map(xpForLevel)).toEqual([0, 500, 1500, 3000, 5000, 7500]);
  });

  it('уровень даёт очки навыков 6 + 2·Инт и HP; перк — каждые 3 уровня', () => {
    const c = hero();
    const events: number[] = [];
    const off = levelEvents.on('levelUp', (e) => events.push(e.level));
    const { levelsGained } = addXp(c, 3000);
    off();
    expect(levelsGained).toBe(3);
    expect(c.level).toBe(4);
    expect(events).toEqual([4]);
    expect(c.unspentSkillPoints).toBe(3 * (6 + 2 * 6));
    expect(perkSlotsEarned(2)).toBe(0);
    expect(perkSlotsEarned(3)).toBe(1);
    expect(perkSlotsEarned(6)).toBe(2);
    expect(perkPointsAvailable(c)).toBe(1);
    expect(levelUpPending(c)).toBe(true);
    expect(nextPerkLevel(4)).toBe(6);
  });

  it('опыт за проверку навыка растёт с порогом и ограничен', () => {
    expect(skillCheckXp(20)).toBe(15);
    expect(skillCheckXp(60)).toBe(25);
    expect(skillCheckXp(200)).toBe(45);
  });

  it('«Схватывает на лету» даёт +15 % опыта', () => {
    const c = hero(3);
    expect(takePerk(c, 'quick_study')).toBe(true);
    expect(perkXpMult(c)).toBeCloseTo(1.15);
    const xp = c.xp;
    addXp(c, 100);
    expect(c.xp - xp).toBe(115);
  });
});

describe('прокачка: требования и выбор перка', () => {
  it('недоступный перк — с причинами; доступный берётся один раз и тратит выбор', () => {
    const c = hero(3);
    c.attributes.per = 5;
    const blocks = perkBlocks(c, getPerk('weak_spot'));
    expect(blocks).toEqual([{ kind: 'attr', attr: 'per', need: 7, have: 5 }]);
    expect(blockText(blocks[0]!)).toMatch(/ВОС 7.*5/);
    expect(perkBlocks(c, getPerk('butcher')).map((b) => b.kind)).toContain('level');
    expect(requirementText(getPerk('cold_math'))).toMatch(/УР 3.*ВОС 6.*ЛЁГКОЕ ОРУЖИЕ 45%/);

    expect(canTakePerk(c, 'tough')).toBe(true);
    const hp = c.hp;
    expect(takePerk(c, 'tough')).toBe(true);
    expect(c.hp).toBe(hp + 12);
    expect(perkPointsAvailable(c)).toBe(0);
    expect(canTakePerk(c, 'iron_gut')).toBe(false);
    expect(perkRowState(c, getPerk('tough'), null)).toBe('taken');
  });

  it('список: сначала доступные, потом недоступные, взятые в конце', () => {
    const c = hero(3);
    takePerk(c, 'tough');
    const rows = perkList(c);
    const rank = rows.map((r) => (r.blocks.length === 0 ? 0 : r.blocks.some((b) => b.kind === 'taken') ? 2 : 1));
    expect([...rank].sort()).toEqual(rank);
    expect(rows[rows.length - 1]?.perk.id).toBe('tough');
  });
});

describe('экран уровня: черновик', () => {
  it('+/− меняют только черновик; «−» возвращает лишь вложенное сейчас; ПРИНЯТЬ переносит', () => {
    const c = hero(3);
    c.skillInvested.lockpick = 5;
    const points = c.unspentSkillPoints;
    const d = new LevelUpDraft(c);
    expect(d.canDec('lockpick')).toBe(false);
    expect(d.inc('lightGuns')).toBe(true);
    expect(d.inc('lockpick')).toBe(true);
    expect(d.added('lightGuns')).toBe(1);
    expect(d.gainPerPoint('lightGuns')).toBe(2);
    expect(d.gainPerPoint('lockpick')).toBe(1);
    expect(c.unspentSkillPoints).toBe(points);
    expect(c.skillInvested.lightGuns).toBe(0);
    expect(d.dec('lockpick')).toBe(true);
    expect(d.dec('lockpick')).toBe(false);
    const { invested, perk } = d.commit();
    expect(invested).toEqual({ lightGuns: 1 });
    expect(perk).toBeNull();
    expect(c.skillInvested.lightGuns).toBe(1);
    expect(c.unspentSkillPoints).toBe(points - 1);
  });

  it('перк проверяется по черновику: вложенные очки открывают требование, возврат очков снимает выбор', () => {
    const c = hero(3);
    c.unspentSkillPoints = 40;
    const d = new LevelUpDraft(c);
    expect(d.selectPerk('scrap_gunsmith')).toBe(false); // самодельное 26 < 40
    while (skillValue(d.draft, 'improvised') < 40) d.inc('improvised');
    expect(d.selectPerk('scrap_gunsmith')).toBe(true);
    d.dec('improvised');
    expect(d.perk).toBeNull();
    d.inc('improvised');
    d.selectPerk('scrap_gunsmith');
    d.commit();
    expect(c.perks).toEqual(['scrap_gunsmith']);
  });

  it('нельзя вложить сверх 100 % естественного навыка', () => {
    const c = hero(2);
    c.unspentSkillPoints = 200;
    const d = new LevelUpDraft(c);
    while (d.inc('lightGuns'));
    expect(skillValue(d.draft, 'lightGuns')).toBeLessThanOrEqual(101);
    expect(d.points).toBeGreaterThan(0);
  });
});

describe('очки характеристик', () => {
  it('+1 каждые 4 уровня; в старом сохранении очки за набранные уровни уже есть', () => {
    const c = hero(11);
    expect(c.attrRaised).toBeUndefined();
    expect(attrPointsAvailable(c)).toBe(2);
    expect([3, 4, 7, 8, 12].map((level) => attrPointsAvailable({ level }))).toEqual([0, 1, 1, 2, 3]);
    expect(nextAttrLevel(11)).toBe(12);
    c.unspentSkillPoints = 0;
    c.perks = ['tough', 'tanned_hide', 'rummager'];
    expect(levelUpPending(c)).toBe(true);
  });

  it('черновик: повысить, вернуть, принять; перк открывается, ОЗ растут, выше 10 нельзя', () => {
    const c = hero(11);
    c.attributes.per = 5;
    c.attributes.end = 9;
    const d = new LevelUpDraft(c);
    expect(d.canDecAttr('per')).toBe(false);
    expect(d.selectPerk('steady_hand')).toBe(false);
    expect(d.incAttr('per')).toBe(true);
    expect(d.selectPerk('steady_hand')).toBe(true);
    expect(d.decAttr('per')).toBe(true);
    expect(d.perk).toBeNull();
    expect(c.attributes.per).toBe(5);
    d.incAttr('per');
    expect(d.incAttr('end')).toBe(true);
    expect(d.incAttr('str')).toBe(false); // очки кончились
    expect(d.canIncAttr('end')).toBe(false);
    const hp = c.hp;
    const max = derivedStats(c).maxHp;
    expect(d.commit().attrs).toEqual({ per: 1, end: 1 });
    expect(c.attributes).toMatchObject({ per: 6, end: 10 });
    expect(c.hp - hp).toBe(derivedStats(c).maxHp - max);
    expect(c.hp).toBeGreaterThan(hp);
    expect(attrPointsAvailable(c)).toBe(0);
    expect(new LevelUpDraft({ ...c, attrRaised: 0 }).canIncAttr('end')).toBe(false);
  });
});

describe('перки в правилах', () => {
  const setup = (perks: string[], weapon = 'pistol') => {
    const map = openMap(20, 10);
    const p = player({ x: 2, y: 5 }, { weapon, attrs: { per: 8, agi: 7, str: 7 } });
    p.character.perks = perks;
    p.character.level = 9;
    const e = enemy('raider_knife', { x: 10, y: 5 });
    return { map, p, e, state: stateOf([p, e], p.id) };
  };

  it('«Твёрдая рука» +10 к попаданию дальнобойным, «Холодный расчёт» −1 ОД на прицельный', () => {
    const base = setup([]);
    const b = previewAttack(base.state, base.map, base.p.id, base.e.id);
    const ba = previewAttack(base.state, base.map, base.p.id, base.e.id, { aimed: 'leftLeg' });
    const withPerks = setup(['steady_hand', 'cold_math']);
    const w = previewAttack(withPerks.state, withPerks.map, withPerks.p.id, withPerks.e.id);
    const wa = previewAttack(withPerks.state, withPerks.map, withPerks.p.id, withPerks.e.id, { aimed: 'leftLeg' });
    expect(Math.min(95, b.hitChance + 10)).toBe(w.hitChance);
    expect(w.apCost).toBe(b.apCost);
    expect(wa.apCost).toBe(ba.apCost - 1);
  });

  it('«Быстрые пальцы» −1 ОД лёгкому оружию, но не самопалу; стоимость не ниже 1', () => {
    const pistol = setup(['quick_fingers']);
    const zip = setup(['quick_fingers'], 'zip_gun');
    expect(previewAttack(pistol.state, pistol.map, pistol.p.id, pistol.e.id).apCost).toBe(getItemDefAp('pistol') - 1);
    expect(previewAttack(zip.state, zip.map, zip.p.id, zip.e.id).apCost).toBe(getItemDefAp('zip_gun'));
  });

  it('боевые бонусы зависят от условий: ближний бой, дистанция', () => {
    const c = { perks: ['brawler', 'long_sight'] };
    const melee = perkAttackBonus(c, { skill: 'melee', melee: true, aimed: false, burst: false, distance: 1 });
    expect(melee).toMatchObject({ hit: 10, damage: 3 });
    const near = perkAttackBonus(c, { skill: 'lightGuns', melee: false, aimed: false, burst: false, distance: 3 });
    const far = perkAttackBonus(c, { skill: 'lightGuns', melee: false, aimed: false, burst: false, distance: 8 });
    expect(near.hit).toBe(0);
    expect(far.hit).toBe(15);
  });

  it('«Слабое место» +5 % к криту; «Вёрткий» +8 к уклонению; «Дублёная шкура» +1 порог', () => {
    const s = setup(['weak_spot', 'slippery', 'tanned_hide']);
    const base = setup([]);
    const crit = (x: typeof s) => critChance(x.state, x.p, undefined, attackPerks(x.p, attackOf(x.p)!, { distance: 8 }).crit);
    expect(crit(s) - crit(base)).toBe(5);
    expect(targetDodge(s.p, false) - targetDodge(base.p, false)).toBe(8);
    expect(armorFor(s.p, 'torso', 'normal').threshold - armorFor(base.p, 'torso', 'normal').threshold).toBe(1);
    expect(armorFor(s.p, 'torso', 'normal').resist - armorFor(base.p, 'torso', 'normal').resist).toBeCloseTo(0.05);
  });

  it('«Лужёный желудок» и «Полевой медик»: сопротивление яду, шанс избежать состояния, лечение', () => {
    const c = hero(3);
    c.perks = ['iron_gut', 'field_medic'];
    expect(perkStatusResist(c, 'poisoned')).toBeCloseTo(0.5);
    expect(perkStatusResist(c, 'bleeding')).toBeCloseTo(0.5);
    expect(perkStatusResist(c, 'stunned')).toBe(0);
    expect(perkHealMult(c)).toBeCloseTo(1.3);
    c.hp = 5;
    const inv = emptyInventory();
    const s = addItem(inv, 'stim');
    useConsumable(c, inv, s.uid);
    expect(c.hp).toBe(5 + Math.floor(25 * 1.3));
  });

  it('«Медовый язык» поднимает Красноречие (проверки в диалогах читают skillValue)', () => {
    const c = hero(3);
    const before = skillValue(c, 'speech');
    takePerk(c, 'honey_tongue');
    expect(skillValue(c, 'speech')).toBe(before + 15);
  });

  it('«Торгаш» удешевляет покупку и удорожает продажу', () => {
    const def = getItemDef('pistol');
    const ctx: PriceContext = { barter: 30, cha: 5, rep: 0 };
    const withPerk: PriceContext = { ...ctx, bonus: getPerk('haggler').effects[0]!.type === 'trade' ? 0.15 : 0 };
    expect(buyPrice(def, {}, withPerk)).toBeLessThan(buyPrice(def, {}, ctx));
    expect(sellPrice(def, {}, withPerk)).toBeGreaterThan(sellPrice(def, {}, ctx));
  });

  it('«Барахольщик» добавляет находку в контейнер', () => {
    const c = hero(3);
    c.perks = ['rummager'];
    expect(perkLootRolls(c)).toBe(1);
    const mk = (): ContainerState => ({ id: 'c:1:1', x: 1, y: 1, name: 'Ящик', lootTable: 'crate' });
    const plain = openContainer(mk(), 42, 2);
    const extra = openContainer(mk(), 42, 2, perkLootRolls(c));
    const count = (x: ContainerState) => (x.items ?? []).reduce((s, i) => s + i.count, 0);
    expect(count(extra)).toBeGreaterThanOrEqual(count(plain));
    let more = 0;
    for (let i = 0; i < 40; i++) {
      const a = openContainer({ ...mk(), id: `c:${i}` }, 7, 2);
      const b = openContainer({ ...mk(), id: `c:${i}` }, 7, 2, 1);
      if (count(b) > count(a)) more++;
    }
    expect(more).toBeGreaterThan(20);
  });

  it('эффекты применяются в движке: яд по персонажу с «Лужёным желудком» срабатывает реже', async () => {
    const { applyAction } = await import('../src/rules/combat/engine');
    const run = (perks: string[]): number => {
      let poisoned = 0;
      for (let i = 0; i < 60; i++) {
        const map = openMap(10, 5);
        const p = player({ x: 2, y: 2 });
        p.character.perks = perks;
        p.hp = p.maxHp = 999;
        const slug = enemy('acid_slug', { x: 3, y: 2 });
        const state = stateOf([slug, p], slug.id);
        applyAction(state, map, new Rng(i), { type: 'attack', target: p.id });
        if (p.statuses.some((s) => s.id === 'poisoned')) poisoned++;
      }
      return poisoned;
    };
    expect(run(['iron_gut'])).toBeLessThan(run([]));
  });
});

function getItemDefAp(id: string): number {
  const d = getItemDef(id);
  return d.kind === 'weapon' ? d.apCost : 0;
}

// Без снаряжения — тоже работает (enemy-чары: perks пустые).
describe('враги без перков', () => {
  it('perkAttackBonus для пустого списка — нули', () => {
    expect(perkAttackBonus({ perks: [] }, { skill: 'melee', melee: true, aimed: false, burst: false, distance: 1 })).toEqual({ hit: 0, crit: 0, damage: 0, apCost: 0, critMult: 0 });
    const inv = emptyInventory();
    const w = addItem(inv, 'knife');
    equip(inv, w.uid, 'weapon1');
    expect(inv.equipped.weapon1).toBe(w.uid);
  });
});

describe('перки позднего тира (уровни 12–20)', () => {
  const LATE = ['scrap_breaker', 'emp_adept', 'heavy_hand', 'armor_piercer', 'iron_duelist', 'storm_forged', 'rad_hardened', 'insulated', 'ghost_in_machine', 'squad_leader'];
  const ctx = (o: Partial<Parameters<typeof perkAttackBonus>[1]> = {}) => ({ skill: 'lightGuns' as const, melee: false, aimed: false, burst: false, distance: 3, ...o });

  it('10 перков с требованием уровня 12–20, берутся на нужном уровне', () => {
    for (const id of LATE) {
      const lvl = getPerk(id).requires.level ?? 0;
      expect(lvl, id).toBeGreaterThanOrEqual(12);
      expect(lvl, id).toBeLessThanOrEqual(20);
    }
    const c = hero(12);
    c.attributes = { str: 8, agi: 7, end: 8, per: 8, int: 8, cha: 8 };
    c.unspentSkillPoints = 0;
    c.skillInvested.survival = 200;
    expect(perkBlocks(c, getPerk('storm_forged')).map((b) => b.kind)).not.toContain('level');
    expect(perkBlocks(hero(9), getPerk('storm_forged')).map((b) => b.kind)).toContain('level');
  });

  it('«Потрошитель машин»: бонус только против машин', () => {
    const c = { perks: ['scrap_breaker'] };
    expect(perkAttackBonus(c, ctx({ machine: true }))).toMatchObject({ hit: 10, damage: 4 });
    expect(perkAttackBonus(c, ctx())).toMatchObject({ hit: 0, damage: 0 });
  });

  it('«Потрошитель машин» в правилах: автотурель получает больше урона, рейдер — нет', () => {
    const run = (perks: string[], target: string) => {
      const map = openMap(20, 10);
      const p = player({ x: 2, y: 5 }, { weapon: 'pistol', attrs: { per: 8, agi: 7, str: 7 } });
      p.character.perks = perks;
      const e = enemy(target, { x: 6, y: 5 });
      return previewAttack(stateOf([p, e], p.id), map, p.id, e.id);
    };
    const mach = run(['scrap_breaker'], 'auto_turret');
    const base = run([], 'auto_turret');
    expect(mach.hitChance).toBeGreaterThan(base.hitChance);
    expect(mach.expectedDamage.max).toBeGreaterThan(base.expectedDamage.max);
    expect(run(['scrap_breaker'], 'raider_knife')).toEqual(run([], 'raider_knife'));
  });

  it('«Мастер ЭМИ»: электрическое оружие и взрывчатка по машинам', () => {
    const c = { perks: ['emp_adept'] };
    expect(perkAttackBonus(c, ctx({ damageType: 'electric' })).damage).toBe(6);
    expect(perkAttackBonus(c, ctx({ damageType: 'normal' })).damage).toBe(0);
    expect(perkAttackBonus(c, ctx({ skill: 'explosives', damageType: 'explosive', machine: true })).damage).toBe(8);
    expect(perkAttackBonus(c, ctx({ skill: 'explosives', damageType: 'explosive' })).damage).toBe(0);
  });

  it('«Тяжёлая рука»: бонусы только тяжёлому оружию, очередь −1 ОД', () => {
    const c = { perks: ['heavy_hand'] };
    expect(perkAttackBonus(c, ctx({ skill: 'heavyGuns', burst: true }))).toMatchObject({ hit: 10, damage: 5, apCost: -1 });
    expect(perkAttackBonus(c, ctx({ skill: 'heavyGuns' })).apCost).toBe(0);
    expect(perkAttackBonus(c, ctx())).toMatchObject({ hit: 0, damage: 0, apCost: 0 });
  });

  it('«Бронебой»: только прицельный дальнобойный выстрел', () => {
    const c = { perks: ['armor_piercer'] };
    expect(perkAttackBonus(c, ctx({ aimed: true }))).toMatchObject({ damage: 5, critMult: 0.5 });
    expect(perkAttackBonus(c, ctx())).toMatchObject({ damage: 0, critMult: 0 });
    expect(perkAttackBonus(c, ctx({ aimed: true, melee: true, skill: 'melee' })).damage).toBe(0);
  });

  it('«Железный дуэлянт»: урон и крит в ближнем бою', () => {
    const c = { perks: ['iron_duelist'] };
    expect(perkAttackBonus(c, ctx({ melee: true, skill: 'melee', distance: 1 }))).toMatchObject({ damage: 6, crit: 10 });
    expect(perkAttackBonus(c, ctx())).toMatchObject({ damage: 0, crit: 0 });
  });

  it('«Закалённый бурей», «Привычка к фону»: здоровье и сопротивления', () => {
    const c = hero(12);
    const hp = derivedStats(c).maxHp;
    c.perks = ['storm_forged'];
    expect(derivedStats(c).maxHp).toBe(hp + 15);
    expect(perkResist(c, 'fire')).toBeCloseTo(0.25);
    expect(perkResist(c, 'explosive')).toBeCloseTo(0.2);
    c.perks = ['rad_hardened'];
    expect(derivedStats(c).maxHp).toBe(hp + 20);
    expect(perkResist(c, 'poison')).toBeCloseTo(0.3);
    expect(perkHealMult(c)).toBeCloseTo(1.2);
  });

  it('«Изолированный»: сопротивление электричеству в броне и шанс против оглушения', () => {
    const base = setupArmor([]);
    const ins = setupArmor(['insulated']);
    expect(armorFor(ins, 'torso', 'electric').resist - armorFor(base, 'torso', 'electric').resist).toBeCloseTo(0.4);
    expect(perkStatusResist(ins.character, 'stunned')).toBeCloseTo(0.4);
    expect(perkStatusResist(ins.character, 'bleeding')).toBe(0);
  });

  it('«Призрак в машине» и «Командир отряда» поднимают навыки, инициативу, опыт, торговлю', () => {
    const c = hero(12);
    const e0 = skillValue(c, 'electronics');
    const r0 = skillValue(c, 'repair');
    const sp0 = skillValue(c, 'speech');
    const i0 = derivedStats(c).initiative;
    c.perks = ['ghost_in_machine'];
    expect(skillValue(c, 'electronics')).toBe(e0 + 20);
    expect(skillValue(c, 'repair')).toBe(r0 + 15);
    expect(derivedStats(c).initiative).toBe(i0 + 3);
    c.perks = ['squad_leader'];
    expect(skillValue(c, 'speech')).toBe(sp0 + 15);
    expect(derivedStats(c).initiative).toBe(i0 + 2);
    expect(perkXpMult(c)).toBeCloseTo(1.1);
    expect(perkTradeBonus(c)).toBeCloseTo(0.05);
  });
});

function setupArmor(perks: string[]) {
  const p = player({ x: 1, y: 1 });
  p.character.perks = perks;
  return p;
}
