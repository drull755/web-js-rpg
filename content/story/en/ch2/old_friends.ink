// Главы 2–3: новые реплики старых знакомых — Вик, Марта, Расти. Узлы зовут сами NPC акта 1
// (radio_vik.epilogue, elder_marta.after_act, mentor_rusty.hub), обратно ведёт их hub.

// ── Вик: зов к Телецентру ───────────────────────────────────────────

=== ch2_vik ===
{
  - not get_flag("ch2_vik_told"):
    -> call
  - get_flag("ch2_done") && not get_flag("ch2_vik_after"):
    -> after
  - else:
    -> radio_vik.hub
}

= call
~ set_flag("ch2_vik_told", true)
Vik takes off his headphones and looks at them as if they’d bitten him.
“Sit. Listen. Today, nine-oh-four, right at the edge of the band. I recorded it.” He flips a switch.
“…two hundred thirteen… Broadcast Center… the truth about the Silence…” A level voice. No breath. Then static, then again: “…two hundred thirteen…”
“And underneath, hear it? There’s someone else. Low, right at the edge. Answering him.” Vik winces. “I don’t like it. Angels aren’t supposed to have someone to talk to.”
{ get_flag("act1_voice_off"):
    “You turned him off, didn’t you? I checked: the tower’s silent. This one got through on its own, all raspy, like through a wall.”
}
“There are two hundred and twelve pods down there. You said so yourself. So who’s two hundred thirteen?” He looks at you and looks away at once. “Fine. None of my business. My business is antennas.”
~ set_flag("clue_213", true)
{ quest_status("ch2_main_broadcast") == "none":
    ~ start_quest("ch2_main_broadcast")
}
“The Broadcast Center’s up north, along the Old Highway. The Listeners are camped there, the ones who pray to static. Start with them. They’ve got more receivers than I do. Kind of hurts, actually.”
-> radio_vik.hub

= after
~ set_flag("ch2_vik_after", true)
{ get_flag("ch2_record") == "broadcast":
    “I heard it. The whole Well heard it. Gleb dropped his pitchfork. That woman, with the sheet of paper… ‘Mom, if you’re watching.’” Vik rubs his face. “Thanks for not keeping it to yourself.”
  - else:
    “Well? What was in there?” You tell him. Vik listens and forgets to blink. “Springhead-7. So it was him. Her. Turned everything off, my receiver too, before I was even born.”
}
“He called you by a number. I heard. And you know how he said it? Not like a debt collector. Like… like he was checking if you were home.”
-> radio_vik.hub

// ── Марта ───────────────────────────────────────────────────────────

// Сколько выплат задолжала Марта (по одной на каждую главу с третьей).
=== function marta_due(n) ===
{ n > 8:
    ~ return 0
}
{ get_flag("ch" + (n - 1) + "_done") && not get_flag("marta_paid_ch" + n):
    ~ return n
}
~ return marta_due(n + 1)

=== ch2_marta ===
-> hub

= hub
* {not get_flag("ch2_vik_told")} [Was Vik looking for me?]
    “He was. Running around with those headphones on his neck like a calf with a bell. Says something started talking up north. In your voice or about you, I couldn’t tell which.”
    She turns back to the well. “Go and see him. Better you than somebody else.”
    { quest_status("ch2_main_broadcast") == "none":
        ~ start_quest("ch2_main_broadcast")
    }
    -> hub
+ {get_flag("marta_owes") && not get_flag("ch8_marta_released") && marta_due(3) > 0} [My cut for the season.]
    ~ temp n = marta_due(3)
    ~ set_flag("marta_paid_ch" + n, true)
    ~ give_money(150)
    A hundred and fifty tokens in an even stack. Marta enters it in the book. In the “batteries” column.
    -> hub
* {get_flag("clue_213") && get_flag("ch2_done")} [The Voice calls me “two hundred thirteen.” Does that mean anything to you?]
    ~ set_flag("marta_flinch", true)
    Marta drops the basket. An ordinary basket, an empty one. She stares at it as if it had shattered.
    “Two hundred thirteen… no. Nothing.” She picks the basket up and brushes it off for a long time. “There were two hundred and twelve. I counted them myself. Every year I counted.”
    -> hub
* {get_flag("clue_quota_math")} [Forty cells per person. That’s the price of Kos’s batteries.]
    ~ set_flag("marta_quota_said", true)
    Marta silently adds something up in her head. She’s a bookkeeper; it doesn’t take her long.
    “Two cells a season. Twenty years. A hundred and twenty of them.” She sits down. “Three. Three people, so that we could hear it calling the rest.”
    “I didn’t know what the batteries cost. Or I didn’t want to know. Write it down however you like.”
    -> hub
* {get_flag("clue_choir_minds") && get_flag("ch4_node_met")} [At Zaton they told me about Nata. And the Choir.]
    -> ch4_marta_nata ->
    -> END
* {get_flag("clue_well_priority")} [Why does the storm go around the Well?]
    -> ch5_marta_storm ->
    -> hub
+ [I’ll be going. #exit]
    -> END

// ── Расти ───────────────────────────────────────────────────────────

=== ch2_rusty_213 ===
~ set_flag("rusty_213_said", true)
Rusty stops chewing.
“Don’t listen to it. Numbers are for bookkeepers.” He tosses his tea into the dust, a full mug of it. “You’ve got a name. Use that.”
“Who told you, anyway? The Voice itself?” He nods to his own thoughts, slowly, like a man who’s been expecting a bill and here it is. “Well. Guess you’ve grown up.”
-> mentor_rusty.hub

=== ch3_rusty_ledger ===
~ set_flag("rusty_ledger_said", true)
You name the line in the ledger: “Catcher R.” and thirty-one head. The mug in Rusty’s hand doesn’t shake. His other hand does, the empty one.
“I was young. Lousy word, people use it to excuse everything. I hauled people. To the signal. For parts.” He’s telling it to the ground. “Then I quit. Not because I’m good. They started showing up in my dreams.”
* [It also says: “Cargo two hundred thirteen, return trip.” Is that me?]
    “You? No. Not you, I never hauled you.”
    He answers too fast. Rusty always lies slowly, with relish. This time it’s fast.
* [How many, all told?]
    “Thirty-one on that run. All told, I won’t say. And it’s not that I forgot.”
-
“Leave if you want. Shoot me if you want. Just take the kettle off first, it’ll boil dry.”
-> mentor_rusty.hub
