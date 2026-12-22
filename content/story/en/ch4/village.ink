// Chapter 4 "Backwater". People: Sabina (Woken Village), Yakov (ferry), Reed (maze), Goose visiting Yakov.

// -- Doctor Sabina -------------------------------------------------

=== ch4_doctor_sabina ===
# speaker: Doctor Sabina
# portrait: ch4_doctor_sabina
~ ch4_begin()
~ set_flag("reveal_ch4_zaton_station", true)
~ set_flag("reveal_ch4_drowned_vents", true)
{ ch4_fated():
    -> after
}
{ get_flag("ch4_sabina_met"):
    {~Sabina is counting someone’s pulse and raises a finger: wait.|“If you’re wounded, sit down. If you aren’t, sit down anyway, my neck is tired.”|Sabina is washing her hands in a third basin. “Talk. My hands are busy, my ears aren’t.”}
    -> hub
}
~ set_flag("ch4_sabina_met", true)
The village stands on stilts made of hospital beds. A woman in a washed-out lab coat shines a light in your eyes before she says hello.
“Pupils match. What year is it? Wrong, but I won’t argue. Doctor Sabina. I woke up five years ago when my pod broke down. Nobody else here woke up on schedule either.”
“There are three hundred and four more people in Zaton. The reactor’s flooding. In a week they’ll drown in their sleep. That’s why you’re here, isn’t it?”
-> hub

= hub
* [Who’s walking around the station?]
    “The drowned. Their pods opened underwater. The brain’s alive, but the person in it… there isn’t much. They don’t mean any harm. They’re cold, so they grab.”
    “If you can, don’t kill them. Use something blunt, or your fist, on the head. Once, and politely. They’ll lie there a while and get up. I can use every one of them alive.”
    -> hub
* [What clogged the pumps?]
    “The Brood. A leech that’s been eating for forty years, with nobody to stop it growing. It sits in the reactor and drinks through the pipes. It’s afraid of fire: it jumped back from a blowtorch like a cat.”
    -> hub
+ [How do I get in?]
    “Through the airlock, if you don’t mind shooting. Through the drowned vents, if you know how not to breathe. Through the speaker by the entrance, if you know how to talk to old ladies.”
    { get_flag("ch4_wake_agreed"):
        “Or let me in. I’ll gather the orderlies and come to the airlock.”
    }
    “And people with pumps drop in on Yakov at the ferry. The pumps are good. I wouldn’t say the same for the people.”
    -> hub
+ {not get_flag("ch4_wake_agreed")} [Can they be woken?]
    -> wake
* {get_flag("clue_choir_minds")} [The sleepers are the Choir. The Voice thinks with their heads.]
    -> choir
* {get_flag("ch4_brood_dead")} [The Brood is dead.]
    “I heard. The whole village heard.” Sabina folds her hands as if before surgery. “Help me bury the ones who walked. Under their own names, at least. It’s all there on their tags.”
    You dig until evening. There are more tags than you thought.
    ~ add_rep("woken", 5)
    -> hub
+ {quest_status("ch4_side_reed_king") == "none"} [Is everyone accounted for? Your people look spooked.]
    “No, not everyone. There’s a man in the reeds called Reed. My people go out for water, he catches them and sells them to the Rust: they’re healthy, they don’t argue, they’ve got no papers. He has six right now.”
    ~ set_flag("reveal_ch4_reed_maze", true)
    ~ start_quest("ch4_side_reed_king")
    “I don’t care how you get them back. No, that’s a lie. But I’m not the one who has to choose.”
    -> hub
+ {get_flag("ch4_captives") != 0 && quest_status("ch4_side_reed_king") == "active"} [Did the six come back?]
    “All six. One asked if he could go back in his pod. I told him we’d discuss it tomorrow.” She smiles for the first time.
    ~ complete_objective("ch4_side_reed_king", "report")
    -> hub
+ [I need medicine.]
    ~ start_trade("ch4_doctor_sabina")
    “Show me your tokens and your tongue. In that order.”
    -> END
+ [See you. #exit]
    “Boil your water. And don’t sleep in it.”
    -> END

= wake
“They can. One degree a minute, batches of twenty, and somebody watching the pulse the whole time. If the pumps run and the hall doesn’t flood.”
“One more thing. Anyone who slept more than thirty years won’t get their memory back. I don’t remember my husband. I know I had one: there’s a ring mark on my finger. That’s the price.”
~ set_flag("clue_wake_cost", true)
+ [Get ready. I’ll open the door for you.]
    “Then I’m bringing the orderlies. We’ll meet at the airlock.” She’s already packing her bag, and her hands don’t shake at all.
    ~ set_flag("ch4_wake_agreed", true)
    -> hub
+ [I need to think.]
    “Think. You have a week. So do they.”
    -> hub

= choir
Sabina sits down. Her coat soaks through on the wet plank at once. She doesn’t notice.
“So when I woke up five years ago, it got one three-hundredth dumber.”
“I wanted to wake them all. Everywhere, all forty stations. So I wanted to kill it, and I called that medicine.” A long pause. “I still want to. Only now I know what it’s called.”
“It’s your decision. I’ll come and help, whatever you choose. With one exception: don’t switch them off. Just don’t switch them off.”
~ add_rep("woken", 5)
-> hub

= after
{ get_flag("ch4_sleepers"):
  - "woken":
    The village has tripled and it hums. Sabina is asleep sitting up, stethoscope around her neck. She opens one eye. “Two hundred and ninety alive. I counted. Don’t wake me, please. It’s the first time I’ve fallen asleep on my own.”
  - "preserved":
    “You didn’t wake them. I understand why. I go there every day and wipe the glass.” She turns back to her patient.
  - "partial":
    “Forty people. At least they decided for themselves. I’m starting to think that’s the right dose.”
  - "core_taken":
    Sabina looks through you. There are three hundred and four notches on the stilts by the entrance. “I’ll sell you medicine. I’m a doctor. Talking to you isn’t part of the job.”
  - else:
    Sabina nods.
}
-> after_hub

= after_hub
+ {quest_status("ch4_side_reed_king") == "active" && get_flag("ch4_captives") != 0} [Did Reed’s six come back?]
    “All six.” She ticks it off in her notebook.
    ~ complete_objective("ch4_side_reed_king", "report")
    -> after_hub
+ [I need medicine.]
    ~ start_trade("ch4_doctor_sabina")
    “Tokens on the table.”
    -> END
+ [See you. #exit]
    -> END

// -- Yakov the ferryman --------------------------------------------

=== ch4_ferryman_yakov ===
# speaker: Yakov
# portrait: ch4_ferryman_yakov
~ ch4_begin()
{ get_flag("ch4_yakov_met"):
    {~Yakov spits in the water. The water takes no offense.|“You again. Got fish? No? Ammo, then.”|Yakov is bailing the boat with a tin can. “Hop in. No, the other side.”}
    -> hub
}
~ set_flag("ch4_yakov_met", true)
An old man sits on the jetty, fishing in a puddle the size of a stadium. His float is made from a bullet.
“That’s it for dry land. After this it’s the Backwater. I’m Yakov. I take folks I don’t mind losing to places that aren’t so bad. The way back costs more.”
“The doctor lives on stilts, see the lights. The dome past the reeds, that’s the station. Stay out of the reeds: that’s where Reed is.”
-> hub

= hub
+ {quest_status("ch4_side_ferry") == "none"} [Does your boat run?]
    “It did. Motor rotted, I pole it now. Got arms like oars. Bring me three cans of fuel and I’ll fit an old diesel off a barge. Or get somebody handy to rebuild the motor.”
    ~ start_quest("ch4_side_ferry")
    ~ set_flag("reveal_ch4_reed_maze", true)
    “The pirates in the reeds have cans. They took them without asking, so you take them without asking. Get me running and I’ll tell you a story.”
    -> hub
+ {quest_status("ch4_side_ferry") == "active" && not get_flag("ch4_motor_fixed")} [Let me look at the motor. #check: repair 60]
    { check("repair", 60):
        There’s a crab living in the motor. You evict the crab, clean the plugs, and the motor coughs like it’s alive.
        ~ set_flag("ch4_motor_fixed", true)
        “Look at that. Thirty years I’ve been blaming the piston, and it was a crab.”
      - else:
        You take off the cover and look inside, and something inside looks back. The cover goes back on.
    }
    -> hub
* {quest_status("ch4_side_ferry") == "completed"} [You promised me a story.]
    -> boat
* {get_flag("ch3_gus_fate") == "exiled"} [Who’s that under your tarp?]
    “Nobody.” The tarp whispers: “One twelve, then lever down. Pump room code. Only I never said it, and I’m not here.”
    ~ set_flag("ch4_gus_code", true)
    “It’s Goose,” Yakov gives in. “Ran off from the Hook. Rows badly, but he mopes quietly.”
    -> hub
+ {get_flag("ch3_rust_ally") && get_flag("ch4_pump_deal") == 0} [Get word to Vera: Zaton needs pumps.]
    “The Rust? Here?” Yakov chews his lip. “I’ll pass it on. She’ll bring them. She always does, and then she sends the bill.”
    ~ set_flag("ch4_pump_deal", "rust")
    ~ set_flag("reveal_ch4_zaton_station", true)
    “The barge will wait by the dome. Shout to it from the airlock.”
    -> hub
+ {has_item("ch4_zaton_core")} [I have a parcel for Dorn, at the Order.]
    -> core
* [Any fish in here?]
    “There is. One. Every evening I catch it and let it go. Neither of us wants it to end.”
    -> hub
+ [What are you selling?]
    ~ start_trade("ch4_ferryman_yakov")
    “Whatever the water shares.”
    -> END
+ [So long. #exit]
    “Don’t drown.”
    -> END

= boat
Yakov takes a long time lighting a pipe with nothing in it.
“Twenty winters back, it was. Night, fog. A boat pulls up, and in it a man with a radio and a baby in a blanket. Government blanket, with a Zaton tag. The man says: to the shore, and you never saw me.”
“The baby didn’t cry. It watched. And the radio was singing to it, in a woman’s voice, real soft. I’m rowing and thinking: who am I helping here, a thief or a father? Still thinking.”
~ set_flag("clue_heir_cradle", true)
“The man’d be old by now. Had a funny jacket. Made out of a tire.”
-> hub

= core
Yakov looks at the cylinder in your hands. It’s still warm.
“That’s from the dome.” He isn’t asking. “The Order pays six hundred, I hear. Their man’s been waiting on the far bank two days. Give it here. I’ll take it. And then don’t come around for a good while, all right?”
+ [Hand over the core. Six hundred tokens.]
    ~ take_item("ch4_zaton_core", 1)
    ~ give_money(600)
    ~ set_flag("ch4_core_sold", true)
    He pushes off from the jetty with his pole and doesn’t look back once.
    -> END
+ [I’ll keep it for now.]
    “Well, keep warm.”
    -> hub

=== ch4_guest_gus ===
# speaker: Goose
# portrait: ch3_dockmaster_gus
Goose sits under the tarp, hugging an oar and flinching at every splash.
{ get_flag("ch4_gus_code"):
    “I’ve told you everything! One twelve, lever down. I’m all out of secrets.”
  - else:
    “Quiet! If the Hook finds out I’m alive, they’ll count me and write me off. Listen, the pumps in Zaton were put in by our contractor. Code’s one twelve, then lever down. It’s no use to me now.”
    ~ set_flag("ch4_gus_code", true)
}
+ [Sit tight. #exit]
    “I’m sitting. I’m sitting very well.”
    -> END

// -- Reed, boss of the marsh pirates -------------------------------

=== ch4_pirate_reed ===
# speaker: Reed
# portrait: ch4_pirate_reed
~ ch4_begin()
{ get_flag("ch4_captives") == "hired":
    “Ferryman Reed at your service! Company uniform, my own conscience.” He’s wearing Yakov’s vest, which is too small for him.
    -> trade_hub
}
{ get_flag("ch4_captives") == "beaten":
    Reed is sitting on a barrel with his head bandaged. “I’m retired. You wouldn’t hit a pensioner.”
    -> trade_hub
}
{ get_flag("ch4_pirates_beaten"):
    -> surrender
}
{ get_flag("ch4_reed_fight"):
    “Boys! {g("He’s", "She’s")} still here!” Reed hides behind the cage. His people are in the reeds, somewhere close.
    + [The boys first, then you. #exit]
        (Break Reed’s gang: four of them, deep in the maze.)
        -> END
}
{ get_flag("ch4_reed_met"):
    “Ah, the business {g("man", "woman")} returns.” Reed is gnawing a frog’s leg. “Well?”
  - else:
    ~ set_flag("ch4_reed_met", true)
    On a raft, under an awning made from a road sign, sits a man as long and thin as a fishing rod, eating a frog with a knife and fork. Behind him is a cage. In the cage, six people in hospital gowns are playing a word game.
    “Sit, since you made it. I’m Reed. This is my swamp, and that’s my stock. I’m full right now, so talk before I get hungry.”
}
-> hub

= hub
+ {get_flag("ch4_captives") == 0} [Buy the captives: three hundred tokens.]
    { money() >= 300:
        ~ take_money(300)
        “For six? I’m practically giving them away, but they refuse to lose to me at word games.” The cage opens.
        ~ set_flag("ch4_captives", "bought")
        ~ add_rep("woken", 10)
      - else:
        “Three hundred, I said. Out loud. Come back with money.”
    }
    -> hub
+ {get_flag("ch4_captives") == 0} [As a ferryman you’d earn more and live to be old. #check: speech 70 #lock]
    -> hire
+ {get_flag("ch4_pump_deal") == 0} [I need diesel pumps. Four hundred tokens.]
    { money() >= 400:
        ~ take_money(400)
        “Pumps? I have two. They used to be the Rust’s, now they’re mine. I’ll float them to the dome. Shout from the airlock.”
        ~ set_flag("ch4_pump_deal", "reed")
        ~ set_flag("reveal_ch4_zaton_station", true)
      - else:
        “Four hundred! I barely managed to steal them myself.”
    }
    -> hub
+ {get_flag("ch4_captives") == 0} [Open the cage, or I’ll open it with you.]
    “Now I’m hungry,” Reed says with regret, and whistles. The reeds stir all around. The plant kind.
    ~ set_flag("ch4_reed_fight", true)
    (Four pirates deep in the maze. Beat them and come back to their boss.)
    -> END
+ [Leave. #exit]
    “Drop by if you’ve got something to sell. Or someone.”
    -> END

= hire
You tell him about Yakov, about the stilts, about how there’ll soon be a lot of Woken and all of them will need the far bank. Every day. For money.
Reed stops chewing. You can watch him multiply.
“So they’ll come to me on their own. And pay. And I don’t have to feed them?” He gets up and unlocks the cage. “I’ve been in the wrong business my whole life.”
~ set_flag("ch4_captives", "hired")
~ add_rep("woken", 10)
~ add_rep("settlers", 5)
-> hub

= surrender
Reed stands with his hands up, a fork in one of them.
“All right. I get it. You’re {g("a serious man", "a serious woman")}. The cage isn’t locked, the latch broke this morning, they’re just finishing their game.”
~ set_flag("ch4_captives", "beaten")
~ add_rep("woken", 10)
~ give_item("ch4_fuel_can", 2)
“Take the cans too. Just don’t hit me.”
-> trade_hub

= trade_hub
+ {get_flag("ch4_pump_deal") == 0} [I need your diesel pumps.]
    { get_flag("ch4_captives") == "beaten":
        “Take them! I’ll float them to the dome. For free. I do everything for free now.”
      - else:
        “For the station? There’ll be people to ferry out of there. Call it an investment.” He’s already untying the raft.
    }
    ~ set_flag("ch4_pump_deal", "reed")
    ~ set_flag("reveal_ch4_zaton_station", true)
    -> trade_hub
+ [So long. #exit]
    -> END

// -- Villagers -----------------------------------------------------

=== ch4_woken ===
{ npc_id:
  - "ch4_woken_lida": A woman in a hospital gown clicks an imaginary switch, and is surprised every time that it’s light.
  - "ch4_woken_arkady": An old man in pajamas holds a newspaper. It’s forty years old and he’s reading it as today’s.
  - else: One of the Woken nods politely and forgets about you.
}
-> hub

= hub
* [What do you remember?]
    { npc_id:
      - "ch4_woken_lida": “That I left the kitchen light on. My husband was grumbling. Then a siren, a bus, a line. And for forty years I kept wondering in my sleep whether he turned it off.”
      - "ch4_woken_arkady": “The weather forecast. They promised clear skies. I’m still annoyed, you know.”
      - else: “I remember being tired.”
    }
    -> hub
* [What did you dream about?]
    { npc_id:
      - "ch4_woken_lida": “That I was talking into a big pipe and everyone could hear me, everyone. And I was calling them home. A nice dream. Only the words weren’t mine.”
      - "ch4_woken_arkady": “Numbers. I’m an accountant, I always dream in numbers. But this time someone was using them.”
      - else: “Some kind of music.”
    }
    -> hub
+ [Take care of yourself. #exit]
    -> END

=== ch4_trader_fedot ===
# speaker: Fedot
# portrait: ch4_trader_fedot
Behind a counter made from a hospital nightstand stands a portly man in pajamas. A necktie has been carefully drawn on the pajamas.
“Before all this I was the manager of a department store. I still am. The store has shrunk a little.”
+ [Show me what you’ve got.]
    ~ start_trade("ch4_trader_fedot")
    “I can’t give you a receipt. We’ve been out of tape since the war.”
    -> END
* [Where do your goods come from?]
    “From the bottom. The town went under with all its stock. Lida dives, I appraise. Everything’s expired, therefore nothing is.”
    -> ch4_trader_fedot
+ [Have a nice day. #exit]
    “Come again. We don’t close for lunch. We slept through it.”
    -> END
