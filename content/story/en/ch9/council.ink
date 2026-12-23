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
    The embers still hold their heat. Around the fire are the prints of everyone who sat here and talked until the wind took the words.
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
    “There are too few of us for an assault, and our faith in you is still thinner than the soup,” someone says honestly from across the fire. “With odds like that, nobody’s going to walk to a certain death.”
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
    There’s hardly anyone to talk to. Behind you, along the switchbacks, Nabat’s machines stand in even rows and wait. The cold means nothing to them.
    “AN ESCORT HAS BEEN ASSIGNED TO THE OPERATOR,” says the nearest speaker. “OBJECT ‘CHOIR HALL’ IS TO BE TRANSFERRED TO NABAT’S CONTROL.”
  - else:
    You told them everything you knew: about the core, about Nabat coming up behind, about three hundred thousand sleepers under this rock.
    They were silent for a long time. Then everyone spoke at once, and that was better than the silence.
}
Between you, you counted four ways in.
“The first way is over the pass. Nabat’s vanguard is crawling up it with a siege machine, and if we break it in sight of the gate, the gate might just open by itself.”
“The second is through the ice caves under the mountain. Warm air blows out of them, and ice doesn’t heat itself, so there has to be a hatch in there somewhere.”
“The third is the cable car over the drop. It isn’t running, but there’s a light in the station at night, so somebody lives there and might know how to fix it.”
“Or we could just knock. There’s a machine in the gate that hasn’t talked to anyone in forty years, so maybe it’s lonely enough to listen.”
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
“Order Number One, the one that brought the Silence, was signed by me and not by a machine. They told me that if we didn’t silence every transmitter, we’d be hit and nobody would be left. The pen was government issue, but the hand was mine. Then I slept for forty years, and all that time you had to live with what I’d signed.”
Nobody shouts. Someone passes him a bowl without a word.
“I’ve got something to say to Nabat as well,” he tells the bowl. “Nobody ever released it from the war, and it’s still waiting for a stand-down order with my signature on it. Tell it that it’ll get one.”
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
    “I spent twenty years carrying batteries to the machine that stole my daughter, and I told everyone it had to be done. I’m the last person to judge you for the deal you’ve made.”
    “But take a good look at them,” she says, nodding at the even rows of machines below. “They aren’t even angry with us. Tell them to kill and they’ll kill, tell them to stand and they’ll stand. That’s what frightens me.”
    -> talk
* [Why climb all the way up here at your age?]
    “Call it handing in my last quota.” She looks at the gate. “For forty years I’ve counted buckets and batteries, and I never once saw who I was answering to. I’d like to look that landlord in the eye, just once.”
    { get_flag("act1_choice") == "expose":
        “And I didn’t come as an elder, just as an old woman. It’s easier that way: nobody asks an old woman for anything, and nobody blames her either.”
    }
    -> talk
* [If the Voice goes silent, the water stops.]
    “I know. The Voice is what gives the Well its water, and I worked out what becomes of us without it long before you did.”
    { get_flag("ch6_agronomy_book") || quest_status("q_water_pump") == "completed":
        “But the pump reaches the second layer now, and for two months Gleb’s been arguing with the soil about what to plant instead of arguing with me. So we’ll live without the Voice. It’ll be lean, but we’ll live.”
      - else:
        “Half the people will leave to look for water. The other half will stay and dig, either a new well or their own graves. But don’t decide for us out of pity, {g("grandson", "granddaughter")}. Decide the way you think is right.”
    }
    -> talk
+ [Keep warm. #exit]
    -> END

= bye
Marta {get_flag("ch8_g_tally_heir"): sits with empty hands: the tally stick is yours now|holds the tally stick and runs a finger along it like the blind along a book}.
* {not get_flag("ch10_farewell_marta")} [What should I tell them from that chair?]
    ~ set_flag("ch10_farewell_marta", true)
    “Call them by their names, not by a number. Two hundred and twelve people in Springhead is just a number. But Prokhor, who was scared of thunder, is Prokhor, and there isn’t another one like him.”
    “And tell an old woman just one thing: are you coming back from there?”
    ** [I am.]
        “You’re lying,” she says, almost tenderly. “But you do it well, I very nearly believed you. You get that from me.”
    ** [I don’t know.]
        “Good, then don’t promise. The ones who knew for certain they’d be back never did come back to me.”
    --
    -> END
+ [Time to go. #exit]
    “Go on, if it’s time. And don’t slouch in there, people will be looking at you.”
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
    “I can hear everyone who’s asleep under this mountain! See, a normal station has one voice, but here everybody’s dreaming their own dream, and all of it goes straight out on the air. There’s a woman who’s been looking for her flat keys for an hour and still can’t find them.”
    “For twenty years I turned that dial hoping to catch just one living voice. Now I’ve got three hundred thousand at once, and I don’t know who to listen to first.”
    -> talk
* [There are holograms in the snow. They repeat dreams.]
    “Those are echoes!” Vik pulls the headphones off. “The network can’t hold all those dreams, so it sheds the overflow right into the snow. If you recorded five or so, they might add up to… I don’t know what exactly, but something whole. We can’t just let people’s dreams melt!”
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
    “If the airwaves survive, I’ll go on air myself, every single morning, with the weather, the battery prices and who’s got a letter waiting. It’ll be a terribly boring show, you see? I so want people to finally have it boring!”
    “And if there’s only silence… I’ll build a receiver anyway. One day somebody will be the first to speak, and there has to be something to hear them with.”
    -> END
+ [Hold that frequency, Vik. #exit]
    -> END

=== ch9_guest_rusty ===
# speaker: Old Rusty
# portrait: mentor_rusty
{ get_flag("ch9_done"):
    -> bye
}
Rusty sits apart, his back to the gate. He knows the road here: he used to drive people up it himself.
-> talk

= talk
* [You’ve been here before.]
    “I have, but only as far as the gate. They never let my kind in any further. I’d bring people up, hand them to the machine, sign for it and drive back.” He spits. “I only ever signed with an R. Figured that without a name on it, it wasn’t altogether me.”
    -> talk
* [Got any advice?]
    “Don’t stand in the open on the pass. Avalanche, that siege machine of theirs, takes its time aiming, and it hits where you were, not where you’ve got to. When you see a mark on the ground, step aside at once. And go for its legs, because without them it’s just a heap of scrap.”
    “And don’t lie to the Regent, that machine in the gate. I tried to fool it once, and it still hasn’t forgotten.”
    -> talk
+ [See you. #exit]
    -> END

= bye
{ get_flag("ch8_g_rusty_father"):
    “Ah, it’s you, son,” says Rusty. The word’s still new to him, he’s testing it like a new tooth. “So you’re going down there after all.”
  - else:
    “Ah, it’s you, {g("kid", "kiddo")},” says Rusty. “So you’re going down there after all.”
}
* {not get_flag("ch10_farewell_rusty")} [Going. Any last words for me?]
    ~ set_flag("ch10_farewell_rusty", true)
    “Twice in my life I drove you somewhere, and both times it was the wrong place. The third time you got there on your own two feet, without me.” He digs in his pocket and comes up empty. “So I did teach you one thing after all: don’t wait for a ride. No need to thank me.”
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
    “I can. I slept among them for twenty years, and it’s like the sound of the sea: it’s always there, so you stop noticing it. Then you wake up in the quiet and you’re frightened you’ve gone deaf.”
    “Don’t imagine they’re suffering in there, their dreams are good ones. Think about the fact that none of them ever agreed to it, because nobody asked.”
    -> talk
* {gender == "f"} [They say you and I have the same voice.]
    Nata smiles, and you see your own smile from the outside.
    “Twenty years ago they wanted to make me an operator. I sang a lullaby for the test, and the machine recorded my voice. If the Regent in the gate asks who you are, just answer. It’ll hear both of us and decide that I’ve come back.”
    -> talk
* {gender == "m"} [Do you regret following the signal?]
    “I went there to get water for you. The Voice told me it was safe, and she didn’t lie: we’re both alive.” Nata looks up at you. “No, I don’t regret it. I’m only sorry about the twenty years I slept through.”
    -> talk
+ [Don’t freeze out here. #exit]
    -> END

= bye
Nata braids her hair, undoes it and braids it again.
* {not get_flag("ch10_farewell_nata")} [Mum. I have to go.]
    ~ set_flag("ch10_farewell_nata", true)
    She goes still. Then she ties off the braid, this time for good.
    “I slept through your whole childhood and never saw you grow up. I don’t want to miss the rest. So whatever you decide in there, make it something you can tell me about afterwards without looking away.”
    -> END
+ [I won’t be long. #exit]
    -> END

=== ch9_guest_bogdan ===
# speaker: Bogdan
# portrait: guard_bogdan
{ get_flag("ch9_done"):
    -> bye
}
“{g("Commander", "Boss")},” Bogdan nods. “I’ve posted sentries around the camp, and we change them every two hours. Nobody can stand out in this cold for longer.”
+ [How are the people?]
    “They’re grumbling about the cold, the porridge and me. That’s a good sign: as long as people grumble, they’re planning to go on living. If they ever go quiet, that’s when you should worry.”
    -> END
+ [Hang in there. #exit]
    -> END

= bye
Bogdan is cleaning a gun that’s already clean.
* {not get_flag("ch10_farewell_bogdan")} [If I don’t come back, take them home.]
    ~ set_flag("ch10_farewell_bogdan", true)
    “I’ll get them all home, you have my word. And after that I’ll leave the gates of the Well open, for the first time in twenty years. I can hardly believe I’m saying it.”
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
    “I’m writing down everything I see, and I’m not stamping any of it secret. For whatever doesn’t fit the Order’s headings I opened a column called ‘other’, and it’s already thicker than all the rest.”
    -> talk
* [What do your books say about the Choir Hall?]
    “They say the Choir Hall doesn’t exist, which was the first sign that it does.” He leafs through his notebook. “They also mention an arbiter called the Regent. It decides nothing itself. It checks whether somebody else has the right to decide. So talk to it about what you know, not about what you want.”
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
    “I’ll write the truth, just as it was. You have no idea how much ink it takes to write around it.”
    “And you should say it out loud, for the whole world to hear. My Order spent forty years listening to whispers and calling them wisdom, and look where that got us.”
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
        “They can, but only in waves, about a thousand people a day. It takes heat, water and somebody to hold each one’s hand as they come round. We have the protocol for it. What we don’t have is enough hands.”
        “And remember what it’ll cost. The network does its thinking with their sleeping minds, so when the last of them wakes, the Voice goes silent for good.”
      - else:
        “Without a waking protocol? I’d lose one in three, and there are three hundred thousand of them down there. No, I’m not signing up for that again, not even for you.”
    }
    -> talk
* {get_flag("ch9_first_operator") == "found"} [There’s a pod with a living man in the gate niche. Will you help?]
    Sabina is already packing her bag. “There’s a living man lying in a pod, and I get told about it in passing. Why do you people always mention that sort of thing last?”
    ~ set_flag("ch9_sabina_helps", true)
    ~ give_item("ch9_trauma_kit", 1)
    “Go on to the niche, I’ll pack and catch you up. And take this kit with you: it’s got everything you need to stay alive until I get there.”
    -> talk
+ [I’ll let you work. #exit]
    -> END

= bye
Sabina is asleep sitting up, pencil in hand. She wakes before you can slip away.
* {not get_flag("ch10_farewell_sabina")} [If I wake them, can you cope?]
    ~ set_flag("ch10_farewell_sabina", true)
    “No, I can’t, and nobody alive could cope with three hundred thousand.” She rubs her eyes. “Wake them anyway. We’ll start with the first one and see how it goes.”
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
    “Dearie, you’re about to change the price of water for the whole world, and water’s my trade. Where else would I be?” She pours you tea. “Sugar’s on the house today. We’ll see what it costs tomorrow.”
    { get_flag("ch3_g_vera_daughter"):
        Then she adds, quieter: “And I came to see how you’re holding up, my girl. You’re holding up well, better than I would.”
    }
    -> talk
* [What do you want?]
    “I want there to be something to sell tomorrow, and somebody to sell it to. Paradise, order, freedom, give us whichever you like, as long as it isn’t silence. There are no customers in silence, dearie.”
    -> talk
+ [Thanks for the tea. #exit]
    -> END

= bye
The samovar’s gone cold. Vera sits without her smile, and it turns out that without it she’s just an ageing woman.
* {not get_flag("ch10_farewell_vera")} [A final offer?]
    ~ set_flag("ch10_farewell_vera", true)
    “A final one, and this time there’s no haggling.” She looks at her gloves. “I sold people to this mountain, and you know it. If you wake them, the Rust will bring blankets up here for every one of them, free of charge. Just don’t tell anyone, or I’ll be a laughing stock.”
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
    “Every one of us was being hauled here in shackles, to be sold to this mountain. Well, now we’ve made it, only this time on our own feet, and with crowbars.”
    -> END
+ [Good to see you. #exit]
    -> END

= bye
Tamara is sharpening a crowbar on a rock. The crowbar doesn’t need it. She does.
* {not get_flag("ch10_farewell_tamara")} [What should I tell the ones inside?]
    ~ set_flag("ch10_farewell_tamara", true)
    “Tell them the lock on their door is on the outside, so they can’t open it themselves. But we’ve seen it, and it’s a perfectly ordinary lock. We’ve broken that kind before.”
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
    “Brother!” He hugs you till the armour creaks. “They told me the mountain sings here, so I came to listen. It sings badly, with no heart in it. My lot sing better round a campfire.”
  - else:
    “They told me the mountain sings here,” he says, listening. “It sings badly, with no heart in it. My lot sing better round a campfire.”
}
+ [What does the chief say about the pass?]
    “Go over the pass and you’ll meet the machines. But there are ice caves under it, and our Ilga read the wind there. It breathes twice in those caves: the first breath is a false one, with nothing but solid ice behind it, and where the second comes from, there’s a door. Remember the two breaths.”
    ~ set_flag("ch9_two_breaths", true)
    -> END
+ [Fair wind. #exit]
    -> END

= bye
Sayan is checking knots. The sails are already furled: he’s ready to ride in any direction.
* {not get_flag("ch10_farewell_sayan")} [Where will you go after?]
    ~ set_flag("ch10_farewell_sayan", true)
    “We’ll go wherever people ask how it all ended for you. It isn’t only goods we carry, we carry news from one fire to the next. So do your best to make it good news.”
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
    “No,” she says, and her face is bright. “There’s no Father here, only his children, asleep. For thirty years I heard their voices in the radio and thought it was Him speaking to me.”
    -> END
+ [I won’t disturb you. #exit]
    -> END

= bye
* {not get_flag("ch10_farewell_static")} [Shall we be quiet together?]
    ~ set_flag("ch10_farewell_static", true)
    You keep silent together. It lasts a long time and changes nothing. Then she kisses your forehead.
    “When you go in to them, speak softly. They’ve heard plenty of loud voices in their time, and not one of the loud ones ever told them the truth.”
    -> END
+ [Goodbye. #exit]
    -> END

=== ch9_guest_rada ===
# speaker: Rada
# portrait: ch7_sapper_rada
{ get_flag("ch9_done"):
    -> bye
}
Rada has run a line of flags right across the camp. “Don’t cross the line, I’ve got twelve mines in there. At least, there were twelve this morning, and I haven’t counted since.”
* [I need to bring down a nest at the cable station.]
    “Where the mutants sleep under that concrete ledge? Put your charge under the third pillar, not the first. The first one’s solid and it’ll outlive the blast. The third only pretends to be sound: touch it, and the whole ledge comes down on top of them.”
    ~ set_flag("ch9_rada_tip", true)
    -> END
+ [Mind yourself. #exit]
    -> END

= bye
* {not get_flag("ch10_farewell_rada")} [What will you do when you run out of mines?]
    ~ set_flag("ch10_farewell_rada", true)
    Rada laughs so hard the sentries jump. “Me, run out of mines? Oh, that’s a good one. Thanks, I haven’t laughed like that in ages.”
    -> END
+ [Goodbye. #exit]
    -> END

=== ch9_sutler_dunya ===
# speaker: Dunya
# portrait: ch9_sutler_dunya
“I’ve got heat packs, bandages and hot water. The water’s free, so nobody freezes on my watch, but you’ll have to pay for the packs,” says a woman in three sheepskins.
+ [Show me what you’ve got.]
    ~ start_trade("ch9_sutler_dunya")
    -> END
+ [Just warming up. #exit]
    -> END

=== ch9_gunsmith_kuzma ===
# speaker: Kuzma
# portrait: ch9_gunsmith_kuzma
“It’s the last sale before the end of the world,” the gunsmith says gloomily. “Either nobody’s going to need guns tomorrow, or nobody’s going to need me.”
+ [Let’s have a look.]
    ~ start_trade("ch9_gunsmith_kuzma")
    -> END
+ [Later. #exit]
    -> END
