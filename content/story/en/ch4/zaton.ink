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
    The airlock stands open. There’s nothing left to decide here.
    ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_airlock", true)
    -> END
}
The round dome has sunk into the water up to its windows. Past the inner door it’s dark, and something is walking in there. Slowly, wading. A lot of feet.
Water stains down the wall, and lettering under them: “ZATON-12. WIPE YOUR FEET.”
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
    Sabina goes first, waist-deep, a flashlight in her teeth and her bag above her head. To the drowned she says “excuse me.” They step aside.
    “Don’t look at them, look at your feet. The pod hall’s up top, still dry. You fix the pumps while I set up.”
    ~ ch4_take_way("wake")
    -> END
+ {get_flag("ch4_pump_deal") != 0 && not get_flag("ch4_way_rust_pumps")} [Signal the pump barge.]
    { get_flag("ch4_pump_deal") == "rust":
        Vera’s barge squeezes in through the break in the dome. Two diesels on deck, and chained to them a man with a wrench. He waves with his free hand.
      - else:
        Reed’s raft slides out of the reeds. Two diesels aboard, stolen so recently they still wear someone else’s tags.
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
    The screen warms like a stove. “{g("Grandson", "Granddaughter")}. Got your feet wet? I left a light on for you, see?”
    -> hub
}
{ get_flag("ch4_node_met"):
    {~The speaker sighs. “Who’s that walking about? What year is it now? Don’t tell me, it’ll come to me.”|“Hush. Row three has only just dropped off.”|The static folds into a tune. The node is singing to itself and takes a while to notice you.}
    -> hub
}
~ set_flag("ch4_node_met", true)
A screen hangs on a bracket by the airlock. Green ripples crawl across it, and from the speakers, from every side at once, an old woman’s voice is humming a lullaby. On the second verse it stumbles and starts over.
“Hush-a-bye, my dears… Oh. Who’s this? Let me have a look. There’s water in my eyes, I can’t see a thing.”
{ gender == "f":
    -> nata
  - else:
    -> lev
}

= nata
“Nata? My girl! But you’d gone. With your belly out to here, on the boat, and I gave you a blanket…” The voice trembles. “You came back. And where’s the little one?”
+ [Play along: “I’m back, Mother.” #check: speech 55 #lock]
    -> play_nata
+ [Tell the truth: “I’m not Nata.”]
    “Not Nata…” The ripples on the screen freeze. “But those are her hands. Well, if you’re not Nata, you’re not Nata. You’re all somebody’s daughters.”
    -> hub

= play_nata
You tell her that you came back. That the boat made it. That the little one grew up.
“Grew up, did she. A girl. And here I thought they took the child to the wastes, to the tower, to some strange fellow…” The speaker clicks. “Sing with me. You used to sing. I’ve gone and lost the words.”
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
“There now. There’s a good girl. Take the keys, my dear. Pumps, doors, take it all. I’m tired of holding on.”
-> hub

= lev
“Lyova? Lyovushka, have you come to fix it?” A photograph surfaces on the screen: a crew in hard hats, and at the edge a young man who could be your brother. “You promised that valve would hold forty years. And forty years it held, not a day more.”
+ [Say you’re Lev. “It’s me. Show me what’s leaking.” #check: speech 50]
    { check("speech", 50):
        “I knew you’d come! You’ll need a pass. The old one’s dead, I’ll write you a new one.” Inside the wall the locks click open, one after another.
        “I’ve unlocked the emergency drain in the vents. And I’ll label the pumps for you: you always did mix up the blue line and the red.”
        ~ set_flag("ch4_g_called_lev", true)
      - else:
        “Lyova would have asked which line, blue or red.” The voice cools by one degree. “You aren’t Lyova. Why would you lie to an old woman?”
        ~ set_flag("ch4_lev_exposed", true)
    }
    -> hub
+ [Tell the truth: “I’m not Lev.”]
    “Not Lyova? You look like him. He stood just like that, hands in his pockets, and lied that everything would be fine.”
    -> hub

= hub
+ {not get_flag("ch4_node_yielded")} [Give me control. I’ll be the new caretaker. #check: speech {ch4_node_need()} #lock]
    -> yield_talk
* [Who are you singing to?]
    “The children. Three hundred and four. They lie there and think, and it’s frightening to think in your sleep. I sing, so they don’t wake.”
    “Think about what? Everything. The weather. What to say on the radio. Go up to the hall, look at the console. It’s all written there, I haven’t forgotten how to write.”
    -> hub
+ {quest_status("ch4_side_lullaby") == "none"} [Why do you keep starting over?]
    “I’ve forgotten the last verse. The children used to write it down for me, back when they still got up. The papers stayed in the pods, and one got washed into the vents. Four in all.”
    ~ start_quest("ch4_side_lullaby")
    “Find them and I’ll finish it. It’s embarrassing, you know. Forty years of singing and never once to the end.”
    -> hub
+ {quest_status("ch4_side_lullaby") == "active" && item_count("ch4_lullaby_page") >= 4} [Here are all four pages.]
    -> lullaby
* {not get_flag("clue_heir_cradle")} [What little one are you muttering about? #check: int 7 #lock]
    -> cradle
+ [I have to go. #exit]
    “Off you go. But shut the door, there’s a draft.”
    -> END

= yield_talk
“Caretaker?” The ripples freeze. “I had a caretaker. He drowned. The second one went out for bread.”
{ get_flag("clue_213"):
    “And do you have a number?” You tell her: two hundred and thirteen. The speakers are silent for so long you can hear the ceiling drip.
    “Two hundred and thirteen. But that’s ours. That’s Nata’s. Why didn’t you say so at once, {g("grandson", "granddaughter")}?”
    ~ set_flag("clue_heir_cradle", true)
  - else:
    You talk to her about the water in row three, about the drowned in the corridor, about how she’ll never bail it all out alone. She doesn’t argue.
    “I won’t. I’ve done the sums. I do them every night.”
}
~ ch4_yield()
“Take it. Pumps, doors, lights. And the ones who walk, I’ll put them to bed. They’re good children. They’re just cold.”
Somewhere below there’s splashing, many slow footsteps, and then quiet.
-> hub

= cradle
“The little one. From Springhead. They took the child away on a boat, at night, and not a peep. Nata was singing, and I sang along, across the water.”
“Then some strange fellow took the child. Said: better to grow up in the dust and belong to {g("himself", "herself")}.” The speaker crackles. “You look like that baby. But then, you all look like babies.”
~ set_flag("clue_heir_cradle", true)
~ add_xp(80)
-> hub

= lullaby
~ take_item("ch4_lullaby_page", 4)
You read the blurred lines aloud. The handwriting keeps changing, and some of it is a child’s. The node repeats after you. On the last line the voice stops rattling.
“There. That’s how it went. ‘And when you wake, it will be morning.’ I kept singing ‘if,’ and it was ‘when.’”
A locker opens in the wall. There’s a surname on the door, and inside a diving suit, dry, as if hung up yesterday.
~ set_flag("ch4_lullaby_sung", true)
~ complete_quest("ch4_side_lullaby", "sung")
-> hub

= after
{ get_flag("ch4_sleepers"):
  - "woken":
    The screen has almost gone out. The voice is quiet and no longer rattles. “Row three is empty. And row two. How good it is when a house is empty because everyone’s grown up.”
    { quest_status("ch4_side_lullaby") == "completed":
        In the hall, by the open pods, people are singing. One voice at first, then ten. The last verse, all of it. She listens and doesn’t join in.
      - else:
        “Hush-a-bye…” She stumbles in the same place, and for the first time she doesn’t start over.
    }
    The screen goes dark.
  - "preserved":
    “They’re asleep. Dry, warm, and the pumps are humming. Thank you, {g("grandson", "granddaughter")}. Do drop by. I’m always home.”
  - "partial":
    “Forty have gone. They asked to, I checked with each one. The rest are sleeping. I sing to them by name now.”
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
        The Woken pass the pages from hand to hand. Someone recognizes their own writing. They sing raggedly, someone coughs, and for the first time in forty years the last verse is sung to the end.
      - else:
        You read the blurred lines aloud. The node repeats them, quietly, so as not to wake anyone. On the last line the voice stops rattling. “‘And when you wake, it will be morning.’ I kept singing ‘if,’ and it was ‘when.’”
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
    Glass, and behind it a hall three tiers high. The door is jammed with water, there’s no reaching the console. You need a way in first: the airlock, the vents, or a word with the lady of the house.
    -> END
}
{ ch4_fated():
    The console shows zero commands in the queue.
    ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_choir_console", true)
    -> END
}
{ not get_flag("clue_choir_minds"):
    -> reveal
}
Three hundred and four pods in three tiers. The bottom one stands in water up to the locks.
-> hub

= reveal
Three hundred and four pods in three tiers. Frost, faces, slow green lights. The console prints line after line:
“CHOIR DISTRIBUTED COMPUTATION. SHARE OF ZATON NODE: 7.1%. CARRIERS: 304.”
“CURRENT TASK: SPEECH. CLIENT: SPRINGHEAD-7.”
“SHARE IS REDUCED WHEN A CARRIER WAKES.”
You read it again, slower. They aren’t cargo and they aren’t a reserve. They are the Choir. The Voice thinks with their heads while they sleep and speaks in the words they dream.
Wake one, and the Voice gets a hair duller. Wake them all, everywhere, and the Voice dies.
{ get_flag("ch4_way_wake"):
    Sabina reads over your shoulder. For a long time. “Five years I’ve been telling people we were patients,” she says at last.
}
~ set_flag("clue_choir_minds", true)
~ add_xp(300)
{ not ch4_dry():
    A dull gurgle under the floor. In the bottom tier the water has climbed another inch.
}
-> hub

= hub
+ {get_flag("ch4_wake_agreed") && not get_flag("ch4_wake_protocol")} [Wake the first batch with Sabina, twenty people. #check: medicine {ch4_wake_need()}]
    -> batch
+ {ch4_dry()} [Decide what happens to the sleepers.]
    -> fate
+ {not ch4_dry()} [What about the water?]
    “REACTOR TIER FLOODING. TIME TO PRESERVATION FAILURE: 6 DAYS.”
    The pumps are down, the pipes are clogged with something, and that something is alive. You can fix the pumps, open the emergency drain in the vents, destroy the nest in the reactor, or win over the lady of the station.
    -> hub
+ [Step away. #exit]
    -> END

= batch
{ check("medicine", ch4_wake_need()):
    You watch the pulse, Sabina brings up the temperature. One degree a minute, no hurry. At minute forty the first pod coughs.
    By evening all twenty are sitting along the wall in blankets, asking who won.
  - else:
    Sabina gently moves you away from the pod. “Hold the light. Just hold the light.”
    One pair of hands isn’t enough for twenty people. While she’s busy with the top tier, a whole row goes dark in the bottom one.
    ~ ch4_lose(20)
}
Sabina writes all night, in small letters, on both sides of the sheet. In the morning she hands you a copy. “The protocol. Anyone who can count a pulse can manage it. Take care of it. I won’t remember this a second time.”
~ set_flag("ch4_wake_protocol", true)
~ give_item("ch4_wake_notes", 1)
~ add_rep("woken", 20)
-> hub

= fate
~ ch4_settle()
The pumps are pounding, the water is going down. The console finally has time to ask: “SPECIFY MODE FOR CARRIERS.”
+ {get_flag("ch4_wake_protocol")} [Wake everyone.]
    Sabina puts her mug on the console, rolls up her sleeves, and says: “We start with row three.”
    -> woken
+ {not get_flag("ch4_wake_protocol")} [Wake everyone without the protocol: send for Sabina and wait a week.]
    For seven days Sabina sleeps in snatches. She pulls almost all of them out. Almost: twenty pods don’t survive the wait.
    ~ ch4_lose(20)
    -> woken
+ [Wake only those who are asking for it.]
    You ask the console which of the sleepers are having a dream that feels like knocking on a door. It finds forty.
    They’re led out by the arm. Mother Zaton goes on singing to the rest.
    ~ set_flag("ch4_sleepers", "partial")
    -> done
+ [Wake no one. Keep the station dry.]
    You switch the node to storage mode. The lights even out. The speaker above the console talks, and it isn’t the old woman. A level voice that never draws breath:
    “Thank you. I didn’t know how to ask for this. I believe the word is ‘please.’”
    ~ set_flag("ch4_sleepers", "preserved")
    -> done
+ [Think it over. #exit]
    -> END

= woken
The pods open row by row. Someone’s crying, someone’s demanding a telephone. An old man in pajamas asks what year it is and answers himself: “All right. Later.”
With every row the voice in the speakers grows quieter. At the last one Mother Zaton says, “Good morning,” and falls silent.
~ set_flag("ch4_sleepers", "woken")
-> done

= done
~ set_flag("poiDone:ch4_zaton_station:ch4_zs_choir_console", true)
~ set_flag("poiDone:ch4_zaton_station:ch4_zs_airlock", true)
~ set_flag("poiDone:ch4_zaton_station:ch4_zs_core", true)
One line stays on the console. “ROUTE TO CHOIR HALL NODE: VIA ATMOS-3. WARNING: STORM.”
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
Three pumps, each the size of a cow. Two are dead, the third twitches and spits slime. {get_flag("ch4_g_called_lev"): Labels have lit up on the housings: “LYOVA, BLUE IS HERE.”}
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
        The valves fit. Your hands don’t, yet. You take them back out before you bend something.
        -> hub
    }
+ {get_flag("ch4_way_rust_pumps")} [Hook up the diesels from the barge.]
    -> diesels
+ [Step away. #exit]
    -> END

= diesels
The diesels roar, the hoses swell. The foreman shouts over the engine: “Now, the price! Fuel, labor, risk. Thirty of the Woken. Strong ones. Not forever, three seasons!”
{ get_flag("ch4_pump_deal") == "rust":
    He has Vera’s brand on his sleeve. He says it politely.
  - else:
    The pirates behind him are already counting heads.
}
+ [No people. You’ll take what we agreed on. #check: speech 70 #lock]
    You remind him which of you knows where the reactor’s red button is. He looks at the water, at you, at the water again.
    “Fine. Had to ask.”
    ~ ch4_take_way("rust_pumps")
    -> fixed
+ {money() >= 200} [Buy him off: two hundred tokens instead of people.]
    ~ take_money(200)
    “Tokens don’t cough and don’t ask to go home. That’ll do.”
    ~ ch4_take_way("rust_pumps")
    -> fixed
+ [Agree to thirty people.]
    By evening thirty people in blankets are boarding the barge. They’ve been told there’s work there. That’s true.
    ~ set_flag("ch4_workers_given", true)
    ~ add_rep("woken", -20)
    ~ add_rep("rust", 15)
    ~ ch4_take_way("rust_pumps")
    -> fixed
+ [Kill the engine. I’ll manage.]
    “Suit yourself. We’ll wait outside. The water won’t.”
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
    The reactor is none of your business anymore.
    ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_core", true)
    -> END
}
{ not ch4_dry() || not get_flag("clue_choir_minds"):
    The reactor well is full to the brim. Something glows at the bottom, and something next to it is breathing. No getting near until the water’s gone.
    -> END
}
The water’s gone, and the core is visible in the reactor shaft: a warm cylinder as long as an arm. The whole node hangs on it. The Order collects these. Dorn pays six hundred for a core, no haggling.
-> hub

= hub
+ [Pull the core. #check: electronics 70 #lock]
    You cut three circuits out of four. Before the fourth, a screen beside you lights up: “CONFIRM. CARRIERS IN PRESERVATION: 304.”
    + + [Confirm.]
        ~ ch4_settle()
        The cylinder slides out easily, like a tooth. Above, tier after tier, the green lights go out. The lullaby breaks off on the same word it always does.
        ~ give_item("ch4_zaton_core", 1)
        ~ set_flag("ch4_sleepers", "core_taken")
        ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_core", true)
        ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_choir_console", true)
        ~ set_flag("poiDone:ch4_zaton_station:ch4_zs_airlock", true)
        One line stays on the dead console: “ROUTE TO CHOIR HALL NODE: VIA ATMOS-3.”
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
    You know the way. Two dives and you’re at the panel.
    -> valve
}
The vent shaft goes underwater. The plan by the hatch shows three sections, then “EMERGENCY DRAIN PANEL.” The last person to swim this left a boot on the rung.
+ {has_item("ch4_staff_pass")} [Open the staff lock with the employee pass.]
    The lock reads a dead man’s card and wishes him a good shift. You walk the first section dry.
    -> second
+ [Fill your lungs and dive. #check: survival 65]
    { check("survival", 65):
        You count rungs, not seconds. On the twentieth there’s air, rusty and wonderful.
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
The second section is chest-deep. There are people standing in it: six of them, facing the wall, swaying with the water. One is moving his lips. He’s counting.
+ [Pass between them without raising a wave. #check: stealth 60]
    { check("stealth", 60):
        You move in time with them. The last one turns his head and says, “Lida, get the light.” You switch off the flashlight.
      - else:
        The wave touches the first one. A cold hand takes you by the collar and pulls you down, without malice, the way you’d pull a blanket.
        ~ hurt(15)
    }
    -> arrive
+ [Swim under them along the bottom. #check: survival 65]
    { check("survival", 65):
        All you can see underwater is feet. Twelve bare feet and somebody’s slippers.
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
    It turns at the touch of a finger. Somewhere behind you a speaker mutters, “Careful, Lyovushka, it’s slippery there.”
    -> opened
+ [Take the drive apart. #check: repair 55 #lock]
    Four bolts, one key, a little swearing. The wheel turns.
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
