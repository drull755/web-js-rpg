// Главный файл истории: одна общая история на игру (src/story/index.ts).
// Собирается Vite-плагином src/story/inkPlugin.ts вместе со всеми INCLUDE.
// Формат тегов и список внешних функций — README.md рядом.

INCLUDE externals.ink
INCLUDE common.ink
INCLUDE mentor_rusty.ink
INCLUDE trader_jay.ink
INCLUDE raider_gate.ink
INCLUDE villagers.ink
INCLUDE turnin.ink
// Акт 1 (M6): основной сюжет — Голос, вышка, бункер «Родник».
INCLUDE act1/radio_vik.ink
INCLUDE act1/elder_marta.ink
INCLUDE act1/scribe_ilya.ink
INCLUDE act1/broker_kos.ink
INCLUDE act1/locations.ink
INCLUDE side/guard_bogdan.ink
INCLUDE side/medic_lena.ink
INCLUDE side/farmer_gleb.ink
INCLUDE side/kid_sanya.ink
INCLUDE side/barkeep_zoya.ink
// Глава 2 «Мёртвый эфир».
INCLUDE ch2/camp.ink
INCLUDE ch2/field.ink
INCLUDE ch2/center.ink
INCLUDE ch2/old_friends.ink
// Глава 3 «Ржавый крюк».
INCLUDE ch3/gate.ink
INCLUDE ch3/market.ink
INCLUDE ch3/dam.ink
// Глава 6 «Город Литеры».
INCLUDE ch6/scriptorium.ink
INCLUDE ch6/ilya.ink
INCLUDE ch6/readers.ink
INCLUDE ch6/stacks.ink
INCLUDE ch6/tower.ink
// Глава 7 «Набат».
INCLUDE ch7/camp.ink
INCLUDE ch7/silo.ink
INCLUDE ch7/barracks.ink
INCLUDE ch7/foundry.ink

// Глава 8 «Колыбель».
INCLUDE ch8/well.ink
INCLUDE ch8/road.ink
INCLUDE ch8/cradle.ink

// Глава 4 «Затон» и глава 5 «Пыльная стена».
INCLUDE ch4/zaton.ink
INCLUDE ch4/village.ink
INCLUDE ch4/echoes.ink
INCLUDE ch5/drifters.ink
INCLUDE ch5/wall.ink
INCLUDE ch5/echoes.ink
// Глава 9: перевал, совет у ворот, Регент, Лев.
INCLUDE ch9/council.ink
INCLUDE ch9/pass.ink
INCLUDE ch9/paths.ink
INCLUDE ch9/gate.ink
// Глава 10: Собор, «Набат», кресло оператора и пять финалов.
INCLUDE ch10/nabat.ink
INCLUDE ch10/final.ink

// Сама история не стартует: каждый разговор начинается с узла NPC (startDialogue).
-> END
