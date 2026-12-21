// Главный файл истории: одна общая история на игру (src/story/index.ts).
// Собирается Vite-плагином src/story/inkPlugin.ts вместе со всеми INCLUDE.
// Формат тегов и список внешних функций — README.md рядом.

INCLUDE externals.ink
INCLUDE mentor_rusty.ink
INCLUDE trader_jay.ink
INCLUDE raider_gate.ink
INCLUDE villagers.ink

// Сама история не стартует: каждый разговор начинается с узла NPC (startDialogue).
-> END
