// Chapter 7. The South Checkpoint, the Sappers' Camp (Rada, Frol the medic), the Minefield.

VAR ch7_rada_met = false
VAR ch7_mines_left = 5

=== ch7_cp_booth ===
# speaker: Checkpoint Booth
# portrait: ch7_checkpoint
The barrier is down and the booth is empty. But the speaker above the window clears a throat it doesn’t have.
{ get_flag("ch7_nabat_pact"):
    “YOU HAVE BEEN IDENTIFIED AS AN ALLY OF NABAT. PROCEED. YOU WILL NOT BE FIRED UPON.”
    -> END
}
“HALT, WHO GOES THERE? YOU HAVE APPROACHED THE MILITARY SITE NABAT-SOUTH. IDENTIFY YOURSELF BY CHOOSING ONE OF THREE ANSWERS: ‘FRIEND,’ ‘FOE,’ OR ‘OTHER.’”
{ get_flag("act1_order_paid") || get_flag("ch2_record") == "order":
    “WE THANK YOU FOR THE DATA YOU GAVE TO THE ORDER, WHICH THE ORDER PASSED ON TO US. IT HAS ALLOWED US TO INSTALL AN ADDITIONAL GUN NEST HERE.” Something behind the barrier swivels in your direction.
}
+ [“Other.”]
    “YOUR ANSWER, ‘OTHER,’ IS ACCEPTED,” the speaker agrees. “IT IS RARELY CHOSEN. WE WISH TO SPEAK WITH YOU AT THE MAIN TERMINAL IN SILO SOUTH. PLEASE DO NOT DIE BEFORE THAT MEETING.”
    ~ set_flag("reveal_ch7_silo_south", true)
    -> END
+ [Switch off the gun nests from the booth. #check: electronics 70 #lock]
    You throw the breaker, then pull a fuse, then a second fuse hidden under the first. The barrels behind the barrier droop as if ashamed.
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
    {~“Still alive? Then count your fingers. That’s how we start the morning around here.” Rada holds up all ten of hers. No, nine.|Rada taps a mine with a little hammer and listens like a doctor. “Give me a minute. This one hasn’t decided yet whether to blow up.”|“Stay right where you are and don’t move! I’m kidding, I’m kidding. But get used to it, because next time I might not be.”}
    { gender == "f": 
        She adds: “And you’d better walk in my footprints, girl. I’ve already been over them, and as you can see, I didn’t blow up.”
    }
    -> hub
}
~ ch7_rada_met = true
~ set_flag("reveal_ch7_silo_south", true)
~ set_flag("reveal_ch7_minefield", true)
~ set_flag("reveal_ch7_barracks", true)
A woman in a scorched apron sits on a mine as if it were a stool, eating from a can.
“Don’t worry, it’s empty. I gutted it yesterday. I’m Rada. I clear the mines around here and sell them for the metal. Everybody pays me: the caravans, the Rust, the Order. Nobody said I have to like them for it, so I don’t.”
{ get_flag("ch3_rust_ally"):
    A Rust gear is sewn on her apron. “Mother Vera told me about you, and she had good things to say. I trust her, but I’ll still see for myself what sort of person you are.”
  - else:
    Behind her, wounded Drifters lie under an awning. “Their caravan was following an old map, and there are no mines marked on it. The mines were laid later, and nobody corrected the map. So the medic and I had to drag them off the field.”
}
“There’s a military machine from the old war down there under the ground. It’s called Nabat, and it’s building itself an army. Its Foundry is over there, past that smoke, where machines put together more machines. At night you can hear it counting the finished ones out loud.”
-> hub

= hub
* [How do I get in there?]
    “You can go in through the gate, but that’s loud, and you’ll have to fight. The Minefield is the quiet way: there’s a tunnel to the reactor on the far side. Or you can talk first, since Nabat is politely inviting you to Silo South from every speaker. I’ve been digging around here for twenty years, and it’s never once invited me.”
    -> hub
* [Who else is alive around here?]
    “There’s an old man in the Barracks, the last soldier of the garrison. He’d have died long ago, but Nabat’s medblock won’t let him. And his platoon still walks around him, so full of radiation they glow. They don’t know anyone anymore, so don’t even think of saying hello.”
    -> hub
+ {quest_status("ch7_side_mines") == "none" && not get_flag("ch7_minefield_passed")} [Need a hand with the mines?]
    -> mines
+ {quest_status("ch7_side_mines") != "none" && get_flag("ch7_minefield_passed") && not get_flag("ch7_rada_ally")} [The passage is clear.]
    -> mines_done
+ {quest_status("ch7_side_mines") == "none" && get_flag("ch7_minefield_passed") && not get_flag("ch7_rada_ally")} [I crossed the Minefield.]
    -> mines_done
+ {get_flag("ch7_minefield_passed") && get_flag("ch7_nabat_met") && not get_flag("ch7_way_any")} [How do I blow up the reactor?]
    “First you take the tunnel around the shop floor, and you don’t let the patrol see you. Then you set charges on the reactor. Either you rig them yourself, if you know how, or you buy two shaped ones from me and fit them into the cooling, if you’re good with machinery. After that, run for the exit as fast as you can, because it’ll blow quickly.”
    { get_flag("ch7_rada_ally"):
        “And I’m coming with you. Don’t flatter yourself, it’s not for your sake. I’ve been listening to it count every night for twenty years, and I’d dearly love to hear it lose its place.”
    }
    -> hub
+ {get_flag("ch7_way_any") && not get_flag("ch7_rada_after")} [About the Foundry.]
    -> after
+ [Show me what you’re selling.]
    ~ start_trade("ch7_sapper_rada")
    -> END
+ [I’ll be going. #exit]
    “Just walk in the footprints, and make sure they’re mine, not yours. Yours haven’t been tested yet. Mine have held up for twenty years.”
    -> END

= mines
“There are five mines across the passage, and I need them gone. You can pull them by hand, if your hands are steady. Or you can take my counter: it beeps on their frequency, and the mines go off by themselves. The trouble is, the beeping brings Nabat’s sapper spiders running, and you’ll be the one fighting them off. Clear the passage and I’ll pay you.”
+ [I’ll do it.]
    ~ start_quest("ch7_side_mines")
    ~ set_flag("ch7_mine_counter", true)
    The counter is made from an alarm clock and a baby’s rattle. “And don’t laugh, please. It’s saved my life more often than everyone I know put together.”
    -> hub
+ [Later.]
    -> hub

= mines_done
~ set_flag("ch7_rada_ally", true)
~ give_item("ch7_mine_detector", 1)
~ add_xp(150)
Rada walks the passage there and back without once looking at her feet.
“All clear. You didn’t miss a single one.” She hands you a mine detector. “Take it, it’s yours. I can smell mines without it. If you decide to blow up the Foundry, call me and I’ll come along. I don’t like people as a rule, but you I can put up with.”
-> hub

= after
~ set_flag("ch7_rada_after", true)
{ get_flag("ch7_foundry"):
  - "destroyed": “Well, now I’ve got enough metal for a hundred years. All I have to do is go and pick it up.” Rada looks at the smoke over the Foundry. “And it’s all still warm. The nights have gone so quiet, too, with nobody counting anymore.”
  - "halted": “The Foundry’s stopped, and it isn’t counting anymore. Do you hear that?” Rada listens. “They say the old man in the Barracks shut it down with a single word.” She shakes her head. “And I’ve been walking around it with a sledgehammer for twenty years, thinking there was no other way.”
  - "turned": “One of Nabat’s spiders came by this morning. I was already reaching for a grenade when it raised a leg and fixed my fence.” Rada is silent for a long time. “I’ve been blowing them up for twenty years, and now I don’t know how to feel about it. The fence is straight, too. Straighter than it was before.”
  - "active": Rada doesn’t look up. “I’ve seen your escort, and I know who your friends are now. I’ll sell to you, because I sell to everybody. But I won’t be offering you tea, so don’t wait for it.”
}
-> hub

// ── Frol the medic ─────────────────────────────────────────────────

=== ch7_medic_frol ===
# speaker: Frol the Medic
# portrait: ch7_medic_frol
{~Frol pulls a piece of shrapnel out of a wounded man and drops it in a jar. “I’ll need to start a second jar soon. This one’s nearly full. Rada sells them for scrap.”|“If you walked in here on your own two feet, you’re not my patient yet. If you sit down and can’t get up again, give me a shout.”}
+ [I need medicine.]
    ~ start_trade("ch7_medic_frol")
    -> END
* [Many wounded?]
    “Nine people, and seven of them will live.” He wipes his hands. “Do you know what Nabat did while Rada and I were dragging them out? It stopped shooting and announced to the whole field: ‘Enemy losses are nine persons. Please accept our condolences.’ Honestly, I’d rather it had kept on shooting.”
    -> ch7_medic_frol
* {get_flag("ch7_nabat_met") && not get_flag("ch7_kolyvan_peace")} [What’s keeping the old man in the Barracks alive?]
    “It’s a military medblock. It’s a fine machine, just a stubborn one. If you yank the tubes out, the old man dies on the spot. But if you know the sequence, you can shut it down gently (Medicine 75). Then he’ll have an hour with a clear head to decide for himself what to do. Take it from a medic: an hour is a very long time.”
    -> ch7_medic_frol
+ [See you. #exit]
    -> END

// ── The Minefield ──────────────────────────────────────────────────

=== ch7_mf_passage ===
# speaker: Passage across the Minefield
# portrait: ch7_minefield
{ get_flag("ch7_minefield_passed"):
    A path of stakes with red rags runs across the field. On the far side is the hatch of the service tunnel to the Foundry.
    -> END
}
{ get_flag("ch7_mf_spiders") && not get_flag("ch7_mf_spiders_done"):
    Rada’s counter is beeping, and sapper spiders hurry toward the sound on all their legs. (Deal with them.)
    -> END
}
{ get_flag("ch7_mf_spiders_done"):
    -> counter_done
}
{ ch7_mines_left == 5:
    Five little mounds lie across the passage, with a mine under each. A trail winds between them, but the last person to walk it didn’t walk it for long.
  - else:
    Mines left: {ch7_mines_left}.
}
-> mine

= mine
+ [Disarm a mine. #check: explosives 60 #lock]
    ~ ch7_mines_left -= 1
    {~You unscrew the cap, hold down the spring, and lift out the fuse. You don’t breathe the whole time.|This mine has a surprise under its base, a second fuse. You take that out too.|This mine is rusty and mean, but honest, with no booby traps.|Something clicks under your fingers. You wait, and nothing happens. It’s a good word, “nothing.”}
    { ch7_mines_left > 0:
        Mines left in the passage: {ch7_mines_left}.
        -> mine
    }
    -> passed
+ {ch7_mines_left == 5} [Mark out a path around the mines. #check: explosives 70 #lock]
    You plant stakes where the mines aren’t. That’s harder than marking where they are.
    -> passed
+ {get_flag("ch7_mine_counter")} [Set down Rada’s counter and stand well back.]
    The counter beeps, and one after another the mines go off, as if in indignation. Then the ground stirs, and sapper spiders climb out of it to see who’s fooling around.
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
