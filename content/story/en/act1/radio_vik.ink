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
    {~Vik doesn’t look up from the receiver. “Shh, I’m in the middle of listening. Oh, it’s you. Go ahead and talk, just keep it down so I don’t miss anything.”|“If you came to tell me this junk heap eats half the Well’s batteries, I know. Everybody’s told me already.”|Vik raps his knuckles on the receiver’s casing. “Work, damn you, I put three beds into you.” Then he notices you.}
  - else:
    ~ vik_met = true
    Under an awning cut from a truck bed sits a skinny kid in headphones held together with electrical tape. In front of him is a receiver the size of a cat’s coffin.
    “Careful, don’t step on the wire. And not on that one either, that one matters even more. I’m Vik, the mechanic and radio man around here, and the only person in the Well who knows what a capacitor is.”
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
    “You want the relay tower north of here. It’s rusted and crooked, but the only thing taller around these parts is the clouds, so you can’t miss it.”
    “Climb to the top and seat my coil in the antenna socket, and then I can work out where the signal comes from. Just keep in mind there are scavengers living at the bottom, and they bite.”
    { not has_item("antenna_coil"):
        “You lost the coil? All right, I’ll yell at you later. There’s an old junction box up there, and if you’re good with your hands you can rig a contact from whatever’s inside.”
    }
    -> hub
* {get_flag("act1_antenna_fixed") && quest_status("main_01_signal") == "active"} [The antenna’s in place.]
    -> traced
+ {quest_status("main_02_bunker") == "active"} [How do I get into the bunker?]
    -> bunker_advice
* {clue_marta_quote && vik_heard_full} [Marta mentioned a doctor. “A roof, water and a doctor.”]
    -> marta_doctor
* {has_item("maintenance_log")} [Here’s the maintenance log from the tower.]
    -> tower_log
+ {quest_status("main_03_truth") == "active"} [About the bunker…]
    -> after_bunker
* {get_flag("clue_nabat_alive")} [There was a terminal under the Order’s book. A military network, Nabat. It’s alive.]
    Vik slowly turns the dial down to the very edge of the band, where there was always a hum. Listens. Takes off the headphones.
    “So there’s something on the air that’s worse than the Voice? Seven years I’ve been hearing that hum at the edge of the band, and I thought it was a transformer. And it turns out it was breathing the whole time.”
    -> hub
* {attr("int") <= 3} [This Voice, is it pretty?]
    Vik looks at you over his headphones like you just asked him to marry the receiver.
    “It’s even. Very even and very polite, like a debt collector right before he pulls out the sawed-off.” Then, quieter: “And around here a pretty voice always means trouble.”
    -> hub
* {get_flag("clue_choir_minds")} [I know what the Choir is. It’s people in pods.]
    -> ch4_vik_choir ->
    -> hub
+ [See you. #exit]
    “Sure, good luck out there. And if you see copper wire anywhere, it’s mine. I saw it first, I just haven’t walked over there yet.”
    -> END

= about_voice
~ vik_voice_heard = true
Vik slips off one earpiece and hands it over. Crackle, howl, crackle. Then an even voice with no age and no breath:
{ vik_heard_full:
    “This is Springhead shelter. We have clean water, and you will be safe here. Follow the signal: there is a roof and a doctor for everyone.”
    “The message runs twenty-three seconds, and then it starts over. Now I can finally hear all of it, and that’s thanks to the antenna you fixed. For three years I’d been listening to scraps.”
  - else:
    “…head shelter… have clean water… will be safe here… follow the signal…” The rest drowns in hiss.
    “It’s been going like that for three years now, twenty-three seconds and then around again. We call it the Voice. Half the Well thinks it’s angels and the other half thinks I’ve lost my mind, but both halves come by to listen.”
}
-> hub

= dips
~ clue_vik_dips = true
“It’s always the same, word for word. There’s just one odd thing about it.” He drops his voice, though nobody’s near.
“About three times a year the Voice goes quiet for two or three days. Then it comes back louder than before, as if somebody had changed its batteries.”
“I told Marta about it, she’s our elder. She said, ‘So even angels get days off.’ I guess it was a joke, only she wasn’t laughing when she said it.”
-> hub

= offer
“Help? For me?” Vik lights up like you just offered him a spare picture tube.
“I’ve been picking up somebody’s signal for three years and I want to know where it comes from, but from here all I get is mush. The tower north of us has an old directional antenna. If you put my coil in it, I can take a bearing and point to the place on a map.”
“The snag is that scavengers have moved in under the tower. You can run them off, sneak past them, or talk them round. I’d talk. The less shooting there is near my antenna, the better for the antenna.”
* [I’ll go to the tower.]
    ~ start_quest("main_01_signal")
    ~ give_item("antenna_coil", 1)
    He presses a heavy copper coil wrapped in a rag into your palm.
    “I wound that coil myself, three evenings in a row. If you lose it, you’ll be winding the next one, and I’ll be sitting beside you criticizing.”
    -> hub
* [Why do you even care about this signal?]
    “Because the Voice promises people shelter and clean water. If that’s true, we should all be going there. And if it’s lying, somebody has to stop people from going.”
    “Six people from the Well have followed that signal, and not one of them came back. So it’s either a very good place or a very bad one, and I’m tired of guessing which.”
    -> offer
+ [Not now.]
    “Suit yourself, I can wait. The Voice isn’t going anywhere. It hasn’t gone anywhere in three years, and that’s the whole trouble with it.”
    -> hub

= traced
Vik jumps up, knocking over his mug, and starts twisting knobs. The direction finder’s needle twitches, darts about, and settles.
“Got it! It’s to the northeast, about twelve kilometers from here. The old maps don’t show anything in that spot, which means there’s definitely something there.” He scratches a cross on the map, nearly tearing the paper.
~ vik_heard_full = true
~ set_flag("act1_signal_traced", true)
For the first time the full message comes through the headphones clean. Vik goes silent and listens to it twice.
“‘A roof and a doctor for everyone.’ Did you hear that? It says ‘doctor’! I’ve been listening for three years, and that’s the first time I’ve caught the word, because the static always ate the end of the message.”
“If it’s Springhead shelter, that means a bunker, and the blast door is bound to be locked. You’ll need a keycard, a knack for cracking locks, or a miracle. Pick whichever suits you.”
Vik digs under the workbench and drags out a long bundle in oily sacking.
“Here, take my father’s rifle. I only ever shot cans with it, but where you’re going, the cans might shoot back.”
~ give_item("hunting_rifle", 1)
~ give_item("ammo_rifle", 15)
-> hub

= bunker_advice
“The door at Springhead is prewar, with a card lock. I can see three ways to open it, and all of them are lousy.”
“First, you can ask Ilya the Scribe for a card, he’s from the Order of the Letter. The Order collects every prewar thing that isn’t nailed down, and what’s nailed down goes into their inventory. But he won’t give you anything for free. They ration knowledge over there.”
“Second, there’s Kos, who trades here for the Rust. He’s got anything that has a price, and a card like that definitely has one.”
“Or you can open it by hand. If you know electronics, you can crack the lock panel. If you don’t, you can force the door drive with a crowbar, the mechanism’s simple. Just don’t mix up the wires, because you can hear that siren all the way to the Well.”
-> hub

= marta_doctor
Vik slowly takes off his headphones.
“Say that again, exactly the way she said it.”
You do. He looks at the receiver, then at the Elder’s house.
“The word ‘doctor’ comes at the very end of the message. No receiver in the Well can pick it up, I’ve tried all three. I only heard it myself once the antenna on the tower was working.”
“Then how does Marta know how the message ends?”
~ clue_vik_marta = true
~ add_xp(50)
“Just don’t tell her I was the one who asked. I still have to live in this place. At least, I hope I do.”
-> hub

= tower_log
Vik leafs through the swollen pages, lips moving.
“‘Relay power cells replaced. M.’ There’s an entry like that for every season, twenty years in a row. The last one was made six weeks ago.”
“So somebody’s been going up that tower and changing the batteries in a relay that beams the Voice our way. I asked every single person in the Well about that signal, and one of them looked me in the eye and said nothing.”
{ clue_vik_dips:
    “And they get changed three times a year, right when the signal drops out. So much for the angels’ days off.”
}
-> hub

= after_bunker
{ get_flag("act1_core_seen"):
    “There are people in pods down there?” Vik goes pale. “Two hundred of them, and they’re all asleep?”
    “So the Voice wasn’t lying about the roof and the doctor. It’s just that there’s only one doctor, he’s made of iron, and he never discharges a patient.”
    { get_flag("act1_voice_off"):
        “And you switched the transmitter off, I heard it right away. You know, this silence scares me. For three years it muttered away in my headphones like a cricket behind the stove, and then it just stopped.”
    }
    “Whoever’s been changing the batteries on the tower knows who the Voice is calling and where it’s calling them, and they’ve known for a long time. Talk to Marta. I’m not joking, start with her.”
  - else:
    “Come on, don’t drag it out! What’s in there?”
    “So you haven’t got to the main part yet. The Voice comes from somewhere deep in the bunker, and there has to be a control room or a console it’s sent from. Come back when you’ve seen it with your own eyes.”
}
-> hub

= epilogue
{ get_flag("act1_choice"):
  - "expose": Vik sits by the receiver, but the headphones lie beside him. “Ever since you told everyone, the Well’s been buzzing like a hive, and Marta’s not talking. You know, this is the first week in three years I’ve slept through the night.”
  - "blackmail": “Lately Marta walks past me as if I knew some secret of hers. Well, I don’t know anything, and I don’t want to. You can tell them that if anyone asks.”
  - "conspire": Vik turns a knob without looking at you. “The Voice is back on the air, and it’s louder than it used to be. You know who helped it, don’t you? Fine, don’t tell me. It’ll be easier to say hello to you that way.”
  - else: Vik nods to you. “It’s quiet on the air today. Even the static sounds half asleep.”
}
-> ch2_vik
