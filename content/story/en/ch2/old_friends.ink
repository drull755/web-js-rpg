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
“Sit down and listen. Today at nine-oh-four a message came through, right at the edge of the band, and I managed to record it.” He flips a switch.
“…two hundred thirteen… Broadcast Center… the truth about the Silence…” The voice is level, without a breath. Then comes static, then again: “…two hundred thirteen…”
“That’s the Voice, the same one from the signal. And underneath, hear it? There’s somebody else talking, really low, right at the edge, and answering him.” Vik winces. “I don’t like it. All my life I thought he was alone up there. Angels aren’t supposed to have someone to talk to.”
{ get_flag("act1_voice_off"):
    “You turned him off, didn’t you? And I checked: our tower’s silent. But this message got through on its own, from somewhere far off, all raspy, like through a wall.”
}
“You said yourself there are two hundred and twelve pods with people in them down in Springhead. So who’s this two hundred thirteen he’s calling?” He looks at you and looks away at once. “Fine, it’s none of my business. My business is antennas.”
~ set_flag("clue_213", true)
{ quest_status("ch2_main_broadcast") == "none":
    ~ start_quest("ch2_main_broadcast")
}
“The Broadcast Center’s up north, along the Old Highway. The Listeners are camped next to it, the people who pray to static. Start with them. They’ve got more receivers than I do, and they ought to know the way in. Kind of hurts, actually, about the receivers.”
-> radio_vik.hub

= after
~ set_flag("ch2_vik_after", true)
{ get_flag("ch2_record") == "broadcast":
    “I heard that recording. The whole Well heard it. Gleb dropped his pitchfork right on his foot. And that woman with the sheet of paper, when she says, ‘Mom, if you’re watching’…” Vik rubs his face. “Thanks for not keeping it to yourself. People needed to know.”
  - else:
    “Well, come on, what was in there, in the Broadcast Center?” You tell him. Vik listens and forgets to blink. “So Springhead-7 did it. He turned off the whole world, I mean she did, and my receiver with it, before I was even born. And I used to fall asleep to that voice.”
}
“He called you by a number, I heard it myself. And you know how he said it? A debt collector doesn’t talk like that. It was like he’d knocked on a door and was checking if you were home.”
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
    “He was, and how. He was running around with those headphones on his neck like a calf with a bell. Says he picked up some message from the north. Either it’s in your voice or it’s about you, I never did work out which.”
    She turns back to the well. “Go and see him, and listen for yourself. Better you get to the bottom of it than some stranger.”
    { quest_status("ch2_main_broadcast") == "none":
        ~ start_quest("ch2_main_broadcast")
    }
    -> hub
+ {get_flag("marta_owes") && not get_flag("ch8_marta_released") && marta_due(3) > 0} [My cut for the season.]
    ~ temp n = marta_due(3)
    ~ set_flag("marta_paid_ch" + n, true)
    ~ give_money(150)
    Marta counts out a hundred and fifty tokens in an even stack and enters them in the book. In the “batteries” column.
    -> hub
* {get_flag("clue_213") && get_flag("ch2_done")} [The Voice calls me “two hundred thirteen.” Does that mean anything to you?]
    ~ set_flag("marta_flinch", true)
    Marta drops the basket. It’s an ordinary basket, an empty one, but she stares at it as if it had shattered.
    “Two hundred thirteen… no, it means nothing to me.” She picks the basket up and brushes it off for a long time. “It’s just that there are two hundred and twelve of them in Springhead, the ones lying in the pods. I counted them myself, every year I counted again. So where would one more come from?”
    -> hub
* {get_flag("clue_quota_math")} [Forty cells per person. That’s the price of Kos’s batteries.]
    ~ set_flag("marta_quota_said", true)
    Marta silently adds something up in her head. She’s a bookkeeper; it doesn’t take her long.
    “I took two cells a season from Kos, twenty years running. That’s a hundred and twenty of them.” She sits down. “Three, then. Three people were handed over so that we could hear the Voice calling the rest.”
    “I didn’t know what was being paid for those batteries. Or maybe I guessed I’d better not ask, and so I didn’t. Put it down against my name however you see fit.”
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
Rusty stops chewing and looks past you.
“Don’t you listen to it. Numbers are for bookkeepers, and the only time people get numbers is when they’re being shipped.” He tosses a full mug of tea into the dust. “You’ve got a name, so use that.”
“Who told you about that number, anyway? Not the Voice itself?” He nods slowly to his own thoughts, like a man who’s been expecting a bill for a long time and here it is. “Well, guess you’ve grown up, then, if it’s talking to you direct.”
-> mentor_rusty.hub

=== ch3_rusty_ledger ===
~ set_flag("rusty_ledger_said", true)
You name the line in the supply ledger: “Catcher R.” and thirty-one head. The mug in Rusty’s hand doesn’t shake. His other hand does, the empty one.
“Yeah, that’s me. I was young. Lousy word, people use it to excuse any damn thing. I caught people and hauled them to the signal, and I got paid for them in parts.” He’s telling it to the ground. “Then I quit. And not because I’m good. I quit because they started showing up in my dreams.”
* [It also says: “Cargo two hundred thirteen, return trip.” Is that me?]
    “You? No, come on. I hauled plenty of others, I won’t lie about that, but I never hauled you.”
    He answers too fast. Rusty usually lies slowly, with relish, and this time he just blurted it out.
* [How many, all told?]
    “Thirty-one people on that run, the ledger’s got it right. How many on all the runs, I won’t say. And it’s not that I forgot. I remember every one of them.”
-
“If you want to leave, I won’t stop you. If you want to shoot me, I won’t argue with that either. Just take the kettle off the fire first, or it’ll boil dry.”
-> mentor_rusty.hub
