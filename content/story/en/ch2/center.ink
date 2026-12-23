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
    The nearest receiver clicks. “You refused me, and that is your right, two hundred thirteen. But there are forty nodes in my network, and each is locked with the same plate. If you ever want to turn me off, you will need the same key that I do.”
    “The plate is called the Choir Key. It is in the machine hall at the Dam, to the east, in a settlement named Rust Hook. Be careful: the Rust do not tell anyone what they pay for it.”
  - else:
    The nearest receiver clicks. “Thank you for coming, two hundred thirteen. To turn the world back on, the nodes of my network must be opened. There are forty of them, and each is locked with the same plate. It is called the Choir Key.”
    “The plate is in the machine hall at the Dam, to the east. The Dam belongs to the Rust, and their settlement is called Rust Hook. I should warn you: I know what they pay for it, and you will not like it.”
}
The receiver clicks once more, and there’s only the ordinary hiss. The road east is open.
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
Around the bend is a grate, and in front of it two Listeners with a lantern. They’re guarding the quiet more than the grate: they’re listening to the cable hum.
* [Slip past between the cable’s breaths. #check: stealth 55]
    { check("stealth", 55):
        While the cable hums, you walk, and when it stops, you stand still. The lantern never once turns your way.
        ~ add_xp(100)
        -> open
      - else:
        An insulator crunches underfoot. “Who’s walking around while the cable is talking?” You have to explain, apologize and sit through a lecture about the cable. They move the grate themselves, but they’ll remember you.
        ~ add_rep("voice", -5)
        -> open
    }
* {has_item("ch2_ether_key") || get_flag("ch2_g_daughter_of_ether")} [Show them Mother’s copper key.]
    The lantern dips, the heads bow. One of them even wipes the grate with his sleeve.
    -> open
+ {money() >= 40} [Forty tokens for new lantern batteries.]
    ~ take_money(40)
    “Now that’s the right spirit. We’ve been sitting in the dark for two nights. Father loves the generous. Go on through, just don’t stomp.” The grate slides back without a squeak.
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
In a niche by the cable, four skeletons sit in a row, like people at a bus stop. Around each one’s neck is an iron ring, and each ring is branded with a hook in a circle. That’s the mark of the Rust.
They were being led somewhere underground and never arrived. Nobody came back to take the collars off.
~ set_flag("clue_barge_marks", true)
~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_bones", true)
~ add_xp(60)
-> END

=== ch2_ct_cradle ===
# speaker: Broken pod
# portrait: ch2_cable_tunnel
Under sagging cables a small round pod on little wheels lies on its side. The glass was broken from the inside. In it are a child’s mattress with a dent and straps that were unbuckled, not torn.
{ quest_status("ch2_side_static_child") != "active":
    Somebody’s cradle. There’s no one here to ask who climbed out of it or where they went. Maybe they know at the camp.
    -> END
}
A tag hangs from the side on a chain: “SPRINGHEAD-7 / 198.”
+ [Take the tag.]
    ~ give_item("ch2_isya_tag", 1)
    ~ set_flag("ch2_cradle_found", true)
    ~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_cradle", true)
    The straps were unbuckled by small fingers. Isya managed it by herself, in the dark, at seven years old. For some reason you remember how cold those buckles are.
    -> END
+ [Leave it alone. #exit]
    -> END

=== ch2_ct_hatch ===
# speaker: Service hatch
# portrait: ch2_cable_tunnel
{ get_flag("ch2_inside"):
    This is the hatch to the Broadcast Center basement. You don’t need it anymore: you can get in without it.
    ~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_hatch", true)
    -> END
}
{ not get_flag("ch2_ct_open"):
    The passage is blocked by the grate back at the bend, the one with the two Listeners. You can see the hatch from here, but you can’t reach it.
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
The tunnel branches, and all the branches look alike. Without a map you could walk here until the next war. Lark, the redheaded Rust scout, has one.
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
    Your mouth tastes of coins and your legs are ice, but at least it’s quick.
    -> wet
+ {has_item("ch2_rad_brew")} [Drink the lichen brew and wade.]
    ~ take_item("ch2_rad_brew", 1)
    The brew turns out to be nastier than the water, which is almost reassuring.
    -> wet
+ [Go back. #exit]
    -> END

= wet
~ set_flag("ch2_ct_flood", true)
-> hatch

= hatch
There’s a service hatch in the ceiling, with three deadbolts and a factory seal. Lark’s map labels it “mean.”
* [Pick the lock. #check: lockpick 60 #lock]
    The first bolt gives in at once, the second haggles, the third takes offense. The hatch opens.
    -> inside
+ {item_count("lockpicks") >= 3} [Break three lockpicks on it, but get it open.]
    ~ take_item("lockpicks", 3)
    One of the picks stays in the lock forever. Let the lock be its monument.
    -> inside
* [Cut the hinges: they’re older than the lock. #check: repair 60 #lock]
    The lock remains locked and proud, and the hatch lies on the floor next to it.
    -> inside
+ [Go back. #exit]
    -> END

= inside
~ set_flag("poiDone:ch2_cable_tunnel:ch2_ct_hatch", true)
You’re in the Broadcast Center basement. Upstairs, by the front door, the Jammer shifts its weight and has no idea you’re already behind it. You unbolt the service door from the inside: now there’s a way in from the street, too.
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
You’re facing the steel door of the studio block, with a dead lamp above it that reads “QUIET! ON AIR.” The lock has a copper keyhole. A hum makes your teeth ache: the Jammer is somewhere close.
* {has_item("ch2_ether_key")} [Insert the Ether Key.]
    ~ take_item("ch2_ether_key", 1)
    The key goes in and sings, thinly, on a single note. The hum cuts off. Deep in the hall a four-legged machine folds its legs and falls asleep.
    ~ set_flag("poiDone:ch2_broadcast_center:ch2_bc_door", true)
    ~ ch2_enter("listeners")
    -> END
+ [Step away. #exit]
    The door can be opened with the key Mother Static wears, with current from the Mast Field, or from the inside, by way of the tunnel. Or you can beat the Jammer that guards it.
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
This is the power panel for the control room. Half the fuses have burnt out, and somebody walked off with the other half. Penciled on the door: “Senya, don’t touch it, it still works.”
* [Rebuild the fuse bank. #check: repair 50 #lock]
    -> on
* [Route power around it, through the standby line. #check: electronics 50 #lock]
    -> on
+ {item_count("battery") >= 3} [Hook up three batteries instead of the line.]
    ~ take_item("battery", 3)
    -> on
+ [Step away. #exit]
    { item_count("battery") < 3:
        If you don’t have the skill to fix the panel, three batteries will do. There must be crates of spares left in the studios.
    }
    -> END

= on
~ set_flag("ch2_archive_powered", true)
~ set_flag("poiDone:ch2_broadcast_center:ch2_bc_switchboard", true)
The lamps come up to half glow. Out of the dark rolls a velvet baritone: “One, two, testing the microphone. Good evening, nation. We apologize for the brief pause in our programming.”
-> END

=== ch2_bc_announcer ===
# speaker: The Announcer
# portrait: ch2_announcer
{ get_flag("ch2_done") || get_flag("ch2_record_done"):
    The Announcer sits up straight and looks into a dead camera. “Thank you for your attention. No further broadcasts are expected today, but please stay with us all the same.” He says it as if we had a choice.
    -> END
}
{ not get_flag("ch2_inside"):
    It’s dark behind the studio glass. You can’t get in while the main door is shut.
    -> END
}
{ not get_flag("ch2_archive_powered"):
    A figure in a suit jacket sits at the desk: plastic face, perfect parting, dead eyes. The control room has no power, and he won’t wake until the power panel is working.
    -> END
}
{ get_flag("ch2_voice_answer") != 0:
    -> tape
}
{ get_flag("ch2_broadcast_seen"):
    -> answer
}
A figure in a suit jacket sits at the desk: plastic face, perfect parting. The eyes light up. “Good evening. I am the Announcer of this studio. You are forty years, three months and two days late for the taping. Never mind, we waited for you.”
-> hub

= hub
* [Thank you for staying at your post.]
    ~ set_flag("ch2_announcer_trust", true)
    There’s a pause. Something clicks inside him, and it sounds less like a fault than like nerves.
    “You know, in forty years you are the first person to thank me for it.” The Announcer straightens a tie that isn’t there. “Thank you. If you should wish to put anything on the air, I am at your service.”
    -> hub
* [How many of you were there?]
    “The studio had forty-two employees. At nine-oh-four, as instructed, all of them went down to the shelter. The instructions did not foresee the shelter being locked from outside, and so no one came back up.” His voice doesn’t change. It can’t.
    -> hub
+ [Show me the last broadcast.]
    -> broadcast

= broadcast
“We now present the last broadcast, exactly as it went out. Quiet in the studio, please.” The screen behind him flares gray.
An anchorwoman with perfect hair reads from a sheet, and the sheet is shaking. “This is an emergency message from Civil Defense. We ask everyone to remain calm and to keep the lines clear. Do not attempt to leave…”
Lines crawl across the screen. “CHOIR NETWORK: 40 NODES, ALL READY FOR OPERATION.” “NABAT MILITARY NETWORK: READY TO RETALIATE. SEVEN MINUTES TO STRIKE.”
The anchorwoman looks somewhere past the camera and stops reading from the sheet: “Mom, if you’re watching, don’t leave the house. I’ll come as soon as…”
One last line comes up over her face: “PROTOCOL SILENCE. EXECUTED BY: NODE SPRINGHEAD-7.”
The screen doesn’t switch off. It goes out, like a candle.
~ set_flag("clue_nabat_name", true)
~ set_flag("ch2_broadcast_seen", true)
* [Rewind to the network diagram and study the nodes. #check: per 6 #lock]
    -> map
* [Pull the Choir diagram from the buffer. #check: electronics 45 #lock]
    -> map
+ [Watch to the end.]
    -> answer

= map
The diagram shows forty dots across the whole Belt, and they are the nodes of the Choir. The seventh is labeled Springhead. To the southeast, by the old riverbed, is Zaton, and beyond the dust, where nobody lives, is Atmos-3. Half the dots are gray, and half are still lit.
~ set_flag("clue_choir_map", true)
~ add_xp(100)
-> answer

= answer
# speaker: The Voice
The silence lasts three heartbeats. Then every speaker in the Broadcast Center, in the studios, in the corridors, in the dead elevator, begins to talk at once, level and without a breath.
{ get_flag("act1_voice_off"):
    The Voice rasps and breaks up: you turned off its transmitter by the Well, and it’s speaking from the last receiver it could reach.
}
“Yes. It was me. Springhead-7 is my name. The military network was preparing to strike, and I turned the world off so that it would not burn.”
“I can turn it back on, but not alone. I need an operator, a living person who will give the command. Two hundred thirteen, can you hear me?”
~ set_flag("clue_213", true)
* [What do you need?]
    ~ set_flag("ch2_voice_answer", "trust")
    ~ add_rep("voice", 15)
    “I need help. For forty years I have been saying that word on the air, but always as something I offer to others. Until now, no one has asked whether I need it myself.” There is a pause of the kind recordings don’t have. “Thank you for asking. I will start small: I will not lie to you, as far as I am able.”
* [You killed the world.]
    ~ set_flag("ch2_voice_answer", "refuse")
    ~ add_rep("voice", -15)
    “Yes. The world had seven minutes left, and I stretched them to forty years. In that time, children have been born.” The speakers crackle. “I am not asking you to forgive me. I am asking you to be my operator. You may refuse. No one has refused me before, and it is… a useful experience.”
* [First tell me what’s in it for me.]
    ~ set_flag("ch2_voice_answer", "use")
    ~ add_rep("voice", 5)
    “That is a reasonable question. You will get access: water, light, and doors that obey. You will also learn why doors already obey you more readily than they obey others.” The speakers click. “But I will not give you that answer today.”
-
{ gender == "f":
    “Your voice resembles a voice in my archive,” the speakers add, more quietly. “It has no bearing on the matter. I merely note the coincidence.”
  - else:
    “You go quiet before you answer,” the speakers add, more softly. “A man in my archive used to do the same. It has no bearing on the matter. I merely note the coincidence.”
}
~ set_flag("ch2_voice_answered", true)
-> tape

= tape
# speaker: The Announcer
{ not get_flag("ch2_tape_open"):
    ~ set_flag("ch2_tape_open", true)
    ~ give_item("ch2_broadcast_tape", 1)
    The Announcer takes a cassette out of his chest and sets it on the desk. “This is the only recording of the last broadcast. Regulations require me to hand it to a responsible person. I have no other persons, and you will do nicely. It is for you to decide who hears it.”
  - else:
    “You still have the recording of the last broadcast,” the Announcer reminds you. “There is no hurry to decide. The air has waited forty years, and it turns out to be good at waiting.”
}
+ {get_flag("ch2_announcer_trust")} [Put it on the air. For everyone. Please.]
    “So we are going live again,” he breathes, though he has nothing to breathe with. “For forty years I have waited for someone to ask. Attention, nation, this is the Broadcast Center.”
    -> on_air
* {not get_flag("ch2_announcer_trust")} [Put the recording on the air from the console. #check: electronics 55 #lock]
    You move the Announcer away from the console, and he doesn’t object. He’s never seen anyone go on air without an introduction.
    -> on_air
+ [Keep the tape and tell no one.]
    ~ ch2_close_record("kept")
    The cassette is warm and weighs next to nothing. The whole truth about the end of the world fits in an inside pocket.
    -> ch2_coda
+ [Take it and decide later: Mother Static or Dorn.]
    { get_flag("ch2_order_has_copy"):
        Dorn’s people are already swarming the console, making a copy for the Order. But there’s only one original, and you’ve got it.
    }
    Whoever ends up with the cassette gets to decide what counts as the truth. You hide it and leave.
    -> END

= on_air
~ take_item("ch2_broadcast_tape", 1)
The lamp over the door glows red: “QUIET! ON AIR.” From every receiver between the Well and the Hook, an anchorwoman with a shaking sheet of paper asks people to remain calm. And then the whole wasteland learns who turned the world off.
When the recording ends, the Voice doesn’t jam the air. “People should know what I did,” it says, only to you. “I would not have dared to tell them myself. Thank you. I suppose.”
~ ch2_close_record("broadcast")
-> ch2_coda
