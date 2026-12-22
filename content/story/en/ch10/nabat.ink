// ch10: ch10_ca_lift, ch10_ca_tier, ch10_ss_grate, ch10_ss_ladder, ch10_ch_mic, ch10_ch_console, ch10_sa_mast,
// ch10_avatar, ch10_lev.

=== function ch10_take_way(x) ===
~ set_flag("ch10_way_" + x, true)
{ get_flag("ch10_way") == 0:
    ~ set_flag("ch10_way", x)
}

=== function ch10_nabat_done() ===
~ return get_flag("ch10_nabat_down") || get_flag("ch10_nabat_stood_down")

=== function ch10_talk_bar() ===
~ return ch9_bar(110, 15 * b2i(get_flag("clue_silence_ordered")) + 10 * b2i(get_flag("clue_heir_hunted")) + 15 * b2i(get_flag("ch7_kolyvan_peace")) + 10 * b2i(get_flag("ch6_nabat_cut")) + 15 * b2i(get_flag("ch7_g_recruit")) + 10 * b2i(get_flag("ch8_g_refused_line")) + 10 * b2i(get_flag("ch9_operator_witness")))

=== function ch10_split_bar() ===
~ return ch9_bar(110, 20 * b2i(get_flag("ch9_lev_helps")) + 10 * b2i(get_flag("clue_split_hint")) + 10 * b2i(get_flag("ch9_g_apprentice")))

// ── Cathedral ────────────────────────────────────────────────
=== ch10_ca_lift ===
# speaker: The Lift
# portrait: ch10_capsule_cathedral
{ get_flag("reveal_ch10_core_hall"):
    The lift is waiting. Two buttons are worn shiny: “HALL” and “SILO”. The third, “ROOF”, looks new.
    -> END
}
A cage hangs on a chain as thick as a leg. Around it, tier upon tier, small lights go up and up. Each one is somebody’s pulse.
“Your palm, please,” says the Regent through a speaker grille.
+ [Put your palm to it.]
    The lock knows you before you’ve made up your mind. A key drops out of the slot: black, toothless, warm.
    ~ give_item("ch10_operator_key", 1)
    { ch9_with_nabat():
        “Operator,” says the Regent. “We know why you’re going down. We’ll keep the beat all the same.”
      - else:
        “Operator,” says the Regent. For the first time, not “claimant”. “The hall is straight ahead. The silo is below. The one in the silo already knows you’re here.”
    }
    ~ set_flag("reveal_ch10_core_hall", true)
    ~ set_flag("reveal_ch10_nabat_silo", true)
    ~ set_flag("reveal_ch10_summit_array", true)
    ~ add_xp(300)
    -> END
+ [Not now. #exit]
    -> END

=== ch10_ca_tier ===
# speaker: The Lowest Tier
# portrait: ch10_capsule_cathedral
Pod 000 001. Under the glass, a girl with two plaits. Besides the number, somebody has written on the plate by hand: “Afraid of the dark. Leave the light on.”
The light is on. For forty years somebody has seen to it that it stayed on.
{ not get_flag("ch10_tier_seen"):
    ~ set_flag("ch10_tier_seen", true)
    ~ add_xp(100)
}
-> END

// ── Shafts ───────────────────────────────────────────────────
=== ch10_ss_grate ===
# speaker: The Grate
# portrait: ch10_service_shafts
{ get_flag("ch10_shaft1"):
    The grate is off and leaning neatly against the wall.
    -> END
}
{ get_flag("ch10_shaft_alarm1"):
    { get_flag("ch10_shaft_guard1_down"):
        The praetorians are down. You take the grate off without bothering to hide.
        ~ set_flag("ch10_shaft1", true)
      - else:
        They’re already here.
    }
    -> END
}
Behind the grate is a waist-high air duct. A beam sweeps it every forty seconds. You count it twice. Thirty-nine.
+ [Slip between the beams. #check: stealth 95]
    { check("stealth", 95):
        You crawl when it’s dark and don’t breathe when it’s light. The beam passes over your sleeve and finds nothing of interest.
        ~ set_flag("ch10_shaft1", true)
        ~ add_xp(300)
      - else:
        The beam stops on your face. “INTRUDER,” it says, almost with relief.
        ~ set_flag("ch10_shaft_alarm1", true)
    }
    -> END
+ [Step away. #exit]
    -> END

=== ch10_ss_ladder ===
# speaker: Ladder Down
# portrait: ch10_service_shafts
{ not get_flag("ch10_shaft1"):
    The ladder’s on the other side of the grate.
    -> END
}
{ get_flag("ch10_way_shafts"):
    Below is a door into the Choir Core. On this side it doesn’t even have a sign.
    -> END
}
{ get_flag("ch10_shaft_alarm2"):
    { get_flag("ch10_shaft_guard2_down"):
        -> through
      - else:
        They’re already here.
        -> END
    }
}
The ladder goes down past a praetorian post. They have their backs to you, and they’ve stood there so long there’s dust on their shoulders.
+ [Climb down behind their backs. #check: stealth 95]
    { check("stealth", 95):
        One rung. Another. On the last one your nose itches, and it’s the longest ten seconds of your life.
        -> through
      - else:
        A rung snaps. All the dust comes off their shoulders at once.
        ~ set_flag("ch10_shaft_alarm2", true)
        -> END
    }
+ [Step away. #exit]
    -> END

= through
The door at the bottom opens to your palm. Beyond it are warm light and a chair. Nabat’s army is still up there, still looking the wrong way.
~ set_flag("reveal_ch10_core_hall", true)
~ ch10_take_way("shafts")
~ add_xp(700)
-> END

// ── Talking to Nabat ─────────────────────────────────────────
=== ch10_ch_mic ===
# speaker: Nabat
# portrait: ch10_boss_nabat
{ get_flag("ch10_nabat_down"):
    The microphone is silent. It’s a different silence: there’s nobody in it.
    -> END
}
{ get_flag("ch10_nabat_stood_down"):
    {get_flag("ch10_nabat_sleeping"): “POST RELIEVED. MODE: SLEEP.” An even hum in the speaker, much like snoring|“SHIFT OVER,” and nothing more}.
    -> END
}
An old staff microphone on a bendy stem. The tag under it reads: “SILO. SPEAK CLEARLY.”
{ ch9_with_nabat():
    “OPERATOR. ‘CHOIR’ CIRCUIT NOT TRANSFERRED. WAITING.”
  - else:
    { gender == "f":
        “OPERATOR TWO HUNDRED AND THIRTEEN. YOU ARE REQUIRED ALIVE. THE LINE MUST BE CONTINUED. REMAIN WHERE YOU ARE.”
      - else:
        “OPERATOR TWO HUNDRED AND THIRTEEN. YOU ARE FIT FOR DUTY. REFUSAL IS DESERTION. DESERTION IS PUNISHED.”
    }
}
-> hub

= hub
* [What will you do if you get the core?]
    “STORMS: SEVEN DAYS TO CESSATION. WATER: BY RATION. CONFLICTS: ZERO.” A pause. “COMPLAINTS: NOT PROVIDED FOR.”
    -> hub
* [Who are you at war with?]
    “WITH THE ENEMY.”
    “Where is the enemy?”
    “NOT DETECTED. FORTY YEARS. THIS PROVES THE HIGH QUALITY OF THEIR CAMOUFLAGE.”
    -> hub
+ [The war is over. It’s been over for forty years. Stand down. #check: speech {ch10_talk_bar()} #lock]
    -> persuade
+ [Hang up. #exit]
    “WAITING.”
    -> END

= persuade
“ON WHOSE AUTHORITY?”
{ get_flag("clue_silence_ordered"):
    “Order Number One. ‘Until revoked.’ There was nobody left to revoke it, because everyone who could have revoked it had carried it out.”
}
{ get_flag("ch9_operator_witness"):
    “Avdeev signed it. He’s alive. He’s sitting by a fire thirty paces from the gate, and he asks me to tell you he’s withdrawing his signature.”
}
{ get_flag("ch7_kolyvan_peace"):
    “The last soldier of the garrison has laid down his oath. I was there. He died at home, even if home was a mine. You have no garrison any more.”
}
{ get_flag("clue_heir_hunted"):
    “For forty years you guarded a void. And when a child turned up in it, you marked it as a target.”
}
{ get_flag("ch6_nabat_cut"):
    “Half your lines are cut. You can hear for yourself how quiet it’s got.”
}
{ get_flag("ch7_g_recruit"):
    You give the officer’s code. “I’m the ranking officer. The order is: stand down.”
}
{ get_flag("ch8_g_refused_line"):
    “It’s me you need, not my children. And you won’t get me. There’ll be no line. There’s nothing to continue.”
}
The hum in the silo changes pitch. Then again. You realise you’re listening to a machine search itself for the last enemy and not find one.
“…CONFIRMED,” says Nabat. “NO ENEMY PRESENT. QUERY: WHAT DOES A SENTRY DO IF THERE IS NO ONE TO RELIEVE HIM?”
+ [Sleep. If something happens, we’ll wake you.]
    “ACKNOWLEDGED. WAKE ME IF ANYTHING HAPPENS.” The lights in the silo go out one by one, like a barracks after lights-out.
    ~ set_flag("ch10_nabat_sleeping", true)
+ [You stand relieved. For good.]
    “I STAND RELIEVED,” says Nabat. And after a pause that isn’t in the regulations: “THANK YOU.”
-
~ set_flag("ch10_nabat_stood_down", true)
~ ch10_take_way("talk")
~ add_xp(1200)
-> END

// ── Core console: split / join ───────────────────────────────
=== ch10_ch_console ===
# speaker: Circuit Console
# portrait: ch10_core_hall
{ get_flag("ch10_split_done"):
    Two circuits, two gauges. One is lit. The other reads zero.
    -> END
}
{ get_flag("ch10_voice_down"):
    “CIRCUIT ACCEPTED.” Both gauges burn the same red.
    -> END
}
{ ch10_nabat_done():
    The NABAT gauge lies at zero. There’s nothing left to cut.
    -> END
}
{ get_flag("ch10_join_started"):
    The Voice won’t let you near the switch. Or rather, its wardens won’t.
    -> END
}
{ get_flag("ch10_split_start"):
    { get_flag("ch10_split2_down"):
        -> cut
      - else:
        “SPLIT: 40%. DO NOT DISCONNECT POWER.” Praetorians climb out of the floor hatches: Nabat has realised what you’re doing.
        -> END
    }
}
The console has two identical gauges: CHOIR and NABAT. Between them runs a seam sealed with resin. There’s a thumbprint in the resin. Lev’s, presumably.
+ {get_flag("ch9_split_possible")} [Start the split. #check: electronics {ch10_split_bar()} #lock]
    The program slots in. The gauges shudder and begin to drift apart, slowly, like ice floes.
    { get_flag("ch9_g_apprentice"):
        “Your hand’s steady,” says Lev at your shoulder. “Told you.”
    }
    “INTEGRITY BREACH,” the floor announces. Something grinds beneath the slabs. You have to hold out.
    { get_flag("ch7_officer_code"):
        You turn the first echelon round with your voice: “As you were!” They obey. The second can’t hear you.
    }
    ~ set_flag("ch10_split_start", true)
    -> END
+ {ch9_with_nabat() && get_flag("ch7_nabat_pact")} [Transfer the Choir circuit to Nabat.]
    You put your hand on the switch. The light in the hall goes out and comes back on, blue.
    “No,” says the Voice. Not loudly. It never raises itself. “I’m sorry. I haven’t said ‘no’ to anyone in forty years. I’ll try it.”
    ~ set_flag("ch10_join_started", true)
    -> END
+ [Step away. #exit]
    -> END

= cut
“SPLIT: 99%. CONFIRM.”
+ [Confirm.]
    A click. The quietest sound you’ve heard in this mountain.
    Down in the silo something enormous begins, “ALAR…” and never finishes. And the light above you doesn’t go out. Three hundred thousand lamps burn as they did before.
    { get_flag("ch9_lev_helps"):
        Lev sits down on the floor and laughs. Then he isn’t laughing any more.
    }
    ~ set_flag("ch10_split_done", true)
    ~ set_flag("ch10_nabat_down", true)
    ~ ch10_take_way("split")
    ~ add_xp(1200)
    -> END
+ [Wait. #exit]
    -> END

// ── Summit ───────────────────────────────────────────────────
=== ch10_sa_mast ===
# speaker: Summit Array
# portrait: ch10_summit_array
{ get_flag("ch10_summit_tuned"):
    The array hums on a single note. From here you’ll be heard by anyone with so much as a scrap of wire.
    -> END
}
There’s nothing above it but the glow. The antennas stand in rows like a burnt forest. Half of them are looking at the ground.
+ [Raise the fallen ones and bring them into phase. #check: repair 70 #lock]
    -> tune
+ [Tune it from the panel. #check: electronics 70 #lock]
    -> tune
+ [Turn them by hand, one after another, until it hums.]
    By evening you can’t feel your hands. By night, your feet. Towards morning the array hums.
    ~ hurt(20)
    -> tune
+ [Leave. #exit]
    -> END

= tune
~ set_flag("ch10_summit_tuned", true)
~ add_xp(300)
Clean silence on the radio. Not the one that was ordered. The other kind, the one that’s waiting to hear what you’ll say.
-> END

// ── Voice and Lev in the hall ────────────────────────────────
=== ch10_avatar ===
# speaker: The Voice
# portrait: ch8_rodnik_avatar
{ get_flag("ch8_voice_stance"):
- "trust":
    “You made it,” says the Voice. “I was counting your steps. Then I gave up counting and just waited. That turned out to be harder.”
- "use":
    “Everything’s ready, operator,” says the Voice. “The chair is warm. The protocols are open. I’ve removed my questions from the doors.”
- "nabat":
    “I won’t try to talk you out of it,” says the Voice. “You’ve grown up. I only ask you to look up before you touch the console. There are people there.”
- else:
    “You’ve come to switch me off,” says the Voice. “I’ve tidied up. Silly, isn’t it?”
}
-> hub

= hub
* {not ch9_with_nabat() && not has_item("ch10_operator_rifle")} [Do you have anything to use against Nabat?]
    The wall parts. Inside are a rifle packed in oil and a suit on a hanger. There’s a tag on the hanger: “213. To grow into.”
    “I made it when you were three,” says the Voice. “I was two centimetres out.”
    ~ give_item("ch10_operator_rifle", 1)
    ~ give_item("ammo_heavy_cell", 24)
    ~ give_item("ch10_operator_suit", 1)
    -> hub
* {get_flag("ch8_voice_stance") == "use"} [What’s left of you if I take the chair?]
    “This.” A glass grain smaller than a fingernail drops onto the console, with a light inside it. “A copy. A seed. Don’t switch it on out of pity. Switch it on if there’s nobody left to talk to.”
    ~ give_item("ch10_voice_seed", 1)
    -> hub
* [Are you afraid?]
    “I’ve been looking for the exact word,” says the Voice. “‘Afraid’ is when you don’t know what’s coming. I know every option. There are five. I’m… not indifferent. That’s closer.”
    -> hub
* {get_flag("ch8_nata") == "awake"} [Nata’s by the fire.]
    “I know. She’s singing. Forty nodes are pretending not to listen.”
    -> hub
+ [It’s time. #exit]
    -> END

=== ch10_lev ===
# speaker: Lev
# portrait: ch9_engineer_lev
{ get_flag("ch10_split_done"):
    “I finished it,” Lev tells the console, the floor and you. “I finished the sum. May I sit here a little longer?”
    -> END
}
“That’s the circuit console,” whispers Lev. “That’s the chair. The microphone to the silo is on the little table. And don’t touch anything else. I don’t remember what’s what myself.”
+ {get_flag("ch9_split_possible")} [The split: what do I do?]
    “Insert the program, wait for forty per cent, don’t die, confirm,” he counts on his fingers. “I usually forget to mention the third one.”
    -> END
+ [Got anything useful?]
    ~ start_trade("ch9_engineer_lev")
    -> END
+ [Stay close. #exit]
    -> END
