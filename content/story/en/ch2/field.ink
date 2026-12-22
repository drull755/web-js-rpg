// Глава 2. Пепельный тракт (отшельник, лужи) и Поле мачт (Дорн, палатка, генераторы, медь).
// Путь стадии door: order (запитать дверь от мачт). Печать Дорна — для пути deceit и гл. 3.

=== ch2_keeper_dorn ===
# speaker: Keeper Dorn
# portrait: ch2_keeper_dorn
{ get_flag("ch2_done"):
    -> after
}
{ get_flag("ch2_dorn_met"):
    {~Dorn checks his watch against a mast’s shadow and is dissatisfied with the mast.|“Briefly,” warns Dorn. “The log has a finite number of pages.”}
  - else:
    ~ set_flag("ch2_dorn_met", true)
    A dry man in a gray cloak with an embroidered “L” stands at a folding table. On it are a map, a compass, and a cup of tea he hasn’t touched.
    “Keeper Dorn, expedition of the Order. You are the find that Scribe Ilya reported.” He consults the log. “Height average, stubbornness above average. Accurately recorded.”
    { get_flag("ilya_scorned"):
        “There is also a note: ‘debtor.’ So this conversation will cost more.”
    }
    { get_flag("act1_order_paid"):
        “Springhead’s memory reached the archive complete. The Order knows how to be grateful. It usually doesn’t show it.”
    }
}
-> hub

= hub
* [What does the Order want in the Broadcast Center?]
    “The last broadcast. A recording of the day everything went quiet. It names the one who did it.”
    “We know who, naturally. We need it in writing.”
    -> hub
* [What do you make of the Listeners?]
    “People who pray to a malfunction. Harmless, as long as they don’t hold a key. They hold a key. That is harm.”
    -> hub
+ {not get_flag("ch2_dorn_deal") && not get_flag("ch2_inside")} [I can help you power the door from the Mast Field.]
    -> deal
+ {get_flag("ch2_dorn_deal") && not get_flag("ch2_masts_powered")} [Remind me about the generators.]
    “Three generators, all dead. Either rebuild each one or bring them up together from the control panel. There’s a nest over the third. An engineer went to have a look. Now we have no engineer.”
    -> hub
+ {quest_status("ch2_side_mast_salvage") == "active" && not get_flag("ch2_lark_paid")} [A Rust scav means to strip your masts. Her name’s Lark.]
    -> betray
+ {has_item("ch2_broadcast_tape") && get_flag("ch2_tape_open")} [The last broadcast recording. For the Order.]
    -> tape
+ [Show me what you trade.]
    ~ start_trade("ch2_keeper_dorn")
    -> END
+ [I won’t get in your way. #exit]
    “You’re not in the way. You’re not in the inventory.”
    -> END

= deal
{ get_flag("ilya_scorned") && not get_flag("ch2_dorn_paid"):
    -> deposit
}
-> deal_ok

= deposit
“The Order doesn’t issue tools to debtors. A hundred tokens’ deposit. Or convince me the entry on you is an error.”
+ {money() >= 100} [Here’s a hundred.]
    ~ take_money(100)
    ~ set_flag("ch2_dorn_paid", true)
    -> deal_ok
* [The promise was made under pressure. By your own rules, that isn’t a debt. #check: speech 60 #lock]
    “Paragraph fourteen.” Dorn almost smiles. “Ilya evidently didn’t read that far.”
    ~ set_flag("ch2_dorn_paid", true)
    -> deal_ok
+ [I’ll manage without.]
    -> hub

= deal_ok
~ set_flag("ch2_dorn_deal", true)
“Good. Bring the current up on three masts and the blast door opens from outside, no hymns required. A copy of the recording stays with the Order. That is not a request, it is a condition.”
{ quest_status("ch2_side_mast_salvage") == "active":
    “And not one coil leaves those masts. Once they’re live nobody can take them, but I mention it in case you’re an optimist.”
}
-> hub

= betray
“Lark.” He writes the name down without a change of expression. “Theft of public knowledge in an especially conductive amount.”
* [She’s behind the Listeners’ camp. Go get her.]
    ~ set_flag("ch2_lark_betrayed", true)
    ~ set_flag("ch2_lark_friend", false)
    ~ give_money(80)
    Dorn counts out eighty tokens in an even stack. “The Order pays for accuracy. Everything else the Order simply remembers.”
    -> hub
* [On second thought, I was mistaken.]
    “Mistakes are expensive. This one is free.”
    -> hub

= tape
~ take_item("ch2_broadcast_tape", 1)
Dorn takes the cassette with a handkerchief so as not to leave prints and puts it straight into a case. He doesn’t ask what’s on it.
“Thank you. This goes to the City of the Letter today, to the High Keeper in person.”
* [You’re not even going to look?]
    “I don’t need to know. I need to pass it on.” For the first time in the conversation he looks away. “That is the procedure. Somebody up there has been waiting for exactly this tape.”
* [Tell him it was carried out by Springhead-7.]
    “Recorded.” He isn’t surprised. He isn’t surprised at all.
-
~ ch2_close_record("order")
-> ch2_coda

= after
{ get_flag("ch2_record") == "order":
    “Friend of the Letter. The recording arrived. They are… pleased, up there.” The word doesn’t come easily to him.
  - else:
    “Recorded: ‘material not handed over.’ Next to your name. It’s good ink. It doesn’t fade.”
    { get_flag("ch2_order_has_copy"):
        “We do have a copy, as it happens. But it was never about the copy.”
    }
}
+ [Show me what you trade.]
    ~ start_trade("ch2_keeper_dorn")
    -> END
+ {get_flag("ch2_voice_answer") == "refuse" && quest_status("ch3_main_hook") == "active"} [What do you know about the Choir Key?]
    “A plate with teeth. Without it no node of the Choir will open, or go quiet. The Rust keep it in the machine hall at the Dam and think it’s a souvenir. Or rather, they’d like us to think they think so.”
    -> END
+ [I’ll be going. #exit]
    -> END

// ── Поле мачт: объекты ──────────────────────────────────────────────

=== ch2_rf_generators ===
# speaker: Control panel
# portrait: ch2_relay_field
{ get_flag("ch2_masts_powered"):
    The masts hum. A blue spark runs along the cables overhead, back and forth, like a guard dog.
    -> END
}
{ get_flag("ch2_inside"):
    Three dead generators and a panel. The Broadcast Center is already open. Let them rust.
    -> END
}
{ not get_flag("ch2_dorn_deal"):
    Three generators under tarps, a rusty control panel, and a cable as thick as a leg running off to the Broadcast Center. Order engineers with pencils stand nearby. They won’t let you near the works without a word from their chief: Dorn is at the table with the map.
    -> END
}
Three generators. Over the third sways a gray cocoon the size of a tent. Something is walking around inside.
-> gen

= gen
* [Bring up all three at once from the panel. #check: electronics 55 #lock]
    You move the jumpers, set the phase, and recall a word that can’t be said in front of the Order. The generators cough and start, one after another.
    -> powered
* [Rebuild each one by hand. #check: repair 60 #lock]
    Three hours, two wrenches, one stripped thread. You start the last generator with a kick, and the engineers write that down.
    -> powered
+ {item_count("ch2_copper_coil") >= 3} [Replace the burnt windings with three copper coils.]
    ~ take_item("ch2_copper_coil", 3)
    The old windings crumble in your fingers. The new ones sit crooked, but current isn’t picky.
    -> powered
* {not get_flag("ch2_nest_down")} [Bring down the nest over the third generator. #check: explosives 50 #lock]
    ~ set_flag("ch2_nest_down", true)
    ~ add_xp(150)
    You set the charge under a strut and withdraw to a polite distance. The cocoon drops like a wet sack. The spiders scatter from the field, taking all their indignation with them.
    -> gen
+ [Step away. #exit]
    -> END

= powered
~ set_flag("ch2_masts_powered", true)
~ set_flag("ch2_order_has_copy", true)
~ set_flag("poiDone:ch2_relay_field:ch2_rf_generators", true)
~ add_rep("order", 10)
A hum rises over the field. Far off in the ash, on the bulk of the Broadcast Center, a red lamp comes on, then a green one. The blast door is moving.
“Recorded,” says Dorn behind you. “Go. My people will follow and make a copy.”
~ ch2_enter("order")
-> END

=== ch2_rf_tent ===
# speaker: The Keeper’s tent
# portrait: ch2_relay_field
Dorn’s tent. The cot is made so tightly you could cut yourself on the edge. On the side table: a seal in a leather case. Under the cot: a locked box for papers. A novice is dozing at the entrance.
-> hub

= hub
* {not get_flag("ch2_seal_stolen") && not get_flag("ch2_tent_noise")} [Take the seal while he’s dozing. #check: stealth 60]
    { check("stealth", 60):
        The novice sighs in his sleep. You leave the case where it was, packed with dirt. Let Dorn enjoy that later.
        -> seal
      - else:
        The novice opens one eye. “The Keeper receives visitors at the map,” he says, and doesn’t go back to sleep.
        ~ set_flag("ch2_tent_noise", true)
        ~ add_rep("order", -5)
        -> hub
    }
* {not get_flag("ch2_seal_stolen")} [I’ve been sent for the seal. Urgent, against signature. #check: speech 55 #lock]
    “Against signature” are the magic words. The novice hands you the case himself and spends a while looking for where to sign.
    -> seal
* {not has_item("ch2_order_blank")} [Crack the box of papers. #check: lockpick 45 #lock]
    Inside is a stack of blank forms, already stamped. Nobody will miss one. The Order counts letters, not blanks.
    ~ give_item("ch2_order_blank", 1)
    -> hub
+ [Leave. #exit]
    -> END

= seal
~ set_flag("ch2_seal_stolen", true)
A brass seal, heavy, with the letter “L.” With this, any piece of paper becomes the truth.
-> hub

=== ch2_rf_copper ===
# speaker: Main mast
# portrait: ch2_relay_field
{ get_flag("ch2_masts_powered"):
    The coils are live now. The copper stayed where it was, and you stayed in one piece. A fair trade.
    ~ set_flag("poiDone:ch2_relay_field:ch2_rf_copper", true)
    -> END
}
{ quest_status("ch2_side_mast_salvage") != "active":
    Copper coils gleam dully on the main mast. Below lie an old pair of cutters and somebody’s glove. The glove isn’t empty.
    -> END
}
The coils sit on bolts, the bolts sit on rust. Something rustles higher up.
* [Take them off properly, with a wrench. #check: repair 45 #lock]
    The bolts give in one by one. The coils go into the sack whole, like eggs.
    -> got
* [Rip them off. #check: str 7 #lock]
    The mast groans but doesn’t argue. The coils are slightly oval. Copper is copper.
    -> got
* [Snip them off and don’t think about consequences.]
    The last coil goes down ringing like a bell. A lantern lights up at the outpost: the gray robes have seen you.
    ~ add_rep("order", -5)
    -> got
+ [Climb down. #exit]
    -> END

= got
~ give_item("ch2_copper_coil", 3)
~ set_flag("ch2_copper_taken", true)
~ set_flag("poiDone:ch2_relay_field:ch2_rf_copper", true)
-> END

=== ch2_rf_puddle ===
# speaker: Glowing puddle
# portrait: ch2_relay_field
The puddle at the foot of the mast glows greenish, like a guilty conscience. Gray rags of lichen grow along the edge.
+ [Gather the lichen.]
    ~ give_item("ch2_ash_lichen", 2)
    ~ set_flag("poiDone:ch2_relay_field:ch2_rf_puddle", true)
    Your fingers go numb afterward. From the cold, probably. It’s convenient to think it’s the cold.
    -> END
+ [Leave it alone. #exit]
    -> END

// ── Пепельный тракт ─────────────────────────────────────────────────

=== ch2_ar_puddle ===
# speaker: Glowing puddle
# portrait: ch2_ash_road
A crater full of warm water. Ash doesn’t settle on it; it melts on the way down. The lichen along the edge is thick as fur.
+ [Gather the lichen.]
    ~ give_item("ch2_ash_lichen", 3)
    ~ set_flag("poiDone:ch2_ash_road:ch2_ar_puddle", true)
    You cut away the gray rags and try not to look at your reflection. It’s glowing.
    -> END
+ [Leave it alone. #exit]
    -> END

=== ch2_ash_hermit ===
# speaker: Ash Hermit
# portrait: ch2_ash_hermit
{ get_flag("ch2_hermit_moved"):
    The old man is tying his jars up in a blanket. “I’m packing, I’m packing. Haven’t packed in forty years, let an old man enjoy it.”
    -> trade_hub
}
{ get_flag("ch2_hermit_met"):
    {~The concrete pipe smells of something halfway between soup and a car battery. “Come in. Don’t breathe yet.”|“Still alive? Then the brew works. Or you’re stubborn.”}
  - else:
    ~ set_flag("ch2_hermit_met", true)
    An old man lives in a concrete pipe by the road. His beard is the color of ash, and there’s no telling whether it’s gray or it’s just ash.
    “Stop. Show me your tongue.” He peers at it. “Blue. You all walk around blue and die surprised. You need the brew. And the brew needs lichen, and I’ve got knees.”
}
-> trade_hub

= trade_hub
* {quest_status("ch2_side_ash_hermit") == "none"} [I’ll bring you lichen.]
    “Five bunches. It grows by the glowing puddles: one here on the road, one under the masts. Where it glows, that’s where you pick. Pick fast.”
    ~ start_quest("ch2_side_ash_hermit")
    -> trade_hub
* [Did you see the mast fall?]
    “I did. I was young, worked as a lineman. The Broadcast Center went off at nine-oh-four, and at nine-oh-five came the silence. All of it. As if somebody put a finger to their lips.”
    “The mast fell later. Out of hurt feelings, I expect.”
    -> trade_hub
* {quest_status("ch2_side_ash_hermit") == "completed" && not get_flag("ch2_hermit_moved")} [Your lungs are rattling. The Well has a medic and clean water. #check: medicine 60 #lock]
    The old man coughs for a long time, as if he means that to be his objection.
    “Lena, you say? Give her the recipe? So it doesn’t stay in the pipe with me…” He looks at his jars. “All right. You talked me into it. But nobody takes the pipe. In case I don’t like it there.”
    ~ set_flag("ch2_hermit_moved", true)
    ~ add_rep("settlers", 5)
    ~ add_xp(150)
    -> trade_hub
+ {quest_status("ch2_side_ash_hermit") == "completed"} [What are you selling?]
    ~ start_trade("ch2_ash_hermit")
    -> END
+ [Take care, old man. #exit]
    “And keep your mouth shut when it’s windy!”
    -> END
