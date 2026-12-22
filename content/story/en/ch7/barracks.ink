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
    The old man in the medblock looks at your escort. “With them, then.” And he turns his face to the wall. The machine beeps faster, then calms down.
    -> END
}
{ ch7_kolyvan_met:
    {~“Ah, reinforcements.” Kolyvan tries to sit up. The medblock gently lays him back down.|“What time is it? No. What year is it?”}
    -> hub
}
~ ch7_kolyvan_met = true
~ set_flag("reveal_ch7_barracks", true)
A medblock capsule, tubes, beeping. Inside lies a very old man in a tunic buttoned to the throat. A plate on his chest reads: “LIVING CONFIRMER. DO NOT DISCONNECT.”
“Sergeant Kolyvan. South garrison. Personnel: me.” He squints. “Ninety years old. The machine needs a living man to say 'yes, sir.' So I say it. If I keep quiet, it asks again. All night long.”
{ gender == "f":
    He suddenly falls silent and looks at you so hard that the beeping skips. “Galya?.. No. Sorry, dear. It’s the light.”
  - else:
    “Well, you’re no parade-ground soldier…” He looks you up and down critically. “But you stand straight. New recruit?”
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
    “Regulations. A person has to approve the release of equipment. Here’s the person.” He points at himself, then at the tubes. “As long as I’m breathing, the foundry is legal. A nice, legal foundry.”
    -> hub
* {gender == "f"} [Who’s Galya?]
    “My wife. Lived in the settlement by the well. I wrote her a letter that day. Never sent it, the post office closed at nine.” He’s silent. “The letter’s in the desk. For forty years I’ve remembered there’s a mistake in it. In the word 'soon.'”
    -> hub
* {quest_status("ch7_side_dog_tags") == "none" && not ch7_tags_named} [Who served here besides you?]
    “Eight men in the platoon. They’re still walking. Out there, in the yard. Glowing.” He closes his eyes. “If I only had their tags. I’d name every one of them. Out loud, just once. I’m starting to forget the order.”
    ~ start_quest("ch7_side_dog_tags")
    -> hub
+ {item_count("ch7_dog_tag") >= 8 && not ch7_tags_named} [Here are the tags. All eight.]
    -> tags
* {get_flag("clue_silence_ordered")} [Here’s Order No. 1. It was your own commanders who ordered the Silence.]
    He reads for a long time, moving his lips. Then he folds the sheet in four, like a letter.
    “The Chairman. I saluted him. At the parade.” A pause. “So for forty years I’ve been serving the man who put us all in the ground.”
    -> hub
+ {gender == "m" && has_item("ch7_last_letter") && not ch7_letter_read} [I found your letter to Galya.]
    -> letter_truth
+ {gender == "f" && has_item("ch7_last_letter") && not get_flag("ch7_way_any") && not ch7_letter_read} [(Sit beside him and unfold the letter.)]
    -> letter_galya
+ {get_flag("ch7_nabat_met")} [Tell it to stop. One last time. #check: speech {need} #lock]
    “'Stop,'” he repeats, trying out the word. “Forty years of 'yes, sir,' and never once 'stop.' You mean I could have?”
    -> stop
+ {gender == "m" && get_flag("ch7_nabat_met")} [Swear me in, Sergeant. I’m the new recruit. #check: speech {oath_need} #lock]
    -> recruit
+ {get_flag("ch7_nabat_met")} [Shut the medblock down gently. Let the sergeant decide for himself. #check: medicine 75 #lock]
    You close the drips one by one, in the right order. The beeping slows, and the old man’s eyes clear for the first time in forty years.
    “My head’s clear,” he marvels. “Like first thing in the morning. How long have I got? An hour? That’ll do. Give me the microphone.”
    -> stop
+ [Rest, Sergeant. #exit]
    “They won’t let me.”
    -> END

= tags
~ take_item("ch7_dog_tag", 8)
~ ch7_tags_named = true
~ add_xp(300)
He sorts the tags on the blanket and names each man. Not the way a roster would: “Mishka. The tall one. The one who sang. Semyonov, he had a daughter.”
At the eighth he stops. “That’s all. The whole platoon. No need to fall in.” He strokes the tags with his palm. “Go ahead, ask what you came to ask. You can now.”
-> hub

= letter_truth
~ ch7_letter_read = true
He takes the envelope and doesn’t open it.
“Galya. The settlement by the well.” He strokes the address with a finger. “Is anyone there now?” You say there is. That the water’s clean. That there are children.
“Take it there. To somebody who would have waited.”
-> hub

= letter_galya
Neat handwriting, ink faded to the color of tea. Kolyvan looks up at you, and you realize who he’s seeing.
+ [Read the letter as Galya.]
    “Galya, I’ll be home soon. Put the kettle on,” you read. And you answer: “I did. It’s been boiling for ages. Come home.”
    ~ set_flag("ch7_g_galya", true)
    ~ ch7_letter_read = true
    He smiles the way people smile from a doorway. “Coming,” he says. “I’ve just got to hand over the shift.”
    -> stop
+ [Tell the truth: I’m not Galya. But the letter arrived.]
    ~ ch7_letter_read = true
    “I know, dear.” He closes his eyes. “I know. I just wanted a minute. Take it there, will you? To the settlement by the well.”
    -> hub

= recruit
He insists that you stand at attention. You have no choice. The oath is long; he skips half the words and invents one on the fly.
“Congratulations. Now there are two of us.” He takes a card from around his neck. “Officer clearance. Above my rank, but just right for you: there’s nobody else.”
~ set_flag("ch7_g_recruit", true)
~ set_flag("ch7_officer_code", true)
“Now hear my last order. Garrison: stand down.”
-> stop

= stop
Kolyvan takes the microphone. His hand doesn’t shake.
{ get_flag("ch7_way_any"):
    “This is Sergeant Kolyvan. I no longer confirm.”
  - else:
    “Foundry, this is Sergeant Kolyvan. Stop. I confirm: stop.” Somewhere underground a press comes down and doesn’t come back up.
    “ORDER ACCEPTED,” Nabat answers after a pause. “WHO WILL CONFIRM FROM NOW ON?” Kolyvan puts down the microphone. “Nobody. Think for yourself.”
}
He gives you a folder of codes and a map: “SOUTH, THE PASS, THE CHOIR HALL.” “We used to run convoys up there. And help yourself to anything here that isn’t mine.”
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
A desk under a layer of dust; on it, an inkwell and an envelope. The address: “The settlement by the well, for Galya.” There’s a stamp but no postmark.
+ [Take the letter.]
    ~ give_item("ch7_last_letter", 1)
    ~ start_quest("ch7_side_last_letter")
    ~ set_flag("poiDone:ch7_barracks:ch7_br_letter", true)
    The settlement by the well. You do know one well. So people lived there even before all this.
    -> END
+ [Leave it. #exit]
    -> END

// ── The tags ───────────────────────────────────────────────────────

=== ch7_br_lockers ===
# speaker: Platoon Lockers
# portrait: ch7_barracks
Eight lockers. Tags hang in four of them: their owners took them off for the night.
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
Four men in rotted uniforms stand in formation. Belts and habit have held them up for forty years.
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
    Eight tags on eight nails. The ninth nail is empty; carved beneath it: “KOLYVAN.”
    -> END
}
A board with nails, a name carved under each. An old garrison tradition: if a man doesn’t come back, hang up his tag. There was no one left to hang them.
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
There’s a letter in your pocket. “The settlement by the well, for Galya.”
+ [Give the letter to Marta.]
    ~ take_item("ch7_last_letter", 1)
    ~ set_flag("ch7_letter_delivered", true)
    Marta reads the address, then reads it again, then sits down.
    “Galya. Galina Petrovna. She taught me to read.” She holds the envelope in both hands, like a cup. “I was little. She put the kettle on every evening. Every single one. We thought she was a bit odd.”
    { gender == "f" && get_flag("ch7_kolyvan_peace"):
        “He never forgot the mistake he made in the word 'soon,'” you say. Marta laughs and wipes her eyes. “She’d have caught it. She always did.”
    }
    That evening a kettle stands on the well frame. Nobody asks why.
    ->->
+ [Not now.]
    ->->
