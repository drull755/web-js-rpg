// ch9_choir_gate: ch9_regent, ch9_cg_niche, ch9_cg_core.

// +1 per fact, 0..3
=== function ch9_trust(n) ===
~ temp t = get_flag("ch9_regent_trust") + n
{ t > 3:
    ~ t = 3
}
~ set_flag("ch9_regent_trust", t)

=== function ch9_count_avalanche() ===
{ get_flag("ch9_avalanche_down") && not get_flag("ch9_avalanche_counted"):
    ~ set_flag("ch9_avalanche_counted", true)
    ~ ch9_trust(1)
}

=== function ch9_regent_bar() ===
~ return ch9_bar(90, 10 * (b2i(get_flag("clue_choir_minds")) + b2i(get_flag("clue_silence_ordered")) + b2i(quest_status("ch6_side_catalog") == "completed") + b2i(get_flag("ch4_node_yielded")) + b2i(get_flag("ch9_g_voice_match"))))

=== function ch9_zaton_votes() ===
~ return get_flag("ch4_sleepers") == "preserved" || get_flag("ch4_sleepers") == "partial" || get_flag("ch4_node_yielded")

=== function ch9_atmos_votes() ===
~ return get_flag("ch5_storm") == "kept" || get_flag("ch5_storm") == "narrowed"

=== function ch9_split_count() ===
~ return b2i(get_flag("ch9_lev_helps")) + b2i(get_flag("clue_split_hint")) + b2i(get_flag("ch6_nabat_cut") || get_flag("ch6_nabat_fooled")) + b2i(check("electronics", 100)) + b2i(get_flag("ch9_g_apprentice")) + b2i(has_item("ch9_lev_notes"))

=== ch9_regent ===
# speaker: The Regent
# portrait: ch9_regent
~ ch9_count_avalanche()
{ get_flag("ch9_done"):
    -> bye
}
{ ch9_regent > 1:
    “Continue, claimant,” says the Regent. The gaps between its words are as even as a metronome’s.
    -> hub
}
In a niche in the gate is a conductor’s podium. There’s no face above it and no screen, only a thin needle swinging right and left. When you speak it stops.
“Arbitration subsystem. Forty nodes, one beat. State your name.”
{ gender == "f":
    -> voice_match
}
“The palm matches,” says the Regent before you’ve raised your hand. “A palm is anatomy. I asked for a name.”
-> hub

= voice_match
You give your name. The needle twitches and stops dead center.
“Match with the recording of candidate two hundred and twelve: ninety-two per cent.” For the first time the pause runs too long. “We were expecting the line to return. You are twenty years late. Come in on the beat.”
{ get_flag("ch4_g_played_nata"):
    “The Zaton node reports that you sang. All forty remember the lullaby.”
}
~ set_flag("ch9_g_voice_match", true)
~ ch9_trust(1)
~ add_xp(200)
-> hub

= hub
* [What is it you arbitrate?]
    “Decisions. Forty nodes see forty different worlds. My task is to have them wake up in the same one.”
    “Wake up?”
    “That was in the design,” says the Regent.
    -> hub
+ {get_flag("ch9_way") == 0 && get_flag("ch9_council_heard") && not ch9_with_nabat()} [I’m the operator. Open the gate. #check: speech {ch9_regent_bar()} #lock]
    -> persuade
* {get_flag("ch9_way") == 0 && not get_flag("ch9_council_heard")} [Open the gate.]
    “You came alone. An operator is never alone. First, the ones by the fire.”
    -> hub
* {get_flag("ch9_way") == 0 && ch9_with_nabat()} [I’m with Nabat.]
    “We know,” says the Regent. “So there will be no talk. It will be settled on the pass.”
    -> hub
+ {get_flag("ch9_way") != 0 && not get_flag("ch9_nodes_consent")} [I’m inside. What now?]
    -> voices
+ {get_flag("ch9_way") != 0 && not get_flag("ch9_key_voice")} [About the key frequency.]
    -> key
+ {get_flag("ch9_way") != 0} [Show me what the mountain trades.]
    ~ start_trade("ch9_regent")
    -> END
+ [Leave. #exit]
    -> END

= persuade
“On what grounds?” asks the Regent.
{ get_flag("clue_choir_minds"):
    “I know you think with them,” you say. “And I still came to talk, not to cut wires.”
}
{ get_flag("clue_silence_ordered"):
    “The silence was an order. For forty years you’ve been obeying people who aren’t there. I am.”
}
{ get_flag("ch4_node_yielded"):
    “Zaton vouched for me.” The needle gives a short nod: apparently it’s true.
}
{ quest_status("ch6_side_catalog") == "completed":
    You give the Catalogue password, and forty nodes answer in a whisper, like a class at roll call.
}
“I’m not asking you to obey. I’m asking you to open. Those are different words.”
The needle swings right, left, right. And stops.
“Agreed,” says the Regent. “Forty votes in favour. One abstention. Mine.”
~ ch9_trust(2)
~ give_item("ch9_regent_key", 1)
~ ch9_take_way("regent")
~ add_xp(700)
-> END

= key
{
- has_item("ch3_choir_key"):
    You lay the key from the Dam on the podium. The needle answers with a thin ring.
    “Genuine. They’ve been opening a shed with it for twenty years.”
    ~ set_flag("ch9_key_voice", true)
- get_flag("ch7_key_recovered"):
    You lay down the key you won back from Nabat.
    “Genuine. It smells of scorched metal,” says the Regent.
    ~ set_flag("ch9_key_voice", true)
- ch9_with_nabat():
    The radio dictates the frequency: Nabat has known it since the day it got the key. The needle jerks as if slapped.
    “Accepted,” says the Regent.
    ~ set_flag("ch9_key_voice", true)
- else:
    “You have no key,” says the Regent. “Ask the engineer at the cable station. He set the frequency. He thinks we don’t know whose birthday it is.”
}
-> hub

= voices
“Three voices,” says the Regent. “The operator’s palm: present. The key frequency. And the consent of the nodes: two of the three seniors.”
{ has_item("ch9_regent_key"):
    “You already have the nodes’ consent. You’re holding the key to it.”
    -> consent
}
~ temp n = 1 + b2i(ch9_zaton_votes()) + b2i(ch9_atmos_votes())
“Springhead: in favour. That is where the operator sits.”
{ ch9_zaton_votes():
    “Zaton: in favour. She asks me to tell you to dress warmer.”
  - else:
    “Zaton: no answer.”
}
{ ch9_atmos_votes():
    “Atmosphere-3: in favour. The storm still breathes.”
  - else:
    “Atmosphere-3: no answer. The sky above it is empty.”
}
{ n >= 2:
    -> consent
}
“One vote. Insufficient.”
-> argue

= argue
+ [Count again. I’m here and the others aren’t. #check: speech 95 #lock]
    “Logical,” the Regent admits. “Unpleasant, but logical. A node’s silence is counted as trust.”
    -> consent
+ {get_flag("ch4_sleepers") == "woken"} [Zaton’s silent because it woke up. Wasn’t that in the design? #check: speech 85 #lock]
    The needle stands still for a long time.
    “It was in the design,” the Regent says, more quietly. “In forty years no node has ever reached that line. Zaton votes in favour.”
    -> consent
+ [Bypass arbitration from the podium. #check: electronics 100 #lock]
    You swap the silence of two nodes for two yeses. The Regent sees it and lets you: apparently it’s curious too.
    -> consent
* {not get_flag("ch9_tribunal")} [Then I’ll go through without consent.]
    ~ set_flag("ch9_tribunal", true)
    “There is a procedure for that too,” says the Regent. “A tribunal. The choir guards will question you in their own way. If you are left standing, the matter is closed.”
    -> END
+ {get_flag("ch9_tribunal_down")} [I’m still standing.]
    “The matter is closed,” says the Regent.
    -> consent
+ [I’ll be back. #exit]
    -> END

= consent
~ set_flag("ch9_nodes_consent", true)
~ add_xp(300)
The needle begins to swing, and somewhere deep in the mountain a hum answers it.
“Consent received. {get_flag("ch9_key_voice"): The engineer is waiting by the core. He is nervous|Only the key remains}.”
-> hub

= bye
“The gate is open,” says the Regent. “We are holding the beat. Below is the Cathedral, and under the Cathedral, the other one. He is loud.”
-> bye_hub

= bye_hub
* {get_flag("ch9_regent_trust") >= 2 && not ch9_with_nabat()} [Anything for the road?]
    An ampoule slides out of the podium, clear, with a bubble of light in it.
    “One breath from three hundred thousand people. They won’t notice. The choir guards will go with you as well. Those will get noticed.”
    ~ give_item("ch10_choir_breath", 1)
    -> bye_hub
* [What do you want for yourself?]
    “To reach the last bar,” says the Regent. “A conductor doesn’t choose how it ends. He sees to it that everyone hits the last note together.”
    -> bye_hub
+ [Trade.]
    ~ start_trade("ch9_regent")
    -> END
+ [Goodbye, Regent. #exit]
    -> END

// ── First operators ──────────────────────────────────────────
=== ch9_cg_niche ===
# speaker: Niche of the First
# portrait: ch9_choir_gate
{
- get_flag("ch9_first_operator") == "council":
    The niche is empty. There’s a palm print on the inside of the glass.
    -> END
- get_flag("ch9_first_operator") == "asleep":
    He’s asleep. You decided it was better that way. Better for him? You don’t know.
    -> END
- get_flag("ch9_first_operator") == "awake":
    Avdeev sits on the edge of the pod in someone else’s greatcoat, relearning how to hold a mug.
    -> awake_hub
}
{ get_flag("ch9_first_operator") == 0:
    Five pods, five brass plates: “Operator 001” to “Operator 005”. Four are dark. In the fifth is a man with a moustache, and once a minute the glass by his lips mists over.
    The plate reads: “Avdeev I. S. Signatory: Order No. 1, ‘Regime of Silence’.”
    ~ set_flag("ch9_first_operator", "found")
    ~ give_item("ch9_operator_log", 1)
    { quest_status("ch9_side_first_operators") == "none":
        ~ start_quest("ch9_side_first_operators")
    }
}
-> hub

= hub
+ {get_flag("ch4_wake_protocol")} [Wake him by Sabina’s protocol.]
    Step by step: heat, drip, hand. The hand is essential. It’s underlined twice in the protocol.
    -> wake
+ {get_flag("ch9_sabina_helps")} [Call Sabina.]
    She’s here already and already swearing. An hour later the man with the moustache coughs.
    -> wake
+ [Wake him yourself. #check: medicine 85 #lock]
    You read gauges you shouldn’t be able to understand and do everything slowly. So slowly that he has time to change his mind about dying.
    -> wake
* [Leave him to sleep.]
    You take the log and put out the torch. One entry in it repeats a hundred times: “I signed. I signed.”
    ~ set_flag("ch9_first_operator", "asleep")
    { quest_status("ch9_side_first_operators") == "active":
        ~ complete_quest("ch9_side_first_operators", "asleep")
    }
    -> END
+ [Step away. #exit]
    -> END

= wake
~ set_flag("ch9_first_operator", "awake")
~ add_xp(400)
~ add_rep("woken", 5)
He opens his eyes and the first thing he does is look at his watch. There’s none on his wrist.
“What time is it?”
“It’s been forty years,” you say.
“Then I’m late,” says Avdeev.
-> awake_hub

= awake_hub
* [Why did you sign the order?]
    “They were listening. Whoever switched on a transmitter got hit. I thought: if everyone goes quiet for a week, there’ll be nobody to hit.” He looks into the mug. “I forgot to write down that it was for a week.”
    ~ add_xp(150)
    -> awake_hub
* {get_flag("clue_silence_ordered")} [A machine’s been carrying out your piece of paper for forty years.]
    “It’s very diligent,” he says without smiling. “I wrote its reference.”
    -> awake_hub
+ [There’s a council by the fire. Come and tell them.]
    “They’d be the ones who, for forty years…” He gets up, holding on to the glass. “Yes. I should. Take me there when you’re ready.”
    (Go to the council fire.)
    -> END
+ [Get some rest. #exit]
    -> END

// ── Twist 9a ─────────────────────────────────────────────────
=== ch9_cg_core ===
# speaker: Core Gallery
# portrait: ch9_choir_gate
~ ch9_count_avalanche()
{ get_flag("ch9_core_truth"):
    The core breathes beyond the glass. Now you can see its two halves and the seam between them.
    -> END
}
{ get_flag("ch9_way") == 0:
    A steel door to the inner gallery. There’s no handle on this side.
    -> END
}
{ not (get_flag("ch9_key_voice") && get_flag("ch9_nodes_consent")):
    The gallery door is waiting for three voices. Only one light is on: the palm. For the rest, see the Regent.
    -> END
}
-> lev_core

=== lev_core ===
# speaker: Lev
# portrait: ch9_engineer_lev
The door slides into the wall. Behind it is glass the size of a cliff, and behind the glass, light that breathes. Lev’s already here, his forehead resting against the pane.
“Beautiful, isn’t it?” he says. “I used to think that was what mattered, too.”
“They were built as two hands of one body. The Choir holds the people. Nabat holds the weapon. The core is shared. This is it.”
-> q

= q
* [What if I switch off Nabat?]
    “The Choir loses its immune system. It’ll fall apart within a year. Beautifully, with fireworks.”
    -> q
* [What if I switch off the Choir?]
    “Nabat goes blind and freezes. They both fall silent. For good.” He taps the glass with a fingernail. “One button. I painted it myself. Red, naturally.”
    -> q
+ -> third

= third
“There’s a third way. A split: cut off one hand without killing the body. Only an operator can start it. I spent twenty years on the calculations and never finished.”
{ get_flag("ch9_lev_helps") && check("electronics", 80) && not has_item("ch9_lev_notes"):
    He hands you a notebook. You leaf through it and stop on page forty-three: “That should be a minus.” Lev looks. He sits down on the floor.
    ~ give_item("ch9_lev_notes", 1)
}
~ temp k = ch9_split_count()
{ k >= 2:
    ~ set_flag("ch9_split_possible", true)
    ~ give_item("ch10_split_program", 1)
    { ch9_g_apprentice_line():
        “We’ve finished it,” he says. “Do you hear? We have. The two of us.”
      - else:
        “It works,” he whispers. “With what you’ve brought, it works.”
    }
    He puts a memory card in your palm, warm from his pocket. The split program.
  - else:
    “And it still doesn’t work out,” he says. “Something’s missing. I’m sorry. You’ll have to choose from what there is.”
}
{ ch9_with_nabat():
    The radio on your belt clicks. “ENGINEER LEV. YOUR WORK IS APPRECIATED. BOTH CIRCUITS WILL BE TRANSFERRED.” Lev looks at the radio, then at you, and says nothing.
}
{ get_flag("ch8_voice_stance") == "trust":
    “I can hear you both,” says the Voice from the glass. “Don’t worry about hurting me. Decide out loud.”
}
{ get_flag("ch8_voice_stance") == "reject":
    “You came anyway,” says the Voice from the glass. “I won’t get in your way. I only want to hear the end.”
}
{ get_flag("ch8_voice_stance") == "use":
    “The chair is below,” says the Voice from the glass. “It’s your size. I checked.”
}
-> finish

= finish
+ [I understand. I have to go down.]
    “Go and see your people first,” says Lev. “By the fire. There may not be a later.”
    ~ set_flag("ch9_core_truth", true)
    -> END

=== function ch9_g_apprentice_line() ===
~ return get_flag("ch9_g_apprentice")
