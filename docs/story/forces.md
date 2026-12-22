# Отряды, союзники и поправки боя по флагам

Поля сюжетной локации в `content/world/zones.json` рядом с `npcs`, `pois`, `boss`, `alarm`, `calm`. Код —
`src/world/storyForces.ts` (логика) и `src/scenes/map/StoryForces.ts` (карта). Работают и в мирных локациях.

```jsonc
"npcs": [{ "id": "elder_marta", "when": "ch8_done", "knot": "ch9_guest_marta" }],
"forces": [
  { "id": "wave1", "when": "ch9_siege AND NOT ch9_way", "enemies": ["ch9_strider", "ch9_spotter_drone"], "at": "poi:ch9_ps_cairn", "clearedFlag": "ch9_wave1_down" },
  { "id": "boss", "when": "ch9_wave1_down", "enemies": ["ch9_boss_avalanche"], "at": "deep", "clearedFlag": "ch9_avalanche_down" }
],
"allies": [{ "when": "ch7_drones_allied", "units": ["ch7_mender"], "near": "boss", "hp": 0.5 }],
"forceMods": [{ "when": "gender = f", "damage": 0.7, "apLoss": 2 }]
```

- `when` — выражение как в `zoneTables`, плюс `gender = m|f`. Репутации в выражениях нет: ставьте флаг из ink.
- `knot` — узел ink, которым NPC говорит именно в этой локации. Квестовая цель `talk` видит его как `knot`.
- `forces`: отряд стоит, пока `when` истинно и `clearedFlag` не выставлен. Перестало быть истинным — уходит без
  боя. Убиты или оглушены все — ставится `clearedFlag`; следующая волна может ждать его в своём `when`.
  `clearAround: N` — обычные враги локации ближе N клеток к отряду уходят (бой с боссом без случайных соседей).
  `at`: `entrance`, `middle` (по умолчанию), `deep`, `poi:<id>` (4–7 клеток от объекта).
- `allies`: союзники (`player_ally`) в 5–14 шагах пути от отряда `near` (не за стеной), без `near` — у входа. Ставятся при каждом входе.
- `forceMods`: всем врагам локации — множитель урона и потеря ОД цели при попадании (не суммируется;
  это разряд, а не холод: термоброня от него не спасает).
- Враг: `guardedBy: { enemy, hp }` — неуязвим, пока живы враги `enemy`, затем ОЗ падают до доли `hp`;
  `summon.phase` — призыв только с этой фазы босса.
- В тестах без карты: `activeForces(id)`, `activeAllies(id)`, `forceMods(id)`; победу изображает `setFlag(clearedFlag)`.
