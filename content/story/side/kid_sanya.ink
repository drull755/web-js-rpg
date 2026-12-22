// Саня — подросток, слушающий Голос. Квест side_sanya_runaway.

VAR sanya_met = false
VAR sanya_persuaded = false
VAR sanya_escort = false
VAR sanya_released = false
VAR sanya_reported = false
VAR sanya_truth = false
VAR sanya_back = false

=== kid_sanya ===
# speaker: Саня
# portrait: kid_sanya
{ get_flag("ch7_done"):
    -> ch8_line_sanya ->
}
{ sanya_met:
    {~О, это ты.|Тише, я слушаю.|Привет. Хочешь, дам послушать?}
  - else:
    ~ sanya_met = true
    Тощий подросток сидит на ящике, прижав к уху чёрную коробочку с проводом. Смотрит на тебя глазами, в которых пустыни больше, чем на всей карте.
    «Я Саня. Тихо, сейчас будет...»
    Он замирает. Потом выдыхает.
    «Не будет. Я так не умею, как он».
}
-> hub

= hub
+ {quest_status("side_sanya_runaway") == "none"} [Что ты слушаешь?]
    -> offer
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Не уходи. #check: speech 55]
    { check("speech", 55):
        Ты говоришь о Лене, о Колодце и о том, что Голос не тот, за кого себя выдаёт. Саня долго молчит.
        «...Ладно. Но если он позовёт ещё раз, я уйду».
        ~ sanya_persuaded = true
        -> END
      - else:
        «Ты {g("такой", "такая")} же, как все. Уговариваешь, а {g("сам", "сама")} не {g("слушал", "слушала")}».
        -> hub
    }
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Давай я схожу на холм. Послушаю {g("сам", "сама")}, а потом решим.]
    «На холм с мачтой? Там сигнал ловится лучше всего. Только возвращайся».
    ~ sanya_escort = true
    -> END
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Вот рация и харчи. Иди, но осторожно.]
    «Правда? Ты меня не удерживаешь?»
    Он прижимает коробочку к груди и смотрит так, будто ты {g("вручил", "вручила")} ему ключ от мира.
    ~ sanya_released = true
    -> END
+ {quest_status("side_sanya_runaway") == "active" && sanya_back && not sanya_reported} [Я {g("вернулся", "вернулась")} с холма.]
    -> report
+ {quest_status("side_sanya_runaway") == "completed"} [Как ты?]
    -> aftermath
+ [Расскажи про Голос.]
    -> rumors
+ [Бывай. #exit]
    «Ага. Иди».
    -> END

= offer
«Я слушаю Голос. Не радио, не помехи, а Голос. Он зовёт по имени. Сказал, что знает, где мама».
«Я уйду. Сегодня ночью. Никто не удержит».
+ [Подумай про Колодец. #check: speech 55]
    { check("speech", 55):
        ~ start_quest("side_sanya_runaway")
        ~ sanya_persuaded = true
        «Ты не как остальные... Ладно. Но если он позовёт ещё раз, я не удержусь».
        -> END
      - else:
        ~ start_quest("side_sanya_runaway")
        «Не говори мне, что опасно. Я не маленький».
        -> hub
    }
+ [Может, я схожу на холм послушаю?]
    ~ start_quest("side_sanya_runaway")
    ~ sanya_escort = true
    «Холм с мачтой. Там сигнал сильный. Только возвращайся».
    -> END
+ [Не моё дело.]
    «Вот и я о том же».
    -> hub

= report
Ты рассказываешь, что {g("слышал", "слышала")}. Саня подаётся вперёд.
+ [Правду: голос повторяет записанную фразу.]
    ~ sanya_truth = true
    ~ sanya_reported = true
    «Одну и ту же? Всё время?» Он бледнеет. «Но он называл меня по имени».
    «...Значит, он называл имя из записи. Каждому своё. Спасибо, что {g("сказал", "сказала")}».
    -> END
+ [Соврать: там просто помехи.]
    ~ sanya_truth = false
    ~ sanya_reported = true
    «Просто помехи?» Саня разочарованно трёт нос. «Ладно. Может, я придумал».
    «Но если он позовёт ещё раз, я проверю».
    -> END

= aftermath
{ get_flag("side_sanya_runaway_outcome"):
  - "stayed":
    «Я остался. Лена учит меня промывать раны. Говорит, из меня выйдет толк. Вдруг?»
  - "told_truth":
    «Я теперь знаю, что это запись. Но кто её включил — вот что мне надо выяснить. Только не уходя в пустошь».
  - "told_lie":
    «Ты {g("сказал", "сказала")}, помехи, а я всё равно слышу его. Может, у меня просто глюки».
  - else:
    «Я ещё здесь».
}
-> hub

= rumors
«Голос говорит по ночам. Никто не слышит, кроме меня и Расти. Расти молчит».
«Однажды он сказал: "Бункер ждёт тех, кто помнит". Что это значит?»
-> hub
