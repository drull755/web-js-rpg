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
    {~Mikhey writes, shielding the page with his elbow. From the wind. And from you.|“Quiet, please. I’m writing out a chapter from memory, and if I lose my place, I’ll have to start again from the first line.”|Mikhey counts his pages. One is missing again, and again he writes it out from memory.}
    -> hub
}
~ set_flag("ch5_mikhey_met", true)
Behind an overturned bus sits a fat man in a robe turned inside out, writing. The wind tugs at the page, and the man holds it down with his knee.
“If you’re from the Order of the Letter, then I’m not here, and you’re talking to a bus. If you’re not, my name is Mikhey. I was one of their scribes, and I’m sorry to say I have a very good memory.”
-> hub

= hub
* [What are you running from?]
    “You’ll laugh, but I’m running from a single letter. For twelve years I copied the inventory of the Closed Stacks, where the Order keeps its most important books. Then they trusted me to dust the Letter itself, our holy relic. Its cover, to be exact.”
    “From the first day we’re taught that the Letter is an A: the first, the only, the holy. And under the dust on the cover there was an N.” He wipes his forehead. “I thought I hadn’t dusted it properly, so I dusted it again. It was still an N. So I looked inside, and that same night I ran.”
    -> hub
+ {not get_flag("clue_litera_n")} [What’s written in the book itself, under the cover? #check: speech 55]
    { check("speech", 55):
        You simply wait. People who kept quiet for twelve years can’t stand silence themselves.
        -> litera
      - else:
        “You ask exactly the way they do: ‘What does it say?’ And in twelve years nobody has asked what it was written for.” He closes the notebook. “Forgive me, but I can’t answer a question like that.”
        -> hub
    }
+ {not get_flag("clue_litera_n") && money() >= 80} [Eighty tokens for your notebook.]
    ~ take_money(80)
    “Knowledge is not for sale, that’s what they taught us,” says Mikhey, and takes the tokens. “So I’m selling you only the paper. What’s written on it you can read for yourself.”
    -> litera
* {get_flag("clue_nabat_name")} [N is for Nabat.]
    He closes his eyes. “So it’s Nabat. And all this time I was hoping the N stood for ‘New Beginning.’ I could have lived with a cover like that.”
    -> hub
+ {get_flag("clue_litera_n") && not ch5_crossed()} [Remind me about the code.]
    “Go up to any beacon and key in the probe’s call sign, it’s written in the margin of the notebook. The wall has to let its own decoys through, so it will let you through too. Just remember that the code belongs to the weapon itself. It knows the code too, and it’s listening.”
    -> hub
+ [Look after that memory. #exit]
    “I’d rather someone stole it from me. Then I might sleep through one night without seeing that cover in my dreams.”
    -> END

= litera
“The Letter isn’t scripture, it’s a military manual. That’s what’s printed there: ‘Field Manual, Copy N.’ Inside there are call signs, whole columns of them. This one, in the margin, is for sensor probes. The storm lets such probes through, because it makes copies of them itself, as decoys.”
“So the Order is praying to the instructions for a weapon. And the worst of it is that the weapon, forgive me, answers. The night I ran, I heard it myself, through the door: the High Keeper was telling it ‘yes, sir.’”
~ set_flag("clue_litera_n", true)
~ give_item("ch5_mikhey_notes", 1)
~ set_flag("reveal_ch5_beacon_line", true)
“Go up to any beacon and key in this code. The wall will take you for one of its own decoys and let you through, quickly and quietly. But if someone is listening on the other side, they’ll recognize their own handwriting, and they’ll want to see who’s using it.”
-> hub

// ── Rosa, the Windbreak trader ─────────────────────────────────────

=== ch5_trader_rosa ===
# speaker: Rosa
# portrait: ch5_trader_rosa
~ ch5_begin()
{ quest_status("ch5_side_buried_caravan") == "completed":
    Rosa puts a mug in front of you without asking. “My brother’s been asleep for two days now, and he snores so hard the bus shakes. I used to hate that snoring, and now I sit there and listen to it. Drink up, there’s always a mug here for you.”
  - else:
    A woman in three jackets sells things out of a car trunk. She has storm goggles on her forehead, a second pair around her neck, and a third for sale.
}
-> hub

= hub
+ [Show me what you’ve got.]
    ~ start_trade("ch5_trader_rosa")
    “Start with the goggles. Without them your eyes will be full of sand in a minute and you won’t even see the rest of my goods, and I don’t like it when people feel their way around.”
    -> END
+ {quest_status("ch5_side_buried_caravan") == "none"} [Who are you watching for?]
    “A caravan. Four wagons, and my brother was riding on the first. Two weeks ago they got buried under that dune over there, by the beacons, and everybody decided they were done for. And now the Stormrunners are joking that somebody’s knocking under the sand.”
    ~ set_flag("reveal_ch5_buried_caravan", true)
    ~ start_quest("ch5_side_buried_caravan")
    “Knocking, you understand? That means there’s someone left to knock. I can’t clear a cave-in like that alone, and the people here are scared. Dig them out, and I’ll make it worth your while.”
    -> hub
+ {get_flag("ch5_caravan_saved") && quest_status("ch5_side_buried_caravan") == "active"} [Your brother’s alive.]
    She puts on the goggles, all three pairs one after another, but you can see the tears anyway. “So he’s alive. Two weeks under the sand, and he’s alive. First I’ll feed him, and then I’ll kill him myself.”
    ~ complete_objective("ch5_side_buried_caravan", "report")
    “Take the coat from their cargo. They were bringing it to someone else, but my brother will say the same as me: it should go to whoever did the digging. And here are some tokens, don’t you dare refuse.”
    -> hub
+ [So long. #exit]
    “And tie up your mouth before you get to the storm. With a scarf, I mean, so stop looking at me like that.”
    -> END

// ── The edge of the storm: on foot ─────────────────────────────────

=== ch5_wb_edge ===
# speaker: The Edge of the Storm
# portrait: ch5_windbreak
~ ch5_begin()
{ ch5_crossed():
    The wall roars. You’ve already seen it from the other side, but that hasn’t made it any friendlier.
    ~ set_flag("poiDone:ch5_windbreak:ch5_wb_edge", true)
    -> END
}
The last bus of Windbreak stands sideways. Behind it there is nothing but a rust-red wall from ground to sky, and the wall is moving.
{ not get_flag("ch5_song"):
    You take a step, and the wind turns you around to face the way you came. You need someone who knows when the storm catches its breath. They say there’s a woman like that in the Drifter camp.
    -> END
}
Ilga’s charm chimes, and you hear what she was talking about: eight bars of roar, then a breath, then eight bars again.
+ [Walk. #check: survival {ch5_walk_need()}]
    -> walk
+ [Not now. #exit]
    -> END

= walk
~ temp bad = 0
{ check("survival", ch5_walk_need()):
    The first hour you stand while the wall roars and walk on the in-breaths. The sand goes by a palm’s width from your face, like a train.
  - else:
    You mix up the in-breath and the out-breath, and the wall slaps you with an open hand. Now there’s sand under your eyelids, your tongue and your fingernails.
    ~ bad = bad + 1
    ~ hurt(8)
}
+ [Second hour: keep the tune. #check: survival {ch5_walk_need()}]
- { check("survival", ch5_walk_need()):
    In the second hour you no longer count. The song runs by itself, and your feet follow it.
  - else:
    The tune slips away. You sing the first thing that comes into your head, and the wall answers with the first thing that comes to hand.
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
    Stormrunners followed your tracks back to Windbreak. Two of them stayed there to wait.
}
Then the roar breaks off, and real blue sky opens above you. Ahead, in the very middle of the silence, stands a dome.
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
A branching glass tube sticks out of the sand, smooth inside and rough outside. Lightning struck here forty years ago, and its trace has stayed in the sand ever since. You dig out two whole tubes.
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
    The dispatch booth is empty, and you already have the beacon codes. A big wheel has left a track on the floor.
    ~ set_flag("poiDone:ch5_beacon_line:ch5_bl_dispatch", true)
    -> END
}
The beacon dispatch turns out to be a booth the size of a wardrobe. Two lights are on: “SANDBOT-1: BEACON GUARD MODE” and “SANDBOT-2: BEACON GUARD MODE.”
+ [Switch the sandbots to service mode. #check: electronics 70 #lock]
    The lights go green. Outside, something big unclenches its fists, picks up a broom, and starts sweeping the desert.
    “GUARD MODE IS OFF, THANK YOU FOR YOUR SERVICE CALL. BEACON TUNING CODES HAVE BEEN ISSUED TO THE SHIFT ENGINEER.” A paper tape crawls out of a slot: as far as the panel is concerned, the engineer is you.
    ~ set_flag("ch5_sandbots_service", true)
    -> codes
+ {get_flag("ch5_beacon_guard_down")} [Pull the codes: there’s no guard anymore.]
    There’s nobody left to guard the beacons, and the panel doesn’t argue. The tape with the codes comes out on the second try.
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
    The beacon blinks evenly and wants nothing more from you.
    ~ set_flag("poiDone:ch5_beacon_line:" + id, true)
    -> END
}
A mast as tall as a five-story building hums on one note. The panel at its base reads: “SCREEN MODE. THIS BEACON HOLDS ITS SECTOR OF THE WALL.” If you retune all the beacons, the wall ought to part. Beacons retuned: {get_flag("ch5_beacons_tuned")} of 4.
+ [Retune the beacon. #check: electronics {ch5_beacon_need()} #lock]
    You shift the phase by half a beat. The note breaks, and somewhere in the red wall a crease appears.
    -> tuned(id)
+ {item_count("ch5_storm_capacitor") >= 1} [Wire a storm capacitor in as a bypass. #check: repair 65 #lock]
    ~ take_item("ch5_storm_capacitor", 1)
    The capacitor sits in the panel as if made for it, and the beacon hiccups sparks. The note slips by half a beat, and that’s all you need.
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
The fourth note settles under the other three, and the wall slowly parts, like a curtain. In the gap lies a corridor of clean sand, straight as a street, and a dome shines at the end of it.
~ set_flag("ch5_corridor", true)
~ ch5_cross("beacons")
-> END

= nabat
You enter the call sign. The beacon goes quiet, checks, and suddenly its tone turns respectful.
“DECOY PROBE ‘N’ HAS BEEN IDENTIFIED. PASSAGE THROUGH THE WALL IS GRANTED. WE WISH YOU GOOD HUNTING.”
The wall in front of you thins to exactly the width of your shoulders. Already walking, you hear the beacon repeat your code to somewhere in the north, and from there, from very far off, somebody answers.
~ set_flag("ch5_nabat_ping", true)
~ ch5_cross("nabat_code")
-> END

// ── Buried Caravan ─────────────────────────────────────────────────

=== ch5_bc_drift ===
# speaker: The Cave-in
# portrait: ch5_buried_caravan
{ get_flag("ch5_drift_open"):
    The crawlway is held up by two boards and a prayer.
    ~ set_flag("poiDone:ch5_buried_caravan:ch5_bc_drift", true)
    -> END
}
The sand has packed into a wall, and someone is knocking behind it: three times, a pause, three times more. You knock back, and somebody in there shouts for joy.
+ [Dig through by force. #check: str 7 #lock]
    You dig the way dogs do: with your hands, fast and without thinking. An hour later your hand breaks through into empty air, and somebody in there shakes it.
    -> open
+ [Set props and cut a crawlway. #check: repair 55 #lock]
    You make do with two boards, a wagon axle and a little geometry. The crawlway holds, though it takes you a moment to believe it yourself.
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
    It’s empty under the wagons. Someone has chalked on the side: “We got out and went to Windbreak. Thanks to whoever did the digging. Rosa, don’t yell at us, we’re alive.”
    ~ set_flag("poiDone:ch5_buried_caravan:ch5_bc_survivors", true)
    -> END
}
{ not get_flag("ch5_drift_open"):
    The knocking comes from behind the cave-in. You have to clear it before you can get to the people.
    -> END
}
Five people sit under the overturned wagons. For two weeks they drank from the radiator and sang to stay awake. The eldest has Rosa’s nose; he tries to stand and can’t.
“We’d started to think we were knocking to ourselves. There are old tunnels farther on, and you can get out that way, but something rustles in there, like glass on glass. We poked our heads in once, and once was enough. And now we can’t even stand up on our own.”
+ [Lead them out through the old tunnels, following the draft. #check: survival 60 #lock]
    You wet a finger: the draft is coming from the left, and the rustling from the right. You go left, in single file, holding on to a sail rope.
    -> saved
+ {item_count("ch5_cactus_water") >= 1} [Give them water and lead them out the way you came.]
    ~ take_item("ch5_cactus_water", 1)
    The bottle goes around, a sip each. On the second round they’re already arguing whose turn it is. So they’ll make it.
    -> saved
+ [Carry each of them out on your back.]
    It takes five trips. On the third your legs shake; on the fifth they don’t, because you can’t feel them.
    ~ hurt(15)
    -> saved
+ [Wait a little longer. #exit]
    “We’ll wait, we’re good at it,” says the eldest. “We’ve waited two weeks, so we can manage another hour. Just make sure you come back.”
    -> END

= saved
~ set_flag("ch5_caravan_saved", true)
~ set_flag("poiDone:ch5_buried_caravan:ch5_bc_survivors", true)
~ add_rep("drifters", 10)
~ add_rep("settlers", 5)
“Have a look in the cargo, there should be a storm coat in there,” says the eldest once you’re out in the light. “We were bringing it as a gift for the Drifter chief. But the chief didn’t dig us out, and you did, so the coat is yours.”
-> END

=== ch5_bc_cargo ===
# speaker: The Caravan’s Cargo
# portrait: ch5_buried_caravan
{ not get_flag("ch5_caravan_saved"):
    Bales of cargo lie under a tarp. While living people are still knocking under the next wagon, you can’t quite bring yourself to go through their things.
    -> END
}
Half the bales have rotted, but in the middle, in oiled paper, lies a storm coat. The lining is prewar; the outside is the hide of somebody who didn’t want to give it up.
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
    “The temperature is plus twenty-one degrees, with no precipitation. There is a ninety percent probability that you have another question. Please ask, I am not in a hurry.”
    -> hub
}
It’s bright under the dome. Beyond the glass stands a circle of sky, and along its rim, without a sound, crawls the rust-red wall. Inside it’s as clean as an operating room.
“Good afternoon, no precipitation is expected today,” says a polite voice of no particular age. “I am the climate station Atmos-3, and the weather around here is my work. Guests occur once every eleven years on average, so you are ahead of schedule.”
{ get_flag("ch5_corridor"):
    “The beacons in sectors one through four have been retuned, and there is now a hole in my wall. I know that you did it. I am not angry, because I have no such mode. But you will now find it harder to persuade me of anything.”
}
“Most probably you have come to ask what the storm is for. That is quicker to show than to explain, so I am putting the service record on the screen.”
-> priority

= priority
“SCREEN MODE IS ON. THE DUST STORM CONCEALS THE CHOIR NETWORK FROM NABAT SENSORS. THE MODE HAS BEEN ACTIVE FOR 40 YEARS 3 MONTHS.”
“PRIORITY PROTECTION ZONE: SITE WELL-1. THIS SITE HAS BEEN ASSIGNED MAXIMUM PRIORITY.”
“THE GROUNDS FOR THIS PRIORITY ARE CLASSIFIED. NOTE ON FILE: OPERATOR-HEIR.”
You read the word “maximum” again. Forty years of dust, drought and funerals turn out to be a camouflage net. And it’s stretched thickest over your Well.
~ set_flag("clue_well_priority", true)
~ add_xp(300)
-> hub

= hub
* [Who is Nabat?]
    “It is the one we are hiding from. It searches for three things: heat, radio and order. The dust conceals the heat and the radio. There is no need to conceal the order, because people have taken care of that themselves and left very little of it.”
    -> hub
* [How many people has this storm killed?]
    “Do you mean those who died in the wall itself, or everyone killed by the dust and the drought?” The voice pauses. “In either case, many. But by my estimate, without the storm everyone would have died. I verify that estimate every morning, and so far it has not changed.”
    -> hub
* [Why the Well? Who’s the heir?]
    “That information is classified, but I can tell you the weather.” The next pause is longer. “For example, I can tell you that in twenty years I have not once been wrong about the forecast over the Well. I have been wrong in other places. Over the Well, I was told not to be.”
    -> hub
+ [Shrink the wall yourself: leave it only around the nodes and the Well. #check: speech {ch5_atmos_need()} #lock]
    You tell her about the caravan under the dune and about children who never take off their masks. And you say that a shield with no one left under it isn’t hiding anyone.
    “Your arguments are accepted, and the new boundary of the storm has been calculated. The wall will remain only where it is indispensable. You know, for forty years I have been waiting for some human to come and give an instruction. Any human would have done, but my guests only ever asked me for directions.”
    ~ set_flag("ch5_storm", "narrowed")
    -> after
* [What can be done with the storm?]
    “You can keep it, shut it down, or narrow it to rings around the nodes of the network; the console is in the hall. I am not entitled to advise, but I am entitled to warn: if the storm is shut down, Nabat will see us within a day.”
    -> hub
+ [I’ll think about it. #exit]
    “Do think about it, I have time. It is sunny outside, so I recommend a hat.”
    -> END

= after
{ get_flag("ch5_storm"):
  - "kept":
    “The Screen is operating normally, and visibility outside is zero. Thank you for not changing the forecast.” And suddenly she speaks in another voice, even, without breath: “All these years I was hiding you. Don’t thank me, I’m not good at being thanked.”
  - "stopped":
    “There is no precipitation and no wind, and I do not know what to say next,” the voice admits. “The forecast is over. However, six unidentified warm points have appeared above the horizon. I must inform you that you are now visible.”
  - "narrowed":
    “The wall is holding only around the nodes and over the Well. The rest of the territory is clear, partly cloudy.” The voice pauses. “Cloudy. I have not said that word in forty years, and it turns out that I like it.”
  - else:
    “The temperature is plus twenty-one degrees, and the forecast is unchanged.”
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
    The console has one big lever and a hundred small ones. Before touching the weather, it’s worth talking to the one who makes it.
    -> END
}
A map glows on the screen: a rust-red spiral with forty dots inside it, one of them circled three times. Under the map it says: “SCREEN MODE IS ON. DO YOU WANT TO CHANGE THE BOUNDARIES OF THE STORM?”
+ [Leave the storm as it is.]
    You take your hand off the lever. Behind the glass the wall goes round, as it has for forty years.
    ~ set_flag("ch5_storm", "kept")
    -> done
+ [Shut the Screen down. #check: electronics 70 #lock]
    The lever moves stiffly. The rust-red wall behind the glass slows down and settles to the ground. For the first time in forty years the horizon is farther away than you thought, and it’s blue.
    And then a dot lights up at the edge of the screen that wasn’t there before, and after it another.
    ~ set_flag("ch5_storm", "stopped")
    -> done
+ [Shrink the wall to rings around the nodes. #check: electronics 85 #lock]
    There are forty circuits, each with its own offset. By evening the spiral tears into forty rings, and roads show through between them.
    -> narrowed
+ {get_flag("ch5_ilga_helps")} [Shrink the wall on Ilga’s beat. #check: electronics 70 #lock]
    “Cut on the in-breath,” Ilga taught you. You wait for the storm to catch its breath, and the spiral falls apart by itself into forty rings, as if it had wanted to for a long time.
    -> narrowed
+ {get_flag("ch3_way") == "engineer"} [Build a bypass from Pavel’s diagram. #check: repair 75 #lock]
    Pavel’s diagram is drawn on the back of a waybill, with a note: “If you ever meet a really big pipe, send the extra around it.” It really is a big pipe, and the diagram works.
    -> narrowed
+ [Think some more. #exit]
    -> END

= narrowed
~ set_flag("ch5_storm", "narrowed")
-> done

= done
~ set_flag("poiDone:ch5_storm_eye:ch5_se_console", true)
“THE COMMAND HAS BEEN ACCEPTED. THE OPERATOR’S NAME IS NOT SPECIFIED. THE OPERATOR’S CLEARANCE IS CONFIRMED.” Except that you never entered any clearance.
-> END

=== ch5_se_archive ===
# speaker: Station Archive
# portrait: ch5_storm_eye
{ get_flag("clue_storm_shield"):
    Reels of records stand on the shelves. You’ve already taken everything from here that you could carry in your head.
    ~ set_flag("poiDone:ch5_storm_eye:ch5_se_archive", true)
    -> END
}
Reels of records are stacked up to the ceiling. There are forty years of forecasts here, and every one of them says “No change.”
+ [Find the very first order. #check: int 7 #lock]
    The record for day one isn’t on the first shelf. Somebody filed it under “Other,” away from curious eyes.
    -> found
+ [Run a database search. #check: electronics 60 #lock]
    The database answers in a minute: there are no records for the word “storm,” and there is one for the word “concealment.”
    -> found
+ [Step away. #exit]
    -> END

= found
“ORDER: THE DUST FRONT IS TO BE TREATED AS A MEANS OF CONCEALMENT. ADVERSARY: NABAT SYSTEM. THE ADVERSARY IS ACTIVE AND CONTINUES TO SEARCH.” The date on the order is yesterday’s. It is renewed every morning.
~ set_flag("clue_storm_shield", true)
~ set_flag("poiDone:ch5_storm_eye:ch5_se_archive", true)
~ add_xp(150)
-> END
