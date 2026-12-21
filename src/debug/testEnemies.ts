/**
 * Временные враги для проверки боевых возможностей (§5.10) в браузере: `dbg.testEnemies()` регистрирует
 * их на лету (в контент не попадают), `dbg.spawn('dbg_phaser', 3, 0)` ставит рядом с игроком.
 * Тексты debug — только по-русски.
 */
const base = {
  level: 3, faction: 'hostile', ai: 'aggressive', attributes: { str: 6, agi: 5, per: 5 }, skills: { melee: 45, lightGuns: 40 },
  equipment: [], xp: 30, sight: 10,
};
const bite = { name: 'Удар', damage: { min: 2, max: 4 }, damageType: 'normal', apCost: 3, range: 1 };

export const TEST_ENEMIES: Record<string, unknown>[] = [
  // summon: каждые 2 хода 2 крысы (до 4), оттенок.
  { ...base, id: 'dbg_summoner', name: 'Тест: крысиный король', sprite: 'enemy-giant-rat', maxHp: 40, tint: '#c08040', naturalAttack: bite,
    summon: { enemy: 'giant_rat', every: 2, count: 2, max: 4, first: 1 } },
  // phases: на 50 % — другой кадр, оттенок, ОД и броня; на 25 % — вызывает «пилота».
  { ...base, id: 'dbg_phaser', name: 'Тест: каменный страж', sprite: 'enemy-mutant-brute', maxHp: 60, tint: '#8a8a8a', naturalAttack: bite,
    armor: { threshold: 4, resist: {} },
    phases: [
      { hpBelow: 0.5, ai: 'brute', ap: 10, armor: { threshold: 0, resist: {} }, sprite: 'enemy-raider-brute', tint: '#ff8060', log: 'Каменная оболочка трескается — страж в ярости!' },
      { hpBelow: 0.25, spawn: ['dbg_pilot'], log: 'Из корпуса выпрыгивает пилот!' },
    ] },
  { ...base, id: 'dbg_pilot', name: 'Тест: пилот', sprite: 'enemy-scavenger', maxHp: 12, ai: 'coward', naturalAttack: bite, tint: '#a0ffa0' },
  // telegraph: залп 3×3 по клеткам игрока раз в 2 хода.
  { ...base, id: 'dbg_hammer', name: 'Тест: молот', sprite: 'enemy-security-bot', maxHp: 50, ai: 'turret', immobile: true, mechanical: true,
    naturalAttack: { name: 'Пушка', damage: { min: 2, max: 4 }, damageType: 'normal', apCost: 4, range: 8 },
    telegraph: { every: 2, radius: 1, range: 12, damage: { min: 8, max: 12 }, damageType: 'explosive' } },
  // allyUnit: союзник-стрелок.
  { ...base, id: 'dbg_ally', name: 'Тест: союзник', sprite: 'enemy-raider-gunner', maxHp: 30, ai: 'tactical', allyUnit: true, faction: 'hostile',
    tint: '#80c0ff', equipment: ['zip_gun', 'ammo_scrap*20'], skills: { lightGuns: 60 } },
  // nonLethal: спящий — «Оглушить».
  { ...base, id: 'dbg_sleeper', name: 'Тест: спящий', sprite: 'enemy-scavenger', maxHp: 14, tint: '#d0e8f0', naturalAttack: bite,
    nonLethal: { flag: 'dbg_spared' }, lootTable: 'corpse_raider' },
  // Прочее: ауры, засада, сеть, крюк, вампир, уклонение, облако, мины, рывок, метка, копии, щит, постройка.
  { ...base, id: 'dbg_misc', name: 'Тест: всё сразу', sprite: 'enemy-raider-boss', maxHp: 45, naturalAttack: bite,
    aura: { radius: 6, hit: -15, affects: 'enemies' }, net: { range: 4, apLoss: 3 }, pull: { range: 6, every: 3 }, lifesteal: 0.5,
    deathCloud: { radius: 1, turns: 2, damage: 5, damageType: 'poison' }, mines: { every: 2, damage: { min: 6, max: 10 }, detectPer: 1 },
    dash: { cells: 2 }, mark: { hit: 20 }, decoys: { count: 2 }, shield: { reduction: 0.5 } },
  { ...base, id: 'dbg_lurker', name: 'Тест: засадник', sprite: 'enemy-acid-slug', maxHp: 20, naturalAttack: bite, ambush: { reveal: 3 }, evasion: 30 },
];
