// Chapter 6. The Bell Tower: Luka the sniper (ch6_side_bell_tower) and the observer's safe with the Catalog's passport.

VAR ch6_luka_met = false

=== ch6_heretic_luka ===
# speaker: Luka
# portrait: ch6_heretic_luka
{ get_flag("ch6_luka_outcome"):
    { get_flag("ch6_luka_outcome") == "surrendered":
        “I’m packing, I’ll be down at Asya’s soon,” says Luka, putting inscribed shell casings into a sack. “There’s a line of the dictionary on every one. I had nothing else to write on up here.”
      - else:
        Luka looks north through his scope. “There’s another scout coming, see the red eye? You know, shooting at iron is even more satisfying. You don’t dream about it afterward.”
    }
    -> END
}
{ ch6_luka_met:
    “You again. Sit down, since you’re here, just don’t block my view of the Scriptorium gate. I’m watching it.”
  - else:
    ~ ch6_luka_met = true
    On the top landing, among pigeon feathers, a skinny man lies with a rifle. He doesn’t turn around.
    “I heard you from the first step, but I didn’t shoot, because you’re not wearing a gray robe. My name’s Luka. I used to be a copyist for the Order, while I still had something to copy.”
    “The Order burned my dictionary. I spent eleven years on it, forty thousand words, and I remember every one. Now I’m crossing out their people one at a time, the way they crossed out my words.”
}
{ quest_status("ch6_side_bell_tower") == "none":
    ~ start_quest("ch6_side_bell_tower")
}
-> hub

= hub
+ {get_flag("ch6_asya_note")} [Asya pulled your dictionary out of the fire. Here.]
    He takes the scorched notebook and doesn’t open it for a long time. Then he opens it at A.
    “Abbey… alphabet… Asya.” The rifle stays lying on the boards. “I started with the letter A, these are the very first pages. She went into the fire for them, and she never said a word to me.”
    -> surrender
+ [Every acolyte you kill is somebody’s dictionary too. #check: speech 70 #lock]
    Luka is silent. Across the square an acolyte in gray carries two buckets, spilling both.
    “That one with the buckets is about sixteen,” Luka says at last. “I’ve had him in my scope for a week now, and I keep not shooting. He sings when he thinks no one can hear him.”
    -> surrender
+ [Move his range marks to the Nabat scouts while he sleeps. #check: stealth 70 #lock]
    While Luka sleeps, you move the chalk range marks from the Scriptorium gate to the rooftops where the drones’ red eyes hang. In the morning he aims by the marks. And hits.
    -> redirect
+ [I won’t disturb you. #exit]
    “You’ll disturb me yet, I can see it in your eyes. But thanks for not doing it right now: the patrol’s about to change.”
    -> END

= surrender
“Take the rifle, I’m going down to my sister. For eleven years I wrote with a pen, and I never wrote anything good with this thing.” He hands it to you, stock first.
~ give_item("ch6_scribe_rifle", 1)
~ set_flag("ch6_luka_outcome", "surrendered")
~ add_rep("order", 10)
-> END

= redirect
“So it’s an iron scout,” says Luka, examining a downed drone with a red eye. “Which means something worse than the Order is watching this city. Fine, these I don’t mind crossing out.” He takes a second rifle from its case, the better one. “And this is for the tip. Yes, I noticed someone had moved my marks.”
~ give_item("ch6_scribe_rifle", 1)
~ set_flag("ch6_luka_outcome", "redirected")
-> END

=== ch6_bt_safe ===
# speaker: The Observer’s Safe
# portrait: ch6_bell_tower
A prewar safe, set into the wall under the stairs. On top of it is a nest, and in the nest a displeased jackdaw.
+ [Crack the safe. #check: lockpick 65 #lock]
    The dial turns with a crunch. The code has four digits, all of them ones.
    -> open
+ [Blow the door off. #check: explosives 60 #lock]
    The jackdaw leaves in advance. Smart bird.
    -> open
+ {get_flag("ch6_luka_outcome")} [Ask Luka for the code.]
    “Dial four ones,” says Luka. “I didn’t believe the observer would set a code like that either, until I tried it. There’s nothing but junk inside. I left it all there.”
    -> open
+ [Step away. #exit]
    -> END

= open
Inside are binoculars with no lenses and a thin booklet labeled: “PASSPORT OF THE CATALOG UNIT. COPY NO. 1.”
~ give_item("ch6_catalog_passport", 1)
~ set_flag("ch6_passport_found", true)
~ set_flag("poiDone:ch6_bell_tower:ch6_bt_safe", true)
-> END
