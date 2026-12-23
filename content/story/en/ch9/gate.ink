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
    “Continue, claimant. All forty nodes are listening,” says the Regent. The gaps between its words are as even as a metronome’s.
    -> hub
}
In a niche in the gate is a conductor’s podium. There’s no face above it and no screen, only a thin needle swinging right and left. When you speak it stops.
“I am the Regent, the arbitration subsystem. I see to it that the forty nodes of the Choir think on one beat. State your name and your reason for coming.”
{ gender == "f":
    -> voice_match
}
“Your palm is a match,” says the Regent before you’ve raised your hand. “But a palm only proves that you were born an operator. I asked who you are.”
-> hub

= voice_match
You give your name. The needle twitches and stops dead center.
“Your voice is a ninety-two per cent match with the recording of candidate two hundred and twelve.” For the first time the pause runs too long. “That candidate was meant to become our operator, and we have been expecting the line to return. You are twenty years late. Come in on the beat.”
{ get_flag("ch4_g_played_nata"):
    “The Zaton node reports that you sang it that same lullaby. All forty nodes still remember it.”
}
~ set_flag("ch9_g_voice_match", true)
~ ch9_trust(1)
~ add_xp(200)
-> hub

= hub
* [What is it you arbitrate?]
    “I arbitrate between the nodes. Each of the forty sees its own world, and no two of those worlds agree. My task is to make sure that the people asleep inside will one day wake up in the same one.”
    “You mean they were supposed to wake up?”
    “Yes, that was written into the design,” says the Regent. “In forty years we have never got as far as that line.”
    -> hub
+ {get_flag("ch9_way") == 0 && get_flag("ch9_council_heard") && not ch9_with_nabat()} [I’m the operator. Open the gate. #check: speech {ch9_regent_bar()} #lock]
    -> persuade
* {get_flag("ch9_way") == 0 && not get_flag("ch9_council_heard")} [Open the gate.]
    “You have come alone, and an operator does not decide for everyone alone. First hear out the people who have gathered at the campfire, then come back.”
    -> hub
* {get_flag("ch9_way") == 0 && ch9_with_nabat()} [I’m with Nabat.]
    “We are aware of that,” says the Regent. “So there is no use persuading me: I will not open the gate to Nabat. It will be settled on the pass, between its machines and our guards.”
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
“On what grounds should I open the gate to you?” asks the Regent.
{ get_flag("clue_choir_minds"):
    “I know the network thinks with the sleepers’ minds,” you say. “And I still came to talk to you, not to cut wires.”
}
{ get_flag("clue_silence_ordered"):
    “It was people who ordered the Silence. You’ve been carrying out their order for forty years, and they’re long gone. But I’m here, standing right in front of you.”
}
{ get_flag("ch4_node_yielded"):
    “The Zaton node has vouched for me. Ask it yourself.” The needle gives a short nod: apparently it’s true.
}
{ quest_status("ch6_side_catalog") == "completed":
    You give the Catalogue password, and forty nodes answer in a whisper, like a class at roll call.
}
“I’m not asking you to obey me. I’m only asking you to open the gate, and those are two very different things.”
The needle swings right, left, right. And stops.
“Agreed,” says the Regent. “Forty votes have been cast in favour of letting you in. There is one abstention, and it is mine: I have yet to see what you will do inside.”
~ ch9_trust(2)
~ give_item("ch9_regent_key", 1)
~ ch9_take_way("regent")
~ add_xp(700)
-> END

= key
{
- has_item("ch3_choir_key"):
    You lay the key from the Dam on the podium. The needle answers with a thin ring.
    “The key is genuine. It was made for this door, and people have been opening a shed with it for twenty years.”
    ~ set_flag("ch9_key_voice", true)
- get_flag("ch7_key_recovered"):
    You lay down the key you won back from Nabat.
    “The key is genuine and the frequency is correct,” says the Regent. “It smells of scorched metal. You paid dearly for it.”
    ~ set_flag("ch9_key_voice", true)
- ch9_with_nabat():
    The radio dictates the frequency: Nabat has known it since the day it got the key. The needle jerks as if slapped.
    “The frequency is correct, and I am obliged to accept it,” says the Regent. “But I know who gave it to you.”
    ~ set_flag("ch9_key_voice", true)
- else:
    “You do not have the key,” says the Regent, “but the frequency alone will satisfy the door. Ask Lev, the engineer at the cable station. He was the one who set it. He thinks we do not know that it is somebody’s birthday.”
}
-> hub

= voices
“Three voices open the inner door,” says the Regent. “The first is the operator’s palm, which you have. The second is the key frequency. The third is the consent of the nodes: at least two of the three seniors must be in favour of you.”
{ has_item("ch9_regent_key"):
    “You received the nodes’ consent when I opened the gate to you. The key I gave you is the proof of it.”
    -> consent
}
~ temp n = 1 + b2i(ch9_zaton_votes()) + b2i(ch9_atmos_votes())
“The Springhead node votes in favour. It raised you, and it considers you its operator.”
{ ch9_zaton_votes():
    “The Zaton node votes in favour. She asks me to tell you to dress more warmly.”
  - else:
    “The Zaton node is not answering, so its vote cannot be counted.”
}
{ ch9_atmos_votes():
    “The Atmosphere-3 node votes in favour: you left it its storm, and the storm is still breathing.”
  - else:
    “The Atmosphere-3 node is not answering. Its storm is gone, and the sky above it is empty.”
}
{ n >= 2:
    -> consent
}
“That makes one vote out of three in your favour. It is not enough, and the door will stay closed.”
-> argue

= argue
+ [Count again. I’m here and the others aren’t. #check: speech 95 #lock]
    “That is logical,” the Regent admits. “Unpleasant, but logical: whoever has not come to object does not object. A node’s silence is counted as trust.”
    -> consent
+ {get_flag("ch4_sleepers") == "woken"} [Zaton’s silent because it woke up. Wasn’t that in the design? #check: speech 85 #lock]
    The needle stands still for a long time.
    “Yes, that is what the design says: a node wakes its people and falls silent,” the Regent says, more quietly. “In forty years no node has ever reached that line. Zaton has finished its work, and its vote is counted in your favour.”
    -> consent
+ [Bypass arbitration from the podium. #check: electronics 100 #lock]
    You swap the silence of two nodes for two yeses. The Regent sees it and lets you: apparently it’s curious too.
    -> consent
* {not get_flag("ch9_tribunal")} [Then I’ll go through without consent.]
    ~ set_flag("ch9_tribunal", true)
    “There is a procedure for that too, and it is called a tribunal,” says the Regent. “The choir guards will put the same question to you, but with weapons. If you are left standing, the matter of consent is closed.”
    -> END
+ {get_flag("ch9_tribunal_down")} [I’m still standing.]
    “You are still standing, and the matter of consent is closed,” says the Regent. “The nodes have no further objections.”
    -> consent
+ [I’ll be back. #exit]
    -> END

= consent
~ set_flag("ch9_nodes_consent", true)
~ add_xp(300)
The needle begins to swing, and somewhere deep in the mountain a hum answers it.
“The consent of the nodes has been received. {get_flag("ch9_key_voice"):Lev the engineer is waiting for you at the door to the core, and he is very nervous|All the door needs now is the key frequency}.”
-> hub

= bye
“The gate is open to you, and we are holding the beat,” says the Regent. “Below you will find the Cathedral, where the people sleep. Under the Cathedral sits the other one, Nabat. You will hear it before you see it, because it is loud.”
-> bye_hub

= bye_hub
* {get_flag("ch9_regent_trust") >= 2 && not ch9_with_nabat()} [Anything for the road?]
    An ampoule slides out of the podium, clear, with a bubble of light in it.
    “This is a single breath shared by three hundred thousand people. They will not notice they gave it up, and it will help you. The choir guards will go with you as well, and those will be noticed down there at once.”
    ~ give_item("ch10_choir_breath", 1)
    -> bye_hub
* [What do you want for yourself?]
    “I want to reach the last bar,” says the Regent. “A conductor does not choose how the music ends. He sees to it that everyone hits the last note together.”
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
    You follow the protocol step by step: first heat, then the drip, then take him by the hand. The part about the hand is underlined twice.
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
“Could you tell me what time it is, please?”
“It’s been forty years since you fell asleep,” you say.
“Forty years… Then I’m too late to call it off,” says Avdeev.
-> awake_hub

= awake_hub
* [Why did you sign the order?]
    “Nabat was listening to the airwaves. The moment anyone switched on a transmitter, they got hit. I thought that if everyone went quiet for a week, there’d be nothing left to aim at and the war would end.” He looks into the mug. “And I forgot to write in the order that it was only for a week.”
    ~ add_xp(150)
    -> awake_hub
* {get_flag("clue_silence_ordered")} [A machine’s been carrying out your piece of paper for forty years.]
    “Yes, it’s very diligent,” he says without smiling. “I wrote its reference myself, and that’s the very word I underlined.”
    -> awake_hub
+ [There’s a council by the fire. Come and tell them.]
    “I suppose those are the people who’ve lived under my order for forty years…” He gets up, holding on to the glass. “Yes, they ought to hear it from me. Take me there when you’re ready.”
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
    The gallery door only opens to three voices. The light for the palm is on, but not all of them are lit yet. For the missing ones you need to talk to the Regent.
    -> END
}
-> lev_core

=== lev_core ===
# speaker: Lev
# portrait: ch9_engineer_lev
The door slides into the wall. Behind it is glass the size of a cliff, and behind the glass, light that breathes. Lev’s already here, his forehead resting against the pane.
“Beautiful, isn’t it?” he says. “When I first saw that light, I also thought the beauty was what mattered.”
“The Choir and Nabat were built as two hands of one body. One hand holds the sleeping people, the other holds the weapons, and they share a single core. You’re looking at it.”
-> q

= q
* [What if I switch off Nabat?]
    “Then the Choir loses its immune system. There’ll be nothing left to mend it or protect it, and within a year it’ll fall apart. Beautifully, with fireworks, but for good.”
    -> q
* [What if I switch off the Choir?]
    “Then Nabat goes blind and freezes, and both of them fall silent for good. That would be the eternal silence.” He taps the glass with a fingernail. “There’s one single button for it. I painted it myself. Red, naturally.”
    -> q
+ -> third

= third
“There’s a third way, the split: cut Nabat off so that the Choir stays alive. Only an operator can start it, and that means you. I spent twenty years working out how to do it, and I never finished.”
{ get_flag("ch9_lev_helps") && check("electronics", 80) && not has_item("ch9_lev_notes"):
    He hands you a notebook full of calculations. You leaf through it and stop on page forty-three: “There’s a mistake here, that should be a minus.” Lev looks at the line and sits down on the floor.
    ~ give_item("ch9_lev_notes", 1)
}
~ temp k = ch9_split_count()
{ k >= 2:
    ~ set_flag("ch9_split_possible", true)
    ~ give_item("ch10_split_program", 1)
    { ch9_g_apprentice_line():
        “We’ve finished it, do you hear?” he says. “I struggled with this alone for twenty years, and it took the two of us to finish it.”
      - else:
        “It adds up,” he whispers. “With what you’ve brought me, it finally all adds up.”
    }
    He puts a memory card in your palm, warm from his pocket. The split program is on it.
  - else:
    “And it still doesn’t add up,” he says. “Something’s missing from the calculation, and I don’t know what. Forgive me. You’ll have to choose from what there is, one or the other.”
}
{ ch9_with_nabat():
    The radio on your belt clicks. “ENGINEER LEV, YOUR WORK IS APPRECIATED. BOTH HALVES OF THE CORE WILL BE TRANSFERRED TO NABAT’S CONTROL.” Lev looks at the radio, then at you, and says nothing.
}
{ get_flag("ch8_voice_stance") == "trust":
    “I can hear you both,” says the Voice from the glass. “I know it’s me you’re talking about, but don’t worry about hurting me. Decide out loud. I’d like to know what you choose, and why.”
}
{ get_flag("ch8_voice_stance") == "reject":
    “You don’t trust me, and you came anyway,” says the Voice from the glass. “I won’t get in your way. I only want to hear how it ends.”
}
{ get_flag("ch8_voice_stance") == "use":
    “The operator’s chair is waiting for you below,” says the Voice from the glass. “It’s just your size. I checked.”
}
-> finish

= finish
+ [I understand. I have to go down.]
    “Before you go down, go and see your people by the fire,” says Lev. “Talk to everyone you’ve been meaning to talk to. You may not get another chance.”
    ~ set_flag("ch9_core_truth", true)
    -> END

=== function ch9_g_apprentice_line() ===
~ return get_flag("ch9_g_apprentice")
