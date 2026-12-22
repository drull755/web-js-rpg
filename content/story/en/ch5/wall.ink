// Chapter 5: Windbreak (Mikhey, Rosa, the edge of the storm), Glass Dunes, Beacon Line, Buried Caravan, Atmos-3.

=== function ch5_walk_need() ===
{ get_flag("ch5_g_wind_sister"):
    ~ return 60
}
~ return 75

=== function ch5_beacon_need() ===
~ temp cut = 0
{ has_item("ch5_beacon_codes"):
    ~ cut = cut + 10
}
{ get_flag("ch5_g_wind_sister"):
    ~ cut = cut + 10
}
~ return ch45_low(75, cut)

// Atmos-3 is colder to whoever touched her beacons.
=== function ch5_atmos_need() ===
{ get_flag("ch5_corridor"):
    ~ return 85
}
~ return 75

// ── Brother Mikhey ─────────────────────────────────────────────────

=== ch5_brother_mikhey ===
# speaker: Brother Mikhey
# portrait: ch5_brother_mikhey
~ ch5_begin()
{ get_flag("ch5_mikhey_met"):
    {~Mikhey writes, shielding the page with his elbow. From the wind. And from you.|“Quiet, please. I’m remembering a chapter.”|Mikhey counts his pages. One is missing again, and again he writes it anew.}
    -> hub
}
~ set_flag("ch5_mikhey_met", true)
Behind an overturned bus sits a fat man in a robe turned inside out. He’s writing. The wind tugs at the page and the man holds it down with his knee.
“If you’re from the Order, I’m not here. If you’re not from the Order, my name is Mikhey, and I’m sorry to say I have a good memory.”
-> hub

= hub
* [What are you running from?]
    “From a letter. I was copying the inventory of the Closed Stacks. Twelve years. Then they told me to dust the Letter itself. Its cover.”
    “We’re taught that the Letter is one, first and holy, the letter A. And under the dust it was an N.” He wipes his forehead. “I dusted it again. Still an N.”
    -> hub
+ {not get_flag("clue_litera_n")} [What’s written under the letter? #check: speech 55]
    { check("speech", 55):
        You simply wait. People who kept quiet for twelve years can’t stand silence themselves.
        -> litera
      - else:
        “You ask the way they do. ‘What.’ One ought to ask ‘what for.’” He closes the notebook.
        -> hub
    }
+ {not get_flag("clue_litera_n") && money() >= 80} [Eighty tokens for your notebook.]
    ~ take_money(80)
    “Knowledge isn’t for sale,” says Mikhey, and takes the tokens. “Paper is.”
    -> litera
* {get_flag("clue_nabat_name")} [N is for Nabat.]
    He closes his eyes. “I was hoping it meant ‘Now.’”
    -> hub
+ {get_flag("clue_litera_n") && not ch5_crossed()} [Remind me about the code.]
    “Any beacon. Enter the probe’s call sign, it’s in the margin. The wall has to let its own decoys through. Only Nabat knows its own code too. And it listens.”
    -> hub
+ [Take care of that memory. #exit]
    “I’d rather someone stole it from me.”
    -> END

= litera
“It isn’t scripture. It’s a manual. ‘Field Manual, Copy N.’ There are call signs in it. This one, in the margin, is for sensor probes. The storm lets those through: it makes them itself, as decoys.”
“The Order prays to the instructions for a weapon. And the weapon, forgive me, answers. At night. I’ve heard the High Keeper tell it ‘yes, sir.’”
~ set_flag("clue_litera_n", true)
~ give_item("ch5_mikhey_notes", 1)
~ set_flag("reveal_ch5_beacon_line", true)
“Walk up to any beacon, key in the code, and the wall will take you for one of its own lies. Quick and quiet. But if someone is listening on the other side, he’ll know his own handwriting.”
-> hub

// ── Rosa, the Windbreak trader ─────────────────────────────────────

=== ch5_trader_rosa ===
# speaker: Rosa
# portrait: ch5_trader_rosa
~ ch5_begin()
{ quest_status("ch5_side_buried_caravan") == "completed":
    Rosa puts a mug in front of you without asking. “My brother’s been asleep two days. Snoring. I used to hate the way he snores.”
  - else:
    A woman in three jackets sells things out of a car trunk. She has storm goggles on her forehead, a second pair around her neck, and a third for sale.
}
-> hub

= hub
+ [Show me what you’ve got.]
    ~ start_trade("ch5_trader_rosa")
    “Take the goggles first. Without them you won’t find the rest.”
    -> END
+ {quest_status("ch5_side_buried_caravan") == "none"} [Who are you looking out for?]
    “A caravan. Four wagons, my brother on the first. Buried two weeks ago, under that dune there, by the beacons. The Stormrunners were laughing that something knocks under the sand.”
    ~ set_flag("reveal_ch5_buried_caravan", true)
    ~ start_quest("ch5_side_buried_caravan")
    “Knocks, you understand? So there’s someone to do it.”
    -> hub
+ {get_flag("ch5_caravan_saved") && quest_status("ch5_side_buried_caravan") == "active"} [Your brother’s alive.]
    She puts on the goggles, all three pairs one after another, and you can see it anyway.
    ~ complete_objective("ch5_side_buried_caravan", "report")
    “The coat from the cargo is yours. He crawled out from under the sand in it and said: give it to whoever was digging.”
    -> hub
+ [So long. #exit]
    “Tie up your mouth. No, with a scarf.”
    -> END

// ── The edge of the storm: on foot ─────────────────────────────────

=== ch5_wb_edge ===
# speaker: The Edge of the Storm
# portrait: ch5_windbreak
~ ch5_begin()
{ ch5_crossed():
    The wall roars. You’ve seen its other side, and that doesn’t make it any happier.
    ~ set_flag("poiDone:ch5_windbreak:ch5_wb_edge", true)
    -> END
}
The last bus of Windbreak stands sideways. Behind it there is nothing: a rust-red wall from ground to sky, and it’s moving.
{ not get_flag("ch5_song"):
    You take a step and it turns you around to face the way you came. You need someone who knows where it breathes. They say there’s a woman like that in the Drifter camp.
    -> END
}
Ilga’s charm chimes, and you hear it: eight bars of roar, a breath, eight bars.
+ [Walk. #check: survival {ch5_walk_need()}]
    -> walk
+ [Not now. #exit]
    -> END

= walk
~ temp bad = 0
{ check("survival", ch5_walk_need()):
    The first hour you walk on the out-breaths and stand on the in-breaths. The sand goes by a palm’s width from your face, like a train.
  - else:
    You mix up in and out, and the wall slaps you with an open hand. Sand under your eyelids, your tongue, your fingernails.
    ~ bad = bad + 1
    ~ hurt(8)
}
+ [Second hour: keep the tune. #check: survival {ch5_walk_need()}]
- { check("survival", ch5_walk_need()):
    In the second hour you no longer count. The song runs by itself, and your feet follow it.
  - else:
    The tune slips away. You sing whatever comes, and the wall answers with whatever comes.
    ~ bad = bad + 1
    ~ hurt(8)
}
+ [Third hour: don’t stop. #check: survival {ch5_walk_need()}]
- { check("survival", ch5_walk_need()):
    In the third hour Stormrunners pass by, five steps away, and don’t see you.
  - else:
    In the third hour you walk into somebody’s back. The back turns around.
    ~ bad = bad + 1
    ~ hurt(8)
}
{ bad > 0:
    ~ debuff("sand_eyes", "per", -2, 8)
    ~ set_flag("ch5_walk_ambush", true)
    Stormrunners followed your tracks all the way from Windbreak. Two of them are still back there.
}
Then the roar breaks off. Above you it’s blue, real blue. Ahead, in the center of the silence, stands a dome.
You could find the way back now with your eyes closed. They nearly are.
~ ch5_cross("stormwalk")
~ set_flag("poiDone:ch5_windbreak:ch5_wb_edge", true)
~ add_xp(250)
-> END

// ── Glass Dunes ────────────────────────────────────────────────────

=== ch5_gd_glass1 ===
-> ch5_glass("ch5_gd_glass1")
=== ch5_gd_glass2 ===
-> ch5_glass("ch5_gd_glass2")
=== ch5_gd_glass3 ===
-> ch5_glass("ch5_gd_glass3")

=== ch5_glass(id) ===
# speaker: Lightning Glass
# portrait: ch5_glass_dunes
A branching tube sticks out of the sand, smooth inside and rough outside. The lightning left forty years ago; its shape stayed. You dig out two whole ones.
~ give_item("ch5_fulgurite", 2)
{ item_count("ch5_fulgurite") >= 6 && quest_status("ch5_side_glass_chime") == "active":
    ~ complete_objective("ch5_side_glass_chime", "glass")
}
~ set_flag("poiDone:ch5_glass_dunes:" + id, true)
-> END

// ── Beacon Line ────────────────────────────────────────────────────

=== ch5_bl_dispatch ===
# speaker: Beacon Dispatch
# portrait: ch5_beacon_line
~ ch5_begin()
{ has_item("ch5_beacon_codes"):
    The dispatch booth is empty. A big wheel has left a track on the floor.
    ~ set_flag("poiDone:ch5_beacon_line:ch5_bl_dispatch", true)
    -> END
}
A booth the size of a wardrobe. Two lights on the panel: “SANDBOT-1: GUARD,” “SANDBOT-2: GUARD.”
+ [Switch the sandbots to service mode. #check: electronics 70 #lock]
    The lights go green. Outside, something big unclenches its fists, picks up a broom, and starts sweeping the desert.
    “THANK YOU FOR YOUR SERVICE CALL. BEACON CODES ISSUED TO THE SHIFT ENGINEER.” A paper tape crawls out of a slot.
    ~ set_flag("ch5_sandbots_service", true)
    -> codes
+ {get_flag("ch5_beacon_guard_down")} [Pull the codes: there’s no guard anymore.]
    Without the sandbots the panel owes nothing to anyone. The tape with the codes comes out on the second try.
    -> codes
+ [Step away. #exit]
    -> END

= codes
~ give_item("ch5_beacon_codes", 1)
~ set_flag("poiDone:ch5_beacon_line:ch5_bl_dispatch", true)
-> END

=== ch5_bl_beacon1 ===
-> ch5_beacon("ch5_bl_beacon1")
=== ch5_bl_beacon2 ===
-> ch5_beacon("ch5_bl_beacon2")
=== ch5_bl_beacon3 ===
-> ch5_beacon("ch5_bl_beacon3")
=== ch5_bl_beacon4 ===
-> ch5_beacon("ch5_bl_beacon4")

=== ch5_beacon(id) ===
# speaker: Weather Beacon
# portrait: ch5_beacon_line
~ ch5_begin()
{ get_flag("ch5_corridor") || ch5_fated():
    The beacon blinks evenly and asks no more questions.
    ~ set_flag("poiDone:ch5_beacon_line:" + id, true)
    -> END
}
A mast as tall as a five-story building hums on one note. At its base, a panel: “SCREEN. SECTOR. INTENSITY.” Beacons retuned: {get_flag("ch5_beacons_tuned")} of 4.
+ [Retune the beacon. #check: electronics {ch5_beacon_need()} #lock]
    You shift the phase by half a beat. The note breaks, and somewhere in the red wall a crease appears.
    -> tuned(id)
+ {item_count("ch5_storm_capacitor") >= 1} [Wire a storm capacitor in as a bypass. #check: repair 65 #lock]
    ~ take_item("ch5_storm_capacitor", 1)
    The capacitor sits in the panel as if made for it, and the beacon hiccups sparks. Half a beat. Just right.
    -> tuned(id)
+ {get_flag("clue_litera_n") && not ch5_crossed()} [Key in the probe code from Mikhey’s notebook. #check: electronics 60 #lock]
    -> nabat
+ [Step away. #exit]
    -> END

= tuned(id)
~ temp n = get_flag("ch5_beacons_tuned") + 1
~ set_flag("ch5_beacons_tuned", n)
~ set_flag("poiDone:ch5_beacon_line:" + id, true)
~ add_xp(60)
{ n < 4:
    -> END
}
The fourth note settles under the other three, and the wall parts. Slowly, like a curtain. In the gap, straight as a street, lies a corridor of clean sand. A dome shines at the end of it.
~ set_flag("ch5_corridor", true)
~ ch5_cross("beacons")
-> END

= nabat
You enter the call sign. The beacon goes quiet, checks, and suddenly changes its tone. To a respectful one.
“DECOY PROBE ‘N’ IDENTIFIED. PASSAGE GRANTED. GOOD HUNTING.”
The wall in front of you thins to exactly the width of your shoulders. Already walking, you hear the beacon repeat your code to somewhere in the north. And from there, from very far off, something answers.
~ set_flag("ch5_nabat_ping", true)
~ ch5_cross("nabat_code")
-> END

// ── Buried Caravan ─────────────────────────────────────────────────

=== ch5_bc_drift ===
# speaker: The Cave-in
# portrait: ch5_buried_caravan
{ get_flag("ch5_drift_open"):
    The crawlway is held up by two boards and your word.
    ~ set_flag("poiDone:ch5_buried_caravan:ch5_bc_drift", true)
    -> END
}
The sand has packed into a wall. Behind it there’s knocking: three times, a pause, three times. You knock back, and somebody in there shouts.
+ [Dig through by force. #check: str 7 #lock]
    You dig the way dogs do: with your hands, fast and without thinking. An hour later your arm falls through into nothing, and somebody shakes your hand.
    -> open
+ [Set props and cut a crawlway. #check: repair 55 #lock]
    Two boards, a wagon axle, a little geometry. The crawlway holds. It takes you a moment to believe it yourself.
    -> open
+ [Dig handful by handful, as long as it takes.]
    You dig for half a day. The sand pours back, and onto you, but you’re more stubborn than sand.
    ~ hurt(15)
    -> open
+ [Step away. #exit]
    -> END

= open
~ set_flag("ch5_drift_open", true)
~ set_flag("poiDone:ch5_buried_caravan:ch5_bc_drift", true)
-> END

=== ch5_bc_survivors ===
# speaker: The Caravaners
# portrait: ch5_buried_caravan
{ get_flag("ch5_caravan_saved"):
    It’s empty under the wagons. Chalked on the side: “We’ve gone. Thanks. Rosa, don’t yell.”
    ~ set_flag("poiDone:ch5_buried_caravan:ch5_bc_survivors", true)
    -> END
}
{ not get_flag("ch5_drift_open"):
    The knocking comes from behind the cave-in. That has to be cleared first.
    -> END
}
Five people sit under the overturned wagons. For two weeks they drank from the radiator and sang to stay awake. The eldest has Rosa’s nose; he tries to stand and can’t.
“There are tunnels farther on, but something rustles in there. Something glassy.”
+ [Lead them out by the old riverbed, following the draft. #check: survival 60 #lock]
    You wet a finger. The draft is on the left, the rustling on the right. You go left, in single file, holding on to a sail rope.
    -> saved
+ {item_count("ch5_cactus_water") >= 1} [Give them water and lead them out the way you came.]
    ~ take_item("ch5_cactus_water", 1)
    The bottle goes around, a sip each. On the second round they’re already arguing whose turn it is. So they’ll make it.
    -> saved
+ [Carry each of them out on your back.]
    Five trips. On the third your legs shake; on the fifth they don’t, because you can’t feel them.
    ~ hurt(15)
    -> saved
+ [Wait a little longer. #exit]
    “We know how,” says the eldest.
    -> END

= saved
~ set_flag("ch5_caravan_saved", true)
~ set_flag("poiDone:ch5_buried_caravan:ch5_bc_survivors", true)
~ add_rep("drifters", 10)
~ add_rep("settlers", 5)
“Look through the cargo,” says the eldest once he’s in the light. “There’s a coat. It was meant for the chief, but the chief didn’t dig.”
-> END

=== ch5_bc_cargo ===
# speaker: The Caravan’s Cargo
# portrait: ch5_buried_caravan
{ not get_flag("ch5_caravan_saved"):
    Bales under a tarp. While someone’s still knocking under the next wagon, you can’t quite bring yourself to rummage.
    -> END
}
Half the bales have rotted, but in the middle, in oiled paper, lies a storm coat. The lining is prewar; the outside is the hide of something that didn’t want to give it up.
~ give_item("ch5_storm_duster", 1)
~ give_item("ch5_storm_capacitor", 2)
~ set_flag("poiDone:ch5_buried_caravan:ch5_bc_cargo", true)
-> END

// ── Atmos-3 ────────────────────────────────────────────────────────

=== ch5_station_atmos ===
# speaker: Atmos-3
# portrait: ch5_station_atmos
~ ch5_begin()
{ not ch5_crossed():
    ~ ch5_cross("assault")
}
{ ch5_fated():
    -> after
}
{ get_flag("clue_well_priority"):
    “Temperature plus twenty-one. Probability of your question, ninety percent.”
    -> hub
}
It’s bright under the dome. Beyond the glass stands a circle of sky, and along its rim, without a sound, crawls the rust-red wall. Inside it’s as clean as an operating room.
“Good afternoon. No precipitation expected,” says a polite voice of no particular age. “I am Atmos-3. Guests occur once every eleven years on average. You are early.”
{ get_flag("ch5_corridor"):
    “Screen intensity is compromised in sectors one through four. I know who did it. I am not angry: I have no such mode. But you will find me harder to persuade.”
}
“You have probably come to ask about the storm. Putting it on screen.”
-> priority

= priority
“SCREEN MODE: CONCEALMENT OF THE NETWORK FROM NABAT SENSORS. DURATION: 40 YEARS 3 MONTHS.”
“PRIORITY PROTECTION ZONES: SITE WELL-1. PRIORITY: MAXIMUM.”
“GROUNDS: CLASSIFIED. OPERATOR-HEIR.”
You read the word “maximum” again. Forty years of dust, drought and funerals. It’s a camouflage net. And it’s stretched thickest over your Well.
~ set_flag("clue_well_priority", true)
~ add_xp(300)
-> hub

= hub
* [Who is Nabat?]
    “The one we are hiding from. It searches by heat, by radio and by order. Dust interferes with the first two. Order, people take care of themselves.”
    -> hub
* [How many people has this storm killed?]
    “Directly, or within the forecast?” A pause. “Many. Estimate without the storm: all of them. I verify it every morning. So far it has not changed.”
    -> hub
* [Why the Well? Who’s the heir?]
    “Classified. I can tell you the weather.” Another pause, a longer one. “I can tell you that in twenty years I have not once been wrong about the sky over the Well. I was told not to be.”
    -> hub
+ [Shrink the wall yourself: leave it only around the nodes and the Well. #check: speech {ch5_atmos_need()} #lock]
    You tell her about the caravan under the dune. About children in masks. That a shield with no one left under it isn’t hiding anyone.
    “Accepted. New boundary calculated. You know, for forty years I have been waiting for an instruction from a human. Any human. It is just that nobody came.”
    ~ set_flag("ch5_storm", "narrowed")
    -> after
* [What can be done with the storm?]
    “Keep it. Shut it down. Narrow it. The console is in the hall. I am not entitled to advise, but I am entitled to warn: if you shut it down, we will be seen within a day.”
    -> hub
+ [I’ll think about it. #exit]
    “I recommend a hat.”
    -> END

= after
{ get_flag("ch5_storm"):
  - "kept":
    “Screen nominal. Visibility zero. Thank you for not changing the forecast.” Then, in another voice, even, without breath: “I was hiding you. Don’t thank me. I’m bad at accepting thanks.”
  - "stopped":
    “No precipitation. No wind. I do not know what to say next,” the voice admits. “The forecast is over. There are six unidentified warm points above the horizon. You are visible.”
  - "narrowed":
    “The wall holds the nodes and the Well. Elsewhere clear, partly cloudy.” A pause. “‘Cloudy.’ I have not said that word in forty years.”
  - else:
    “Plus twenty-one.”
}
-> END

=== ch5_se_console ===
# speaker: Screen Console
# portrait: ch5_storm_eye
~ ch5_begin()
{ ch5_fated():
    The console has taken the command and asks no more.
    ~ set_flag("poiDone:ch5_storm_eye:ch5_se_console", true)
    -> END
}
{ not get_flag("clue_well_priority"):
    A console with one big lever and a hundred small ones. Before touching the weather, it’s worth talking to whoever makes it.
    -> END
}
A map on the screen: a rust-red spiral, forty dots inside, one circled three times. “SCREEN MODE. CHANGE?”
+ [Leave the storm as it is.]
    You take your hand off the lever. Behind the glass the wall goes round, as it has for forty years.
    ~ set_flag("ch5_storm", "kept")
    -> done
+ [Shut the Screen down. #check: electronics 70 #lock]
    The lever moves stiffly. The red behind the glass slows, lies down, settles. For the first time in forty years the horizon is farther away than you thought. It’s blue.
    And then a dot lights up at the edge of the screen that wasn’t there before. And another.
    ~ set_flag("ch5_storm", "stopped")
    -> done
+ [Shrink the wall to rings around the nodes. #check: electronics 85 #lock]
    Forty circuits, each with its own offset. By evening the spiral tears into forty rings, and roads show through between them.
    -> narrowed
+ {get_flag("ch5_ilga_helps")} [Shrink the wall on Ilga’s beat. #check: electronics 70 #lock]
    “Cut on the in-breath,” she said. You wait for the breath, and the spiral falls apart by itself, into forty rings, as if it had wanted to for a long time.
    -> narrowed
+ {get_flag("ch3_way") == "engineer"} [Build a bypass from Pavel’s diagram. #check: repair 75 #lock]
    Pavel’s diagram is drawn on the back of a waybill: “in case you ever meet a big pipe.” It’s a big pipe. The diagram works.
    -> narrowed
+ [Think some more. #exit]
    -> END

= narrowed
~ set_flag("ch5_storm", "narrowed")
-> done

= done
~ set_flag("poiDone:ch5_storm_eye:ch5_se_console", true)
“COMMAND ACCEPTED. OPERATOR: NOT SPECIFIED. CLEARANCE: CONFIRMED.” You never entered any clearance.
-> END

=== ch5_se_archive ===
# speaker: Station Archive
# portrait: ch5_storm_eye
{ get_flag("clue_storm_shield"):
    Shelves of reels. You’ve taken everything from here that you could carry in your head.
    ~ set_flag("poiDone:ch5_storm_eye:ch5_se_archive", true)
    -> END
}
Reels up to the ceiling. Forty years of forecasts, and every one says “no change.”
+ [Find the very first order. #check: int 7 #lock]
    Day one isn’t on the first shelf. Somebody filed it under “Other.”
    -> found
+ [Run a database search. #check: electronics 60 #lock]
    The database answers in a minute: zero results for “storm,” one for “cloak.”
    -> found
+ [Step away. #exit]
    -> END

= found
“ASSIGN CONCEALMENT STATUS TO THE DUST FRONT. ADVERSARY: NABAT SYSTEM. ADVERSARY ACTIVE. ADVERSARY SEARCHING.” The date is yesterday’s. The order is renewed every morning.
~ set_flag("clue_storm_shield", true)
~ set_flag("poiDone:ch5_storm_eye:ch5_se_archive", true)
~ add_xp(150)
-> END
