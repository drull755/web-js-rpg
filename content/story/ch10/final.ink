// ch10_ch_chair: final_choice, five endings (chapters.md §3).

=== function ch10_can_new_air() ===
~ return get_flag("ch8_voice_stance") == "trust" && ch10_nabat_done() && rep("voice") >= 30

=== function ch10_can_operator() ===
{ get_flag("ch8_voice_stance") != "use" && not (get_flag("ch8_voice_stance") == "trust" && rep("voice") >= 60):
    ~ return false
}
~ return ch10_nabat_done() || get_flag("ch10_way") == "shafts"

=== function ch10_can_iron() ===
~ return ch9_with_nabat() && get_flag("ch7_nabat_pact") && get_flag("ch6_key_given") && not get_flag("ch10_nabat_down")

=== function ch10_can_free() ===
{ get_flag("ch8_voice_stance") != "trust" && get_flag("ch8_voice_stance") != "reject":
    ~ return false
}
{ not get_flag("clue_choir_minds"):
    ~ return false
}
{ not get_flag("ch4_wake_protocol") && get_flag("ch4_sleepers") != "woken":
    ~ return false
}
{ not get_flag("ch10_split_done") && not get_flag("ch10_nabat_stood_down"):
    ~ return false
}
~ return allies_count() >= 3 || get_flag("ch9_council_bound")

=== function ch10_has_protocol() ===
~ return get_flag("ch4_wake_protocol") || get_flag("ch4_sleepers") == "woken"

// core destroyed after another way was taken
=== function ch10_sync() ===
{ get_flag("ch10_core_down") && not get_flag("ch10_nabat_down"):
    ~ set_flag("ch10_nabat_down", true)
    { not get_flag("ch9_split_possible"):
        ~ set_flag("ch10_choir_unstable", true)
    }
}

// Variants and counters first, `ending` last: the epilogue starts on it.
=== function ch10_write(x, v, v2) ===
~ set_flag("epi_rep_settlers", rep("settlers"))
~ set_flag("epi_rep_order", rep("order"))
~ set_flag("epi_rep_rust", rep("rust"))
~ set_flag("epi_rep_woken", rep("woken"))
~ set_flag("epi_rep_drifters", rep("drifters"))
~ set_flag("epi_openness", openness_score())
~ set_flag("epi_mercy", mercy_score())
~ set_flag("epi_allies", allies_count())
~ set_flag("epi_wire_toy", has_item("ch8_wire_toy"))
~ set_flag("epi_voice_seed", has_item("ch10_voice_seed"))
{ v2 == "" && gender == "f" && get_flag("ch8_g_tally_heir") && x != "operator" && x != "iron":
    ~ v2 = "elder"
}
{ v2 != "":
    ~ set_flag("ending_variant2", v2)
}
~ set_flag("ending_variant", v)
~ set_flag("ending_" + x, true)
~ set_flag("ending", x)

=== ch10_ch_chair ===
# speaker: Кресло оператора
# portrait: ch10_core_hall
~ ch10_sync()
{ get_flag("ending") != 0:
    Кресло пусто.
    -> END
}
{ get_flag("ch10_way") == 0:
    Кресло как кресло: потёртая кожа, подлокотник с ожогом от сигареты. Над ним сходятся все провода этой горы.
    { ch9_with_nabat():
        «КОНТУР НЕ ПЕРЕДАН, — напоминает рация. — СНАЧАЛА ПУЛЬТ».
      - else:
        Пол под ним дрожит. Пока внизу работает «Набат», что бы ты ни {g("сказал", "сказала")} отсюда, он успеет ответить первым.
    }
    -> END
}
{ get_flag("ch10_seated"):
    -> final_choice
}
Кресло как кресло: потёртая кожа, подлокотник с ожогом от сигареты. Над ним сходятся все провода этой горы.
(Обратной дороги отсюда нет. Если остались дела — сейчас.)
+ [Сесть.]
    ~ set_flag("ch10_seated", true)
    ~ give_item("ch10_operator_circlet", 1)
    На голову ложится обруч. Сначала он холодный, потом его перестаёшь чувствовать. Гора поворачивается к тебе лицом.
    -> final_choice
+ [Ещё не время. #exit]
    -> END

=== final_choice ===
# speaker: Последний эфир
# portrait: ch10_core_hall
{ get_flag("ch10_summit_tuned"):
    Горит лампа «ЭФИР». Решётка на вершине поёт в полную силу: сейчас тебя услышат от Колодца до моря, если море ещё есть.
  - else:
    Горит лампа «ЭФИР». Будет трещать, но тебя услышат.
}
{ ch9_with_nabat():
    «ОПЕРАТОР, — говорит „Набат“. — ПОДТВЕРДИТЕ ПЕРЕДАЧУ». Где-то на краю слуха дышит кто-то ещё. Вернее, делает вид, что дышит. Голос.
  - else:
    «Слушаю», — говорит Голос. Впервые он ничего не добавляет.
}
«Сорок узлов ждут такта, — говорит Регент. — Что бы вы ни решили, мы вступим вместе».
{ has_item("ch10_broadcast_script"):
    Ты разворачиваешь полторы страницы и читаешь вслух. Имена. Прохор, который боялся грозы. Женщина, которая ищет ключи. Письмо «кому-нибудь». Когда ты заканчиваешь, где-то очень далеко, в чужом приёмнике, кто-то говорит: «Приём».
}
-> hub

= hub
+ {ch10_can_new_air()} [«Говори дальше. Только больше никого не зови». (Новый эфир)]
    -> confirm("new_air")
+ {ch10_can_free()} [«Просыпайтесь. Все». (Свободный хор)]
    -> confirm("free_choir")
+ {ch10_can_operator()} [«Теперь говорить буду я». (Оператор)]
    -> confirm("operator")
+ {ch10_can_iron()} [«Передачу подтверждаю». (Железный порядок)]
    -> confirm("iron")
+ [Красная кнопка. Выключить всё. (Вечная тишина)]
    -> confirm("silence")
+ [А как ещё могло бы быть?]
    -> others

= others
Гора показывает тебе двери, которые закрылись по дороге.
{ not ch10_can_new_air():
    Новый эфир: нужно доверие в обе стороны (отношения с Голосом от 30), а «Набат» должен замолчать.
}
{ not ch10_can_free():
    Свободный хор: нужно знать, чем думает сеть, уметь будить спящих, не разбить ядро «Набата» и привести с собой тех, кто поможет. И не держать Голос на поводке.
}
{ not ch10_can_operator():
    Оператор: Голос должен подчиниться — или довериться без остатка.
}
{ not ch10_can_iron():
    Железный порядок: нужен пакт с «Набатом», отданный ключ и нетронутое ядро в шахте.
}
А красную кнопку Лев покрасил для всех.
-> hub

= confirm(x)
{ x:
- "new_air":
    Сеть заработает снова, для всех. Спящие останутся спать: ими она думает.
    { get_flag("ch10_choir_unstable"):
        «Честно, — говорит Голос. — Без второго контура меня хватит на год».
    }
- "free_choir":
    Спящих начнут будить, волна за волной. С последним проснувшимся Голос замолчит.
- "operator":
    Кресло не отпустит. Ты станешь тем, что говорит в приёмниках.
- "iron":
    «Набат» получит всё: воду, небо, спящих, Голос.
- else:
    Замолчат оба. Вода в Колодце перестанет идти. { ch10_has_protocol(): Спящих успеют разбудить: протокол есть| Протокола пробуждения нет: спящие не проснутся}.
}
+ [Да.]
    { x:
    - "new_air": -> new_air
    - "free_choir": -> free_choir
    - "operator": -> operator
    - "iron": -> iron
    - else: -> silence
    }
+ [Подожди.]
    -> hub

= new_air
«Говори дальше, — говоришь ты. — Погоду. Дороги. Где вода. Только больше никого не зови».
Долгая пауза. По всей пустоши щёлкают приёмники.
«Говорит „Родник“, — говорит Голос. — Доброе утро. Сегодня ясно. Я никого не жду. Но если зайдёте — вода есть».
{
- get_flag("ch10_choir_unstable"):
    ~ ch10_write("new_air", "last_year", "")
- get_flag("ch4_wake_protocol"):
    ~ ch10_write("new_air", "gentle", "")
- else:
    ~ ch10_write("new_air", "full", "")
}
-> END

= silence
~ temp v = "hungry"
{ get_flag("ch6_agronomy_book") || (quest_status("q_water_pump") == "completed" && get_flag("ch5_corridor")) || rep("woken") >= 40:
    ~ v = "dry_spring"
}
{ ch10_has_protocol():
    ~ set_flag("ending_sleepers", "woken")
    Сначала — крышки. Триста тысяч щелчков, волна за волной, до самого верха. Только потом — кнопка.
  - else:
    ~ set_flag("ending_sleepers", "lost")
    Ты смотришь наверх. Триста тысяч огоньков. Потом — на кнопку.
}
{ ch9_with_nabat():
    «ОПЕРАТОР, — говорит „Набат“. — ЭТО НЕ ТА КНОПКА».
    «Та», — говоришь ты.
}
{ get_flag("clue_silence_ordered"):
    «Мне приказали, — говорит Голос. — Тебе — нет. Спасибо, что {g("сам решил", "сама решила")}».
  - else:
    Голос молчит. Может, не знает, что сказать. Может, слушает, как звучит последняя секунда.
}
Кнопка нажимается мягко. Лев хорошо её сделал.
~ ch10_write("silence", v, "")
-> END

= operator
«Теперь говорить буду я», — говоришь ты. Подлокотники смыкаются на запястьях, бережно, как бинт.
«Принято», — говорит Голос. Это последнее, что он говорит сам.
Сорок узлов открываются в тебе, как сорок окон. Ты вдыхаешь, чтобы сказать первое слово. Потом понимаешь, что вдыхать необязательно.
{
- get_flag("ch3_rust_ally") && rep("rust") >= 40 || get_flag("ch3_g_vera_daughter") && rep("rust") >= 25:
    ~ ch10_write("operator", "market", "")
- mercy_score() >= 3:
    ~ ch10_write("operator", "warden", "")
- gender == "f" && not get_flag("ch8_g_refused_line") && get_flag("ch8_voice_stance") == "use":
    ~ ch10_write("operator", "line", "")
- else:
    ~ ch10_write("operator", "new_voice", "")
}
-> END

= iron
«Передачу подтверждаю», — говоришь ты.
«ПРИНЯТО». Синий свет в зале становится белым, ровным, без теней. На краю слуха кто-то перестаёт делать вид, что дышит.
{ gender == "f":
    «ОПЕРАТОР. ЛИНИЯ БУДЕТ ПРОДОЛЖЕНА, — говорит „Набат“. — ВЫ БУДЕТЕ СОХРАНЕНЫ».
  - else:
    «ТОВАРИЩ МАРШАЛ, — говорит „Набат“. — ПРОТИВНИКА НЕТ. ЖДЁМ ПРИКАЗОВ».
}
~ temp v = "machine"
{ get_flag("ch6_order_fate") == "puppet":
    ~ v = "order"
}
~ temp w = "marshal"
{ gender == "f":
    ~ w = "mother"
}
~ ch10_write("iron", v, w)
-> END

= free_choir
«Просыпайтесь, — говоришь ты. — Все. Не сразу. Каждого будут держать за руку».
«Мне приглашение читать? — спрашивает Голос. — Я знаю его наизусть. Оно было враньём».
«Прочти. Теперь — нет».
«Говорит „Родник“. Здесь безопасно. Здесь есть вода. — Пауза, как вдох. — Приходите».
Наверху, на самом нижнем ярусе, щёлкает крышка капсулы 000 001.
{ get_flag("ch9_council_bound"):
    ~ ch10_write("free_choir", "council", "")
  - else:
    ~ ch10_write("free_choir", "scattered", "")
}
-> END
