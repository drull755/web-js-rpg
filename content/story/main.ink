// Главный файл истории: одна общая история на игру (src/story/index.ts).
// Собирается Vite-плагином src/story/inkPlugin.ts вместе со всеми INCLUDE.
// Формат тегов и список внешних функций — README.md рядом.

INCLUDE externals.ink
INCLUDE common.ink
INCLUDE mentor_rusty.ink
INCLUDE trader_jay.ink
INCLUDE raider_gate.ink
INCLUDE villagers.ink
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

// Сама история не стартует: каждый разговор начинается с узла NPC (startDialogue).
-> END
