// Внешние функции: их реализует игра (src/story/index.ts → src/story/bridge.ts).
// Чтение
EXTERNAL skill(id)              // значение навыка: speech, barter, stealth…
EXTERNAL attr(id)               // атрибут с модификаторами: str, agi, end, per, int, cha
EXTERNAL check(id, value)       // навык или атрибут не ниже value
EXTERNAL has_item(id)
EXTERNAL item_count(id)
EXTERNAL money()
EXTERNAL get_flag(name)         // нет флага — 0
EXTERNAL rep(faction)
EXTERNAL quest_status(id)       // "none" | "active" | "completed" | "failed"
// Действия
EXTERNAL give_item(id, n)
EXTERNAL take_item(id, n)
EXTERNAL give_money(n)
EXTERNAL take_money(n)          // false, если жетонов не хватает (ничего не списано)
EXTERNAL set_flag(name, value)
EXTERNAL add_rep(faction, delta)
EXTERNAL start_quest(id)
EXTERNAL set_quest_stage(id, stage)
EXTERNAL complete_objective(quest, objective)
EXTERNAL complete_quest(id, outcome)
EXTERNAL fail_quest(id)
EXTERNAL hurt(n)                // отнять ОЗ у игрока вне боя; ниже 1 не опускается
EXTERNAL debuff(id, attr, add, hours) // временная поправка атрибута, имя — effect.<id> в ru/en.json
EXTERNAL add_xp(n)
EXTERNAL start_trade(npc_id)    // торговля откроется после закрытия диалога
EXTERNAL start_combat()         // бой с собеседником после закрытия диалога
