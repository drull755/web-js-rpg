// ch9_council_camp: ch9_cc_fire, ch9_guest_*, ch9_sutler_dunya, ch9_gunsmith_kuzma.

VAR ch9_army_losses = false

// ch9_way, ch9_way_<x>
=== function ch9_take_way(x) ===
~ set_flag("ch9_way_" + x, true)
{ get_flag("ch9_way") == 0:
    ~ set_flag("ch9_way", x)
}

// base - cut, not below 60 % of base
=== function ch9_bar(base, cut) ===
~ temp low = INT(CEILING(base * 0.6))
{ base - cut < low:
    ~ return low
}
~ return base - cut

=== function ch9_reps40() ===
~ return b2i(rep("settlers") >= 40) + b2i(rep("order") >= 40) + b2i(rep("rust") >= 40) + b2i(rep("woken") >= 40) + b2i(rep("drifters") >= 40)

=== function ch9_can_army() ===
~ return get_flag("ch8_allies") >= 2 && ch9_reps40() >= 2 && get_flag("ch8_voice_stance") != "nabat"

=== function ch9_with_nabat() ===
~ return get_flag("ch8_voice_stance") == "nabat"

=== ch9_cc_fire ===
# speaker: Council Fire
# portrait: ch9_council_camp
{ quest_status("ch9_main_choir") == "none":
    ~ start_quest("ch9_main_choir")
}
{ get_flag("ch9_done"):
    -> after
}
{ get_flag("ch9_council_heard"):
    The embers hold their heat. Around them are the prints of everyone who sat here and talked until the wind took the words.
    -> hub
}
Under the cliff, thirty paces from the Choir Gate, a fire burns. The snow around it is gray, half of it ash. A glow trembles over the pass, and if you stare too long, other people’s dreams get in.
{ ch9_with_nabat():
    There are plenty of seats by the fire and few people. Those who heard whose side you’re on turned back at the foot of the mountain. Only family stayed.
  - else:
    Around it sit the people you gathered along the whole road. None of them would ever have picked these neighbours. They sit anyway.
}
-> hub

= hub
* {not get_flag("ch9_council_heard")} [Open the council.]
    -> council
+ {get_flag("ch9_council_heard") && get_flag("ch9_way") == 0 && ch9_can_army()} [Rouse everyone. We take the gate together.]
    -> army
* {get_flag("ch9_council_heard") && get_flag("ch9_way") == 0 && not ch9_can_army() && not ch9_with_nabat()} [Will you storm the gate with me?]
    They trade looks. Walking here is one thing. Dying here is another.
    “There’s too few of us. And our faith in you is still thinner than the soup,” someone says honestly from across the fire.
    (An assault takes two allied squads from the siege of the Well and two factions with reputation 40 or more.)
    -> hub
* {get_flag("ch9_council_heard") && get_flag("ch9_first_operator") == "awake"} [Bring the first operator to the fire.]
    -> witness
+ [Step away from the fire. #exit]
    -> END

= council
~ set_flag("ch9_council_heard", true)
{ ch9_with_nabat():
    ~ set_flag("ch9_nabat_escort", true)
    There’s hardly anyone to talk to. Behind you, along the switchbacks, Nabat’s machines stand in even rows and wait. They don’t feel the cold.
    “ESCORT ASSIGNED,” says the nearest speaker. “OBJECT ‘CHOIR HALL’ IS TO BE TRANSFERRED.”
  - else:
    You told them everything you knew: about the core, about Nabat coming up behind, about three hundred thousand sleepers under this rock.
    They were silent for a long time. Then everyone spoke at once, and that was better than the silence.
}
Between you, you counted four ways in.
“The pass. A vanguard with a siege machine is crawling up it. Break it in sight of the gate and the gate might open by itself.”
“The ice caves. Warm air blows out of them. So there’s a hatch somewhere.”
“The cable car over the drop. There’s a light in the station at night. Someone lives there.”
“Or knock. There’s a machine in the gate that hasn’t talked to anyone in forty years. Maybe it’s lonely.”
~ set_flag("reveal_ch9_ice_caves", true)
~ set_flag("reveal_ch9_cable_station", true)
~ set_flag("reveal_ch9_choir_gate", true)
~ add_xp(300)
-> hub

= army
~ set_flag("ch9_council_bound", true)
~ ch9_army_losses = true
You made no speeches. You just got up and walked to the gate, and ten steps later you heard snow creaking behind you. All of them were coming.
They walked side by side, those who sold water and those it was taken from. Some carried a rail for a ram. Some sang, loud and out of tune, so as not to hear other people’s dreams.
The choir guards met the first wave with fire. The second too. The third the gate let in: the Regent must have done the count and seen there’d be no end to them.
Nine were left lying at the threshold. The people who’d walked beside them gave their names, and the names went onto a strip of tarp. The tarp went up on a pole. That’s how the Council got its banner.
~ give_item("ch9_council_banner", 1)
~ add_xp(700)
~ ch9_take_way("army")
-> END

= witness
~ set_flag("ch9_first_operator", "council")
~ set_flag("ch9_operator_witness", true)
Avdeev is the last to sit down by the fire, wrapped in someone else’s greatcoat. Everyone looks at him. He takes off his hat.
“I’m the one who signed Order Number One. Not the machine. The hand was mine, the pen was government issue. They told me: sign, or they strike and nobody’s left. I signed. Then I slept for forty years, and you had to live them.”
Nobody shouts. Someone passes him a bowl without a word.
“I’ve got something to say to Nabat as well,” he tells the bowl. “It’s been waiting for my signature on the stand-down. Tell it: it’ll get one.”
{ quest_status("ch9_side_first_operators") == "active":
    ~ complete_quest("ch9_side_first_operators", "council")
}
{ get_flag("ch9_done"):
    -> after_hub
}
-> hub

= after
The fire burns higher than before: nobody’s saving wood now. Tomorrow it either won’t be needed or more will come.
-> after_hub

= after_hub
* {get_flag("ch9_first_operator") == "awake"} [Bring the first operator to the fire.]
    -> witness
* {ch10_farewells() >= 3 && not has_item("ch10_broadcast_script")} [Write down what they all said, for the last broadcast.]
    You sit down by the fire and write. Nothing fancy, just who wanted what passed on. It comes to a page and a half, and not a word is wasted.
    They press the letters into your hands themselves. It isn’t always clear who they’re for. One is addressed “To somebody”.
    ~ give_item("ch10_broadcast_script", 1)
    ~ give_item("ch10_farewell_letters", 1)
    ~ set_flag("ch10_script_ready", true)
    ~ add_xp(400)
    -> after_hub
+ [Step away from the fire. #exit]
    -> END

=== function ch10_farewells() ===
~ return b2i(get_flag("ch10_farewell_marta")) + b2i(get_flag("ch10_farewell_vik")) + b2i(get_flag("ch10_farewell_rusty")) + b2i(get_flag("ch10_farewell_nata")) + b2i(get_flag("ch10_farewell_bogdan")) + b2i(get_flag("ch10_farewell_ilya")) + b2i(get_flag("ch10_farewell_sabina")) + b2i(get_flag("ch10_farewell_vera")) + b2i(get_flag("ch10_farewell_tamara")) + b2i(get_flag("ch10_farewell_sayan")) + b2i(get_flag("ch10_farewell_static")) + b2i(get_flag("ch10_farewell_rada"))

// ── ch9: council, ch10: farewell ─────────────────────────────

=== ch9_guest_marta ===
# speaker: Elder Marta
# portrait: elder_marta
{ get_flag("ch9_done"):
    -> bye
}
{ gender == "f":
    Marta sits on an upturned crate, straight-backed as ever. When you come up she moves over to make room. She never did that for anyone before.
  - else:
    Marta sits on an upturned crate, straight-backed as ever. When you come up she straightens your collar. She never did that for anyone before.
}
-> talk

= talk
* {ch9_with_nabat()} [You came. Even knowing who I’m with.]
    “I spent twenty years carrying batteries to the machine that stole my daughter. Who am I to judge you?”
    “Just look at them,” she nods at the even rows below. “They aren’t even angry. That’s what’s frightening.”
    -> talk
* [Why climb all the way up here at your age?]
    “To hand in a quota. The last one.” She looks at the gate. “Forty years I’ve been counting buckets. I want to see who I was counting for.”
    { get_flag("act1_choice") == "expose":
        “Not as an elder. As an old woman. That’s easier: nobody asks an old woman for anything.”
    }
    -> talk
* [If the Voice goes silent, the water stops.]
    “I know. I learned that arithmetic before you did.”
    { get_flag("ch6_agronomy_book") || quest_status("q_water_pump") == "completed":
        “But the pump reaches the second layer now, and Gleb’s been arguing with the soil for two months instead of with me. We’ll live. It’ll be lean, but we’ll live.”
      - else:
        “Half will leave. The other half will dig a new well, or their own graves. Don’t decide for us out of pity, {g("grandson", "granddaughter")}. Decide it right.”
    }
    -> talk
+ [Keep warm. #exit]
    -> END

= bye
Marta {get_flag("ch8_g_tally_heir"): sits with empty hands: the tally stick is yours now|holds the tally stick and runs a finger along it like the blind along a book}.
* {not get_flag("ch10_farewell_marta")} [What should I tell them from that chair?]
    ~ set_flag("ch10_farewell_marta", true)
    “Say names. Not numbers. Two hundred and twelve is a number. But Prokhor, who was scared of thunder, that’s Prokhor.”
    “And tell me just one thing: are you coming back?”
    ** [I am.]
        “Liar,” she says, almost tenderly. “But you do it well. You get that from me.”
    ** [I don’t know.]
        “Good. The ones who were sure never came back.”
    --
    -> END
+ [Time to go. #exit]
    “Go on. Don’t slouch.”
    -> END

=== ch9_guest_vik ===
# speaker: Vik
# portrait: radio_vik
{ get_flag("ch9_done"):
    -> bye
}
Vik has strung an antenna between two rocks and sits there in headphones. Tears run down his cheeks, though he doesn’t seem to have noticed.
-> talk

= talk
* [What are you hearing?]
    “Everyone. See, it isn’t one station here. Everybody’s dreaming their own thing, and all of it’s on air. One woman’s been looking for her flat keys for an hour.”
    “For twenty years I wanted to catch one live voice. I caught three hundred thousand.”
    -> talk
* [There are holograms in the snow. They repeat dreams.]
    “Echoes!” Vik pulls the headphones off. “That’s the network shedding the overflow. If you recorded, say, five of them, you could… I don’t know what you could. But you can’t just let it melt!”
    { quest_status("ch9_side_echoes") == "none":
        ~ start_quest("ch9_side_echoes")
    }
    -> talk
+ [I’ll leave you to it. #exit]
    -> END

= bye
Vik is soldering something on his knee. It smells of rosin and hope.
* {not get_flag("ch10_farewell_vik")} [When it’s over, what will you do?]
    ~ set_flag("ch10_farewell_vik", true)
    “If the airwaves survive, I’ll be on them. Every morning. Weather, battery prices, who’s got a letter. Boring, you see? I want it to be boring!”
    “And if it’s silence… I’ll build a receiver anyway. So there’s something to hear with when somebody speaks first.”
    -> END
+ [Hold that frequency, Vik. #exit]
    -> END

=== ch9_guest_rusty ===
# speaker: Old Rusty
# portrait: mentor_rusty
{ get_flag("ch9_done"):
    -> bye
}
Rusty sits apart, his back to the gate. He knows the road here. He used to drive it.
-> talk

= talk
* [You’ve been here before.]
    “As far as the gate. They never let my kind further. Hand over, sign, drive off.” He spits. “I signed with an R. Figured it counted for less that way.”
    -> talk
* [Got any advice?]
    “Don’t stand in the open on the pass. Avalanche hits where you were, not where you are. See the mark, step aside. And go for its legs.”
    “And don’t lie to that thing in the gate. I tried. It still remembers.”
    -> talk
+ [See you. #exit]
    -> END

= bye
{ get_flag("ch8_g_rusty_father"):
    “Ah, son,” says Rusty. The word’s still new to him, he’s testing it like a new tooth. “Going, then.”
  - else:
    “{g("Kid", "Kiddo")},” says Rusty. “Going, then.”
}
* {not get_flag("ch10_farewell_rusty")} [Going. Any last words for me?]
    ~ set_flag("ch10_farewell_rusty", true)
    “I drove you twice and both times to the wrong place. The third time you walked it yourself.” He digs in his pocket and comes up empty. “That’s all I ever taught you. Don’t thank me.”
    { has_item("ch8_wire_toy"):
        He sees the wire toy on you and turns away sharply, as if someone had called his name.
    }
    -> END
+ [Take care, old man. #exit]
    -> END

=== ch9_guest_nata ===
# speaker: Nata
# portrait: ch8_nata
{ get_flag("ch9_done"):
    -> bye
}
Nata stands right at the gate with her palm on the stone. She looks younger than you are.
-> talk

= talk
* [Can you hear them?]
    “I was one of them for twenty years. It’s like the sea. Then you wake up, and it’s quiet, and you’re scared you’ve gone deaf.”
    “Don’t think it’s bad for them in there. Think that nobody asked.”
    -> talk
* {gender == "f"} [They say you and I have the same voice.]
    Nata smiles, and you see your own smile from the outside.
    “They wanted to make me an operator. I sang for the test and they recorded it. If the door asks, just answer. It’ll think I came back.”
    -> talk
* {gender == "m"} [Do you regret following the signal?]
    “I went to get water for you. She said it was safe there. And she didn’t lie, did she?” Nata looks up at you. “No. I don’t.”
    -> talk
+ [Don’t freeze out here. #exit]
    -> END

= bye
Nata braids her hair, undoes it and braids it again.
* {not get_flag("ch10_farewell_nata")} [Mum. I have to go.]
    ~ set_flag("ch10_farewell_nata", true)
    She goes still. Then she ties off the braid, this time for good.
    “I missed you growing up. I don’t want to miss the rest. So decide it in a way you can tell me about later without looking away.”
    -> END
+ [I won’t be long. #exit]
    -> END

=== ch9_guest_bogdan ===
# speaker: Bogdan
# portrait: guard_bogdan
{ get_flag("ch9_done"):
    -> bye
}
“{g("Commander", "Boss")},” Bogdan nods. “Sentries are posted, two-hour shifts. Cold as a dog’s nose.”
+ [How are the people?]
    “Grumbling. That means alive. Start worrying when they stop.”
    -> END
+ [Hang in there. #exit]
    -> END

= bye
Bogdan is cleaning a gun that’s already clean.
* {not get_flag("ch10_farewell_bogdan")} [If I don’t come back, take them home.]
    ~ set_flag("ch10_farewell_bogdan", true)
    “I will. But I’ll leave the gates open. First time in twenty years, imagine. I hardly believe it myself.”
    -> END
+ [See you. #exit]
    -> END

=== ch9_guest_ilya ===
# speaker: Ilya
# portrait: scribe_ilya
{ get_flag("ch9_done"):
    -> bye
}
Ilya is writing in the frost, and the ink freezes before he can finish a word. He breathes on the nib and goes on.
-> talk

= talk
* [What are you writing?]
    “Everything. No classification. I opened a column called ‘other’, and it’s already thicker than the rest.”
    -> talk
* [What do your books say about the Choir Hall?]
    “That it doesn’t exist. That was the first clue.” He leafs back. “And that it’s run by an arbiter, the Regent. It doesn’t decide. It checks whether somebody else has the right to. Talk to it about what you know, not what you want.”
    -> talk
+ [Keep writing. #exit]
    -> END

= bye
{ get_flag("ch6_ilya_keeper"):
    Ilya wears the High Keeper’s cloak. It’s too big and burned through in two places: he was wearing it when he burned the Letter.
  - else:
    Ilya closes his notebook. There are no empty pages left in it.
}
* {not get_flag("ch10_farewell_ilya")} [What will you put down for today?]
    ~ set_flag("ch10_farewell_ilya", true)
    “The truth. You have no idea how much ink it saves.”
    “Just say it out loud. The Order listened to whispers for forty years. Enough.”
    -> END
+ [Goodbye, Ilya. #exit]
    -> END

=== ch9_guest_sabina ===
# speaker: Doctor Sabina
# portrait: ch4_doctor_sabina
{ get_flag("ch9_done"):
    -> bye
}
Sabina has laid her instruments out on the snow and is counting ampoules. Her face says they don’t add up.
-> talk

= talk
* [Can everyone under this rock be woken?]
    { get_flag("ch4_wake_protocol") || get_flag("ch4_sleepers") == "woken":
        “In waves. A thousand a day, given heat, water and people who know how to hold a hand. We have the protocol. We don’t have the hands.”
        “And remember the price: the network thinks with them. When the last one wakes, the Voice goes quiet.”
      - else:
        “Without a protocol? I’d lose one in three. No. I’m not signing up for that again.”
    }
    -> talk
* {get_flag("ch9_first_operator") == "found"} [There’s a pod with a living man in the gate niche. Will you help?]
    Sabina is already packing her bag. “Why do you people always mention that last?”
    ~ set_flag("ch9_sabina_helps", true)
    ~ give_item("ch9_trauma_kit", 1)
    “Go ahead. I’ll catch up. And take this, you’ll need it.”
    -> talk
+ [I’ll let you work. #exit]
    -> END

= bye
Sabina is asleep sitting up, pencil in hand. She wakes before you can slip away.
* {not get_flag("ch10_farewell_sabina")} [If I wake them, can you cope?]
    ~ set_flag("ch10_farewell_sabina", true)
    “No. Nobody could.” She rubs her eyes. “Wake them.”
    -> END
+ [Sleep. #exit]
    -> END

=== ch9_guest_vera ===
# speaker: Mother Vera
# portrait: ch3_mother_vera
{ get_flag("ch9_done"):
    -> bye
}
Mother Vera arrived in a covered sledge with a samovar. The samovar is boiling.
-> talk

= talk
* [Didn’t expect to see you.]
    “Dearie, you’re about to change the price of water for the whole world. Where else would I be?” She pours you tea. “Sugar’s on the house. For now.”
    { get_flag("ch3_g_vera_daughter"):
        Then, quieter: “And to see how you’re holding up, my girl. You’re holding up well.”
    }
    -> talk
* [What do you want?]
    “Something left to trade. Paradise, order, freedom, I don’t mind, as long as it isn’t silence. There are no customers in silence.”
    -> talk
+ [Thanks for the tea. #exit]
    -> END

= bye
The samovar’s gone cold. Vera sits without her smile, and it turns out that without it she’s just an ageing woman.
* {not get_flag("ch10_farewell_vera")} [A final offer?]
    ~ set_flag("ch10_farewell_vera", true)
    “No haggling. Just this once.” She looks at her gloves. “I sold people to this mountain. If you wake them, say so, and the Rust will bring blankets. For free. Just don’t tell anyone, I’d be a laughing stock.”
    -> END
+ [Goodbye. #exit]
    -> END

=== ch9_guest_tamara ===
# speaker: Tamara
# portrait: ch3_captive_tamara
{ get_flag("ch9_done"):
    -> bye
}
Tamara came with twenty of the free. Every one has a shackle scar on the wrist, and nobody hides it.
+ [Why are you here?]
    “This is where they were hauling us. Well, we got here. Only on our own.”
    -> END
+ [Good to see you. #exit]
    -> END

= bye
Tamara is sharpening a crowbar on a rock. The crowbar doesn’t need it. She does.
* {not get_flag("ch10_farewell_tamara")} [What should I tell the ones inside?]
    ~ set_flag("ch10_farewell_tamara", true)
    “That the lock’s on the outside. That we’ve seen it, and it’s an ordinary lock.”
    -> END
+ [Stay strong. #exit]
    -> END

=== ch9_guest_sayan ===
# speaker: Chief Sayan
# portrait: ch5_chief_sayan
{ get_flag("ch9_done"):
    -> bye
}
Sayan has set his sails across the wind, and behind them it’s twice as warm.
{ get_flag("ch5_g_blood_brother"):
    “Brother!” He hugs you till the armour creaks. “They say the mountain sings here. It sings badly. We sing better.”
  - else:
    “They say the mountain sings here,” he listens. “It sings badly. We sing better.”
}
+ [What does the chief say about the pass?]
    “Ilga read the wind. In the ice caves it breathes twice. Where the second breath is, there’s a door. Remember: two breaths.”
    ~ set_flag("ch9_two_breaths", true)
    -> END
+ [Fair wind. #exit]
    -> END

= bye
Sayan is checking knots. The sails are already furled: he’s ready to ride in any direction.
* {not get_flag("ch10_farewell_sayan")} [Where will you go after?]
    ~ set_flag("ch10_farewell_sayan", true)
    “Wherever they ask about you. It isn’t goods we carry, it’s words. Give us a good one.”
    -> END
+ [Goodbye. #exit]
    -> END

=== ch9_guest_static ===
# speaker: Mother Static
# portrait: ch2_mother_static
{ get_flag("ch9_done"):
    -> bye
}
Mother Static kneels in the snow, listening to the ground. Behind her the Listeners are silent as only they know how to be.
+ [This is where your Father-Voice lives.]
    “No,” she says, and her face is bright. “This is where the children live. For thirty years I heard children and thought it was the Father.”
    -> END
+ [I won’t disturb you. #exit]
    -> END

= bye
* {not get_flag("ch10_farewell_static")} [Shall we be quiet together?]
    ~ set_flag("ch10_farewell_static", true)
    You keep silent together. It lasts a long time and changes nothing. Then she kisses your forehead.
    “In there, speak softly. They’ve heard the loud ones already.”
    -> END
+ [Goodbye. #exit]
    -> END

=== ch9_guest_rada ===
# speaker: Rada
# portrait: ch7_sapper_rada
{ get_flag("ch9_done"):
    -> bye
}
Rada has run a line of flags right across the camp. “Don’t cross it. There are twelve in there. There were twelve.”
* [I need to bring down a nest at the cable station.]
    “Mutants under the ledge? Put it under the third pillar, not the first. The first one holds. The third one lies.”
    ~ set_flag("ch9_rada_tip", true)
    -> END
+ [Mind yourself. #exit]
    -> END

= bye
* {not get_flag("ch10_farewell_rada")} [What will you do when you run out of mines?]
    ~ set_flag("ch10_farewell_rada", true)
    Rada laughs so hard the sentries jump. “Oh. That’s a good one. Thanks.”
    -> END
+ [Goodbye. #exit]
    -> END

=== ch9_sutler_dunya ===
# speaker: Dunya
# portrait: ch9_sutler_dunya
“Heat packs, bandages, hot water. The water’s free, the packs aren’t,” says a woman in three sheepskins.
+ [Show me what you’ve got.]
    ~ start_trade("ch9_sutler_dunya")
    -> END
+ [Just warming up. #exit]
    -> END

=== ch9_gunsmith_kuzma ===
# speaker: Kuzma
# portrait: ch9_gunsmith_kuzma
“Closing-down sale,” the gunsmith says gloomily. “Either nobody’ll need this tomorrow, or nobody’ll need me.”
+ [Let’s have a look.]
    ~ start_trade("ch9_gunsmith_kuzma")
    -> END
+ [Later. #exit]
    -> END
