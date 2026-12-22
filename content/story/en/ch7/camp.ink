// Chapter 7. The South Checkpoint, the Sappers' Camp (Rada, Frol the medic), the Minefield.

VAR ch7_rada_met = false
VAR ch7_mines_left = 5

=== ch7_cp_booth ===
# speaker: Checkpoint Booth
# portrait: ch7_checkpoint
The barrier is down. The booth is empty, but the speaker above the window clears a throat it doesn’t have.
{ get_flag("ch7_nabat_pact"):
    “ALLY. PROCEED.”
    -> END
}
“HALT. WHO GOES THERE. POSSIBLE ANSWERS: FRIEND. FOE. OTHER.”
{ get_flag("act1_order_paid") || get_flag("ch2_record") == "order":
    “THANK YOU FOR THE DATA TRANSMITTED VIA THE ORDER. IT HAS ALLOWED US TO INSTALL AN ADDITIONAL GUN NEST.” Something swivels behind the barrier.
}
+ [“Other.”]
    “OTHER,” the speaker agrees. “A RARE ANSWER. YOU ARE EXPECTED AT SILO SOUTH. PLEASE DO NOT DIE BEFORE THE MEETING.”
    ~ set_flag("reveal_ch7_silo_south", true)
    -> END
+ [Switch off the gun nests from the booth. #check: electronics 70 #lock]
    A breaker, a fuse, a second fuse hidden under the first. The barrels behind the barrier droop as if ashamed.
    ~ set_flag("ch7_cp_guns_off", true)
    ~ set_flag("poiDone:ch7_checkpoint:ch7_cp_booth", true)
    ~ add_xp(200)
    -> END
+ [Step away. #exit]
    -> END

// ── Rada ───────────────────────────────────────────────────────────

=== ch7_sapper_rada ===
# speaker: Rada
# portrait: ch7_sapper_rada
{ quest_status("ch7_main_alarm") == "none" && get_flag("ch6_done"):
    ~ start_quest("ch7_main_alarm")
}
{ ch7_rada_met:
    {~“Alive? Count my fingers.” Rada holds up ten. No, nine.|Rada taps a mine with a little hammer and listens like a doctor.|“Stay right where you are. Kidding. But get used to it.”}
    { gender == "f": 
        She adds: “Walk in my footprints, girl. They’ve been tested.”
    }
    -> hub
}
~ ch7_rada_met = true
~ set_flag("reveal_ch7_silo_south", true)
~ set_flag("reveal_ch7_minefield", true)
~ set_flag("reveal_ch7_barracks", true)
A woman in a scorched apron sits on a mine as if it were a stool, eating from a can.
“Don’t worry, it’s empty. I gutted it yesterday. Rada. I clear mines for the metal. Everybody pays me. I don’t like any of them.”
{ get_flag("ch3_rust_ally"):
    There’s a Rust gear on her apron. “Mother Vera talked about you. Said good things. I’ll still see for myself.”
  - else:
    Behind her, wounded Drifters lie under an awning. “Their caravan was following an old map. No mines on the map. Plenty in the ground.”
}
“Nabat is building an army underground. The Foundry, over there past the smoke. At night you can hear it counting.”
-> hub

= hub
* [How do I get in there?]
    “Through the gate, that’s loud. Across the Minefield, that’s quiet: there’s a tunnel to the reactor. Or you can talk, and that’s your department: every speaker around here is inviting you to Silo South. Ever so politely. Twenty years, and it never invited me once.”
    -> hub
* [Who else is alive around here?]
    “An old man in the Barracks. The medblock won’t let him die. And his platoon walks around him, glowing. If you want to live, don’t say hello.”
    -> hub
+ {quest_status("ch7_side_mines") == "none" && not get_flag("ch7_minefield_passed")} [Need a hand with the mines?]
    -> mines
+ {quest_status("ch7_side_mines") != "none" && get_flag("ch7_minefield_passed") && not get_flag("ch7_rada_ally")} [The passage is clear.]
    -> mines_done
+ {quest_status("ch7_side_mines") == "none" && get_flag("ch7_minefield_passed") && not get_flag("ch7_rada_ally")} [I crossed the Minefield.]
    -> mines_done
+ {get_flag("ch7_minefield_passed") && get_flag("ch7_nabat_met") && not get_flag("ch7_way_any")} [How do I blow up the reactor?]
    “Getting around the shop floor takes legs. Setting the charges takes hands. Either you rig them yourself, or you buy two shaped ones from me and fit them into the cooling, if you’re good with machinery. Then you run. That’s legs again.”
    { get_flag("ch7_rada_ally"):
        “I’m coming with you. Not for your sake. For twenty years I’ve wanted to hear it lose count.”
    }
    -> hub
+ {get_flag("ch7_way_any") && not get_flag("ch7_rada_after")} [About the Foundry.]
    -> after
+ [Show me what you’re selling.]
    ~ start_trade("ch7_sapper_rada")
    -> END
+ [I’ll be going. #exit]
    “In the footprints. Mine, not yours.”
    -> END

= mines
“Five of them across the passage. You can pull them yourself if your hands are steady. Or take my counter: it beeps on its own frequency, and the mines take offense and go off. But the beeping brings spiders. Arguing with those is your job.”
+ [I’ll do it.]
    ~ start_quest("ch7_side_mines")
    ~ set_flag("ch7_mine_counter", true)
    The counter is made from an alarm clock and a baby’s rattle. “Don’t laugh. It’s my best friend.”
    -> hub
+ [Later.]
    -> hub

= mines_done
~ set_flag("ch7_rada_ally", true)
~ give_item("ch7_mine_detector", 1)
~ add_xp(150)
Rada walks the passage there and back without once looking at her feet.
“All clear.” She hands you a mine detector. “Take it. I don’t need it, I can smell mines. If you need me, call. I don’t like people. You’re tolerable.”
-> hub

= after
~ set_flag("ch7_rada_after", true)
{ get_flag("ch7_foundry"):
  - "destroyed": “That’s enough metal for a hundred years.” Rada looks at the smoke. “And all of it warm.”
  - "halted": “It’s stopped. Quiet.” Rada listens. “It isn’t counting anymore. The old man stopped it? With a word?” She shakes her head. “And me with a sledgehammer for twenty years.”
  - "turned": “This morning a spider walked by, raised a leg, and fixed my fence.” Rada is silent for a long time. “I don’t know how to feel about that. The fence is straight.”
  - "active": Rada doesn’t look up. “I’ve seen your escort. I’ll sell you what you ask for. I won’t offer tea.”
}
-> hub

// ── Frol the medic ─────────────────────────────────────────────────

=== ch7_medic_frol ===
# speaker: Frol the Medic
# portrait: ch7_medic_frol
{~Frol pulls out a piece of shrapnel and drops it in a jar. The jar is nearly full.|“If you’re standing, you’re not my patient. If you sit down, you are.”}
+ [I need medicine.]
    ~ start_trade("ch7_medic_frol")
    -> END
* [Many wounded?]
    “Nine. Seven will make it.” He wipes his hands. “You know what Nabat did while we were dragging them out? Stopped shooting. And counted aloud. 'Enemy losses: nine. Our condolences.' I’d rather it had kept shooting.”
    -> ch7_medic_frol
* {get_flag("ch7_nabat_met") && not get_flag("ch7_kolyvan_peace")} [What’s keeping the old man in the Barracks alive?]
    “The medblock. Military issue, good stuff. You can shut it down gently if you know the sequence (Medicine 75). Then the man gets an hour with a clear head. An hour is a lot.”
    -> ch7_medic_frol
+ [See you. #exit]
    -> END

// ── The Minefield ──────────────────────────────────────────────────

=== ch7_mf_passage ===
# speaker: Passage across the Minefield
# portrait: ch7_minefield
{ get_flag("ch7_minefield_passed"):
    A path of stakes with red rags. On the far side is the hatch of the service tunnel to the Foundry.
    -> END
}
{ get_flag("ch7_mf_spiders") && not get_flag("ch7_mf_spiders_done"):
    The counter is beeping. Sapper spiders hurry toward the sound on all their legs. (Deal with them.)
    -> END
}
{ get_flag("ch7_mf_spiders_done"):
    -> counter_done
}
{ ch7_mines_left == 5:
    Five little mounds across the passage. Between them runs a trail. The last person to walk it didn’t walk it for long.
  - else:
    Mines left: {ch7_mines_left}.
}
-> mine

= mine
+ [Disarm a mine. #check: explosives 60 #lock]
    ~ ch7_mines_left -= 1
    {~Unscrew, hold, lift out. Don’t breathe.|This one has a surprise under its base. You remove the surprise too.|Rusty, mean, but honest.|A click. You wait. Nothing. A good word, “nothing.”}
    { ch7_mines_left > 0:
        Left: {ch7_mines_left}.
        -> mine
    }
    -> passed
+ {ch7_mines_left == 5} [Mark out a path around the mines. #check: explosives 70 #lock]
    You plant stakes where the mines aren’t. That’s harder than marking where they are.
    -> passed
+ {get_flag("ch7_mine_counter")} [Set down Rada’s counter and stand well back.]
    The counter beeps. One after another the mines go off in indignation. Then the ground stirs, and sapper spiders climb out of it to see who’s fooling around.
    ~ set_flag("ch7_mf_spiders", true)
    -> END
+ [Leave. In your own footprints. #exit]
    -> END

= counter_done
The spiders lie legs up, the craters are cooling. The counter is still beeping, proud and alone.
-> passed

= passed
~ ch7_mines_left = 0
~ set_flag("ch7_minefield_passed", true)
~ add_xp(250)
The passage is clear. On the far side of the field is a hatch marked “SERVICE TUNNEL. FOUNDRY.”
-> END
