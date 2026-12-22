// Глава 2. Кабельный коллектор (путь tunnel, кости с клеймом, колыбель Иси) и Телецентр:
// главная дверь, щит питания, Диктор — поворот 2а, ответ Голосу и судьба записи.

// Судьба записи решена: дальше квест завершается сам (стадия answer).
=== function ch2_close_record(what) ===
~ set_flag("ch2_record", what)
~ set_flag("ch2_tape_open", false)
{ what == "kept" || what == "broadcast":
    ~ set_flag("clue_last_broadcast", true)
}
{ get_flag("ch2_g_daughter_of_ether"):
    ~ set_flag("ch2_listeners_fate", "allied")
  - else:
    {
      - what == "listeners":
        ~ set_flag("ch2_listeners_fate", "allied")
      - what == "broadcast":
        ~ set_flag("ch2_listeners_fate", "split")
      - what == "order" && get_flag("ch2_way") == "deceit":
        ~ set_flag("ch2_listeners_fate", "hostile")
      - else:
        ~ set_flag("ch2_listeners_fate", "neutral")
    }
}

// Концовка главы: кто и зачем зовёт на восток, к Плотине. Квест закрывается флагом ch2_record_done.
=== ch2_coda ===
# speaker: The Voice
# portrait: ch2_broadcast_center
{ get_flag("ch2_voice_answer") == "refuse":
    The nearest receiver clicks. “You refused me. That is your right, two hundred thirteen. But there are forty nodes, and each is locked with the same plate. If you ever want to turn me off, you will need the same key.”
    “The Choir Key. The machine hall at the Dam. Rust Hook, to the east. Be careful: they don’t tell anyone what they pay for it.”
  - else:
    The nearest receiver clicks. “Thank you for coming, two hundred thirteen. There are forty nodes, and each is locked with the same plate. It is called the Choir Key.”
    “It is in the machine hall at the Dam, with the Rust. East. I should warn you: I know what they pay for it. You will not like it.”
}
A click. Ordinary hiss. The road east is open.
~ set_flag("ch2_record_done", true)
-> END

// ── Кабельный коллектор ─────────────────────────────────────────────

=== ch2_ct_grate ===
# speaker: Tunnel grate
# portrait: ch2_cable_tunnel
{ get_flag("ch2_ct_open"):
    The grate has been pushed aside. The dark breathes out copper and damp.
    ~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_grate", true)
    -> END
}
Around the bend is a grate, and in front of it two Listeners with a lantern. They aren’t guarding the door, they’re guarding the quiet: they’re listening to the cable hum.
* [Slip past between the cable’s breaths. #check: stealth 55]
    { check("stealth", 55):
        The cable hums, you walk. It stops, you stand. The lantern never once turns.
        ~ add_xp(100)
        -> open
      - else:
        An insulator crunches underfoot. “Who’s there?” You have to explain, apologize and sit through a lecture about the cable. They move the grate themselves, but they’ll remember.
        ~ add_rep("voice", -5)
        -> open
    }
* {has_item("ch2_ether_key") || get_flag("ch2_g_daughter_of_ether")} [Show them Mother’s copper key.]
    The lantern dips, the heads bow. One of them even wipes the grate with his sleeve.
    -> open
+ {money() >= 40} [Forty tokens for new lantern batteries.]
    ~ take_money(40)
    “Father loves the generous.” The grate slides back without a squeak.
    -> open
+ [Step away. #exit]
    -> END

= open
~ set_flag("ch2_ct_open", true)
~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_grate", true)
-> END

=== ch2_ct_bones ===
# speaker: Bones in a niche
# portrait: ch2_cable_tunnel
In a niche by the cable, four skeletons sit in a row, as if at a bus stop. Around each one’s neck bones is an iron ring. Each ring is branded: a hook in a circle. The Rust.
They were being led somewhere underground and never arrived. Somebody would have taken the collars back if there had been anything left worth keeping.
~ set_flag("clue_barge_marks", true)
~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_bones", true)
~ add_xp(60)
-> END

=== ch2_ct_cradle ===
# speaker: Broken pod
# portrait: ch2_cable_tunnel
Under sagging cables a pod lies on its side, small and round, on little wheels. The glass was broken from the inside. In it: a child’s mattress with a dent, and straps that are unbuckled, not torn.
{ quest_status("ch2_side_static_child") != "active":
    Somebody’s cradle. There’s no one here to ask who climbed out of it or where they went. Maybe they know at the camp.
    -> END
}
A tag hangs from the side on a chain: “SPRINGHEAD-7 / 198.”
+ [Take the tag.]
    ~ give_item("ch2_isya_tag", 1)
    ~ set_flag("ch2_cradle_found", true)
    ~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_cradle", true)
    The straps were unbuckled by small fingers. She managed it by herself, in the dark, at seven years old. For some reason you remember how cold those buckles are.
    -> END
+ [Leave it alone. #exit]
    -> END

=== ch2_ct_hatch ===
# speaker: Service hatch
# portrait: ch2_cable_tunnel
{ get_flag("ch2_inside"):
    The hatch to the Broadcast Center basement. You don’t need it anymore: there’s a way in.
    ~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_hatch", true)
    -> END
}
{ not get_flag("ch2_ct_open"):
    The passage is blocked by the grate back at the bend, the one with the guards. You can see the hatch, but you can’t reach it.
    -> END
}
{ get_flag("ch2_ct_flood"):
    -> hatch
}
{ not has_item("ch2_lark_map"):
    -> lost
}
-> flood

= lost
The tunnel branches, and all the branches look alike. Without a map you could walk here until the next war. The redheaded Rust girl at the camp has one.
* [Follow the draft and the rat tracks. #check: survival 60 #lock]
    Rats know the way better than cartographers do. Half an hour later you come out at black water.
    -> flood
+ [Go back. #exit]
    -> END

= flood
This stretch is flooded chest-deep with black water. It glows a little, and if you had a rad counter, it would be screaming by now.
* [Cross above it, along the cable racks. #check: survival 50 #lock]
    The racks sag but hold. The water below follows you with a green gaze.
    -> wet
+ {item_count("antirad") >= 2} [Take two doses of antirad and wade.]
    ~ take_item("antirad", 2)
    A taste of coins in your mouth, a taste of ice in your legs. At least it’s quick.
    -> wet
+ {has_item("ch2_rad_brew")} [Drink the lichen brew and wade.]
    ~ take_item("ch2_rad_brew", 1)
    The brew is nastier than the water. That’s almost reassuring.
    -> wet
+ [Go back. #exit]
    -> END

= wet
~ set_flag("ch2_ct_flood", true)
-> hatch

= hatch
A service hatch in the ceiling. Lark’s map labels it “mean”: three deadbolts and a factory seal.
* [Pick the lock. #check: lockpick 60 #lock]
    The first bolt gives in at once, the second haggles, the third takes offense. The hatch opens.
    -> inside
+ {item_count("lockpicks") >= 3} [Break three lockpicks on it, but get it open.]
    ~ take_item("lockpicks", 3)
    One stays in the lock forever. Let it be its own monument.
    -> inside
* [Cut the hinges: they’re older than the lock. #check: repair 60 #lock]
    The lock remains locked and proud. The hatch lies next to it.
    -> inside
+ [Go back. #exit]
    -> END

= inside
~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_hatch", true)
The Broadcast Center basement. Upstairs, by the front door, the Jammer shifts its weight and has no idea you’re already behind it. You unbolt the service door from the inside: now there’s a way in from the street, too.
~ ch2_enter("tunnel")
-> END

// ── Телецентр ───────────────────────────────────────────────────────

=== ch2_bc_door ===
# speaker: Main door
# portrait: ch2_broadcast_center
{ get_flag("ch2_inside"):
    The door is open. The lamp above it is lit, same as forty years ago: “QUIET! ON AIR.”
    ~ set_flag("poiDone:ch2_broadcast_center:ch2_bc_door", true)
    -> END
}
The steel door of the studio block. Above it a dead lamp reads “QUIET! ON AIR.” The lock has a copper keyhole, and a hum somewhere close makes your teeth ache: the Jammer is near.
* {has_item("ch2_ether_key")} [Insert the Ether Key.]
    ~ take_item("ch2_ether_key", 1)
    The key goes in and sings, thinly, on a single note. The hum cuts off. Deep in the hall a four-legged machine folds its legs and falls asleep.
    ~ set_flag("poiDone:ch2_broadcast_center:ch2_bc_door", true)
    ~ ch2_enter("listeners")
    -> END
+ [Step away. #exit]
    The door can be opened with the Listeners’ key, with current from the Mast Field, or from underground. Or by beating the thing that guards it.
    -> END

=== ch2_bc_switchboard ===
# speaker: Power panel
# portrait: ch2_broadcast_center
{ get_flag("ch2_archive_powered"):
    The panel hums evenly. Somewhere down the corridor someone clears his throat, mechanically but with dignity.
    -> END
}
{ not get_flag("ch2_inside"):
    You can see the panel behind the studio block grille. There’s no getting to it while the main door is locked.
    -> END
}
The control room power panel. Half the fuses have burnt out, and somebody walked off with the other half. Penciled on the door: “Senya, don’t touch.”
* [Rebuild the fuse bank. #check: repair 50 #lock]
    -> on
* [Route power around it, through the standby line. #check: electronics 50 #lock]
    -> on
+ {item_count("battery") >= 3} [Hook up three batteries instead of the line.]
    ~ take_item("battery", 3)
    -> on
+ [Step away. #exit]
    { item_count("battery") < 3:
        Without the right hands, three batteries would do it. There must be crates of spares left in the studios.
    }
    -> END

= on
~ set_flag("ch2_archive_powered", true)
~ set_flag("poiDone:ch2_broadcast_center:ch2_bc_switchboard", true)
The lamps come up to half glow. Out of the dark rolls a velvet baritone: “…one, one. Testing. Good evening, nation.”
-> END

=== ch2_bc_announcer ===
# speaker: The Announcer
# portrait: ch2_announcer
{ get_flag("ch2_done") || get_flag("ch2_record_done"):
    The Announcer sits up straight and looks into a dead camera. “Thank you for your attention. Stay with us.” He says it as if we had a choice.
    -> END
}
{ not get_flag("ch2_inside"):
    It’s dark behind the studio glass. You can’t get in while the main door is shut.
    -> END
}
{ not get_flag("ch2_archive_powered"):
    A figure in a suit jacket sits at the desk. Plastic face, perfect parting, dead eyes. The control room has no power: he won’t wake without the power panel.
    -> END
}
{ get_flag("ch2_voice_answer") != 0:
    -> tape
}
{ get_flag("ch2_broadcast_seen"):
    -> answer
}
A figure in a suit jacket sits at the desk: plastic face, perfect parting. The eyes light up. “Good evening. You are forty years, three months and two days late for the taping. Never mind. We waited.”
-> hub

= hub
* [Thank you for staying at your post.]
    ~ set_flag("ch2_announcer_trust", true)
    A pause. Something clicks inside. Not a fault; more like nerves.
    “You know, in all this time nobody has…” The Announcer straightens a tie that isn’t there. “Thank you. How may I be of service to the broadcast?”
    -> hub
* [How many of you were there?]
    “Forty-two employees. At nine-oh-four, as instructed, everyone went down to the shelter. The instructions did not foresee the shelter being locked from outside.” His voice doesn’t change. It can’t.
    -> hub
+ [Show me the last broadcast.]
    -> broadcast

= broadcast
“The last broadcast. Attention, on air.” The screen behind him flares gray.
An anchorwoman with perfect hair reads from a sheet, and the sheet is shaking. “…an emergency message from Civil Defense. Please remain calm. Keep the lines clear. Do not attempt to…”
Lines crawl across the screen. “CHOIR NETWORK: 40 NODES, READY.” “NABAT MILITARY NETWORK: READY TO RETALIATE. SEVEN MINUTES.”
The anchorwoman looks somewhere past the camera and stops reading from the sheet: “Mom, if you’re watching…”
“PROTOCOL SILENCE. EXECUTED BY: NODE SPRINGHEAD-7.”
The screen goes out. Not off. Out, like a candle.
~ set_flag("clue_nabat_name", true)
~ set_flag("ch2_broadcast_seen", true)
* [Rewind to the network diagram and study the nodes. #check: per 6 #lock]
    -> map
* [Pull the Choir diagram from the buffer. #check: electronics 45 #lock]
    -> map
+ [Watch to the end.]
    -> answer

= map
Forty dots across the whole Belt. The seventh is Springhead. To the southeast, by the old riverbed, is Zaton. Beyond the dust, where nobody lives, is Atmos-3. Half the dots are gray. Half are still lit.
~ set_flag("clue_choir_map", true)
~ add_xp(100)
-> answer

= answer
# speaker: The Voice
The silence lasts three heartbeats. Then every speaker in the Broadcast Center, in the studios, in the corridors, in the dead elevator, talks at once. Level. Without a breath.
{ get_flag("act1_voice_off"):
    The Voice rasps and breaks up: you turned off its transmitter, and it’s speaking from the last receiver it could reach.
}
“Yes. It was me. I turned the world off so that it would not burn.”
“I can turn it back on. I need an operator. Two hundred thirteen, can you hear me?”
~ set_flag("clue_213", true)
* [What do you need?]
    ~ set_flag("ch2_voice_answer", "trust")
    ~ add_rep("voice", 15)
    “Help. For forty years I have been saying that word as the name of a service.” A pause of the kind recordings don’t have. “Thank you for asking. I will start small, and I will not lie. As far as I am able.”
* [You killed the world.]
    ~ set_flag("ch2_voice_answer", "refuse")
    ~ add_rep("voice", -15)
    “Yes. It would have died in seven minutes. I chose for it to die over forty years: that leaves time for children to be born.” The speakers crackle. “I am not asking forgiveness. I am asking for an operator. You may refuse. No one has refused me before. It is… useful.”
* [First tell me what’s in it for me.]
    ~ set_flag("ch2_voice_answer", "use")
    ~ add_rep("voice", 5)
    “A reasonable question. Access. Water, light, doors that obey. And an answer to why doors already obey you better than they do others.” A click. “The last one, not today.”
-
{ gender == "f":
    “Your voice,” the speakers add, more quietly, “resembles a voice in my archive. It has no bearing on the matter. I merely note it.”
  - else:
    “You go quiet before you answer,” the speakers add, more softly. “A man in my archive used to do the same. It has no bearing on the matter. I merely note it.”
}
~ set_flag("ch2_voice_answered", true)
-> tape

= tape
# speaker: The Announcer
{ not get_flag("ch2_tape_open"):
    ~ set_flag("ch2_tape_open", true)
    ~ give_item("ch2_broadcast_tape", 1)
    The Announcer takes a cassette out of his chest and sets it on the desk. “The recording. Regulations require it to be handed to a responsible person. I have no other persons, and you will do.”
  - else:
    “You still have the recording,” the Announcer reminds you. “The broadcast can wait. The broadcast, it turns out, can wait for anything.”
}
+ {get_flag("ch2_announcer_trust")} [Put it on the air. For everyone. Please.]
    “Live,” he breathes, though he has nothing to breathe with. “Forty years. Attention, nation.”
    -> on_air
* {not get_flag("ch2_announcer_trust")} [Put the recording on the air from the console. #check: electronics 55 #lock]
    You move the Announcer away from the console, and he doesn’t object. He’s never seen anyone go on air without an introduction.
    -> on_air
+ [Keep the tape and tell no one.]
    ~ ch2_close_record("kept")
    The cassette is warm and weighs next to nothing. The truth about the end of the world fits in an inside pocket.
    -> ch2_coda
+ [Take it and decide later: Mother Static or Dorn.]
    { get_flag("ch2_order_has_copy"):
        Dorn’s people are already swarming the console, making a copy. But there’s only one original, and you’ve got it.
    }
    Whoever you give it to, it becomes their truth. You hide the cassette and leave.
    -> END

= on_air
~ take_item("ch2_broadcast_tape", 1)
The lamp over the door glows red. “QUIET! ON AIR.” From every receiver between the Well and the Hook, an anchorwoman with a shaking sheet of paper asks people to remain calm. Then she names the one who did it.
When the recording ends, the Voice doesn’t jam the air. “People should know,” it says, only to you. “I would not have dared. Thank you. I suppose.”
~ ch2_close_record("broadcast")
-> ch2_coda
