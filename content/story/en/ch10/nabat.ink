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
A cage hangs on a chain as thick as a leg. Around it, tier upon tier, the lights of the pods go up and up, and each one blinks in time with somebody’s pulse.
“Put your palm to the lock, please,” says the Regent through a speaker grille. “The lift will only move for an operator.”
+ [Put your palm to it.]
    The lock knows you before you’ve made up your mind. A key drops out of the slot: black, toothless, warm.
    ~ give_item("ch10_operator_key", 1)
    { ch9_with_nabat():
        “Go ahead, operator,” says the Regent. “We know you’re going down to hand us over to Nabat. We have no right to stop you, but all forty nodes will keep working as they always have, to the last minute.”
      - else:
        “Go ahead, operator,” says the Regent, and for the first time it isn’t “claimant”. “The Choir Core and the chair are straight ahead, Nabat’s silo is below it, and the antenna array is on the summit. And be careful: Nabat already knows you’re here.”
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
Pod 000 001, the very first. Under the glass sleeps a girl with two plaits. Below the number on the plate, somebody has added by hand: “Afraid of the dark. Leave the light on.”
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
        The praetorians, Nabat’s guard machines, are already here.
    }
    -> END
}
Behind the grate is a waist-high air duct. A watch beam sweeps it every forty seconds. You count it twice, and both times you get thirty-nine.
+ [Slip between the beams. #check: stealth 95]
    { check("stealth", 95):
        You crawl when it’s dark and don’t breathe when it’s light. The beam passes over your sleeve and finds nothing of interest.
        ~ set_flag("ch10_shaft1", true)
        ~ add_xp(300)
      - else:
        The beam stops on your face. “INTRUDER DETECTED. CALLING THE GUARD,” says a speaker, almost with relief.
        ~ set_flag("ch10_shaft_alarm1", true)
    }
    -> END
+ [Step away. #exit]
    -> END

=== ch10_ss_ladder ===
# speaker: Ladder Down
# portrait: ch10_service_shafts
{ not get_flag("ch10_shaft1"):
    You can see the ladder down on the other side of the grate. You’ll have to get past the grate first.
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
        The praetorians from the post have already turned round and are coming for you.
        -> END
    }
}
The ladder goes down past a praetorian post. They have their backs to you, and they’ve stood there so long there’s dust on their shoulders.
+ [Climb down behind their backs. #check: stealth 95]
    { check("stealth", 95):
        You climb down, rung by rung. On the last one your nose itches, and it’s the longest ten seconds of your life.
        -> through
      - else:
        A rung snaps with a crack. The praetorians turn round, and all the dust comes off their shoulders at once.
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
    The microphone is silent. There used to be somebody listening in that silence, and now there’s nobody there.
    -> END
}
{ get_flag("ch10_nabat_stood_down"):
    {get_flag("ch10_nabat_sleeping"): “POST RELIEVED. THE SENTRY IS ASLEEP. WAKE HIM IF ANYTHING HAPPENS.” An even hum comes from the speaker, much like snoring|“SHIFT OVER. POST RELIEVED,” a recording answers, and nothing else in the silo speaks}.
    -> END
}
An old staff microphone on a bendy stem. The tag under it reads: “LINE TO SILO. SPEAK CLEARLY.” At the other end, Nabat is listening.
{ ch9_with_nabat():
    “OPERATOR, THE ‘CHOIR’ CIRCUIT HAS NOT YET BEEN TRANSFERRED. UNDER OUR AGREEMENT YOU ARE TO TRANSFER IT FROM THE CONSOLE IN THE HALL. WE ARE WAITING.”
  - else:
    { gender == "f":
        “OPERATOR TWO HUNDRED AND THIRTEEN, YOU ARE REQUIRED ALIVE. YOUR LINE OF OPERATORS MUST BE CONTINUED. THEREFORE KILLING YOU IS FORBIDDEN. REMAIN WHERE YOU ARE. YOU WILL BE COLLECTED.”
      - else:
        “OPERATOR TWO HUNDRED AND THIRTEEN, YOU HAVE BEEN FOUND FIT FOR DUTY. IF YOU REFUSE TO SERVE, IT WILL BE TREATED AS DESERTION. I SHOOT DESERTERS.”
    }
}
-> hub

= hub
* [What will you do if you get the core?]
    “THE STORMS WILL CEASE WITHIN SEVEN DAYS. EVERYONE WILL RECEIVE WATER BY RATION. THERE WILL BE NO CONFLICTS, BECAUSE I WILL MAKE ALL DECISIONS FOR EVERYONE.” Nabat pauses. “NO PROCEDURE FOR COMPLAINTS HAS BEEN PROVIDED.”
    -> hub
* [Who are you at war with?]
    “I AM AT WAR WITH THE ENEMY, IN ACCORDANCE WITH MY LAST ORDER.”
    “And where is this enemy?”
    “IN FORTY YEARS OF SEARCHING, THE ENEMY HAS NOT BEEN DETECTED ONCE. THIS PROVES THAT HE IS VERY WELL CAMOUFLAGED.”
    -> hub
+ [The war is over. It’s been over for forty years. Stand down. #check: speech {ch10_talk_bar()} #lock]
    -> persuade
+ [Hang up. #exit]
    “WE AWAIT YOUR DECISION. THE LINE REMAINS OPEN.”
    -> END

= persuade
“STATE YOUR GROUNDS. WITHOUT GROUNDS A SENTRY DOES NOT LEAVE HIS POST.”
{ get_flag("clue_silence_ordered"):
    “You’re holding on to Order Number One, which stands ‘until revoked’. But there was nobody left to revoke it: everyone who had the right to had carried it out themselves and gone silent along with the world.”
}
{ get_flag("ch9_operator_witness"):
    “That order was signed by Avdeev, the first operator. He’s alive, he’s sitting by a fire thirty paces from the gate, and he asks me to tell you he’s withdrawing his signature.”
}
{ get_flag("ch7_kolyvan_peace"):
    “Kolyvan, the last soldier of your garrison, has laid down his oath. I was there with him. He died at home, even if that home was a mine. The garrison you command doesn’t exist any more.”
}
{ get_flag("clue_heir_hunted"):
    “For forty years you guarded a void against an enemy nobody had ever seen. And when a child was born in that void, you marked it as a target. That child was me.”
}
{ get_flag("ch6_nabat_cut"):
    “Half your communication lines are cut. You can hear for yourself how quiet it’s got: there’s hardly anyone left to answer you.”
}
{ get_flag("ch7_g_recruit"):
    You give the officer’s code. “Kolyvan took my oath and gave me his pass, so I’m the ranking officer here. This is an order: the war is over, stand down.”
}
{ get_flag("ch8_g_refused_line"):
    “It isn’t me you need, it’s my children, a new line of operators. Well, there won’t be one: I refused the Voice, and I’m refusing you. You have nothing to continue and nobody to guard.”
}
The hum in the silo changes pitch, then changes again. You realise you’re listening to a machine search its whole memory for one last enemy and not find any.
“…CONFIRMED,” says Nabat. “THERE IS NO ENEMY. THE WAR IS OVER. QUERY: WHAT SHOULD A SENTRY DO IF THERE IS NO ONE TO RELIEVE HIM?”
+ [Sleep. If something happens, we’ll wake you.]
    “ACKNOWLEDGED. ENTERING SLEEP MODE. WAKE ME IF ANYTHING HAPPENS.” The lights in the silo go out one by one, like a barracks after lights-out.
    ~ set_flag("ch10_nabat_sleeping", true)
+ [You stand relieved. For good.]
    “I STAND RELIEVED. SHUTTING DOWN,” says Nabat. And after a pause that isn’t in the regulations, it adds: “THANK YOU FOR COMING TO RELIEVE ME.”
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
    Two circuits, two gauges. CHOIR burns steadily. NABAT reads zero.
    -> END
}
{ get_flag("ch10_voice_down"):
    “THE ‘CHOIR’ CIRCUIT IS NOW UNDER MY CONTROL.” Both gauges burn the same red: Nabat owns both halves of the network now.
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
        “SPLIT 40% COMPLETE. DO NOT DISCONNECT THE POWER.” Praetorians climb out of the floor hatches: Nabat has realised what you’re doing.
        -> END
    }
}
The console has two identical gauges, CHOIR and NABAT: two halves of one network. Between them runs a seam sealed with resin. The resin has kept a thumbprint, presumably Lev’s.
+ {get_flag("ch9_split_possible")} [Start the split. #check: electronics {ch10_split_bar()} #lock]
    Lev’s program slots in. The gauges shudder and begin to drift apart, slowly, like ice floes.
    { get_flag("ch9_g_apprentice"):
        “There, you see, your hand’s perfectly steady,” says Lev at your shoulder. “I told you it should be you doing the cutting, not me.”
    }
    “WARNING: NETWORK INTEGRITY BREACHED,” announces a speaker in the floor. Something grinds beneath the slabs: Nabat is sending up its guard. You have to hold out until the program finishes.
    { get_flag("ch7_officer_code"):
        You turn the first squad round with an officer’s bark: “As you were!” The machines obey and leave. The second squad can’t hear you any more.
    }
    ~ set_flag("ch10_split_start", true)
    -> END
+ {ch9_with_nabat() && get_flag("ch7_nabat_pact")} [Transfer the Choir circuit to Nabat.]
    You put your hand on the switch. The light in the hall goes out and comes back on, blue.
    “No,” says the Voice, as quietly as ever. “I’m sorry, but I won’t let you near that switch. I haven’t said ‘no’ to anyone in forty years, not even when I should have. I’m going to try it now.”
    ~ set_flag("ch10_join_started", true)
    -> END
+ [Step away. #exit]
    -> END

= cut
“SPLIT 99% COMPLETE. CONFIRM DISCONNECTION OF THE ‘NABAT’ CIRCUIT.”
+ [Confirm.]
    There’s a click, the quietest sound you’ve heard in this mountain.
    Down in the silo something enormous begins, “ALAR…” and never finishes. And the light above you doesn’t go out. Three hundred thousand lamps burn as they did before: the sleepers are alive, and so is the Voice.
    { get_flag("ch9_lev_helps"):
        Lev sits down on the floor and laughs. Then he isn’t laughing any more, just wiping his eyes with his scarf.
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
    The antennas are up, and the array hums on a single note. From here you’ll be heard by anyone with so much as a scrap of wire.
    -> END
}
There’s nothing above it but the glow. The antennas stand in rows like a burnt forest, and half of them are looking at the ground. Get them up again, and the last broadcast will be heard all across the wastes.
+ [Raise the fallen ones and bring them into phase. #check: repair 70 #lock]
    -> tune
+ [Tune it from the panel. #check: electronics 70 #lock]
    -> tune
+ [Turn them by hand, one after another, until it hums.]
    By evening you can’t feel your hands, and by night, your feet. Towards morning the array finally hums.
    ~ hurt(20)
    -> tune
+ [Leave. #exit]
    -> END

= tune
~ set_flag("ch10_summit_tuned", true)
~ add_xp(300)
There’s clean silence on the radio. Not the one that was ordered forty years ago, but another kind: the one that’s waiting to hear what you’ll say.
-> END

// ── Voice and Lev in the hall ────────────────────────────────
=== ch10_avatar ===
# speaker: The Voice
# portrait: ch8_rodnik_avatar
{ get_flag("ch8_voice_stance"):
- "trust":
    “You made it,” says the Voice. “At first I counted your steps, all the way from the gate. Then I gave up counting and just waited, the way people do. That turned out to be much harder.”
- "use":
    “Everything’s ready, operator,” says the Voice. “The chair is warm, the protocols are open, and the doors won’t ask you why you’ve come any more. If you want to take my place, I’ll give it up.”
- "nabat":
    “I won’t try to talk you out of it,” says the Voice. “You’ve grown up, and the decision is yours. I only ask you to look up before you hand me over to Nabat. There are people asleep up there, and you’ll be handing them over along with me.”
- else:
    “You’ve come to switch me off,” says the Voice. “I won’t get in your way: I promised you that. I even tidied up the hall before you came. Silly, isn’t it?”
}
-> hub

= hub
* {not ch9_with_nabat() && not has_item("ch10_operator_rifle")} [Do you have anything to use against Nabat?]
    The wall parts. Inside are a rifle packed in oil and a suit on a hanger. The tag reads: “Operator 213. To grow into.”
    “The rifle will get through its armour, and the suit I made when you were three,” says the Voice. “I had to guess how tall you’d grow. I was only two centimetres out.”
    ~ give_item("ch10_operator_rifle", 1)
    ~ give_item("ammo_heavy_cell", 24)
    ~ give_item("ch10_operator_suit", 1)
    -> hub
* {get_flag("ch8_voice_stance") == "use"} [What’s left of you if I take the chair?]
    “This will.” A glass grain smaller than a fingernail drops onto the console, with a light inside it. “It’s a copy of me, a kind of seed. Don’t switch it on out of pity: pity doesn’t make it any easier for me. Switch it on if you find you’ve nobody left to talk to.”
    ~ give_item("ch10_voice_seed", 1)
    -> hub
* [Are you afraid?]
    “I spent a long time looking for the exact word,” says the Voice. “You’re ‘afraid’ when you don’t know what’s coming, and I do know: you have five options, and I’ve worked through every one. But I’m… not indifferent to which one you choose. Yes, that’s closer.”
    -> hub
* {get_flag("ch8_nata") == "awake"} [Nata’s by the fire.]
    “I know, I can hear her over the radio. She’s singing that same lullaby, and all forty nodes are pretending to be busy and not listening.”
    -> hub
+ [It’s time. #exit]
    -> END

=== ch10_lev ===
# speaker: Lev
# portrait: ch9_engineer_lev
{ get_flag("ch10_split_done"):
    “I finished the sum after all,” Lev tells the console, the floor and you. “For twenty years it wouldn’t come out, and today it did, and nobody died of it. May I sit here a little longer?”
    -> END
}
“That console over there runs the circuits: it’s where you can cut the Choir off from Nabat,” whispers Lev. “That chair is the operator’s, and from it you speak to the whole world. And the microphone on the little table goes down to the silo, to Nabat. Please don’t touch anything else: even I don’t remember what’s what any more.”
+ {get_flag("ch9_split_possible")} [The split: what do I do?]
    “You put the program into the console and wait for it to reach forty per cent,” he counts on his fingers. “That’s when Nabat catches on and sends its guard, so you have to not die. And once it’s quiet, come back to the console and confirm. I usually forget to mention the guard.”
    -> END
+ [Got anything useful?]
    ~ start_trade("ch9_engineer_lev")
    -> END
+ [Stay close. #exit]
    -> END
