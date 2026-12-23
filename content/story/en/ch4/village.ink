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
    {~Sabina is counting someone’s pulse and raises a finger: wait, half a minute more.|“If you’re wounded, sit down and I’ll take a look. If you aren’t, sit down anyway, my neck is tired of looking up at you.”|Sabina is washing her hands in a third basin. “Go on, I’m listening. My hands are booked until evening, but my ears are still free.”}
    -> hub
}
~ set_flag("ch4_sabina_met", true)
The village stands on stilts made of hospital beds. A woman in a washed-out lab coat shines a light in your eyes before she says hello.
“Your pupils match, that’s a good start. What year do you think it is? Wrong, but everyone here gets it wrong, so I won’t argue. I’m Doctor Sabina. I treated people before the war, then I lay down in a pod, and five years ago it broke and I woke up. Nobody else in this village woke up on schedule either.”
“There are three hundred and four more people asleep in pods like mine, at Zaton station. The pumps have stopped, the reactor is flooding, and in a week they’ll all drown without ever waking up. That’s why you’re here, isn’t it?”
-> hub

= hub
* [Who’s walking around the station?]
    “We call them the drowned, though they’re alive. Their pods opened underwater: the brain survived, but of the person in it… there isn’t much left. They don’t mean you any harm. They’ve been cold for forty years, so they grab at anything warm.”
    “If you can, don’t kill them. Use something blunt, or your fist, on the head, once, and politely. They’ll lie there a while and get up again, and later I’ll try to treat them. I can use every one of them alive.”
    -> hub
* [What clogged the pumps?]
    “The Brood. That’s our name for a leech that has been eating for forty years with nobody to stop it growing. It has nested in the reactor and it drinks through the pipes, which is why the pumps choked. But it’s afraid of fire: it jumped back from my blowtorch like a cat.”
    -> hub
+ [How do I get in?]
    “There are three ways. Through the main airlock, if you’re ready to fight. Through the drowned vents, if you can hold your breath for a long time. And there’s a speaker by the entrance that the station talks through. She’s like an old lady who mixes up the years, but if you win her over, she’ll open the door herself.”
    { get_flag("ch4_wake_agreed"):
        “Or let me in. I’ll gather my orderlies, meet you at the airlock, and we’ll go through together. The drowned still listen to me.”
    }
    “And ask Yakov at the ferry: through him you can find people who own diesel pumps. The pumps are good. I wouldn’t say the same for the people.”
    -> hub
+ {not get_flag("ch4_wake_agreed")} [Can they be woken?]
    -> wake
* {get_flag("clue_choir_minds")} [The sleepers are the Choir. The Voice thinks with their heads.]
    -> choir
* {get_flag("ch4_brood_dead")} [The Brood is dead.]
    “I know. It screamed so loudly in the pipes that the whole village heard.” Sabina folds her hands as if before surgery. “Now help me bury the drowned who didn’t survive that fight. They deserve to lie under their own names, at least, and the names are all there on their tags.”
    You dig until evening. There are more tags than you thought.
    ~ add_rep("woken", 5)
    -> hub
+ {quest_status("ch4_side_reed_king") == "none"} [Is everyone accounted for? Your people look spooked.]
    “No, six are missing. There’s a pirate in the reed maze, and Reed is what they call him, too. My people go out for water, and he catches them and sells them to the Rust as laborers. They suit him perfectly: they’re healthy, they don’t argue, and nobody will come looking, because on paper they’ve been asleep for forty years.”
    ~ set_flag("reveal_ch4_reed_maze", true)
    ~ start_quest("ch4_side_reed_king")
    “I don’t care whether you get them back with money, with talk, or with a fight. No, that’s a lie, I do care. But you’re the one who has to go in there, so you’re the one who chooses.”
    -> hub
+ {get_flag("ch4_captives") != 0 && quest_status("ch4_side_reed_king") == "active"} [Did the six come back?]
    “All six are back, thank you. One of them asked right away if he could return to his pod, because it was quieter in there. I told him we’d discuss it tomorrow.” She smiles for the first time.
    ~ complete_objective("ch4_side_reed_king", "report")
    -> hub
+ [I need medicine.]
    ~ start_trade("ch4_doctor_sabina")
    “First show me your tokens, then your tongue. In that order, please: I have very little medicine and a whole village of patients.”
    -> END
+ [See you. #exit]
    “Drink only boiled water. And don’t you dare fall asleep anywhere wet: three hundred people around here already have.”
    -> END

= wake
“They can, and I’ve worked out how. They have to be warmed slowly, one degree a minute, in batches of twenty, with somebody watching the pulse the whole time. But the pumps have to run first, or the hall will flood before we’re done.”
“And you should know the price. Anyone who has slept more than thirty years doesn’t get their memory back. I don’t remember my own husband. I only know that I had one, because there’s still a ring mark on my finger.”
~ set_flag("clue_wake_cost", true)
+ [Get ready. I’ll open the door for you.]
    “Then I’ll get my orderlies and follow you. We’ll meet at the station airlock: you open the door, and from there I know what to do.” She’s already packing her bag, and her hands don’t shake at all.
    ~ set_flag("ch4_wake_agreed", true)
    -> hub
+ [I need to think.]
    “Think it over, that’s the right thing to do. Just remember that you have a week for it, and so do the people sleeping under the water.”
    -> hub

= choir
Sabina sits down. Her coat soaks through on the wet plank at once, but she doesn’t notice.
“So the Voice thinks with our heads while we sleep. That means when I woke up five years ago, it lost one three-hundredth of this station’s wits, and I never even knew something was being taken from me.”
“I wanted to wake everyone, you know, at all forty stations. So I was planning to kill it, and I called that medicine.” She is silent for a long time. “I still want to. Only now I know what it’s called.”
“It’s your decision. I’ll come and help whatever you choose: wake them all, or some, or no one. I ask for just one thing: don’t switch the station off with them inside. They wouldn’t survive it.”
~ add_rep("woken", 5)
-> hub

= after
{ get_flag("ch4_sleepers"):
  - "woken":
    The village has tripled and it hums. Sabina is asleep sitting up, stethoscope around her neck, and she opens one eye. “Two hundred and ninety people are alive, I counted them all myself. Now please don’t wake me. It’s the first time in forty years I’ve fallen asleep on my own, without a pod.”
  - "preserved":
    “You let them sleep, and I understand why, though I would have chosen differently. Now I walk over to the station every day and wipe the glass on the pods, so that they aren’t completely alone.” She turns back to her patient.
  - "partial":
    “Forty people woke up, and at least they wanted to, nobody decided it for them. I’ve spent my whole life working out doses, and I’m starting to think this one was right.”
  - "core_taken":
    Sabina looks through you. There are three hundred and four notches on the stilts by the entrance. “I’ll sell you medicine, because I’m a doctor and I don’t pick my patients. But nothing obliges me to make conversation with someone who switched off three hundred and four pods.”
  - else:
    Sabina nods to you without a word and goes back to her patients.
}
-> after_hub

= after_hub
+ {quest_status("ch4_side_reed_king") == "active" && get_flag("ch4_captives") != 0} [Did Reed’s six come back?]
    “All six are back, and I’ve already examined them. They’re thin and angry, but they’re in one piece.” She puts six ticks in her notebook.
    ~ complete_objective("ch4_side_reed_king", "report")
    -> after_hub
+ [I need medicine.]
    ~ start_trade("ch4_doctor_sabina")
    “Put your tokens on the table and tell me where it hurts.”
    -> END
+ [See you. #exit]
    -> END

// -- Yakov the ferryman --------------------------------------------

=== ch4_ferryman_yakov ===
# speaker: Yakov
# portrait: ch4_ferryman_yakov
~ ch4_begin()
{ get_flag("ch4_yakov_met"):
    {~Yakov spits in the water. The water takes no offense.|“Ah, you again. Did you bring me a fish? No? Then pay in ammo, I take that too.”|Yakov is bailing the boat with a tin can. “Hop in, since you’re here. No, not there, the other side, or you’ll tip us over.”}
    -> hub
}
~ set_flag("ch4_yakov_met", true)
An old man sits on the jetty, fishing in a puddle the size of a stadium. His float is made from a bullet.
“That’s it for dry land, {g("son", "dear")}, from here on it’s nothing but the Backwater. I’m Yakov, the ferryman. I’ll take you over cheap, but the way back costs more, because folks always want that one badly.”
“See those lights on stilts? That’s the village where the folks who woke up in their pods live, and a lady doctor runs it. The dome past the reeds is Zaton station, and it’s sinking. But don’t go into the reeds themselves: there’s a bandit in there, and Reed’s his name, too.”
-> hub

= hub
+ {quest_status("ch4_side_ferry") == "none"} [Does your boat run?]
    “She ran fine till the motor rotted. Now I pole her along, and my arms have turned into oars. Bring me three cans of fuel and I’ll fit the old diesel I took off a barge. Or if you’re handy, rebuild the motor for me and never mind the cans.”
    ~ start_quest("ch4_side_ferry")
    ~ set_flag("reveal_ch4_reed_maze", true)
    “The pirates in the reed maze have cans. They took them without asking, so you go and take them without asking. And once the boat’s running, I’ll tell you a story. Twenty years I’ve been carrying it, and nobody to drop it off with.”
    -> hub
+ {quest_status("ch4_side_ferry") == "active" && not get_flag("ch4_motor_fixed")} [Let me look at the motor. #check: repair 60]
    { check("repair", 60):
        There’s a crab living in the motor. You evict the crab, clean the plugs, and the motor coughs like it’s alive.
        ~ set_flag("ch4_motor_fixed", true)
        “Well, look at that, she started! Thirty years I’ve been blaming the piston and calling it every name I know, and it was a crab all along.”
      - else:
        You take off the cover and look inside, and something inside looks back. The cover goes back on.
    }
    -> hub
* {quest_status("ch4_side_ferry") == "completed"} [You promised me a story.]
    -> boat
* {get_flag("ch3_gus_fate") == "exiled"} [Who’s that under your tarp?]
    “Nobody’s there, that’s fish drying,” says Yakov. The tarp whispers: “If you’re going to the station, remember the pump room code: one twelve, then lever down. It’ll make the pumps easier to start. Only I never said it, and I’m not here.”
    ~ set_flag("ch4_gus_code", true)
    “All right, it’s Goose, the dockmaster,” Yakov gives in. “He ran off from the Hook, so he’s hiding with me. He rows badly, but he mopes quietly and doesn’t scare the fish.”
    -> hub
+ {get_flag("ch3_rust_ally") && get_flag("ch4_pump_deal") == 0} [Get word to Vera: Zaton needs pumps.]
    “You want the Rust to come here on a barge? By invitation, even?” Yakov chews his lip. “All right, I’ll pass it on. Vera will bring the pumps, she keeps her word. Only afterward she’ll send the bill too, so you remember that.”
    ~ set_flag("ch4_pump_deal", "rust")
    ~ set_flag("reveal_ch4_zaton_station", true)
    “The barge will sit by the station dome and wait. When you get to the airlock, give it a signal and they’ll hook everything up.”
    -> hub
+ {has_item("ch4_zaton_core")} [I have a parcel for Dorn, at the Order.]
    -> core
* [Any fish in here?]
    “There is, but only the one. Every evening I catch it and let it go, and in the morning it’s back again. If we ever lost each other, neither of us would have anyone left to talk to.”
    -> hub
+ [What are you selling?]
    ~ start_trade("ch4_ferryman_yakov")
    “I sell whatever the water’s willing to share. If it floated up, it’s for sale, and no complaints about the smell.”
    -> END
+ [So long. #exit]
    “So long. Stick to the jetty and try not to drown, I’ve had my swim for today.”
    -> END

= boat
Yakov takes a long time lighting a pipe with nothing in it.
“This was twenty winters back, at night, in a fog. A boat pulls up, and in it there’s a man with a radio and a baby in a blanket. It was a government blanket, with a Zaton tag on it. He climbs over to me and says: take us to the shore, and forget you ever saw me.”
“The baby didn’t cry, it only watched. And all the way across the radio sang it a lullaby, real soft, in a woman’s voice. I’m rowing and thinking: who am I helping here, a thief who stole a child or a father who’s saving one? Twenty years on, and I still haven’t made up my mind.”
~ set_flag("clue_heir_cradle", true)
“He’d be an old man by now, I reckon. But I remember his jacket, because it was a funny one: sewn out of a car tire.”
-> hub

= core
Yakov looks at the cylinder in your hands. It’s still warm.
“That’s from the dome where the people were sleeping.” He isn’t asking. “I hear the Order pays six hundred tokens for one of these, and their man’s been waiting on the far bank two days. Give it here and I’ll take it over, and you’ll get your money now. Only don’t come around for a good while after, all right? It’ll be hard for me to look at you.”
+ [Hand over the core. Six hundred tokens.]
    ~ take_item("ch4_zaton_core", 1)
    ~ give_money(600)
    ~ set_flag("ch4_core_sold", true)
    He hands you the money, pushes off from the jetty with his pole and doesn’t look back once.
    -> END
+ [I’ll keep it for now.]
    “Well, hang on to it and keep warm while it lasts. If you change your mind, I’m here.”
    -> hub

=== ch4_guest_gus ===
# speaker: Goose
# portrait: ch3_dockmaster_gus
Goose sits under the tarp, hugging an oar and flinching at every splash.
{ get_flag("ch4_gus_code"):
    “I’ve told you everything already! The station’s pump room code is one twelve, then lever down. I’m out of secrets, word of honor, I left the rest of them at the Hook.”
  - else:
    “Keep it down! If the Hook finds out I’m alive, they’ll enter me in the ledger and write me off on the same line. Listen, I can be useful: our contractor put in the pumps at Zaton station, and I remember the code. Punch in one twelve, then pull the lever down, and they’ll be easier to fix. It’s no use to me now.”
    ~ set_flag("ch4_gus_code", true)
}
+ [Sit tight. #exit]
    “I’m already sitting. I spent my whole life giving orders on a dock, and it turns out what I do best is sit under a tarp.”
    -> END

// -- Reed, boss of the marsh pirates -------------------------------

=== ch4_pirate_reed ===
# speaker: Reed
# portrait: ch4_pirate_reed
~ ch4_begin()
{ get_flag("ch4_captives") == "hired":
    “Ferryman Reed at your service! I take the doctor’s people across the swamp, I charge fair, and I don’t sell a single one of them. I’m as surprised as you are.” He’s wearing Yakov’s vest, which is too small for him.
    -> trade_hub
}
{ get_flag("ch4_captives") == "beaten":
    Reed is sitting on a barrel with his head bandaged. “I’m not a bandit anymore, I’m retired. You wouldn’t hit a pensioner, would you, and in the same spot twice?”
    -> trade_hub
}
{ get_flag("ch4_pirates_beaten"):
    -> surrender
}
{ get_flag("ch4_reed_fight"):
    “Boys, over here! {g("He’s", "She’s")} still around and coming at me again!” Reed hides behind the cage. His people are in the reeds, somewhere close.
    + [The boys first, then you. #exit]
        (Break Reed’s gang: four of them, deep in the maze.)
        -> END
}
{ get_flag("ch4_reed_met"):
    “Ah, the business {g("man", "woman")} returns.” Reed is gnawing a frog’s leg. “Have a seat and tell me what brings you: are you buying this time, or just looking again?”
  - else:
    ~ set_flag("ch4_reed_met", true)
    On a raft, under an awning made from a road sign, sits a man as long and thin as a fishing rod, eating a frog with a knife and fork. Behind him is a cage. In the cage, six people in hospital gowns are playing a word game.
    “Sit down, since you made it, not many do. I’m Reed, and this is my swamp. Those six in the cage are my stock: the Rust buys them off me as laborers. I’m full right now, and that makes me kind, so tell me what you want before I get hungry again.”
}
-> hub

= hub
+ {get_flag("ch4_captives") == 0} [Buy the captives: three hundred tokens.]
    { money() >= 300:
        ~ take_money(300)
        “Three hundred for six? I’m practically giving them away. But they cost a fortune to feed, and they refuse to lose to me at word games, which is plain disrespect.” He unlocks the cage, and the captives walk out.
        ~ set_flag("ch4_captives", "bought")
        ~ add_rep("woken", 10)
      - else:
        “I said it clearly: three hundred tokens for all six, and you haven’t got that much. Come back when you do, and I’ll open the cage.”
    }
    -> hub
+ {get_flag("ch4_captives") == 0} [As a ferryman you’d earn more and live to be old. #check: speech 70 #lock]
    -> hire
+ {get_flag("ch4_pump_deal") == 0} [I need diesel pumps. Four hundred tokens.]
    { money() >= 400:
        ~ take_money(400)
        “Diesel pumps? I have two. They used to belong to the Rust, but the Rust are careless about tying up their barges. I’ll float them over to the station dome, and you give me a signal from the airlock once you get there.”
        ~ set_flag("ch4_pump_deal", "reed")
        ~ set_flag("reveal_ch4_zaton_station", true)
      - else:
        “I’m asking four hundred for the pair, and that’s the friendly price! I barely managed to steal them, I nearly put my back out. Come back when you’ve got it.”
    }
    -> hub
+ {get_flag("ch4_captives") == 0} [Open the cage, or I’ll open it with you.]
    “There, now I’m hungry,” Reed says with regret. “And we were having such a nice time.” He whistles, and the reeds all around the raft begin to stir.
    ~ set_flag("ch4_reed_fight", true)
    (Four pirates deep in the maze. Beat them and come back to their boss.)
    -> END
+ [Leave. #exit]
    “Drop by again if you’ve got something to sell. Or someone, I take people too.”
    -> END

= hire
You tell him about Yakov and the village on stilts. You explain that soon there’ll be a lot of Woken, and every day all of them will need to get to the far bank. For money.
Reed stops chewing. You can watch him multiply.
“Hold on, let me think this through. So they’ll come to me on their own, and pay me on their own, and I don’t have to catch them or feed them?” He gets up and unlocks the cage. “Then I’ve been in the wrong business my whole life. Tell the doctor that Reed is a ferryman now.”
~ set_flag("ch4_captives", "hired")
~ add_rep("woken", 10)
~ add_rep("settlers", 5)
-> hub

= surrender
Reed stands with his hands up, a fork in one of them.
“All right, I get it, you’re {g("a serious man", "a serious woman")}, and I’m all out of boys. Take your people, the cage isn’t locked. The latch broke this morning and they could have left whenever they liked, they’re just finishing their word game.”
~ set_flag("ch4_captives", "beaten")
~ add_rep("woken", 10)
~ give_item("ch4_fuel_can", 2)
“And take two cans of fuel while you’re at it, nothing’s too good for a fine person like you. Just don’t hit me again.”
-> trade_hub

= trade_hub
+ {get_flag("ch4_pump_deal") == 0} [I need your diesel pumps.]
    { get_flag("ch4_captives") == "beaten":
        “Take both, and keep your money! I’ll float them to the station dome myself and wait for your signal at the airlock. I do everything for free now, doctor’s orders.”
      - else:
        “For the station with the sleepers? Well, somebody will have to ferry them across the swamp afterward, and that’ll be me. Take the pumps for nothing, call it an investment. I’ll bring them to the dome, and you signal me from the airlock.” He’s already untying the raft.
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
  - "ch4_woken_arkady": An old man in pajamas holds a newspaper. It’s forty years old, but he’s reading it as today’s.
  - else: One of the Woken nods politely and forgets about you at once.
}
-> hub

= hub
* [What do you remember?]
    { npc_id:
      - "ch4_woken_lida": “I remember leaving the kitchen light on, and my husband grumbling about it. Then there was a siren, a bus, and a long line for the pods. And for all those forty years I kept wondering in my sleep whether he ever turned it off.”
      - "ch4_woken_arkady": “The last thing I remember is the forecast for the next day. They promised clear skies and no rain. Then I woke up and looked out the window, and I’m still annoyed with them, you know.”
      - else: “Hardly anything. I only remember that I was very tired, and how glad I was when they let me lie down.”
    }
    -> hub
* [What did you dream about?]
    { npc_id:
      - "ch4_woken_lida": “I dreamed I was talking into a big pipe and everyone in the world could hear me. I was calling them home, and they came. It was a nice dream, a kind one, only the words in it weren’t mine, as if somebody was prompting me.”
      - "ch4_woken_arkady": “I dreamed about numbers. I’m an accountant, I’ve always dreamed about numbers, so that’s no surprise. But this time I kept adding and adding, and every time somebody came and took the result away.”
      - else: “I dreamed about some kind of music. An old lady kept singing the same song and losing her place.”
    }
    -> hub
+ [Take care of yourself. #exit]
    -> END

=== ch4_trader_fedot ===
# speaker: Fedot
# portrait: ch4_trader_fedot
Behind a counter made from a hospital nightstand stands a portly man in pajamas. A necktie has been carefully drawn on the pajamas.
“Welcome! Before the war I was the manager of a department store with four floors. I’m still the manager, only now the whole store fits in one nightstand.”
+ [Show me what you’ve got.]
    ~ start_trade("ch4_trader_fedot")
    “Take your time and choose. I can’t give you a receipt, though: we ran out of register tape during the war, and there hasn’t been a delivery since.”
    -> END
* [Where do your goods come from?]
    “From the bottom. The town went under together with my store and everything in it. Lida dives for the goods, and I set the prices. Everything passed its sell-by date at once, so let’s agree that nothing did.”
    -> ch4_trader_fedot
+ [Have a nice day. #exit]
    “Come again, we don’t close for lunch. After forty years asleep, we’ve had all our breaks in advance.”
    -> END
