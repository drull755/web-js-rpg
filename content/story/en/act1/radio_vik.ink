// Act 1. Vik: mechanic with a receiver (hub_well). Gives main_01_signal, takes the bearing, points to the bunker.
// Quest flags are set via set_flag (quests pick them up immediately); conversation state lives in VARs.

VAR vik_met = false
VAR vik_heard_full = false      // after the antenna, hears the Voice's full message, with the word "doctor"
VAR vik_voice_heard = false
VAR clue_vik_dips = false       // the Voice goes silent once a season for a couple of days: someone swaps the batteries
VAR clue_vik_marta = false      // Vik realized Marta knows the end of the message

=== radio_vik ===
# speaker: Vik
# portrait: radio_vik
// Chapter 8: siege and lines after it (ch8/well.ink).
{ ch8_siege():
    -> ch8_vik
}
{ get_flag("ch8_siege_over"):
    -> ch8_vik_after ->
}
{ get_flag("act1_done"):
    -> epilogue
}
{ vik_met:
    {~Vik doesn’t look up from the receiver. “Shh. Oh, it’s you. Talk, but keep it down.”|“If you came to tell me this junk heap eats half the Well’s batteries, I know.”|Vik raps his knuckles on the receiver’s casing. “Work, damn you.” Then he notices you.}
  - else:
    ~ vik_met = true
    Under an awning cut from a truck bed sits a skinny kid in headphones held together with electrical tape. In front of him is a receiver the size of a cat’s coffin.
    “Don’t step on the wire. No, not that one either. I’m Vik. Mechanic, radio man, and the only person in the Well who knows what a capacitor is.”
}
-> hub

= hub
+ [What signal are you picking up?]
    -> about_voice
* {vik_voice_heard} [Does it always sound the same?]
    -> dips
+ {quest_status("main_01_signal") == "none"} [Need a hand?]
    -> offer
+ {quest_status("main_01_signal") == "active" && not get_flag("act1_antenna_fixed")} [Remind me about the tower.]
    “The relay tower north of here. Rusted, crooked, but the only thing taller around here is the clouds.”
    “Seat my coil in the antenna socket and I’ll get a fix on where the signal comes from. The scavengers at the bottom bite, just so you know.”
    { not has_item("antenna_coil"):
        “Lost the coil? Fine. There’s an old junction box up there. Good hands can rig a contact from whatever’s lying around.”
    }
    -> hub
* {get_flag("act1_antenna_fixed") && quest_status("main_01_signal") == "active"} [The antenna’s in place.]
    -> traced
+ {quest_status("main_02_bunker") == "active"} [How do I get into the bunker?]
    -> bunker_advice
* {clue_marta_quote && vik_heard_full} [Marta mentioned a doctor. “A roof, water, and a doctor.”]
    -> marta_doctor
* {has_item("maintenance_log")} [Here’s the maintenance log from the tower.]
    -> tower_log
+ {quest_status("main_03_truth") == "active"} [About the bunker…]
    -> after_bunker
* {get_flag("clue_nabat_alive")} [There was a terminal under the Order’s book. A military network, Nabat. It’s alive.]
    Vik slowly turns the dial down to the very edge of the band, where there was always a hum. Listens. Takes off the headphones.
    “So there’s someone worse than the Voice? I thought it was a transformer. Seven years I thought that. And it turns out it’s breathing.”
    -> hub
* {attr("int") <= 3} [This Voice, is it pretty?]
    Vik looks at you over his headphones like you just asked him to marry the receiver.
    “It’s even. Even and polite. Like a debt collector.” Then, quieter: “Pretty voices out here always mean trouble.”
    -> hub
* {get_flag("clue_choir_minds")} [I know what the Choir is. It’s people in pods.]
    -> ch4_vik_choir ->
    -> hub
+ [See you. #exit]
    “Sure. If you see copper wire anywhere, it’s mine. I saw it first.”
    -> END

= about_voice
~ vik_voice_heard = true
Vik slips off one earpiece and hands it over. Crackle, howl, crackle. Then an even voice with no age and no breath:
{ vik_heard_full:
    “This is shelter ‘Springhead.’ Clean water. Safety. A roof and a doctor for everyone. Follow the signal.”
    “Twenty-three seconds, on a loop. Now I get all of it, thanks to your tower. Three years I listened to scraps.”
  - else:
    “…is shelter… clean water… safety… come… to the signal…” The rest drowns in hiss.
    “Twenty-three seconds, on a loop. Three years now. Half the Well thinks it’s angels, half thinks I’ve lost it. Both halves come by to listen.”
}
-> hub

= dips
~ clue_vik_dips = true
“Word for word. Except here’s the odd part.” He drops his voice, though nobody’s near.
“Three times a year it goes quiet. Two days, three. Then it’s back, louder than before. Like somebody swapped the batteries.”
“I told Marta. She said, ‘So even angels get days off.’ Funny. Only she wasn’t laughing.”
-> hub

= offer
“A hand?” Vik lights up like you just offered him a spare picture tube.
“I need to know where the signal comes from. From here all I get is mush. The tower up north has an old directional antenna. Put my coil in it and I’ll take a bearing.”
“One snag: scavengers have moved in under the tower. You can run them off, sneak past, or talk them down. I’d talk. I’m all for less shooting near my antenna.”
* [I’ll go to the tower.]
    ~ start_quest("main_01_signal")
    ~ give_item("antenna_coil", 1)
    He presses a heavy copper coil wrapped in a rag into your palm.
    “Wound it myself, three evenings. Lose it and you’ll wind the next one. With me watching. And criticizing.”
    -> hub
* [Why do you even care about this signal?]
    “Because if there really is clean water and a roof, everyone should go. And if there isn’t, people need to stop going.”
    “Six people left the Well to follow the signal. Not one came back. That’s either a very good place or a very bad one.”
    -> offer
+ [Not now.]
    “Sure, sure. The Voice isn’t going anywhere. It never goes anywhere. That’s the problem.”
    -> hub

= traced
Vik jumps up, knocking over his mug, and starts twisting knobs. The direction finder’s needle twitches, darts about, and settles.
“Got it! Northeast, about twelve kilometers. Old maps show nothing there. Which means there’s something.” He scratches a cross on the map, nearly tearing the paper.
~ vik_heard_full = true
~ set_flag("act1_signal_traced", true)
For the first time the full message comes through the headphones clean. Vik goes silent and listens to it twice.
“‘A roof and a doctor for everyone.’ Doctor. Three years listening and that’s the first time I’ve heard the word. The end always got eaten.”
“It’s a bunker. ‘Springhead.’ With a blast door, locked for sure. Keycard, hacking, or a miracle. Pick whichever suits you.”
Vik digs under the workbench and drags out a long bundle in oily sacking.
“Here. My father’s. I only ever shot cans with it. Where you’re going, the cans shoot back.”
~ give_item("hunting_rifle", 1)
~ give_item("ammo_rifle", 15)
-> hub

= bunker_advice
“Prewar door, card lock. Three options, all of them lousy.”
“Ilya the Scribe, from the Order. The Order has every prewar thing that isn’t nailed down, and the nailed-down stuff too, just on paper. He won’t give it away free. Knowledge is rationed with them.”
“Kos, from the Rust. Kos has everything that has a price. The card’s bound to.”
“Or by hand. If you can tell plus from minus, you can crack the panel. If not, you can at least force the drive with a crowbar, the mechanism’s simple. Just don’t screw it up: you can hear that siren all the way to the Well.”
-> hub

= marta_doctor
Vik slowly takes off his headphones.
“Say that again.”
You do. He looks at the receiver, then at the Elder’s house.
“The word ‘doctor’ is at the very end of the message. No receiver in the Well can make it out, I tried all three. I only heard it myself once the antenna on the tower came online.”
“So how does Marta know the end of the message?”
~ clue_vik_marta = true
~ add_xp(50)
“Just don’t tell her I asked. I still have to live here. I hope.”
-> hub

= tower_log
Vik leafs through the swollen pages, lips moving.
“‘Relay power cells replaced. M.’ Every season, twenty years running. Last entry was six weeks ago.”
“Somebody’s been walking up to that tower and feeding a relay that beams the Voice our way. And that somebody never told me a thing. And I asked everyone.”
{ clue_vik_dips:
    “Three times a year. Right when the signal drops. So much for angels’ days off.”
}
-> hub

= after_bunker
{ get_flag("act1_core_seen"):
    “Pods?” Vik goes pale. “Two hundred people? Asleep?”
    “So the ‘roof and a doctor’ part is true. There’s just one doctor, made of iron, and it doesn’t let anyone out.”
    { get_flag("act1_voice_off"):
        “The transmitter’s quiet. Hear that? Silence. You know, it scares me. Three years it was background. Like a cricket.”
    }
    “Whoever swaps the batteries out there knows what they’re doing. And has for a long time. Talk to Marta. I mean it.”
  - else:
    “And? Don’t drag it out. What’s in there?”
    “So you haven’t got to the main part yet. The Voice comes from deep inside. There’s got to be a console or a hall. Come back when you’ve seen it.”
}
-> hub

= epilogue
{ get_flag("act1_choice"):
  - "expose": Vik sits by the receiver, but the headphones lie beside him. “The Well’s buzzing like a hive. Marta’s not talking. You know, this is the first week in three years I’m actually sleeping.”
  - "blackmail": “Marta walks past me like I know something too. I don’t know anything. Tell them that, if anyone asks.”
  - "conspire": Vik turns a knob without looking at you. “The Voice is back on the air. Louder. You know why, don’t you? Fine. Don’t tell me.”
  - else: Vik nods to you. “Quiet on the air today.”
}
-> ch2_vik
