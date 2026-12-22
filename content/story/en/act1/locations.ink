// Act 1. Story location objects: knot = POI id (type 'object'), the map runs it on tap.
// radio_tower: act1_tower_antenna. signal_bunker: act1_bunker_door, act1_bunker_core, act1_bunker_note.
// order_archive: act1_archive_plan.

VAR clue_tower_log = false      // relay maintenance log, signed "M."
VAR clue_bunker_note = false    // note: "Forgive me, Nata"
VAR clue_archive_pipe = false   // schematic: a pipe runs from Springhead to the Well
VAR act1_sleepers_alive = false // there's a pulse in the pods (hook for act 2)

// -- Relay tower ---------------------------------------------------

=== act1_tower_antenna ===
# speaker: Relay Tower
# portrait: radio_tower
{ get_flag("act1_antenna_fixed"):
    The antenna creaks in the wind, turned to the northeast. Your work is holding. For now.
    -> climb_extra
}
{ quest_status("main_01_signal") != "active":
    The rusted tower climbs into the sky like the spine of a prewar giant. Something hums softly up top. Nothing to do here yet.
    -> END
}
{ get_flag("act1_tower_clear"):
    -> climb
}
-> approach

= approach
At the foot of the tower: a tire fire and three scavengers. The boss, a wheezing type in a gas mask with no filter, is roasting something on a ramrod you’d rather not identify.
* [Circle the camp and climb the back ladder. #check: stealth 45]
    { check("stealth", 45):
        You move in the shadow of the struts, matching your steps to the crackle of the fire. Wheezer is telling a joke about a mutant and a bartender. A good one, judging by the laughter. The ladder creaks, but the laughter is louder.
        ~ set_flag("act1_tower_sneak", true)
        -> climb
      - else:
        A tin can clanks treacherously under your boot. The laughter cuts off.
        “Well, well. Dinner came to us.”
        -> fight
    }
* [Walk up openly and talk terms. #check: speech 50 #lock]
    -> talk
* {money() >= 30} [Offer them thirty tokens to stay out of your way.]
    ~ take_money(30)
    Wheezer bites the token, as if that tells him anything.
    “Climb wherever you like. But if you fall, your gear’s ours. That’s the rule.”
    ~ set_flag("act1_tower_talked", true)
    -> climb
* [Settle it by force.]
    -> fight
+ [Back off. #exit]
    You slip back behind the ruins. The scavengers didn’t notice you. Or pretended not to.
    -> END

= talk
“Hold it. Who are you?” Wheezer raises a sawed-off, without much enthusiasm.
“I need the antenna up top. You don’t. I climb up, twist some metal, and leave. You keep your dinner and stay free of holes.”
He thinks. You can see it: the gas mask puffs up and sags.
“…Something hums up there. At night. Shut it up and you can climb.”
~ set_flag("act1_tower_talked", true)
-> climb

= fight
~ set_flag("act1_tower_hostile", true)
“Get him!” The scavengers grab pipes and sawed-offs. The talking is over. Another kind of conversation begins.
(Clear out the scavengers at the tower, then come back to the antenna.)
-> END

= climb
Forty meters of rusted rungs. The wind tries to pluck you off the tower like a hat. At the top: a directional antenna with a busted socket, and the iron box of the relay, humming steadily. Someone keeps it fed.
-> climb_hub

= climb_hub
* {has_item("antenna_coil")} [Fit Vik’s coil. #check: repair 40]
    { check("repair", 40):
        The coil seats in the socket with a satisfied click. The antenna shudders and swings to the northeast.
      - else:
        You spend half an hour cursing into the wind, drop the nut twice, and nearly drop yourself once. But the coil goes in.
    }
    ~ take_item("antenna_coil", 1)
    -> fixed
* [Rig a contact from whatever’s in the junction box. #check: repair 60 #lock]
    You rip copper out of the dead junction box, twist it, wrap it, pray. The contact holds. Vik’s coil stays in your pocket. He’ll be glad to get it back.
    -> fixed
* [Feed the socket straight from the relay. #check: electronics 50 #lock]
    You run a wire from the humming box to the antenna. The relay goes quiet for a second, then hums again. In two voices now.
    -> fixed
* {not has_item("maintenance_log")} [Inspect the relay’s iron box.]
    -> log
+ [Climb down. #exit]
    -> END

= fixed
~ set_flag("act1_antenna_fixed", true)
{ has_item("maintenance_log"):
    ~ set_flag("poiDone:radio_tower:act1_tower_antenna", true)
}
The antenna faces northeast. Now Vik can take his bearing. All that’s left is to climb down without breaking your neck and tell him.
-> climb_extra

= climb_extra
* {not has_item("maintenance_log")} [Inspect the relay’s iron box.]
    -> log
+ [Climb down. #exit]
    -> END

= log
~ clue_tower_log = true
~ give_item("maintenance_log", 1)
{ get_flag("act1_antenna_fixed"):
    ~ set_flag("poiDone:radio_tower:act1_tower_antenna", true)
}
The box has fresh grease on it, and inside, under the lid: brand-new power cells stamped with the Rust’s mark and a swollen logbook wrapped in oilcloth.
“Relay power cells replaced. M.” Entry after entry, every season, in a bookkeeper’s hand: neat, pressed hard. The last one is six weeks old.
Someone from around here has been climbing up for twenty years to make the Voice louder.
{ get_flag("act1_antenna_fixed"):
    -> climb_extra
}
-> climb_hub

// -- Springhead bunker ---------------------------------------------

=== act1_bunker_door ===
# speaker: Blast Door
# portrait: signal_bunker
{ get_flag("act1_bunker_open"):
    The blast door stands open. Cold air and machine oil drift out from inside.
    -> END
}
{ quest_status("main_02_bunker") != "active":
    A round blast door set into the hillside. On it, a peeling stencil: “SPRINGHEAD” and a drop of water in a circle. Locked.
    -> END
}
A round blast door set into the hillside, a peeling stencil on it: “SPRINGHEAD” and a drop of water in a circle. Beside it, a panel with a card lock. A speaker above the door quietly invites you in, for the hundredth time today.
-> door_hub

= door_hub
* {has_item("bunker_keycard")} [Insert the keycard.]
    The lock thinks it over. Slowly, like an old man trying to recall a name. Then it blinks green.
    -> open
* {not get_flag("act1_door_burned")} [Open the panel and short the lock. #check: electronics 60]
    { check("electronics", 60):
        You pull the cover, find the lock’s power bus, and bridge two contacts, careful as a surgeon. The lock gives up without a siren.
        ~ set_flag("act1_door_hacked", true)
        -> open
      - else:
        The panel hisses, spits sparks, and burns out. Somewhere deep in the hill a siren wakes up, then dies. Now only the card will open this.
        ~ set_flag("act1_door_burned", true)
        ~ set_flag("act1_bunker_alarm", true)
        -> door_hub
    }
* [Pry the drive with a crowbar: the mechanism is simple. #check: repair 55 #lock]
    You find the drive’s inspection hatch, jam the crowbar into the gear, and heave. The door groans back a hand’s width, then another.
    ~ set_flag("act1_door_hacked", true)
    -> open
+ [Step away. #exit]
    -> END

= open
~ set_flag("act1_bunker_open", true)
~ set_flag("poiDone:signal_bunker:act1_bunker_door", true)
The blast door rolls aside. Inside, lamps come on, one after another, deeper and deeper, as if someone has been expecting guests for a long time.
“Welcome to Springhead shelter,” the speaker says in the same even voice. “Please proceed to the reception area.”
-> END

=== act1_bunker_security ===
# speaker: Security Console
# portrait: signal_bunker
{ get_flag("act1_security_done"):
    The security console blinks a single green lamp. You won’t get anything more out of it.
    -> END
}
In a niche by the airlock: a security console. Oily keyboard, a screen with burned-in lines.
“SECURITY: ACTIVE. WARDEN-1: PATROL, RECEPTION HALL. PERIMETER TURRETS: ON DUTY.”
Somewhere deep in the hill, something big shifts its weight.
-> security_hub

= security_hub
* [Put the Warden into maintenance mode. #check: electronics 55 #lock]
    Menu, another menu, password “0000”: pre-war engineers were people too. “WARDEN-1: MAINTENANCE. RETURNING TO CHARGE.”
    A hum from the depths, a clang, then silence. The Warden has backed into its niche and killed its floodlight.
    ~ set_flag("act1_warden_offline", true)
    ~ add_xp(450)
    -> done
* [Retarget the turrets on the Warden. #check: electronics 40]
    { check("electronics", 40):
        You rewrite the target table: “WARDEN-1” moves from friendlies to intruders. The turrets swing round with a grinding screech.
        Deeper in, barrels hammer short and angry, then something big swears for a long time in servo whine. The Warden took a beating, and the turrets ran dry and went quiet.
        ~ set_flag("act1_turrets_turned", true)
        ~ add_xp(150)
        -> done
      - else:
        The console flashes “UNAUTHORIZED ACCESS” and howls. Hatches slam along the corridors: security is coming.
        ~ set_flag("act1_bunker_alarm", true)
        -> done
    }
* [Swap the turret wiring onto the Warden’s channel. #check: repair 50 #lock]
    You pull a panel, find the harness tagged “TURRETS — IFF”, and swap two pairs of wires. The turrets no longer recognize their own.
    Deeper in, barrels hammer short and angry. When it dies down, the Warden is limping and the turrets are silent: out of ammo.
    ~ set_flag("act1_turrets_turned", true)
    ~ add_xp(150)
    -> done
+ [Step away. #exit]
    -> END

= done
~ set_flag("act1_security_done", true)
~ set_flag("poiDone:signal_bunker:act1_bunker_security", true)
-> END

=== act1_bunker_note ===
# speaker: Note
# portrait: signal_bunker
~ clue_bunker_note = true
~ set_flag("poiDone:signal_bunker:act1_bunker_note", true)
Behind the airlock console, under a can full of cigarette butts: a folded notebook page. The handwriting is neat, a bookkeeper’s, pressed hard.
“One more season. Cells replaced, relay greased. The quota is being met. The water flows.”
“Forgive me, Nata. Every time I tell myself you’re only sleeping.”
“M.”
-> END

=== act1_bunker_core ===
# speaker: Springhead Terminal
# portrait: signal_bunker
{ not get_flag("act1_bunker_open"):
    No way in while the blast door is locked.
    -> END
}
{ not get_flag("act1_core_seen"):
    -> reveal
}
The reception hall. Rows of frosted pods. The terminal blinks its cursor patiently.
-> core_hub

= reveal
The reception hall is long as a bread line. Along the walls: pods, hundreds of pods, frosted over from the inside. In some of them you can make out faces.
The terminal in the middle of the hall comes alive on its own, as if it has wanted to talk to someone for a long time.
“SPRINGHEAD ALERT AND WATER SUPPLY STATION. MODE: RECEIVING POPULATION. ADMITTED: 212.”
“STATUS OF ADMITTED: PRESERVATION.”
“WATER SUPPLY QUOTA FOR SITE WELL-1: BEING MET.”
“LAST RELAY MAINTENANCE: OPERATOR WELL-1, 41 DAYS AGO.”
Well-1. Two hundred and twelve people under frost, and water that hasn’t run dry in forty years.
The Voice isn’t a person. The Voice is bait. And someone in the Well has been bringing it batteries for twenty years.
{ attr("int") >= 6 || skill("electronics") >= 40:
    Below, in small type, a line the terminal doesn’t read aloud: “REGISTER OF ADMITTED: 212. OPERATORS: 1 (ACTIVE: HEIR OPERATOR, NUMBER 213).”
    ~ set_flag("clue_213", true)
}
~ set_flag("act1_core_seen", true)
-> core_hub

= core_hub
* [Shut down the transmitter. #check: electronics 50 #lock]
    You find the menu line “BROADCAST: ON” and switch it to “OFF”. The terminal thinks.
    “WARNING. ENDING BROADCAST WILL REDUCE POPULATION INFLOW. WATER SUPPLY QUOTA WILL BE REVISED.”
    Somewhere up top, twelve kilometers away, Vik pulls off his headphones at the sudden silence.
    ~ set_flag("act1_voice_off", true)
    ~ add_rep("voice", -10)
    -> core_hub
* [Copy the station’s memory to a drive.]
    The terminal spits a dusty drive into the tray without argument. “LOG COPY. ACCESS: OPERATOR.” Apparently you’ve already been signed up as an operator.
    ~ set_flag("act1_order_data", true)
    -> core_hub
* [Check the nearest pod. #check: medicine 50]
    { check("medicine", 50):
        You wipe the frost off the window and find a sensor on the side of the pod. There’s a pulse. Slow, once every half minute, like a frog in winter.
        They’re alive. Probably. If you can call that living.
        ~ act1_sleepers_alive = true
        ~ set_flag("act1_sleepers_alive", true)
      - else:
        The pod won’t budge, and the sensors tell you nothing. Under the frost, a face. Asleep, or not.
    }
    -> core_hub
+ [Leave. #exit]
    -> END

// -- Order archive -------------------------------------------------

=== act1_archive_plan ===
# speaker: Order Archive
# portrait: order_archive
{ clue_archive_pipe:
    The Springhead schematic lies on the keeper’s desk, pinned down by his snoring.
    -> END
}
In a cabinet labeled “7-40”: a roll of blueprint. Springhead station, cross-section: reception hall, generator room, pump room.
From the pump room a thick line runs southwest, labeled “WATER MAIN. DISTRIBUTION POINT: WELL-1”.
The archive keeper snores in his chair. He seems to be dreaming of something quiet.
~ clue_archive_pipe = true
~ set_flag("poiDone:order_archive:act1_archive_plan", true)
~ add_xp(40)
-> END
