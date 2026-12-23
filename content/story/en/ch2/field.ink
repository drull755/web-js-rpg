// Глава 2. Пепельный тракт (отшельник, лужи) и Поле мачт (Дорн, палатка, генераторы, медь).
// Путь стадии door: order (запитать дверь от мачт). Печать Дорна — для пути deceit и гл. 3.

=== ch2_keeper_dorn ===
# speaker: Keeper Dorn
# portrait: ch2_keeper_dorn
{ get_flag("ch2_done"):
    -> after
}
{ get_flag("ch2_dorn_met"):
    {~Dorn checks his watch against a mast’s shadow and is dissatisfied with the mast.|“Keep it brief and to the point,” warns Dorn. “I write everything down, and the log has a finite number of pages.”}
  - else:
    ~ set_flag("ch2_dorn_met", true)
    A dry man in a gray cloak with an embroidered “L” stands at a folding table. On it are a map, a compass, and a cup of tea he hasn’t touched.
    “I am Keeper Dorn, head of this expedition of the Order. And you, I take it, are the find that Scribe Ilya reported.” He consults the log. “‘Height average, stubbornness above average.’ I see it was accurately recorded.”
    { get_flag("ilya_scorned"):
        “There is also a note here: ‘debtor.’ You promised Ilya the memory of Springhead station and did not hand it over. Dealing with me will therefore cost you more.”
    }
    { get_flag("act1_order_paid"):
        “Springhead’s memory, which you handed over to Ilya, reached the archive complete. The Order knows how to be grateful, although it does not usually show it. Consider yourself shown.”
    }
}
-> hub

= hub
* [What does the Order want in the Broadcast Center?]
    “We need the last broadcast, a recording of the day the whole world went quiet. It names the one who did it.”
    “We already know the name, naturally. But hearsay cannot be filed, and so the Order needs a document.”
    -> hub
* [What do you make of the Listeners?]
    “They are people who have spent forty years praying to a malfunction. I would call them harmless, but their leader, Mother Static, wears the key to the Broadcast Center around her neck and will not give it to anyone.”
    -> hub
+ {not get_flag("ch2_dorn_deal") && not get_flag("ch2_inside")} [I can get power to that door. From the Mast Field.]
    -> deal
+ {get_flag("ch2_dorn_deal") && not get_flag("ch2_masts_powered")} [Remind me about the generators.]
    “There are three generators, and all of them are dead. You can rebuild each one by hand, or bring them up together from the control panel. Note that a spider nest hangs over the third. Our engineer went to have a look at it, and now we have no engineer.”
    -> hub
+ {quest_status("ch2_side_mast_salvage") == "active" && not get_flag("ch2_lark_paid")} [A Rust scav is planning to strip your masts. Her name’s Lark.]
    -> betray
+ {has_item("ch2_broadcast_tape") && get_flag("ch2_tape_open")} [The recording of the last broadcast. For the Order.]
    -> tape
+ [Show me what you trade.]
    ~ start_trade("ch2_keeper_dorn")
    -> END
+ [I won’t get in your way. #exit]
    “You are not in my way. You do not appear in the inventory, and so you are no concern of mine.”
    -> END

= deal
{ get_flag("ilya_scorned") && not get_flag("ch2_dorn_paid"):
    -> deposit
}
-> deal_ok

= deposit
“The Order does not issue tools or generator access to debtors. Leave a deposit of a hundred tokens, or convince me that the entry about your debt is an error.”
+ {money() >= 100} [Here’s a hundred.]
    ~ take_money(100)
    ~ set_flag("ch2_dorn_paid", true)
    -> deal_ok
* [The promise was made under pressure. By your own rules, that isn’t a debt. #check: speech 60 #lock]
    “Correct. Paragraph fourteen: a promise made under pressure is not considered a debt.” Dorn almost smiles. “Ilya evidently did not read that far. I am striking the entry.”
    ~ set_flag("ch2_dorn_paid", true)
    -> deal_ok
+ [I’ll manage without.]
    -> hub

= deal_ok
~ set_flag("ch2_dorn_deal", true)
“Good, we are agreed. Start the three generators, the current will run through the masts, and the blast door of the Broadcast Center will open from outside, no hymns required. My people will follow you in and copy the recording for the Order. That is not a request, it is a condition.”
{ quest_status("ch2_side_mast_salvage") == "active":
    “And see to it that not one copper coil leaves those masts. Once they are live, nobody will be able to take them. I mention it in case you are an optimist.”
}
-> hub

= betray
“Lark, then, a scout for the Rust.” He writes the name down without a change of expression. “Attempted grand theft of copper, highly conductive. Where is she at present?”
* [She’s behind the Listeners’ camp. Go get her.]
    ~ set_flag("ch2_lark_betrayed", true)
    ~ set_flag("ch2_lark_friend", false)
    ~ give_money(80)
    Dorn counts out eighty tokens and squares the stack with a fingernail. “My people will collect her today. This is for the accurate information. The Order pays for accuracy, and everything else it writes down.”
    -> hub
* [On second thought, I was mistaken.]
    “Errors in testimony are usually expensive. This one I will strike out free of charge, just this once.”
    -> hub

= tape
~ take_item("ch2_broadcast_tape", 1)
Dorn takes the cassette with a handkerchief so as not to leave prints and puts it straight into a case. He doesn’t ask what’s on it.
“I thank you on behalf of the Order. The recording will leave by courier for the City of the Letter today, to be placed in the hands of the High Keeper in person.”
* [You’re not even going to look?]
    “It is not my place to know what is on it. It is my place to pass it on.” For the first time in the conversation he looks away. “That is the procedure. I can tell you only one thing: somebody up there has been waiting very eagerly for exactly this tape.”
* [Tell him it was carried out by Springhead-7.]
    “Executed by node Springhead-7. I shall record it as such.” He isn’t surprised. He isn’t surprised at all.
-
~ ch2_close_record("order")
-> ch2_coda

= after
{ get_flag("ch2_record") == "order":
    “Good day, friend of the Letter. That is how I am now required to address you. The recording reached the City, and up there they are… pleased with it.” The last word doesn’t come easily to him.
  - else:
    “Next to your name, the log now reads: ‘Material not handed over to the Order.’ We use good ink. It does not fade, and they will read that line in the City of the Letter, too.”
    { get_flag("ch2_order_has_copy"):
        “My people did make a copy, as agreed. But those above were waiting for the original, and it was never about the contents.”
    }
}
+ [Show me what you trade.]
    ~ start_trade("ch2_keeper_dorn")
    -> END
+ {get_flag("ch2_voice_answer") == "refuse" && quest_status("ch3_main_hook") == "active"} [What do you know about the Choir Key?]
    “It is a plate with teeth. Without it, no node of the Choir network can be opened, or made to go quiet. The Rust keep it in the machine hall at the Dam and pretend to think it is a souvenir. They would like us to believe that.”
    -> END
+ [I’ll be going. #exit]
    -> END

// ── Поле мачт: объекты ──────────────────────────────────────────────

=== ch2_rf_generators ===
# speaker: Control panel
# portrait: ch2_relay_field
{ get_flag("ch2_masts_powered"):
    The masts hum. A blue spark runs back and forth along the cables overhead, like a guard dog.
    -> END
}
{ get_flag("ch2_inside"):
    There are three dead generators here and a panel. The Broadcast Center is already open, so let them rust.
    -> END
}
{ not get_flag("ch2_dorn_deal"):
    Three generators stand under tarps next to a rusty control panel, and a cable as thick as a leg runs from it to the Broadcast Center. The Order engineers with their pencils won’t let you near the works without a word from their chief. Their chief, Keeper Dorn, is at the table with the map.
    -> END
}
You’re facing three generators. Over the third sways a gray cocoon the size of a tent, and something is walking around inside.
-> gen

= gen
* [Bring up all three at once from the panel. #check: electronics 55 #lock]
    You move the jumpers, set the phase, and recall a word that can’t be said in front of the Order. The generators cough and start, one after another.
    -> powered
* [Rebuild each one by hand. #check: repair 60 #lock]
    It takes three hours, two wrenches and one stripped thread. You start the last generator with a kick, and the engineers write that down.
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
A hum rises over the field. Far off in the ash, on the bulk of the Broadcast Center, a red lamp comes on, then a green one: the blast door is moving.
“Generators running, door open. I shall record it as such,” says Dorn behind you. “Make for the control room first. My people will follow and make a copy.”
~ ch2_enter("order")
-> END

=== ch2_rf_tent ===
# speaker: The Keeper’s tent
# portrait: ch2_relay_field
This is Dorn’s tent. The cot is made so tightly you could cut yourself on the edge. On the side table lies a seal in a leather case, and under the cot is a locked box for papers. A novice is dozing at the entrance.
-> hub

= hub
* {not get_flag("ch2_seal_stolen") && not get_flag("ch2_tent_noise")} [Take the seal while he’s dozing. #check: stealth 60]
    { check("stealth", 60):
        The novice sighs in his sleep. You take the seal, pack the case with dirt and leave it where it was. Let Dorn enjoy that later.
        -> seal
      - else:
        The novice opens one eye. “The Keeper receives visitors at the map table, and he does not want any in his tent,” he says, and doesn’t go back to sleep.
        ~ set_flag("ch2_tent_noise", true)
        ~ add_rep("order", -5)
        -> hub
    }
* {not get_flag("ch2_seal_stolen")} [I’ve been sent for the seal. It’s urgent. I’ll sign for it. #check: speech 55 #lock]
    “I’ll sign for it” are the magic words. The novice hands you the case himself and spends a while looking for a place for you to sign.
    -> seal
* {not has_item("ch2_order_blank")} [Crack the box of papers. #check: lockpick 45 #lock]
    Inside is a stack of blank forms, already stamped. Nobody will miss one: the Order counts letters, not blanks.
    ~ give_item("ch2_order_blank", 1)
    -> hub
+ [Leave. #exit]
    -> END

= seal
~ set_flag("ch2_seal_stolen", true)
The seal is brass, heavy, with the letter “L.” With this, any piece of paper becomes the truth.
-> hub

=== ch2_rf_copper ===
# speaker: Main mast
# portrait: ch2_relay_field
{ get_flag("ch2_masts_powered"):
    The coils are live now. The copper stayed where it was and you stayed in one piece, so it’s a fair trade.
    ~ set_flag("poiDone:ch2_relay_field:ch2_rf_copper", true)
    -> END
}
{ quest_status("ch2_side_mast_salvage") != "active":
    Copper coils gleam dully on the main mast. Below lie an old pair of cutters and somebody’s glove, and the glove isn’t empty.
    -> END
}
The coils are held on by bolts, and the bolts are held on by rust. Something rustles higher up.
* [Take them off properly, with a wrench. #check: repair 45 #lock]
    The bolts give in one by one. The coils go into the sack whole, like eggs.
    -> got
* [Rip them off. #check: str 7 #lock]
    The mast groans but doesn’t argue. The coils come out slightly oval, but copper is copper.
    -> got
* [Snip them off and don’t think about consequences.]
    The last coil goes down ringing like a bell. A lantern lights up at the outpost: the gray cloaks have seen you.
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
    Your fingers go numb afterward. It’s probably the cold. At least, that’s the convenient thing to think.
    -> END
+ [Leave it alone. #exit]
    -> END

// ── Пепельный тракт ─────────────────────────────────────────────────

=== ch2_ar_puddle ===
# speaker: Glowing puddle
# portrait: ch2_ash_road
The crater is full of warm water. Ash doesn’t settle on it; it melts on the way down. The lichen along the edge is thick as fur.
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
    The old man is tying his jars up in a blanket. “I’m packing for that Well of yours, I’m packing, don’t rush me. I haven’t moved house in forty years, so let an old man enjoy it.”
    -> trade_hub
}
{ get_flag("ch2_hermit_met"):
    {~The concrete pipe smells of something halfway between soup and a car battery. “Come in, be my guest. Just don’t breathe yet, I’ve got a brew finishing.”|“Still alive, are you? Then either my brew works or you’re stubborn. My money’s on the brew.”}
  - else:
    ~ set_flag("ch2_hermit_met", true)
    An old man lives in a concrete pipe by the road. His beard is the color of ash, and there’s no telling whether it’s gray or it’s just ash.
    “Hold on, show me your tongue.” He peers at it. “Blue, just as I thought. You people soak up the radiation around here, walk around blue, and then die and act surprised. My brew helps with that. It’s made from ash lichen, and my knees won’t let me go climbing around puddles for it.”
}
-> trade_hub

= trade_hub
* {quest_status("ch2_side_ash_hermit") == "none"} [I’ll bring you lichen.]
    “Now that’s kind. I need five bunches. The lichen grows by the glowing puddles: there’s one here on the Ash Road and another at the Mast Field. Pick it where it glows, pick it fast, and don’t sit around by the water. I’ll pour you some brew for your trouble.”
    ~ start_quest("ch2_side_ash_hermit")
    -> trade_hub
* [Did you see the mast fall?]
    “I did, sure enough. I was young then, working as a lineman. The Broadcast Center went off the air at nine-oh-four, and at nine-oh-five came the silence, everywhere at once. As if somebody had put a finger to their lips and the whole world did as it was told.”
    “The mast fell later, all by itself, once nobody was looking after it. Out of hurt feelings, if you ask me.”
    -> trade_hub
* {quest_status("ch2_side_ash_hermit") == "completed" && not get_flag("ch2_hermit_moved")} [Your lungs are rattling. The Well has a medic, Lena, and clean water. #check: medicine 60 #lock]
    The old man coughs for a long time, as if he means that to be his objection.
    “Lena, you say? And give her the recipe, so it doesn’t stay behind in this pipe with me…” He looks at his jars. “All right, you’ve talked me into it, I’ll move. But nobody’s to take my pipe, in case I don’t like it at your place.”
    ~ set_flag("ch2_hermit_moved", true)
    ~ add_rep("settlers", 5)
    ~ add_xp(150)
    -> trade_hub
+ {quest_status("ch2_side_ash_hermit") == "completed"} [What are you selling?]
    ~ start_trade("ch2_ash_hermit")
    -> END
+ [Take care, old man. #exit]
    “Take care yourself! And keep your mouth shut when it’s windy, or you’ll swallow a bellyful of ash!”
    -> END
