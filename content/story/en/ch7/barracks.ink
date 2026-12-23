// Chapter 7. The Barracks: Sergeant Kolyvan (path C), the desk with the letter, lockers, parade ground, memorial wall. The letter for Marta.

VAR ch7_kolyvan_met = false
VAR ch7_tags_named = false        // Kolyvan named everyone: -20
VAR ch7_letter_read = false       // the letter was read to him as the truth: -10

=== function ch7_kolyvan_discount() ===
~ return 10 * b2i(get_flag("clue_silence_ordered")) + 10 * b2i(get_flag("ch6_order_schism")) + 20 * b2i(ch7_tags_named) + 10 * b2i(ch7_letter_read)

=== ch7_sergeant_kolyvan ===
# speaker: Sergeant Kolyvan
# portrait: ch7_sergeant_kolyvan
{ get_flag("ch7_nabat_pact"):
    The old man in the medblock looks at your escort of machines. “So you’re on their side now,” he says. “Then we’ve got nothing to talk about. I have plenty of others to read me orders.” He turns his face to the wall. The machine beeps faster, then calms down.
    -> END
}
{ ch7_kolyvan_met:
    {~“Ah, the reinforcements are here, and I’m greeting you flat on my back.” Kolyvan tries to sit up, but the medblock gently lays him back down.|“Tell me, what time is it? No, wait, the machine gives me the time. Tell me what year it is.”}
    -> hub
}
~ ch7_kolyvan_met = true
~ set_flag("reveal_ch7_barracks", true)
In a medblock capsule, among tubes and beeping, lies a very old man in a tunic buttoned to the throat. A plate on his chest reads: “LIVING CONFIRMER. DO NOT DISCONNECT.”
“Sergeant Kolyvan, South garrison. I’m all that’s left of the personnel, and I’m ninety years old.” He squints. “By regulation, Nabat needs a living man to say ‘yes, sir’ to every order it gives. So I say it, because if I keep quiet, it goes on asking all night until I answer.”
{ gender == "f":
    He suddenly falls silent and looks at you so hard that the beeping skips. “Galya, is that you…? No. Forgive me, dear, I took you for someone else. The light in here is always showing me people who aren’t there.”
  - else:
    “With a bearing like that, I’d never have let you near a parade.” He looks you up and down critically. “But you stand straight and you look a man in the eye. New recruit, are you? They took their time sending me one.”
}
-> hub

= hub
~ temp disc = ch7_kolyvan_discount()
~ temp need = 80 - disc
~ temp oath_need = 70 - disc
{ need < 30:
    ~ need = 30
}
{ oath_need < 30:
    ~ oath_need = 30
}
* [Why won’t it let you go?]
    “Because the regulations say a living person has to approve every combat machine that’s released.” He points at himself, then at the tubes. “There’s nobody else alive here, so the medblock won’t let me die. As long as I keep breathing and saying yes, the Foundry turns out its machines perfectly legally.”
    -> hub
* {gender == "f"} [Who’s Galya?]
    “Galya’s my wife. She lived in the settlement by the well. I wrote her a letter on that last day, but I never got to send it, because the post office closed at nine.” He falls silent. “It’s still lying on the duty desk. For forty years I’ve remembered that I misspelled the word ‘soon’ in it, and I’m still ashamed I didn’t fix it.”
    -> hub
* {quest_status("ch7_side_dog_tags") == "none" && not ch7_tags_named} [Who served here besides you?]
    “I had eight men in my platoon, and they’re still walking around out there in the yard. They aren’t really alive anymore, though. They glow, and they don’t know anyone.” He closes his eyes. “If somebody brought me their tags, I’d say every name out loud, just once, the way it should be done. I’m already starting to forget who stood next to whom.”
    ~ start_quest("ch7_side_dog_tags")
    -> hub
+ {item_count("ch7_dog_tag") >= 8 && not ch7_tags_named} [Here are the tags. All eight.]
    -> tags
* {get_flag("clue_silence_ordered")} [Here’s Order No. 1. It was your own commanders who ordered the Silence.]
    He reads for a long time, moving his lips. Then he folds the sheet in four, like a letter.
    “That’s the signature of the Chairman of the Defense Council, and I once saluted him at a parade.” He stares at the ceiling. “I always thought it was the enemy who got us, and that I was holding the line. So for forty years I’ve been serving the very man who put us all in the ground.”
    -> hub
+ {gender == "m" && has_item("ch7_last_letter") && not ch7_letter_read} [I found your letter to Galya.]
    -> letter_truth
+ {gender == "f" && has_item("ch7_last_letter") && not get_flag("ch7_way_any") && not ch7_letter_read} [(Sit beside him and unfold the letter.)]
    -> letter_galya
+ {get_flag("ch7_nabat_met")} [Tell it to stop. One last time. #check: speech {need} #lock]
    “‘Stop,’” he repeats, tasting the word. “For forty years I’ve told it ‘yes, sir,’ and I never once said ‘stop.’ It didn’t even occur to me that a confirmer could refuse. You mean I could have done that all along?”
    -> stop
+ {gender == "m" && get_flag("ch7_nabat_met")} [Swear me in, Sergeant. I’m the new recruit. #check: speech {oath_need} #lock]
    -> recruit
+ {get_flag("ch7_nabat_met")} [Shut the medblock down gently. Let the sergeant decide for himself. #check: medicine 75 #lock]
    You close the drips one by one, in the right order. The beeping slows, and the old man’s eyes clear for the first time in forty years.
    “Would you look at that, my head’s as clear as after a good night’s sleep,” he marvels. “How long have I got without those tubes, an hour? Well, an hour will do. Hand me that microphone, and I’ll tell it myself.”
    -> stop
+ [Rest, Sergeant. #exit]
    “I’d be glad to rest, but Nabat won’t let me. There’s always one more thing it wants confirmed. Stop by if you’re ever near. Otherwise it’s the only one I ever talk to.”
    -> END

= tags
~ take_item("ch7_dog_tag", 8)
~ ch7_tags_named = true
~ add_xp(300)
He sorts the tags on the blanket and tells you about each man instead of reading them off like a roster. “This is Mishka. He was the tallest, and he was forever cracking his forehead on the door frame. This one sang at night, and nobody ever asked him to stop. And this is Semyonov. He had a little daughter at home, and he was always counting the days until his leave.”
At the eighth he stops. “That’s my whole platoon, all eight present. They needn’t fall in. Let them rest.” He strokes the tags with his palm. “Now ask me what you came to ask. I couldn’t leave my post while they were out there without their names, but now we can talk.”
-> hub

= letter_truth
~ ch7_letter_read = true
He takes the envelope and doesn’t open it.
“It’s for Galya, in the settlement by the well.” He strokes the address with a finger. “Does anybody live there now?” You tell him that people do, that the water in the well is clean, and that there are children running around the yards.
“Then take it there, will you? Galya must be long gone, so give it to somebody else who knows how to wait. It’s enough for me that it’ll finally arrive.”
-> hub

= letter_galya
Neat handwriting, ink faded to the color of tea. Kolyvan looks up at you, and you realize who he’s seeing.
+ [Read the letter as Galya.]
    “Galya, I’ll be home soon. Please put the kettle on,” you read aloud. And you answer for her: “I put it on ages ago, and it’s nearly boiled dry waiting for you. You’ve sat there long enough. Come home.”
    ~ set_flag("ch7_g_galya", true)
    ~ ch7_letter_read = true
    He smiles the way people smile from a doorway. “I’m coming, Galya,” he says. “I’ve just got to hand over my shift. It’ll only take a minute.”
    -> stop
+ [Tell the truth: I’m not Galya. But the letter did get here.]
    ~ ch7_letter_read = true
    “I know, dear.” He closes his eyes. “I knew right away you weren’t her. I just wanted one more minute with her. But do take the letter to the settlement by the well. It’s been meaning to get there for forty years.”
    -> hub

= recruit
He insists that you stand at attention, so you do. The oath is long: he has forgotten half the words and skips them, and he makes one up on the fly.
“Congratulations, soldier. That makes two of us in the garrison.” He takes a card from around his neck. “This is an officer’s clearance. Nabat’s machines obey it. It’s above my rank, but it’ll do nicely for you, because we haven’t got any other officers anyway.”
~ set_flag("ch7_g_recruit", true)
~ set_flag("ch7_officer_code", true)
“Now hear my last order. The war is over, and South garrison is to stand down.”
-> stop

= stop
Kolyvan takes the microphone. His hand doesn’t shake.
{ get_flag("ch7_way_any"):
    “This is Sergeant Kolyvan, South garrison. I won’t be confirming any more of your orders, so don’t bother asking.”
  - else:
    “Foundry, this is Sergeant Kolyvan. I order you to halt production of all machines. As the living confirmer, I confirm it: stop.” Somewhere underground a press comes down and doesn’t come back up.
    “ORDER ACCEPTED. THE FOUNDRY HAS STOPPED,” Nabat answers after a pause. “WHO WILL CONFIRM OUR ORDERS FROM NOW ON?” Kolyvan puts down the microphone. “Nobody will. You’re so clever, you can start thinking for yourself.”
}
He gives you a folder of Foundry codes and a map with a route on it: “SOUTH, THE PASS, THE CHOIR HALL.” “That’s the road we used to take our convoys to the Choir Hall, over the mountains. You need it more than I do. And help yourself to anything else in here that’s any use, because I won’t be needing it.”
Then he asks you to open the window. There’s no window in the medblock, so you open the door. He falls asleep before the dust has time to reach the threshold.
~ give_item("ch7_foundry_codes", 1)
~ set_flag("ch7_choir_route", true)
~ add_xp(600)
~ ch7_set_way("kolyvan", "halted")
~ set_flag("ch7_kolyvan_peace", true)
-> END

// ── The desk with the letter ───────────────────────────────────────

=== ch7_br_letter ===
# speaker: Duty Desk
# portrait: ch7_barracks
On the desk, under a layer of dust, are an inkwell and an envelope addressed: “The settlement by the well, for Galya.” It has a stamp but no postmark: the letter was never sent.
+ [Take the letter.]
    ~ give_item("ch7_last_letter", 1)
    ~ start_quest("ch7_side_last_letter")
    ~ set_flag("poiDone:ch7_barracks:ch7_br_letter", true)
    The settlement by the well. You certainly know one well like that. So people were living there even before the war.
    -> END
+ [Leave it. #exit]
    -> END

// ── The tags ───────────────────────────────────────────────────────

=== ch7_br_lockers ===
# speaker: Platoon Lockers
# portrait: ch7_barracks
Eight lockers stand along the wall. Dog tags still hang in four of them: their owners took them off for the night.
+ [Take the four tags.]
    ~ give_item("ch7_dog_tag", 4)
    ~ set_flag("poiDone:ch7_barracks:ch7_br_lockers", true)
    The last locker also holds a photo of a dog. You leave it.
    -> END
+ [Close the doors. #exit]
    -> END

=== ch7_br_yard ===
# speaker: Parade Ground
# portrait: ch7_barracks
Four dead soldiers in rotted uniforms stand in formation. Belts and habit have held them up for forty years.
+ [Take the tags. Carefully.]
    ~ give_item("ch7_dog_tag", 4)
    ~ set_flag("poiDone:ch7_barracks:ch7_br_yard", true)
    The formation doesn’t break. For some reason you say, “At ease.”
    -> END
+ [Walk past. #exit]
    -> END

=== ch7_br_wall ===
# speaker: Memorial Wall
# portrait: ch7_barracks
{ get_flag("ch7_tags_buried"):
    Eight tags hang on eight nails. The ninth nail is empty; carved beneath it: “KOLYVAN.”
    -> END
}
On the wall is a board with nails, and a name is carved under each. The garrison had a custom: if a man didn’t come back, his comrades hung his tag here. But they all failed to come back at once, and there was no one left to do it.
+ {item_count("ch7_dog_tag") >= 8 && (get_flag("ch7_kolyvan_peace") || get_flag("ch7_done"))} [Hang up the eight tags.]
    ~ take_item("ch7_dog_tag", 8)
    ~ set_flag("ch7_tags_buried", true)
    You read the names aloud, since Kolyvan never got the chance. The wind rocks the tags and they chime softly, like people finally allowed to talk in the ranks.
    -> END
+ [Step away. #exit]
    -> END

// ── The letter for Marta (tunnel from elder_marta) ─────────────────

=== ch7_marta_letter ===
{ not has_item("ch7_last_letter") || get_flag("ch7_letter_delivered"):
    ->->
}
In your pocket is the letter from the Barracks, addressed “The settlement by the well, for Galya.” Marta has lived here longer than anyone.
+ [Give the letter to Marta.]
    ~ take_item("ch7_last_letter", 1)
    ~ set_flag("ch7_letter_delivered", true)
    Marta reads the address, then reads it again, then sits down.
    “Why, that’s Galina Petrovna. She taught me to read when I was little.” Marta holds the envelope in both hands, like a cup. “Every evening, for as long as I knew her, she put the kettle on and sat down facing the road. We children thought she was a bit odd, and it turns out she was waiting for word from him. For this.”
    { gender == "f" && get_flag("ch7_kolyvan_peace"):
        “For forty years he remembered that he’d misspelled the word ‘soon,’” you say. Marta laughs and wipes her eyes. “Galina Petrovna would have spotted it at once. She never let a single mistake of ours go by, but I think she’d have forgiven his.”
    }
    That evening a kettle stands on the well frame. Nobody asks why.
    ->->
+ [Not now.]
    ->->
