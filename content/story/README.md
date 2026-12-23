# Диалоги на ink

Все диалоги и сюжетная логика пишутся на [ink](https://github.com/inkle/ink) (spec 9.1).
`main.ink` — единственная точка входа: он подключает остальные файлы через `INCLUDE`, и вся
игра работает с одной общей историей (`src/story/index.ts`).

## Сборка

- Vite-плагин `src/story/inkPlugin.ts` компилирует `main.ink` со всеми `INCLUDE` в JSON при
  `npm run dev`, `npm run build` и в тестах. Правка любого подключённого файла пересобирает историю.
- Компилятор (`inkjs/full`) работает только в Node во время сборки. В бандл попадает движок `inkjs`
  и JSON истории.
- Ошибка ink валит сборку с файлом и строкой, например
  `Ошибка компиляции ink (main.ink): ERROR: 'raider_gate.ink' line 12: Divert target not found`.
- Ответ на «Отдать» (цели `fetch` с `deliverTo`) и на отчёт заказчику (цели `talk` с `report: true`) — ветка с id квеста в `turnin.ink`; нет ветки — общая фраза.
- Новый файл: положите `*.ink` сюда и добавьте `INCLUDE имя.ink` в `main.ink`. Тест проверяет,
  что подключены все файлы каталога.

## Разговор с NPC

Разговор начинается с узла (knot) NPC: `NpcDef.dialogue` = имя узла, запуск —
`scene.launch('Dialogue', { npcId, knot })`. Узел должен закончиться `-> END`.
Когда окно закрывается, приходит событие `storyEvents.dialogueEnded` с `{ npcId, knot }`.

| NPC | id | Узел | Файл |
|---|---|---|---|
| Наставник Старик Расти | `mentor_rusty` | `mentor_rusty` | `mentor_rusty.ink` |
| Торговка Джей (Ржавые) | `trader_jay` | `trader_jay` | `trader_jay.ink` |
| Шнур, рейдер у ворот | `raider_gate` | `raider_gate` | `raider_gate.ink` |
| Жители (Мила, Борс, Кеша, Тоня и любые другие) | `villager_*` | `generic_villager` | `villagers.ink` |
| Старейшина Марта (акт 1) | `elder_marta` | `elder_marta` | `act1/elder_marta.ink` |
| Вик, механик с приёмником (акт 1) | `radio_vik` | `radio_vik` | `act1/radio_vik.ink` |
| Писарь Илья, Орден Литеры (акт 1) | `scribe_ilya` | `scribe_ilya` | `act1/scribe_ilya.ink` |
| Кос, Ржавые (акт 1) | `broker_kos` | `broker_kos` | `act1/broker_kos.ink` |

Объекты сюжетных локаций акта 1 — тоже узлы ink, имя узла = id POI (`act1/locations.ink`):
`act1_tower_antenna` (radio_tower), `act1_bunker_door`, `act1_bunker_note`, `act1_bunker_core`
(signal_bunker), `act1_archive_plan` (order_archive). Карта запускает их как разговор без `npcId`.
Тесты прохождения — `tests/story-act1.test.ts`.

Общий узел узнаёт собеседника по служебной переменной `npc_id`: игра ставит её перед каждым
разговором, флагом она не становится. Если в узле нет `# speaker:`, окно берёт имя из `NpcDef.name`.

## Теги

### На строках

```ink
=== mentor_rusty ===
# speaker: Старик Расти
# portrait: mentor_rusty
Седой мужик щурится на тебя.
```

- `# speaker: Имя` — имя в рамке. Действует до следующего `speaker`.
- `# portrait: ключ` — портрет. Если загружена текстура `portrait-<ключ>`, рисуется она, иначе
  заглушка-силуэт. Без тега используется `npcId`.

### На выборах

Теги выбора пишутся **внутри квадратных скобок**, иначе ink отнесёт их к тексту ответа:

```ink
* [Ты что-то недоговариваешь. #check: speech 60 #lock]
* [Проскользнуть мимо. #check: stealth 45]
+ [Пойду я. #exit]
```

- `#check: <навык|атрибут> <число>` — проверка. UI рисует подпись `[Красноречие 60]`: зелёную,
  если навыка хватает, и красную, если нет: «не хватает» при `#lock`, «можно рискнуть» без него. Навыки: `lightGuns heavyGuns
  improvised melee explosives medicine lockpick electronics repair stealth speech barter survival`.
  Атрибуты: `str agi end per int cha` (сравнивается значение 1–10 с модификаторами). Неизвестный id —
  ошибка в рантайме.
- `#lock` — если проверка не пройдена, вариант виден, но неактивен. Без `#lock` вариант можно выбрать,
  а исход ветка решает сама через `check()`:

  ```ink
  * [Проскользнуть мимо. #check: stealth 45]
      { check("stealth", 45):
          Ты уже по ту сторону. -> passed
        - else:
          Под ботинком хрустит стекло. -> fight
      }
  ```

- `#exit` — вариант «Уйти». Кнопка «Назад» выбирает его. Без `#exit` посреди разговора «Назад»
  ничего не делает: оборвать разговор можно только вариантом, который предусмотрел автор.

Уникальные реплики (низкий Интеллект, фракция, улики) — обычные условные выборы ink, они скрыты,
если условие ложно: `* {attr("int") <= 3} [Ты мой папа?]`, `* {get_flag("clue_radio")} [...]`.

## Внешние функции

Объявлены в `externals.ink`, реализованы в `src/story/index.ts` → `src/story/bridge.ts`.

| Функция | Что делает |
|---|---|
| `skill(id)` | значение навыка 0–150 |
| `attr(id)` | атрибут 1–10 с модификаторами |
| `check(id, value)` | навык или атрибут не ниже `value` (так же считает UI) |
| `has_item(id)`, `item_count(id)` | есть ли предмет / сколько штук |
| `give_item(id, n)`, `take_item(id, n)` | выдать / забрать (пишет в лог) |
| `money()`, `give_money(n)`, `take_money(n)` | жетоны; `take_money` вернёт false и ничего не спишет, если не хватает |
| `get_flag(name)`, `set_flag(name, value)` | флаги игры; нет флага — `0` |
| `rep(faction)`, `add_rep(faction, d)` | репутация −100…100: `settlers`, `order`, `rust`, `voice` |
| `start_quest(id)`, `quest_status(id)` | статус: `"none"`, `"active"`, `"completed"`, `"failed"` |
| `set_quest_stage(id, stage)`, `complete_objective(quest, obj)` | продвинуть квест |
| `complete_quest(id, outcome)`, `fail_quest(id)` | `outcome` может быть `""` |
| `hurt(n)` | отнять ОЗ вне боя, не ниже 1 |
| `debuff(id, attr, add, hours)` | временная поправка атрибута; тексты — `effect.<id>` и `effect.<id>.start` в `ru.json`/`en.json` |
| `add_xp(n)` | опыт |
| `start_trade(npc_id)` | торговля: `storyEvents.tradeRequested` после закрытия окна |
| `start_combat()` | бой с собеседником: `storyEvents.combatRequested` после закрытия окна |

## Переменные и флаги

Глобальные `VAR` ink — это флаги игры (`GameState.flags`) с тем же именем:

- при начале разговора и загрузке значения флагов копируются в переменные;
- изменение переменной в ink сразу пишется в флаг (`setFlag`);
- флаг, изменённый снаружи (квестами, картой), переносится в переменную.

Имена переменных начинайте с id NPC или темы (`rusty_met`, `gate_outcome`), улики — с `clue_`
(spec 9.3).

## Сохранения

После каждого разговора состояние ink (счётчики посещений, переменные) пишется в
`GameState.inkState`. Новая игра начинает историю заново, загрузка сохранения восстанавливает её
из `inkState`. Вручную: `saveInkState()` / `loadInkState(json)`.

## Пол героя

`gender` (`"m"` / `"f"`) и функция `g(м, ж)` лежат в `common.ink`: `Ты {g("пришёл", "пришла")}`.
Правила для авторов — `docs/i18n.md`, раздел «Пол героя в текстах».
