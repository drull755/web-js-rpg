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
    The chair is empty, and there’s no reason to sit in it any more.
    -> END
}
{ get_flag("ch10_way") == 0:
    A chair like any other: worn leather, a cigarette burn on the armrest. Every wire in this mountain meets above it.
    { ch9_with_nabat():
        “THE ‘CHOIR’ CIRCUIT HAS NOT YET BEEN TRANSFERRED,” the radio reminds you in Nabat’s voice. “TRANSFER IT AT THE CONSOLE FIRST. THEN TAKE THE CHAIR.”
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
    A circlet settles on your head. It’s cold at first, and then you stop feeling it at all. The mountain turns to face you.
    -> final_choice
+ [Not yet. #exit]
    -> END

=== final_choice ===
# speaker: The Last Broadcast
# portrait: ch10_core_hall
{ get_flag("ch10_summit_tuned"):
    The ON AIR lamp is lit. The array on the summit sings at full strength: they’ll hear you from the Well to the sea, if there’s still a sea.
  - else:
    The ON AIR lamp is lit. The array on the summit isn’t tuned, so there’ll be static, but they’ll hear you.
}
{ ch9_with_nabat():
    “OPERATOR, THE CIRCUITS ARE READY,” says Nabat. “CONFIRM THAT YOU ARE TRANSFERRING CONTROL OF THE NETWORK TO ME.” At the edge of hearing, someone else is breathing. Or rather, pretending to. It’s the Voice.
  - else:
    “I’m listening, and I’ll do as you say,” says the Voice. For the first time, it isn’t asking for anything or calling anyone anywhere.
}
“All forty nodes of the network are waiting for your word, the way an orchestra waits for the first beat,” says the Regent. “Whatever you decide, we’ll come in together, and not one of us will miss it.”
{ has_item("ch10_broadcast_script"):
    You unfold a page and a half and read aloud about Prokhor, who was scared of thunder, and about a woman who’s still looking for her door keys in her sleep. Then you read a letter addressed simply to “somebody”. When you finish, very far away, a voice comes over a stranger’s radio: “We’re receiving you. We can hear you, please read on.”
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
The mountain shows you the doors that closed along the way, and what it would have taken to open them.
{ not ch10_can_new_air():
    New Air: the network runs on, with the Voice in charge. For that, you and the Voice have to trust each other (standing 30 or more), and Nabat has to be silent.
}
{ not ch10_can_free():
    Free Choir: the sleepers are woken and the network is handed over to people. For that, you need to know what it thinks with, know how to wake the sleepers, silence Nabat without smashing its core, and bring at least three allies or the Council. And you can’t have put the Voice on a leash or betrayed it.
}
{ not ch10_can_operator():
    The Operator: you run the network in the Voice’s place. For that, the Voice has to obey you or trust you completely, and Nabat has to be silent. Failing that, you have to reach the chair by the service shafts, behind its back.
}
{ not ch10_can_iron():
    Iron Order: Nabat gets the network. For that, you need a pact with it, the key handed over to it and its core in the silo untouched.
}
The red button, though, Lev painted for everybody: you can always switch the network off.
-> hub

= confirm(x)
{ x:
- "new_air":
    The Voice will go on running the network, and it’ll work for everyone: radio, water, clear skies. But the network thinks with the sleepers’ minds, so they’ll stay in their pods.
    { get_flag("ch10_choir_unstable"):
        “I’ll be honest with you,” says the Voice. “Nabat was my other half, and it helped me hold the network together. Without it I’ll last a year and no longer. After that you’ll have to manage on your own.”
    }
- "free_choir":
    The sleepers will be woken, wave after wave, and the network will pass to people, who’ll have to come to terms on their own. The Voice thinks with the sleepers’ minds, so when the last of them wakes, it will fall silent for good.
- "operator":
    The water, the storms and the radio will obey you alone. But the chair won’t let go: you’ll stay in it for good, and in place of the Voice you’ll become the thing that speaks from the radios.
- "iron":
    Nabat will get everything: the water, the sky, the sleepers and the Voice itself. It will bring order and decide for everyone, and there’ll be nobody left to overrule it.
- else:
    The Voice and Nabat will both fall silent for good. When the network stops, so will the water at the Well. { ch10_has_protocol(): The sleepers will be woken in time, because you have the waking protocol| You don’t have a waking protocol, so the sleepers will never wake}.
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
“Keep talking,” you say. “Tell people about the weather, and the roads, and where there’s water. Just don’t call anyone to you any more.”
A long pause. All across the wastes, radios click on.
“This is Springhead,” the Voice begins. “Good morning. The sky is clear all across the wastes today, and the wind will drop by evening. I’m not expecting anyone, and I’m not calling anyone. But if you’re passing by and you’re thirsty, there’s water here.”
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
    First you open the pods. Three hundred thousand lids click, wave after wave, all the way to the topmost tier. Only then do you put your hand on the button.
  - else:
    ~ set_flag("ending_sleepers", "lost")
    You look up at three hundred thousand lights, and each of them is a person who won’t wake now. Then you look at the button.
}
{ ch9_with_nabat():
    “OPERATOR, YOU ARE IN ERROR,” says Nabat. “THAT IS NOT THE TRANSFER BUTTON. IT WILL SHUT US BOTH DOWN.”
    “I know,” you say. “That’s why I’m pressing it.”
}
{ get_flag("clue_silence_ordered"):
    “Forty years ago I was ordered to put the world out, and I obeyed,” says the Voice. “Nobody ordered you. Thank you for making the choice yourself.”
  - else:
    The Voice says nothing. Maybe it doesn’t know how to say goodbye. Or maybe it’s listening to what the last second sounds like.
}
The button goes down softly. Lev made it well.
~ ch10_write("silence", v, "")
-> END

= operator
“I’ll do the talking from now on,” you say. The armrests close around your wrists, gently, like a bandage.
“Acknowledged, operator. I’m handing you everything I had,” says the Voice. “Take care of the people asleep up there: you’re all they have now.” It’s the last thing it says of its own accord.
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
“TRANSFER ACCEPTED. CONTROL OF THE NETWORK HAS PASSED TO ME.” The blue light in the hall turns white, even, without shadows. At the edge of hearing someone stops pretending to breathe.
{ gender == "f":
    “OPERATOR, YOUR LINE WILL BE CONTINUED,” says Nabat. “YOU ARE TOO VALUABLE TO LOSE. THEREFORE YOU WILL BE PRESERVED.”
  - else:
    “COMRADE MARSHAL, THE ARMY IS ON PARADE AND UNDER YOUR COMMAND,” says Nabat. “NO ENEMY HAS BEEN DETECTED. WE AWAIT YOUR ORDERS.”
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
“Wake up,” you say. “Every last one of you, only not all at once: take your turns. And don’t be afraid: when you open your eyes, somebody will be holding your hand.”
“Shall I read them the invitation?” asks the Voice. “The one I’ve been luring people with for forty years. I know it by heart, and all that time it was a lie.”
“Read it,” you say. “It’s true now.”
“This is Springhead. It is safe here. There is water.” The Voice pauses, as if for breath. “Come.”
Above, on the very lowest tier, the lid of pod 000 001 clicks open.
{ get_flag("ch9_council_bound"):
    ~ ch10_write("free_choir", "council", "")
  - else:
    ~ ch10_write("free_choir", "scattered", "")
}
-> END
