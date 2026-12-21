# Авторы и лицензии ассетов

Лицензия каждого стороннего ассета записывается здесь (spec 12).

## Графика

| Ассет | Где | Автор | Лицензия |
|---|---|---|---|
| Post-apocalyptic 16x16 tileset [update1]: персонаж игрока, камни, бочка, кактус, ящик, покрышка, остовы машин | `public/assets/tiles/cobralad-apocalypse.png` (оригинал `apocalypse.png`, без изменений); кадры вырезаются и приглушаются тинтом при отрисовке в `src/scenes/map/tileset.ts` | CobraLad, https://opengameart.org/content/post-apocalyptic-16x16-tileset-update1 | [CC-BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| Generic "Fallout" — Roguelike — Sprites + Highway Tiles: тайлы асфальта (4 варианта) | `public/assets/tiles/tritachyon-road-tiles.png` (оригинал `Road Tiles.png`, без изменений) | Tri-Tachyon (Alexander Naumov), https://opengameart.org/content/generic-fallout-roguelike-sprites-highway-tiles | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Земля (кроме асфальта), сухое дерево, бетонная стена, кости, туман войны, маркер цели | `src/scenes/map/tileset.ts` (рисуется программно на canvas при запуске) | проект «Пыльный пояс» | как у проекта |

Атрибуция по просьбе авторов: «Art by CobraLad» и «Art by Tri-Tachyon - https://soundcloud.com/tri-tachyon/albums».
Листы лежат без изменений. Если из спрайтов CobraLad делаются производные файлы, они распространяются
под CC-BY-SA 3.0. На код игры это требование не распространяется.

## UI

| Ассет | Где | Автор | Лицензия |
|---|---|---|---|
| Шрифт GNU Unifont 18.0.02, подмножество (латиница, кириллица, пунктуация, псевдографика), WOFF2 | `public/assets/fonts/unifont-18.0.02-subset.woff2`, текст лицензии — `public/assets/fonts/OFL-Unifont.txt` | Roman Czyborra, Paul Hardy и др. (unifoundry.com) | SIL OFL 1.1 (двойная лицензия с GNU GPL 2+ и Font Embedding Exception; используем OFL) |
| Металл HUD и корпуса КПК, заклёпки, эффекты ЭЛТ (сканлайны, виньетка), силуэт пустоши в меню | `src/ui/metal.ts`, `src/ui/crt.ts`, `src/ui/screen.ts` (рисуется программно) | проект «Пыльный пояс» | как у проекта |

Шрифт скачан с официального сайта https://unifoundry.com/unifont/ (`unifont-18.0.02.otf`) и урезан
`pyftsubset` до нужных диапазонов Юникода (U+0020–007E, U+00A0–00FF, U+0400–045F, U+0490–0491,
U+2010–203A, U+2116, U+2190–2195, U+2500–25FF). У Unifont нет зарезервированного имени шрифта (RFN),
поэтому подмножество может сохранять имя; в CSS он подключён как семейство `Dust Unifont`.
