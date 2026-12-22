# Эпилог: формат карточек

Экран `src/scenes/EpilogueScene.ts`, выбор карточек — `src/epilogue/logic.ts`, запуск — `src/epilogue/launcher.ts`.

## Данные

`content/epilogue/cards.json` — массив:

```json
{ "id": "epi_iron_wells", "order": 120, "ending": ["iron"], "when": "ch8_wells_saved AND ending_variant2 = mother",
  "gender": "f", "title": "КОЛОДЕЦ", "text": "Текст… {g:он|она} …" }
```

- `id` — уникален; английский — `content/i18n/en/epilogue.json`: `{ "<id>": { "title", "text" } }`.
- `order` — порядок показа по возрастанию, при равных по `id`.
- `ending` — список значений флага `ending` (`new_air` `silence` `operator` `iron` `free_choir`); нет поля — любой финал.
- `when` — выражение над флагами, синтаксис `zoneTables` (`evalFlagExpr`): `flag`, `flag = v`, `!=`, `<`, `in {a, b}`, `NOT`, `AND`/`OR`.
  Дополнительно доступны `gender` (`m`/`f`) и `ending_<значение>`. `==` и кавычки допускаются (`gender == "f"`).
- `gender` — `"m"` или `"f"`: карточка только для героя или героини. Формы по полу внутри текста — `{g:м|ж}`.
- Показывается, только если задан флаг `ending`; без него эпилога нет.

Длинный текст сам режется на страницы по высоте экрана (тап — дальше). Заголовок — одна строка.

## Запуск

Экран открывается, когда в игре есть `ending` и нет `epilogue_done`, диалог закрыт, игрок на карте.
`epilogue_done = true` ставит сам экран (выход в меню). Закрыли игру раньше — эпилог покажется заново после загрузки.
Отладка: `dbg.epilogue('iron', variant?, variant2?)`.
