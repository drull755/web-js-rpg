// ch10_ch_chair: final_choice, five endings (chapters.md §3).

=== function ch10_can_new_air() ===
~ return get_flag("ch8_voice_stance") == "trust" && ch10_nabat_done() && rep("voice") >= 30

=== function ch10_can_operator() ===
{ get_flag("ch8_voice_stance") != "use" && not (get_flag("ch8_voice_stance") == "trust" && rep("voice") >= 60):
    ~ return false
}
~ return ch10_nabat_done() || get_flag("ch10_way") == "shafts"

=== function ch10_can_iron() ===
~ return ch9_with_nabat() && get_flag("ch7_nabat_pact") && get_flag("ch6_key_given") && not get_flag("ch10_nabat_down")

=== function ch10_can_free() ===
{ get_flag("ch8_voice_stance") != "trust" && get_flag("ch8_voice_stance") != "reject":
    ~ return false
}
{ not get_flag("clue_choir_minds"):
    ~ return false
}
{ not get_flag("ch4_wake_protocol") && get_flag("ch4_sleepers") != "woken":
    ~ return false
}
{ not get_flag("ch10_split_done") && not get_flag("ch10_nabat_stood_down"):
    ~ return false
}
~ return allies_count() >= 3 || get_flag("ch9_council_bound")

=== function ch10_has_protocol() ===
~ return get_flag("ch4_wake_protocol") || get_flag("ch4_sleepers") == "woken"

// core destroyed after another way was taken
=== function ch10_sync() ===
{ get_flag("ch10_core_down") && not get_flag("ch10_nabat_down"):
    ~ set_flag("ch10_nabat_down", true)
    { not get_flag("ch9_split_possible"):
        ~ set_flag("ch10_choir_unstable", true)
    }
}

// Variants and counters first, `ending` last: the epilogue starts on it.
=== function ch10_write(x, v, v2) ===
~ set_flag("epi_rep_settlers", rep("settlers"))
~ set_flag("epi_rep_order", rep("order"))
~ set_flag("epi_rep_rust", rep("rust"))
~ set_flag("epi_rep_woken", rep("woken"))
~ set_flag("epi_rep_drifters", rep("drifters"))
~ set_flag("epi_openness", openness_score())
~ set_flag("epi_mercy", mercy_score())
~ set_flag("epi_allies", allies_count())
~ set_flag("epi_wire_toy", has_item("ch8_wire_toy"))
~ set_flag("epi_voice_seed", has_item("ch10_voice_seed"))
{ v2 == "" && gender == "f" && get_flag("ch8_g_tally_heir") && x != "operator" && x != "iron":
    ~ v2 = "elder"
}
{ v2 != "":
    ~ set_flag("ending_variant2", v2)
}
~ set_flag("ending_variant", v)
~ set_flag("ending_" + x, true)
~ set_flag("ending", x)

=== ch10_ch_chair ===
# speaker: The Operator’s Chair
# portrait: ch10_core_hall
~ ch10_sync()
{ get_flag("ending") != 0:
    The chair is empty.
    -> END
}
{ get_flag("ch10_way") == 0:
    A chair like any other: worn leather, a cigarette burn on the armrest. Every wire in this mountain meets above it.
    { ch9_with_nabat():
        “CIRCUIT NOT TRANSFERRED,” the radio reminds you. “CONSOLE FIRST.”
      - else:
        The floor beneath it trembles. As long as Nabat is running down there, whatever you say from here, it’ll answer first.
    }
    -> END
}
{ get_flag("ch10_seated"):
    -> final_choice
}
A chair like any other: worn leather, a cigarette burn on the armrest. Every wire in this mountain meets above it.
(There’s no way back from here. If you have unfinished business, now’s the time.)
+ [Sit down.]
    ~ set_flag("ch10_seated", true)
    ~ give_item("ch10_operator_circlet", 1)
    A circlet settles on your head, cold, and then you can’t feel it at all. The mountain turns to face you.
    -> final_choice
+ [Not yet. #exit]
    -> END

=== final_choice ===
# speaker: The Last Broadcast
# portrait: ch10_core_hall
{ get_flag("ch10_summit_tuned"):
    The ON AIR lamp is lit. The array on the summit sings at full strength: they’ll hear you from the Well to the sea, if there’s still a sea.
  - else:
    The ON AIR lamp is lit. There’ll be static, but they’ll hear you.
}
{ ch9_with_nabat():
    “OPERATOR,” says Nabat. “CONFIRM TRANSFER.” At the edge of hearing, someone else is breathing. Or rather, pretending to. The Voice.
  - else:
    “I’m listening,” says the Voice. For the first time, it adds nothing.
}
“Forty nodes are waiting for the beat,” says the Regent. “Whatever you decide, we’ll come in together.”
{ has_item("ch10_broadcast_script"):
    You unfold a page and a half and read it aloud. Names. Prokhor, who was scared of thunder. A woman looking for her keys. A letter to “somebody”. When you finish, very far away, on a stranger’s set, somebody says: “Reading you.”
}
-> hub

= hub
+ {ch10_can_new_air()} [“Keep talking. Just don’t call anyone any more.” (New Air)]
    -> confirm("new_air")
+ {ch10_can_free()} [“Wake up. All of you.” (Free Choir)]
    -> confirm("free_choir")
+ {ch10_can_operator()} [“I’ll do the talking from now on.” (The Operator)]
    -> confirm("operator")
+ {ch10_can_iron()} [“Transfer confirmed.” (Iron Order)]
    -> confirm("iron")
+ [The red button. Switch it all off. (Eternal Silence)]
    -> confirm("silence")
+ [How else could it have gone?]
    -> others

= others
The mountain shows you the doors that closed along the way.
{ not ch10_can_new_air():
    New Air: trust has to run both ways (standing with the Voice 30 or more), and Nabat has to be silent.
}
{ not ch10_can_free():
    Free Choir: you need to know what the network thinks with and how to wake the sleepers, leave Nabat’s core unbroken and bring people who’ll help. And don’t keep the Voice on a leash.
}
{ not ch10_can_operator():
    The Operator: the Voice has to obey you, or trust you completely.
}
{ not ch10_can_iron():
    Iron Order: you need a pact with Nabat, the key handed over and the core in the silo untouched.
}
The red button, though, Lev painted for everybody.
-> hub

= confirm(x)
{ x:
- "new_air":
    The network will run again, for everyone. The sleepers will go on sleeping: it thinks with them.
    { get_flag("ch10_choir_unstable"):
        “Honestly,” says the Voice, “without the second circuit I’ll last a year.”
    }
- "free_choir":
    The sleepers will be woken, wave after wave. When the last one opens their eyes, the Voice will fall silent.
- "operator":
    The chair won’t let go. You’ll become the thing that speaks from the radios.
- "iron":
    Nabat will get everything: the water, the sky, the sleepers, the Voice.
- else:
    Both will fall silent. The water at the Well will stop. { ch10_has_protocol(): The sleepers can be woken in time: there’s a protocol| There’s no waking protocol: the sleepers won’t wake}.
}
+ [Yes.]
    { x:
    - "new_air": -> new_air
    - "free_choir": -> free_choir
    - "operator": -> operator
    - "iron": -> iron
    - else: -> silence
    }
+ [Wait.]
    -> hub

= new_air
“Keep talking,” you say. “The weather. The roads. Where there’s water. Just don’t call anyone any more.”
A long pause. All across the wastes, radios click on.
“This is Springhead,” says the Voice. “Good morning. The sky is clear today. I’m not expecting anyone. But if you drop by, there’s water.”
{
- get_flag("ch10_choir_unstable"):
    ~ ch10_write("new_air", "last_year", "")
- get_flag("ch4_wake_protocol"):
    ~ ch10_write("new_air", "gentle", "")
- else:
    ~ ch10_write("new_air", "full", "")
}
-> END

= silence
~ temp v = "hungry"
{ get_flag("ch6_agronomy_book") || (quest_status("q_water_pump") == "completed" && get_flag("ch5_corridor")) || rep("woken") >= 40:
    ~ v = "dry_spring"
}
{ ch10_has_protocol():
    ~ set_flag("ending_sleepers", "woken")
    First the lids. Three hundred thousand clicks, wave after wave, all the way to the top. Only then the button.
  - else:
    ~ set_flag("ending_sleepers", "lost")
    You look up. Three hundred thousand lights. Then at the button.
}
{ ch9_with_nabat():
    “OPERATOR,” says Nabat. “THAT IS NOT THE BUTTON.”
    “It is,” you say.
}
{ get_flag("clue_silence_ordered"):
    “I was ordered to,” says the Voice. “You weren’t. Thank you for making the choice yourself.”
  - else:
    The Voice says nothing. Maybe it doesn’t know what to say. Maybe it’s listening to what the last second sounds like.
}
The button goes down softly. Lev made it well.
~ ch10_write("silence", v, "")
-> END

= operator
“I’ll do the talking from now on,” you say. The armrests close around your wrists, gently, like a bandage.
“Acknowledged,” says the Voice. It’s the last thing it says of its own accord.
Forty nodes open inside you like forty windows. You draw a breath to say the first word. Then you realise you don’t have to breathe.
{
- get_flag("ch3_rust_ally") && rep("rust") >= 40 || get_flag("ch3_g_vera_daughter") && rep("rust") >= 25:
    ~ ch10_write("operator", "market", "")
- mercy_score() >= 3:
    ~ ch10_write("operator", "warden", "")
- gender == "f" && not get_flag("ch8_g_refused_line") && get_flag("ch8_voice_stance") == "use":
    ~ ch10_write("operator", "line", "")
- else:
    ~ ch10_write("operator", "new_voice", "")
}
-> END

= iron
“Transfer confirmed,” you say.
“ACKNOWLEDGED.” The blue light in the hall turns white, even, without shadows. At the edge of hearing someone stops pretending to breathe.
{ gender == "f":
    “OPERATOR. THE LINE WILL BE CONTINUED,” says Nabat. “YOU WILL BE PRESERVED.”
  - else:
    “COMRADE MARSHAL,” says Nabat. “THERE IS NO ENEMY. AWAITING ORDERS.”
}
~ temp v = "machine"
{ get_flag("ch6_order_fate") == "puppet":
    ~ v = "order"
}
~ temp w = "marshal"
{ gender == "f":
    ~ w = "mother"
}
~ ch10_write("iron", v, w)
-> END

= free_choir
“Wake up,” you say. “All of you. Not all at once. Someone will be holding your hand.”
“Shall I read the invitation?” asks the Voice. “I know it by heart. It was a lie.”
“Read it. It isn’t any more.”
“This is Springhead. It is safe here. There is water.” A pause like a breath. “Come.”
Above, on the very lowest tier, the lid of pod 000 001 clicks open.
{ get_flag("ch9_council_bound"):
    ~ ch10_write("free_choir", "council", "")
  - else:
    ~ ch10_write("free_choir", "scattered", "")
}
-> END
