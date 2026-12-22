// Общие переменные и функции для всех диалогов. Подключается первым из файлов с текстом.

// Пол героя: "m" или "f". Игра сама ставит значение перед каждым разговором (src/story/index.ts),
// писать в неё из ink не нужно. Для веток сюжета: `{ gender == "f": … }`.
VAR gender = "m"

// Форма слова по полу героя: g("пришёл", "пришла"), g("сам", "сама"). Работает прямо в тексте:
//   Ты {g("пришёл", "пришла")} вовремя.
=== function g(m, f) ===
{ gender == "f":
    ~ return f
- else:
    ~ return m
}

// ── Общие подсчёты глав 2–10 (docs/story/chapters.md §4.2) ─────────

=== function b2i(x) ===
{ x:
    ~ return 1
}
~ return 0

// Союзники: фракции с репутацией от 30, Слушающие-союзники и Вольная Тамары.
=== function allies_count() ===
~ return b2i(rep("settlers") >= 30) + b2i(rep("order") >= 30) + b2i(rep("rust") >= 30) + b2i(rep("woken") >= 30) + b2i(rep("drifters") >= 30) + b2i(get_flag("ch2_listeners_fate") == "allied") + b2i(get_flag("ch3_captives_freed"))

// Милосердие: решения глав и оглушённые, а не убитые Утопленники (ch4_drowned_spared) и Лунатики (ch8_sleepers_spared), от трёх.
=== function mercy_score() ===
~ temp n = 0
~ n = n + b2i(get_flag("ch3_pens_fate") != 0 && get_flag("ch3_pens_fate") != "remain")
~ n = n + b2i(get_flag("ch3_quota_broken")) - b2i(get_flag("ch3_barge_sent"))
~ n = n + 2 * b2i(get_flag("ch4_sleepers") == "woken") + b2i(get_flag("ch4_sleepers") == "partial") - 3 * b2i(get_flag("ch4_sleepers") == "core_taken")
~ n = n - b2i(get_flag("ch4_capsules_lost") >= 60)
~ n = n - b2i(get_flag("ch4_way") == "rust_pumps" && get_flag("ch4_workers_given"))
~ n = n + b2i(get_flag("ch7_kolyvan_peace"))
~ n = n + b2i(get_flag("ch8_nata") == "awake")
~ n = n + b2i(get_flag("ch4_drowned_spared") >= 3)
~ n = n + b2i(get_flag("ch8_sleepers_spared") >= 3)
~ return n

// Открытость знаний: чьи архивы и дороги открыты.
=== function openness_score() ===
~ temp n = 0
~ n = n + b2i(get_flag("ch2_record") == "broadcast") - b2i(get_flag("ch2_record") == "order")
~ n = n + b2i(get_flag("ch6_order_fate") == "schism" || get_flag("ch6_order_fate") == "readers")
~ n = n + b2i(get_flag("ch5_corridor")) + b2i(get_flag("ch5_storm") == "stopped")
~ return n

// Сколько улик о наследнике оператора собрано (гл. 8: от четырёх герой догадывается сам).
=== function heir_clues() ===
~ return b2i(get_flag("clue_213")) + b2i(get_flag("clue_rusty_radio")) + b2i(get_flag("clue_static_child")) + b2i(get_flag("clue_rusty_ledger")) + b2i(get_flag("clue_heir_cradle")) + b2i(get_flag("clue_well_priority")) + b2i(get_flag("clue_213_registry")) + b2i(get_flag("clue_heir_hunted"))
