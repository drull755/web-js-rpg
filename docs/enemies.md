# Враги: формат и боевые возможности

Определение врага — объект в `content/enemies/*.json` (файл главы — `chN.json`), английские тексты — в
`content/i18n/en/enemies.json` по id. Тип в коде — `EnemyDef` (`src/rules/combat/types.ts`), загрузчик —
`src/rules/combat/enemies.ts`, проверка возможностей — `src/rules/combat/abilitySchema.ts`, механика —
`src/rules/combat/abilities.ts`. Источник требований — `docs/story/chapters.md` §5 и §5.10.

## Базовые поля

| Поле | Тип | Смысл |
|---|---|---|
| `id`, `name`, `sprite` | строки | `sprite` — ключ из `src/rules/combat/sprites.ts` |
| `level`, `maxHp`, `xp`, `sight` | числа | `sight` — радиус зрения в клетках |
| `boss` | bool | Босс: в бою никогда не теряет игрока из виду (бой не кончится, пока он жив и игрок не сбежал). Боссу с ударом только вблизи нужен `ai: "brute"` — «тактик» будет убегать. |
| `faction` | `hostile` / `neutral` / `player` / `player_ally` | |
| `ai` | `aggressive tactical coward beast support sniper brute turret` | профиль ИИ |
| `attributes`, `skills` | объекты | атрибуты 1..10 (нет — 5), навыки — итоговые значения |
| `equipment` | `["id", "id*5"]` | оружие идёт в руки, броня надевается |
| `naturalAttack` | `{ name, damage{min,max}, damageType, apCost, range }` | если нет оружия |
| `armor` | `{ threshold, resist{тип: доля} }` | природная броня |
| `lootTable` | строка | лут с трупа |
| `immobile`, `mechanical` | `true` | неподвижный; машина (не кровоточит, не травится, её чинит `repair`) |
| `onHit` | `{ status, chance, tickDamage?, turns }` | состояние от естественной атаки |
| `ap` | число | явные ОД; без поля — `5 + floor(agi/2)` |

Описательные поля, которые движок не читает, но принимает без предупреждения: `description`, `notes`,
`chapter`, `family`, `role`, `boss`, `essential`.

## Как проверяются возможности

- Неизвестное поле — **предупреждение**, загрузка не падает.
- Известная возможность с кривыми параметрами — предупреждение, и у этого врага она **отключается**
  (он остаётся «статблоком» без механики). Ссылка на несуществующего врага в `summon`/`build`/`phases[].spawn` —
  предупреждение.
- В dev-сборке предупреждения печатаются в консоль одной пачкой; в тестах — `enemyContentWarnings()`
  (`tests/combat-ab-ally.test.ts` выводит сводку по `content/`).
- Ошибки **базовых** полей (нет кадра, неизвестный профиль ИИ, снаряжение не найдено) по-прежнему роняют загрузку.

## Возможности (§5.10)

Все поля необязательные. Имена — как в таблице §5.10. «Ход» — свой ход носителя; номера ходов считаются с 1
в каждом бою. Активные возможности срабатывают **сами в начале хода носителя**, до решений ИИ, и только
если враг знает о противнике. Цель — ближайший видимый противник (игрок или его союзник), с `priorityTarget` — игрок.

| Поле | Параметры | Что делает |
|---|---|---|
| `tint` | `"#rrggbb"` | Оттенок спрайта (кадр умножается на цвет, как `setTint`). |
| `aura` | `{ radius, hit, affects: "allies" \| "enemies" }` или список таких | Модификатор попадания: `allies` — своим в радиусе (пение +10), `enemies` — противникам в радиусе (помехи −15). Себя не касается. Радиус считается от атакующего. |
| `repair` | `{ amount, range? = 3, apCost? = 3 }` | Чинит самую раненую машину своей стороны (< 80 % ОЗ) в радиусе на `amount`. Людей не лечит. |
| `ambush` | `{ reveal }` | Вне боя скрыт и не начинает бой, пока игрок дальше `reveal`. Первая атака — внезапная: +20 к попаданию и криту. |
| `stealth` | `{ reveal }` | Не виден (нельзя целиться), пока противник дальше `reveal`. Атака раскрывает его до начала его следующего хода. Вне боя тоже скрыт. |
| `summon` | `{ enemy, every, count? = 1, max? = count×3, first? = every, hpFraction? }` | На ходу `first`, затем раз в `every` ходов создаёт `count` врагов `enemy` рядом, пока живых призванных меньше `max`. Призванные ходят со следующей очереди; **опыта и лута не дают**. |
| `build` | как `summon` | То же, но для постройки (турель с `immobile: true`), обычно `hpFraction: 0.5`. Лимит считается отдельно от `summon`. |
| `net` | `{ range, apLoss, uses? = 1, apCost? = 3 }` | Сеть по цели в радиусе: в начале её следующего хода −`apLoss` ОД. `uses` раз за бой. |
| `pull` | `{ range, every, apCost? = 3 }` | Крюк: подтягивает цель по линии вплотную (с первого хода, затем раз в `every`). |
| `knockback` | `{ cells }` | Попадание в ближнем бою отталкивает цель на `cells` клеток (до стены или занятой клетки). |
| `lifesteal` | число, доля (0.5) | Лечит атакующего на долю нанесённого урона. |
| `evasion` | число (30) | −`evasion` к попаданию по нему; огонь и взрывы — без штрафа. |
| `deathCloud` | `{ radius, turns, damage?, damageType?, hit? }` | При смерти — зона на клетках (radius 1 = 3×3) на `turns` раундов. Урон — в начале хода каждого, кто стоит в зоне (сопротивление учитывается, порог — нет; машины от яда не страдают). Оглушённый облака не даёт. |
| `zone` | как `deathCloud` + `{ every, first? = 1, range? = 6, on?: "target" \| "self" }` | Периодическая зона вокруг цели или себя. Завеса: `hit: -20` (стрелку в зоне и по цели в зоне). |
| `burrow` | `{ every, radius, damage{min,max}, damageType? }` | Раз в `every` ходов уходит под землю: ход заканчивается, неуязвим и невидим, клетки выхода вокруг цели подсвечены. В начале следующего хода выныривает: удар по отмеченным клеткам (без броска попадания), встаёт в ближайшую свободную клетку. |
| `phases` | список `{ hpBelow, ai?, ap?, armor?, sprite?, tint?, name?, log?, heal?, spawn?, attack? }` по убыванию `hpBelow` | Когда ОЗ ≤ `hpBelow` × макс: новый профиль ИИ, макс. ОД, природная броня, кадр, оттенок, имя; `heal` — доля ОЗ; `spawn` — id врагов рядом (пилот из корпуса); строка `log` в лог (иначе общая «меняет тактику»). Перевод `name`/`log` — в en/enemies.json как `"phases": [{ "log": "…" }]`. Фаза сохраняется между боями. |
| `telegraph` | `{ every, radius, range, damage{min,max}, damageType? = explosive, first? = 1 }` | Отмечает квадрат вокруг цели (пульсирующие красные клетки с «!»). Удар — в начале следующего хода носителя по всем противникам на клетках, без броска попадания, с бронёй. Пока отметка висит, новой нет. Носитель погиб — отметка снимается. |
| `mines` | `{ every, damage{min,max}, damageType? = explosive, detectPer? = 7, detectItem?, max? = 3 }` | Ставит мину на свою клетку. Противник, наступивший на неё, останавливается на ней и получает урон. Игрок видит мины при Восприятии ≥ `detectPer` или с предметом `detectItem`. Мины живут до конца боя. |
| `priorityTarget` | `true` | ИИ выбирает целью только игрока, если тот жив (союзников игнорирует). |
| `dash` | `{ cells }` | Первые `cells` шагов каждого хода бесплатны. |
| `cloak` | `{ every, turns? = 1 }` | Раз в `every` ходов невидим `turns` своих ходов (с начала хода до начала следующего). |
| `mark` | `{ hit, range? = 10 }` | Помечает цель (лучше игрока); пока носитель жив, все его союзники (и он сам) получают +`hit` по ней. |
| `decoys` | `{ count, uses? = 1, first? = 1 }` | Создаёт `count` копий с 1 ОЗ, тем же именем и видом. Их атаки всегда мимо. Опыта нет, трупа нет. Носитель погиб — копии рассеиваются. |
| `shield` | `{ reduction }` (0.5) | Урон от атакующего «спереди» (в сторону ближайшего противника, скалярное произведение направлений > 0) умножается на `1 − reduction`. Сбоку и сзади — полный. |
| `nonLethal` | `true` или `{ loot? = false, flag? }` | Игроку доступно «ОГЛУШИТЬ» (ближний бой: оружие ближнего боя, кулаки). При 0 ОЗ от него враг падает без сознания, а не умирает: опыт есть, трупа с лутом нет (если не `loot: true`), квестового «убийства» нет. После боя +1 к флагу `mercy_stuns` и к `flag`, если задан (например, `ch4_drowned_spared`). Обычный удар убивает. |
| `allyUnit` | `true` (или объект-пометка) | `true` — создаётся с фракцией `player_ally`: союзник игрока под ИИ (см. ниже). |
| `scale` | число 0..4 | Масштаб спрайта на карте (не из §5.10). |
| `alpha` | число 0..1 | Прозрачность спрайта, «эхо» — 0.5 (не из §5.10). |
| `slowOnHit` | `{ apLoss }` | Попадание отнимает `apLoss` ОД в начале следующего хода цели (как сеть, не суммируется). Не из §5.10. |
| `secondaryAttack` | как `naturalAttack` + `fromPhase?` | Вторая атака: ИИ каждый раз сравнивает обе (дальность, ОД, ожидаемый урон) и бьёт выгодной. `fromPhase` — только с этой фазы. |
| `blind` | `{ range, every, per, turns }` | Раз в `every` ходов ослепляет цель: Восприятие и обзор −`per` на `turns` ходов. |
| `weakPoints` | `[{ part: "legs", apLoss }]` | Прицельное попадание по ноге отнимает `apLoss` ОД в начале следующего хода носителя (за ход — один раз). |
| `callsHelp` | `{ enemy, turn? = 3 }` | Один раз за бой, если дожил до хода `turn` и такого бойца на его стороне нет, зовёт одного. Опыта и лута за него нет. |
| `waterArc` | `{ radius }` | Электрический удар по цели в воде (лужа) бьёт всех в воде в радиусе от неё, своих тоже; носителя и нейтралов — нет. |
| `glow` | `true` | Виден на локальной карте и в тумане войны. |
| `hpMod` | `{ when, pct }` | Поправка макс. ОЗ по флагам при появлении на карте. |
| `ignoresStorm` | `true` | Буря не снижает ему ни обзор, ни меткость. |
| `radOnHit` | число | Каждое попадание добавляет игроку столько облучения (уровни — `src/model/effects.ts`). |
| `throws` | id метательного предмета | Носит две штуки, ИИ кидает их сам. |
| `heals` | `"humans"` или `true` | Носит два бинта, ИИ перевязывает себя и своих. |

**Свойства атак.** `naturalAttack` и `secondaryAttack` понимают те же поля, что и оружие (`AttackTraits` в
`src/model/types.ts`), плюс `shots` — очередь за ту же цену: `silent`, `critBonus`, `knockback`, `pierce` (снижение порога
брони), `area: { shape: "blast" | "cone" | "line", size }`, `chain` (сколько всего целей), `machineOnly`, `machineMult`,
`machineStun` (число ОД или `"all"`), `blind: { per, turns }`, `cloud: { radius, turns }`, `placed: "mine" | "charge"` (только
предметы). Взрыв вне центра наносит 60 % урона и задевает своих, включая бросившего; нейтралов — нет.
Потеря ОД от ЭМИ, сети и холода действует в начале следующего хода цели.

**Погода.** `src/rules/weather.ts`: `getWeather(): 'storm' | null`, `setWeather(w)`. В буре у всех в бою
−3 к радиусу зрения и −10 к попаданию дальше 6 клеток. Это не поле врага: погоду ставит сессия зон.

**Неподвижные враги** — только `immobile: true` в определении (турели, гнёзда, ядро). Отдельного списка id больше нет.

**Пометки, которые движок принимает молча:** `boss`, `finalBoss`, `flying`, `newSprite` (описание будущего кадра),
`description`, `notes`, `chapter`, `family`, `role`, `essential`, `immuneRad` (облучается только игрок).

**Неизвестных полей в `content/enemies` быть не должно** — тест `combat-ab-ally` на них падает. Условия по флагам
задаются там, где враг ставится: `requiresFlags`/`peacefulWhen`/`boostFlags` и `more` в `spawns.json`,
`forces`/`allies`/`boss.hpBonus`/`hostileWhen` в `zones.json`; у самого врага — только `hpMod`. Уязвимость к типу
урона — отрицательный `resist` (рой: `electric: -1`). Пилоны «Набата» — отдельные враги и `guardedBy`;
пропуск фазы — `applyPhase` (ниже).

`more` у врага в `zoneTables`: `{ "id", "count", "more": { "when": "выражение", "add": 1 } }` — при истинном
выражении бойцов на `add` больше.

## Синонимы (формы из content/enemies/chN.json)

Перед проверкой `normalizeAbilities()` (`src/rules/combat/abilitySchema.ts`) переводит уже написанные формы
в каноническую схему выше. Канонические имена имеют приоритет; новое лучше писать каноническими.

| Форма в контенте | Становится |
|---|---|
| `aura: { kind, value, radius, target: "allies" \| "player" }` | `{ radius, hit: value, affects: allies \| enemies }` |
| `ambush/stealth: { revealRange }` | `{ reveal }` |
| `summon/build: { afterTurns }` | `first: afterTurns`, `every` = то же, если не задан |
| `build: { minHpPct: 50 }` | `hpFraction: 0.5` |
| `net: { perBattle }` | `uses` |
| `evasion: { value, except }` | число `value` (огонь/взрывы и так без штрафа) |
| `mark: { hitBonus }` · `dash: { freeCells }` | `hit` · `cells` |
| `mines: { visibleAtPer, visibleWith }` | `detectPer`, `detectItem`; `every` по умолчанию 2 |
| `deathCloud: { size }` | `radius = (size − 1) / 2` (3 → 1) |
| `cellZone: { kind, size, turns, damagePerTurn, damageType, every?, hitPenalty? }` | `zone` с `every` (по умолчанию 1 — каждый ход у цели), `damage`, `hit: −hitPenalty`; `area` рядом удаляется |
| `burrow: { everyTurns, emergeDamage, area }` | `every`, `damage`, `radius = (area − 1) / 2` |
| `telegraph: { turns }` + `area: { size, every }` | `radius` из `size`, `every` из `area` (по умолчанию 2), `range` = дальность естественной атаки (или `sight`), `damage`/`damageType` — у естественной атаки |
| `phases[]: { atHpPct }` | `hpBelow = atHpPct / 100` |
| `phases[]: { phase, hp }` у всех (пулы ОЗ) | первый элемент — исходное состояние (отбрасывается), порог k-й = доля ОЗ на фазы k…n |
| `phases[].attack` без `apCost`/`range` | наследует их (и `damageType`) у естественной атаки; заменяет `naturalAttack` |
| `allyUnit: { when, chapter }` | только пометка: фракция не меняется, союзником делает глава через `spawnAllies` |

Поля фаз, которых движок не знает (`pylons`, `coreInvulnerable`, `skipWhen`, `allAttacks`, `ejectPilot`, `shape`),
молча игнорируются: это работа главы (см. «API для глав»).

## Пример

```json
{
  "id": "ch7_boss_hammer", "name": "Молот", "sprite": "enemy-security-bot", "level": 14,
  "faction": "hostile", "ai": "turret", "immobile": true, "mechanical": true,
  "attributes": { "per": 8 }, "skills": { "heavyGuns": 90 },
  "maxHp": 420, "armor": { "threshold": 8, "resist": { "normal": 0.3 } },
  "naturalAttack": { "name": "Спаренная пушка", "damage": { "min": 10, "max": 18 }, "damageType": "normal", "apCost": 4, "range": 14 },
  "equipment": [], "lootTable": "corpse_turret", "xp": 700, "sight": 14,
  "tint": "#c86040",
  "telegraph": { "every": 2, "radius": 1, "range": 16, "damage": { "min": 18, "max": 28 } },
  "summon": { "enemy": "ch7_sapper_spider", "every": 3, "max": 2 },
  "phases": [{ "hpBelow": 0.4, "ap": 12, "tint": "#ff4020", "log": "Молот перегревается и бьёт чаще!" }]
}
```

## API для глав

**Союзный отряд (`allyUnit`).** `LocalMapScene.spawnAllies(defIds, near?)` — поставить союзников рядом с клеткой
(по умолчанию с игроком); то же без сцены — `spawnAllies(enemies, map, defIds, near, blocked)` из
`src/scenes/map/Allies.ts`. Союзник — `MapEnemy` с фракцией `player_ally`: в бой вступает, если ближе 12 клеток
к игроку (`ALLY_JOIN_RADIUS`), ходит сам по профилю ИИ, бьёт врагов игрока, приказов не принимает, игрок не может
его атаковать или выбрать целью, опыта и лута не даёт, тап по нему ничего не делает. Враги, которые видят только
союзника, тоже в бою. Учёт убитых локации союзников не хранит: ставьте их заново при входе по флагам главы
(`ch7_drones_allied`, `ch8_warden_ally`…).

**Босс с фазами.** Завести `phases` в определении — и всё. Начать сразу со второй фазы (например, при
`ch6_nabat_fooled`): `applyPhase(undefined, undefined, undefined, combatant, 0, [])` из
`src/rules/combat/abilities.ts` до начала боя (`combatant` — `MapEnemy.c`). Усиление по флагу (+20 % ОЗ) — менять
`c.maxHp`/`c.hp` у `MapEnemy.c` при входе.

**Сценарный бой.** `startCombat(list, map, rng, { surprise: false, keepOrder: true })` — очередь в порядке списка.
`spawnCombatant(state, map, rng, defId, near, owner?)` — добавить участника посреди боя.

## Отладка

`dbg.testEnemies()` регистрирует временных врагов (`dbg_summoner`, `dbg_phaser`, `dbg_pilot`, `dbg_hammer`, `dbg_ally`,
`dbg_sleeper`, `dbg_misc`, `dbg_lurker`), `dbg.spawn(id, dx, dy)` ставит врага рядом с игроком, `dbg.ally(id?, n?)` —
союзников. Определения — `src/debug/testEnemies.ts`.
