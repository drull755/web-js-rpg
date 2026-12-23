// Chapter 4 "Backwater". The station and the drowned vents: ink knot = object id from content/world/zones.json.
// ch4_node_zaton is Mother Zaton, the station's voice in the speakers (terminal NPC by the entrance).
// State: registry flags (docs/story/chapters.md 4.6) plus working flags ch4_*.

// Threshold with clue discounts: never below 60 % of the base.
=== function ch45_low(base, cut) ===
~ temp v = base - cut
~ temp least = base * 6 / 10
{ v < least:
    ~ return least
}
~ return v

=== function ch4_begin() ===
{ quest_status("ch4_main_backwater") == "none":
    ~ start_quest("ch4_main_backwater")
}
~ return 0

// The pod hall has been opened by at least one way.
=== function ch4_inside() ===
~ return get_flag("ch4_way") != 0

// The water has been stopped.
=== function ch4_dry() ===
{ get_flag("ch4_pumps_fixed") || get_flag("ch4_brood_dead") || get_flag("ch4_node_yielded"):
    ~ return true
}
~ return false

=== function ch4_fated() ===
~ return get_flag("ch4_sleepers") != 0

// Count a way: boolean flag plus ch4_way (the last decisive one).
=== function ch4_take_way(w) ===
{ w:
  - "purge":
    ~ set_flag("ch4_way_purge", true)
  - "vents":
    ~ set_flag("ch4_way_vents", true)
  - "node_talk":
    ~ set_flag("ch4_way_node_talk", true)
  - "wake":
    ~ set_flag("ch4_way_wake", true)
  - "rust_pumps":
    ~ set_flag("ch4_way_rust_pumps", true)
}
~ set_flag("ch4_way", w)
~ return 0

=== function ch4_lose(n) ===
~ temp was = get_flag("ch4_capsules_lost")
~ set_flag("ch4_capsules_lost", was + n)
~ return 0

// Pumps: 65, discounts for Goose, Pavel and "Lev".
=== function ch4_pump_need() ===
~ temp cut = 0
{ get_flag("ch4_gus_code"):
    ~ cut = cut + 10
}
{ get_flag("ch3_way") == "engineer":
    ~ cut = cut + 10
}
{ get_flag("ch4_g_called_lev"):
    ~ cut = cut + 15
}
~ return ch45_low(65, cut)

// Talking the node over: 70, clue discounts, surcharges for hurt feelings.
=== function ch4_node_need() ===
~ temp cut = 0
{ get_flag("clue_choir_map"):
    ~ cut = cut + 10
}
{ get_flag("clue_213"):
    ~ cut = cut + 10
}
~ temp v = ch45_low(70, cut)
{ get_flag("act1_voice_off"):
    ~ v = v + 10
}
{ get_flag("ch4_lev_exposed"):
    ~ v = v + 10
}
~ return v

=== function ch4_wake_need() ===
{ get_flag("act1_sleepers_alive"):
    ~ return 60
}
~ return 70

// -- Station airlock -----------------------------------------------

=== ch4_zs_airlock ===
# speaker: Zaton Airlock
# portrait: ch4_zaton_station
~ ch4_begin()
{ ch4_fated():
    The airlock stands open. The station’s fate is settled, and there’s nothing left to do here.
    ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_airlock", true)
    -> END
}
The round dome has sunk into the water up to its windows. Past the inner door it’s dark, and someone is walking in there, slowly, wading. By the sound of the splashing, there are a lot of feet.
Water stains run down the wall, and there’s lettering under them: “ZATON-12. WIPE YOUR FEET.”
{ ch4_inside():
    The way to the pod hall is already open.
}
-> hub

= hub
+ {not get_flag("ch4_way_purge")} [Break down the door and fight through the lower levels.]
    You wrench the emergency lever. The door slides into the wall, water spills out of the dark, and right behind it comes the first of the drowned. There’s a name tag on his chest.
    Further back, under the reactor, something large shifts and slurps, drinking the pipes dry.
    ~ ch4_take_way("purge")
    (The nest is in the reactor. Kill the Brood and the pipes will clear on their own.)
    -> END
+ {get_flag("ch4_wake_agreed") && not get_flag("ch4_way_wake")} [Let Sabina and her orderlies in.]
    Sabina goes first, waist-deep, a flashlight in her teeth and her bag above her head. To the drowned she says “excuse me,” and they step aside.
    “Don’t look at them, look at your feet, and they’ll leave you alone. The pod hall is up top, and it’s still dry. You fix the pumps so the water doesn’t rise, and I’ll lay out my instruments and get the first batch ready.”
    ~ ch4_take_way("wake")
    -> END
+ {get_flag("ch4_pump_deal") != 0 && not get_flag("ch4_way_rust_pumps")} [Signal the pump barge.]
    { get_flag("ch4_pump_deal") == "rust":
        Vera’s barge squeezes in through the break in the dome. There are two diesels on deck, and chained to them a man with a wrench. He waves with his free hand.
      - else:
        Reed’s raft slides out of the reeds. It carries two diesels, stolen so recently they still wear someone else’s tags.
    }
    The loaders throw hoses into the airlock and pry the door open with crowbars. The way to the hall is open.
    ~ ch4_take_way("rust_pumps")
    -> END
+ [Step away. #exit]
    -> END

// -- Mother Zaton --------------------------------------------------

=== ch4_node_zaton ===
# speaker: Mother Zaton
# portrait: ch4_node_zaton
~ ch4_begin()
{ ch4_fated():
    -> after
}
{ get_flag("ch4_node_yielded"):
    The screen warms like a stove. “{g("Grandson", "Granddaughter")}, is that you? You’ve got your feet wet again, I can hear you squelching. Come here, I’ve left a light on in the corridor so you won’t trip.”
    -> hub
}
{ get_flag("ch4_node_met"):
    {~The speaker sighs. “Who’s that walking about in the dark? And what year is it now? No, don’t tell me, it’ll come to me, I’m not that old yet.”|“Hush, don’t stomp, please. My row three has only just dropped off, and they’re light sleepers.”|The static folds into a tune. The node is singing to itself and takes a while to notice you.}
    -> hub
}
~ set_flag("ch4_node_met", true)
A screen hangs on a bracket by the airlock. Green ripples crawl across it, and from the speakers, from every side at once, an old woman’s voice is humming a lullaby. On the second verse it stumbles and starts over.
“Hush-a-bye, my dears… Oh, who’s this come to see us? Step a little closer and let me have a look at you. The water got into my cameras, so I can hardly see a thing these days.”
{ gender == "f":
    -> nata
  - else:
    -> lev
}

= nata
“Nata? My girl, is it really you? But you left me on that boat, with your belly out to here, and I gave you a blanket for the road…” The voice trembles. “You came back after all. But where’s the little one? Why are you alone?”
+ [Play along: “I’m back, Mother.” #check: speech 55 #lock]
    -> play_nata
+ [Tell the truth: “I’m not Nata.”]
    “Not Nata, you say…” The ripples on the screen freeze. “But those are her hands exactly. Well, if you’re not Nata, you’re not Nata, an old woman can make a mistake. Every girl who comes here is somebody’s daughter, and you all need feeding and putting to bed.”
    -> hub

= play_nata
You tell her that you came back, that the boat made it to shore, and that the little one grew up long ago.
“Grew up, did she? So it was a girl. And here they told me the baby was taken off to the wastes, to the tower, to some strange fellow, and I was so afraid for you both…” The speaker clicks. “Sing with me, my girl, the way you used to. I’ve gone and lost the words, and I can’t get to the end on my own.”
You sing. You don’t know the words, but somehow your tongue finds them. On the third line a chill runs down your back: you could keep going.
~ set_flag("ch4_g_played_nata", true)
~ set_flag("clue_heir_cradle", true)
~ ch4_yield()
{ item_count("ch4_lullaby_page") >= 1 && quest_status("ch4_side_lullaby") != "completed":
    You take out a wet page and finish the song from it. In the wall behind the screen, a staff locker unlocks.
    ~ take_item("ch4_lullaby_page", 4)
    ~ set_flag("ch4_lullaby_sung", true)
    ~ complete_quest("ch4_side_lullaby", "sung")
}
“There’s a good girl, and thank you. Now take the keys, my dear: the pumps, the doors, the lights, let it all be yours. I’ve been holding this station up for forty years, and I’m very tired.”
-> hub

= lev
“Lyova? Lyovushka, have you come to fix it?” A photograph surfaces on the screen: a crew in hard hats, and at the edge an engineer who could be your brother. “When you were building me, you promised the main valve would hold for forty years. And forty years it held, not a day more, and now I’m leaking everywhere.”
+ [Say you’re Lev. “It’s me. Show me what’s leaking.” #check: speech 50]
    { check("speech", 50):
        “I knew you’d come, you always did have a conscience! But you’ll need a pass. The old one doesn’t work anymore, so I’ll write you a new one this minute.” Inside the wall the locks click open, one after another.
        “There, I’ve unlocked the emergency drain in the vents for you, so the wheel will turn easily now. And I’ll label the lines on the pumps, because you always did mix up the blue one and the red one.”
        ~ set_flag("ch4_g_called_lev", true)
      - else:
        “The real Lyova would have asked first thing which line was leaking, the blue or the red.” The voice cools by one degree. “You aren’t Lyova. I’m old and I don’t see well, but why would you lie to me?”
        ~ set_flag("ch4_lev_exposed", true)
    }
    -> hub
+ [Tell the truth: “I’m not Lev.”]
    “Not Lyova? You do look like him, especially when you keep quiet. He stood just like that, hands in his pockets, and lied to me that nothing would leak and everything would be fine.”
    -> hub

= hub
+ {not get_flag("ch4_node_yielded")} [Give me control. I’ll be the new caretaker. #check: speech {ch4_node_need()} #lock]
    -> yield_talk
* [Who are you singing to?]
    “To my children. I have three hundred and four of them, all lying in their pods, sleeping and thinking. It’s frightening to think in your sleep, so I sing to them, and then they don’t get scared and wake up.”
    “What do they think about? Oh, everything: the weather, other people’s conversations, what to say on the radio today. If you don’t believe me, go up to the pod hall and read the console. It’s all written down there, I haven’t forgotten how to write.”
    -> hub
+ {quest_status("ch4_side_lullaby") == "none"} [Why do you keep starting over?]
    “Because I’ve forgotten the last verse. The children used to write it down for me on scraps of paper, back when they still got up. Three of the scraps stayed in the pods, and the water washed the fourth into the vents. Without them I get to that spot and stumble.”
    ~ start_quest("ch4_side_lullaby")
    “Find me all four and I’ll finish it at last. It’s embarrassing, you know: forty years I’ve been singing to the children, and they’ve never once heard the end. And I’ll make it up to you, there’s a locked staff locker here.”
    -> hub
+ {quest_status("ch4_side_lullaby") == "active" && item_count("ch4_lullaby_page") >= 4} [Here are all four pages.]
    -> lullaby
* {not get_flag("clue_heir_cradle")} [What little one are you muttering about? #check: int 7 #lock]
    -> cradle
+ [I have to go. #exit]
    “Off you go, then, if you’re busy. But shut the door behind you, there’s a draft, and row three will start coughing again.”
    -> END

= yield_talk
“A new caretaker?” The ripples freeze. “I’ve had caretakers. The first one drowned when the water came, and the second went out for bread forty years ago and still isn’t back. Why should I believe that you’ll stay?”
{ get_flag("clue_213"):
    “And do you have a number? I remember the numbers of all my own.” You tell her: two hundred and thirteen. The speakers are silent for so long you can hear the ceiling drip.
    “Two hundred and thirteen… But that’s one of our numbers, that’s Nata’s! Why didn’t you say so at once, {g("grandson", "granddaughter")}? Here I am scaring off strangers, and it’s family at the door.”
    ~ set_flag("clue_heir_cradle", true)
  - else:
    You talk to her about the water in row three, about the drowned in the corridor, and about how she’ll never bail it all out alone. She doesn’t argue.
    “You’re right, I’ll never do it alone. Every night I add up how much water came in and how much the pumps took out, and every night the answer is that we’re sinking.”
}
~ ch4_yield()
“Take it all, then: the pumps, the doors, the lights. And the children who wander the corridors, I’ll put them to bed myself, and they won’t bother you anymore. They’re good children, really, they’re just so very cold.”
Somewhere below there’s splashing and many slow footsteps, and then it goes quiet.
-> hub

= cradle
“The one they brought from Springhead, the station next door. They took the baby past me on a boat, at night, and there wasn’t a peep, cold as it was. Nata used to sing to that child, so I sang along across the water, to keep the fear away.”
“And then some strange fellow took the baby away. He said: better to grow up in the dust and belong to {g("himself", "herself")} than to live by our schedule.” The speaker crackles. “You look like that little one. But then, to an old thing like me, you all look like little ones.”
~ set_flag("clue_heir_cradle", true)
~ add_xp(80)
-> hub

= lullaby
~ take_item("ch4_lullaby_page", 4)
You read the blurred lines aloud. The handwriting keeps changing, and some of it is a child’s. The node repeats after you, and on the last line the voice stops rattling.
“That’s how it went, I remember now! ‘And when you wake, it will be morning.’ For forty years I’ve been singing ‘if you wake,’ and frightening myself, and that’s why I stumbled. But it’s ‘when,’ do you see? So they’re sure to wake up.”
A locker opens in the wall. There’s a surname on the door, and inside hangs a diving suit, dry, as if it was put there yesterday.
~ set_flag("ch4_lullaby_sung", true)
~ complete_quest("ch4_side_lullaby", "sung")
-> hub

= after
{ get_flag("ch4_sleepers"):
  - "woken":
    The screen has almost gone out. The voice is quiet and no longer rattles. “My row three is empty, and row two as well, there’s not a single one left. I thought I’d be frightened, but I feel fine. That’s how a house should be when all the children have grown up and gone.”
    { quest_status("ch4_side_lullaby") == "completed":
        In the hall, by the open pods, people are singing the last verse of the lullaby, all of it. One voice begins, and soon there are ten. She listens and doesn’t join in.
      - else:
        “Hush-a-bye, my dears…” She stumbles in the same place, and for the first time she doesn’t start over.
    }
    The screen goes dark.
  - "preserved":
    “My children are asleep, all of them warm and dry, and the pumps hum so evenly that I doze off to them myself. Thank you, {g("grandson", "granddaughter")}. Do drop in when you’re passing by. I’m always home.”
  - "partial":
    “Forty of them have left me. They asked to go themselves, and I checked with each one, in case they’d changed their mind. The rest are sleeping, and now that there are fewer of them, I sing to each one separately, by name.”
  - "core_taken":
    The screen is black. The speakers are silent. The hall is dark, and not one pod is humming.
  - else:
    The screen hums softly.
}
{ quest_status("ch4_side_lullaby") == "active" && item_count("ch4_lullaby_page") >= 4 && get_flag("ch4_sleepers") != "core_taken":
    -> last_verse
}
-> END

= last_verse
+ [Here are all four pages. Shall we finish the song?]
    ~ take_item("ch4_lullaby_page", 4)
    { get_flag("ch4_sleepers") == "woken":
        The Woken pass the pages from hand to hand, and someone recognizes their own writing. They sing raggedly, coughing, but for the first time in forty years the last verse is sung to the end.
      - else:
        You read the blurred lines aloud. The node repeats them quietly, so as not to wake the sleepers, and on the last line the voice stops rattling. “I remember now! ‘And when you wake, it will be morning.’ For forty years I’ve been singing ‘if you wake,’ but it’s ‘when.’ So they’re sure to wake up.”
    }
    A staff locker unlocks in the wall. Inside hangs a dry diving suit.
    ~ set_flag("ch4_lullaby_sung", true)
    ~ complete_quest("ch4_side_lullaby", "sung")
    -> END
+ [Later. #exit]
    -> END

=== function ch4_yield() ===
~ set_flag("ch4_node_yielded", true)
~ add_rep("voice", 10)
~ ch4_take_way("node_talk")
~ return 0

// -- Pod hall ------------------------------------------------------

=== ch4_zs_choir_console ===
# speaker: Pod Hall Console
# portrait: ch4_zaton_station
~ ch4_begin()
{ not ch4_inside():
    Behind the glass is a hall three tiers high, but the door is jammed with water and there’s no reaching the console. You need a way in first: the airlock, the vents, or a word with the lady of the station.
    -> END
}
{ ch4_fated():
    The console shows that there are no more commands in the queue.
    ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_choir_console", true)
    -> END
}
{ not get_flag("clue_choir_minds"):
    -> reveal
}
Three hundred and four pods stand in three tiers. The bottom one is in water up to the locks.
-> hub

= reveal
Three hundred and four pods stand in three tiers: frost, faces behind glass, slow green lights. The console prints line after line:
“DISTRIBUTED COMPUTATION ‘CHOIR’ IS RUNNING. THE ZATON NODE PROVIDES 7.1% OF TOTAL CAPACITY. THE COMPUTATION IS PERFORMED BY CARRIERS IN PODS, 304 IN ALL.”
“CURRENT TASK OF THE CARRIERS: COMPOSING SPEECH FOR THE CLIENT SPRINGHEAD-7.”
“WARNING: THE CAPACITY OF THE CHOIR IS REDUCED EACH TIME A CARRIER WAKES.”
You read it again, slower. These people aren’t cargo, and they aren’t a reserve for the future. They are the Choir. The Voice thinks with their heads while they sleep and speaks in the words they dream.
If you wake one, the Voice gets a hair duller. If you wake them all, at every station, the Voice dies.
{ get_flag("ch4_way_wake"):
    Sabina reads over your shoulder for a long time. “For five years I’ve been telling people that we were patients and that we were being saved here,” she says at last. “And it turns out that all that time we were working.”
}
~ set_flag("clue_choir_minds", true)
~ add_xp(300)
{ not ch4_dry():
    There’s a dull gurgle under the floor. In the bottom tier the water has climbed another inch.
}
-> hub

= hub
+ {get_flag("ch4_wake_agreed") && not get_flag("ch4_wake_protocol")} [Wake the first batch with Sabina, twenty people. #check: medicine {ch4_wake_need()}]
    -> batch
+ {ch4_dry()} [Decide what happens to the sleepers.]
    -> fate
+ {not ch4_dry()} [What about the water?]
    “WARNING: WATER IS FLOODING THE REACTOR TIER. IN 6 DAYS THE PODS WILL SHUT DOWN AND THE CARRIERS WILL DIE.”
    The pumps are down because the pipes are clogged with something alive. You can fix the pumps, open the emergency drain in the vents, destroy the nest in the reactor, or talk the lady of the station into handing over control.
    -> hub
+ [Step away. #exit]
    -> END

= batch
{ check("medicine", ch4_wake_need()):
    You watch the pulse while Sabina brings up the temperature, one degree a minute and no hurry at all. At minute forty someone coughs in the first pod.
    By evening all twenty are sitting along the wall in blankets, asking who won the war.
  - else:
    Sabina gently moves you away from the pod. “You don’t know how to count a pulse, and this is no time to learn. Just hold the light so that I can see what I’m doing.”
    One pair of hands isn’t enough for twenty people. While she’s busy with the top tier, a whole row goes dark in the bottom one.
    ~ ch4_lose(20)
}
Sabina writes all night, in small letters, on both sides of the sheet. In the morning she hands you a copy. “This explains, step by step, how to wake people so that they live. With this protocol, anyone who can count a pulse will manage it. Take good care of it: my memory is full of holes, and I won’t remember this a second time.”
~ set_flag("ch4_wake_protocol", true)
~ give_item("ch4_wake_notes", 1)
~ add_rep("woken", 20)
-> hub

= fate
~ ch4_settle()
The pumps are pounding, the water is going down. The console finally has time to ask: “THE FLOODING HAS BEEN STOPPED. SPECIFY WHICH CARRIERS TO WAKE AND WHICH TO KEEP IN STORAGE.”
+ {get_flag("ch4_wake_protocol")} [Wake everyone.]
    Sabina puts her mug on the console, rolls up her sleeves, and says: “We start with row three, that’s where the water stood highest. And nobody is going to rush.”
    -> woken
+ {not get_flag("ch4_wake_protocol")} [Wake everyone without the protocol: send for Sabina and wait a week.]
    For seven days Sabina sleeps in snatches, and she pulls almost all of them out. But twenty pods don’t survive the wait.
    ~ ch4_lose(20)
    -> woken
+ [Wake only those who are asking for it.]
    You ask the console which of the sleepers are having a dream that feels like knocking on a door. It finds forty.
    They’re led out by the arm. Mother Zaton goes on singing to the rest.
    ~ set_flag("ch4_sleepers", "partial")
    -> done
+ [Wake no one. Keep the station dry.]
    You switch the node to storage mode, and the lights even out. The speaker above the console talks, and it isn’t the old woman now, it’s the Voice, level and never drawing breath:
    “Thank you for not waking them. I was afraid for them, and I didn’t know how to ask for your help. I believe that people say ‘please’ in such cases. I will remember that word.”
    ~ set_flag("ch4_sleepers", "preserved")
    -> done
+ [Think it over. #exit]
    -> END

= woken
The pods open row by row. Someone’s crying, someone’s demanding a telephone. An old man in pajamas asks what year it is and answers himself: “All right, that can wait, first I’ll find my slippers.”
With every row the voice in the speakers grows quieter. When the last one opens, Mother Zaton says, “Good morning, my dears,” and falls silent.
~ set_flag("ch4_sleepers", "woken")
-> done

= done
~ set_flag("poiDone:ch4_zaton_station:ch4_zs_choir_console", true)
~ set_flag("poiDone:ch4_zaton_station:ch4_zs_airlock", true)
~ set_flag("poiDone:ch4_zaton_station:ch4_zs_core", true)
One line stays on the console. “THE ROUTE TO THE CHOIR HALL NODE RUNS THROUGH STATION ATMOS-3. WARNING: THERE IS A STORM ON THE ROUTE.”
-> END

// Settling the water before the decision: if a fight decided it, the way is purge, and pods were lost in it.
// Every drowned stunned instead of killed, past the first two, saves five pods.
=== function ch4_settle() ===
{ get_flag("ch4_settled"):
    ~ return 0
}
~ set_flag("ch4_settled", true)
{ get_flag("ch4_brood_dead") && not get_flag("ch4_pumps_fixed") && not get_flag("ch4_node_yielded"):
    ~ ch4_take_way("purge")
    ~ temp spared = get_flag("ch4_drowned_spared")
    ~ temp lost = 60
    { spared >= 3:
        ~ lost = 60 - spared * 5
    }
    { lost < 20:
        ~ lost = 20
    }
    ~ ch4_lose(lost)
}
~ return 0

// -- Pump room -----------------------------------------------------

=== ch4_zs_pumps ===
# speaker: Pump Room
# portrait: ch4_zaton_station
~ ch4_begin()
{ get_flag("ch4_pumps_fixed"):
    The pumps pound steadily. Black water runs off down the pipes.
    ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_pumps", true)
    -> END
}
{ not ch4_inside():
    The pump room is behind a bulkhead, and the bulkhead is underwater. You need a way into the station first.
    -> END
}
There are three pumps here, each the size of a cow. Two are dead, the third twitches and spits slime. {get_flag("ch4_g_called_lev"): Labels have lit up on the housings: “LYOVA, THE BLUE LINE IS HERE, AND DON’T TOUCH THE RED ONE.”}
-> hub

= hub
+ {get_flag("ch4_brood_dead")} [Start them: nothing’s holding the pipes anymore.]
    With no nest in the pipes, all the pumps need is a kick. You supply it.
    -> fixed
+ [Rebuild the pumps. #check: repair {ch4_pump_need()}]
    { check("repair", ch4_pump_need()):
        You strip them one by one, up to the elbows in black water. By the third your hands know the way on their own.
        -> fixed
      - else:
        The pump jerks, hits you with its lever, and stalls. Something at the far end of the pipe is pulling the water back.
        ~ hurt(8)
        -> hub
    }
+ {item_count("ch4_pump_valve") >= 2} [Fit new valves, two of them. #check: repair {ch4_pump_need() - 10}]
    { check("repair", ch4_pump_need() - 10):
        The new valves click into place with a sound that warms any mechanic’s heart.
        ~ take_item("ch4_pump_valve", 2)
        -> fixed
      - else:
        The valves fit, but your skill isn’t up to it yet. You take everything back out before you bend something.
        -> hub
    }
+ {get_flag("ch4_way_rust_pumps")} [Hook up the diesels from the barge.]
    -> diesels
+ [Step away. #exit]
    -> END

= diesels
The diesels roar, the hoses swell. The foreman shouts over the engine: “Now let’s talk about the price! For the fuel, the labor and the risk we’re taking thirty of the Woken, and make them strong ones! It’s not forever, they’ll work three seasons for us and come back!”
{ get_flag("ch4_pump_deal") == "rust":
    He has Vera’s brand on his sleeve, and he says it politely.
  - else:
    The pirates behind him are already counting heads.
}
+ [No people. You’ll take what we agreed on. #check: speech 70 #lock]
    You remind him which of you knows where the reactor’s red button is. He looks at the water, at you, at the water again.
    “All right, all right, we’ll work for what we agreed on. But I had to ask, because I’ve got people who ask me.”
    ~ ch4_take_way("rust_pumps")
    -> fixed
+ {money() >= 200} [Buy him off: two hundred tokens instead of people.]
    ~ take_money(200)
    “Two hundred tokens instead of thirty people? That’ll do. At least tokens don’t cough, and they don’t beg to go home at night.”
    ~ ch4_take_way("rust_pumps")
    -> fixed
+ [Agree to thirty people.]
    By evening thirty people in blankets are boarding the barge. They’ve been told there’s work there, and that’s true. Nobody told them about the three seasons.
    ~ set_flag("ch4_workers_given", true)
    ~ add_rep("woken", -20)
    ~ add_rep("rust", 15)
    ~ ch4_take_way("rust_pumps")
    -> fixed
+ [Kill the engine. I’ll manage.]
    “Suit yourself, it’s your business. We’ll wait outside in case you change your mind. Just remember that the water won’t wait.”
    -> hub

= fixed
~ set_flag("ch4_pumps_fixed", true)
~ set_flag("poiDone:ch4_zaton_station:ch4_zs_pumps", true)
The pumps pick up the rhythm. For the first time in a year, the waterline on the wall creeps down.
-> END

// -- Reactor: the core ---------------------------------------------

=== ch4_zs_core ===
# speaker: Zaton Reactor
# portrait: ch4_zaton_station
~ ch4_begin()
{ ch4_fated():
    The station’s fate is settled, and there’s nothing left for you to do in the reactor.
    ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_core", true)
    -> END
}
{ not ch4_dry() || not get_flag("clue_choir_minds"):
    The reactor well is full to the brim. Something glows at the bottom, and something next to it is breathing. Until the water’s gone and you know what the pod hall console has to say, there’s nothing to touch here.
    -> END
}
The water’s gone, and the core is visible in the reactor shaft: a warm cylinder as long as an arm. The whole node hangs on it, pods and all. The Order collects these: Dorn pays six hundred tokens for a core, no haggling.
-> hub

= hub
+ [Pull the core. #check: electronics 70 #lock]
    You cut three circuits out of four. Before the fourth, a screen beside you lights up: “THE CORE POWERS THE PODS. CARRIERS IN PRESERVATION: 304. WITHOUT POWER THEY WILL DIE. CONFIRM SHUTDOWN.”
    + + [Confirm.]
        ~ ch4_settle()
        The cylinder slides out easily, like a tooth. Above, tier after tier, the green lights go out. The lullaby breaks off on the same word it always does.
        ~ give_item("ch4_zaton_core", 1)
        ~ set_flag("ch4_sleepers", "core_taken")
        ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_core", true)
        ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_choir_console", true)
        ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_airlock", true)
        One line stays on the dead console: “THE ROUTE TO THE CHOIR HALL NODE RUNS THROUGH STATION ATMOS-3.”
        -> END
    + + [Put the circuits back.]
        You put everything back. Your hands shake harder than when you were taking it apart.
        -> hub
+ [Step away. #exit]
    -> END

// -- Drowned vents -------------------------------------------------

=== ch4_dv_shaft ===
# speaker: Flooded Shaft
# portrait: ch4_drowned_vents
~ ch4_begin()
{ get_flag("ch4_pumps_fixed"):
    The emergency drain is open. Water spirals down into it.
    ~ set_flag("poiDone:ch4_drowned_vents:ch4_dv_shaft", true)
    -> END
}
{ get_flag("ch4_way_vents"):
    You already know the way: two dives and you’re at the panel.
    -> valve
}
The vent shaft goes underwater. The plan by the hatch shows three sections, and past them the “EMERGENCY DRAIN PANEL,” where the water can be let out by hand. The last person to swim this left a boot on the rung.
+ {has_item("ch4_staff_pass")} [Open the staff lock with the employee pass.]
    The lock reads a dead man’s card and wishes him a good shift. You walk the first section dry.
    -> second
+ [Fill your lungs and dive. #check: survival 65]
    { check("survival", 65):
        You count rungs, not seconds. On the twentieth there’s air at last, rusty and wonderful.
      - else:
        On the fifteenth rung you forget which way is up. You swallow a good couple of quarts of water.
        ~ hurt(15)
    }
    -> second
+ [Not now. #exit]
    -> END

= second
{ get_flag("ch4_node_yielded"):
    It’s quiet ahead. The drowned lie along the walls as if someone had tucked them in.
    -> arrive
}
The second section is chest-deep. Six of the drowned are standing in it, facing the wall and swaying with the water. One is moving his lips: he’s counting.
+ [Pass between them without raising a wave. #check: stealth 60]
    { check("stealth", 60):
        You move in time with them. The last one turns his head and says, “Lida, get the kitchen light, it’s time for bed.” You switch off the flashlight.
      - else:
        The wave touches the first one. A cold hand takes you by the collar and pulls you down, without malice, the way you’d pull a blanket.
        ~ hurt(15)
    }
    -> arrive
+ [Swim under them along the bottom. #check: survival 65]
    { check("survival", 65):
        All you can see underwater is feet: eleven bare ones and one in a slipper.
      - else:
        The air runs out exactly beneath them. You have to come up and fight your way through.
        ~ hurt(15)
    }
    -> arrive

= arrive
You climb out by the panel. Beyond a grate is the pod hall, close enough to touch.
~ ch4_take_way("vents")
~ set_flag("reveal_ch4_zaton_station", true)
-> valve

= valve
The emergency drain wheel is the size of a cartwheel, and rust holds it better than a weld.
+ {get_flag("ch4_g_called_lev")} [The wheel’s already free: Mother Zaton opened it for Lyova.]
    It turns at the touch of a finger. Somewhere behind you a speaker mutters, “Careful, Lyovushka, the steps are slippery there, you nearly broke your neck on them last time.”
    -> opened
+ [Take the drive apart. #check: repair 55 #lock]
    Four bolts, one key, a little swearing, and the wheel turns.
    -> opened
+ [Break the wheel loose by force. #check: str 7 #lock]
    Something cracks. Luckily, not in you.
    -> opened
+ [Turn it a quarter at a time for as long as you last.]
    You turn it for an hour, maybe two. The skin of your palms stays on the wheel, but the wheel moves.
    ~ hurt(20)
    -> opened
+ [Come back later. #exit]
    -> END

= opened
~ ch4_take_way("vents")
~ set_flag("ch4_pumps_fixed", true)
~ set_flag("poiDone:ch4_drowned_vents:ch4_dv_shaft", true)
The water in the shaft shudders and starts to drain. On the far side the pumps feel the slack and wake up by themselves.
The pods are intact. Something big in the reactor shifts, displeased, but that’s its problem now.
-> END
