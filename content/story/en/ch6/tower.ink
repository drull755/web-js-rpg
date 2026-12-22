// Chapter 6. The Bell Tower: Luka the sniper (ch6_side_bell_tower) and the observer's safe with the Catalog's passport.

VAR ch6_luka_met = false

=== ch6_heretic_luka ===
# speaker: Luka
# portrait: ch6_heretic_luka
{ get_flag("ch6_luka_outcome"):
    { get_flag("ch6_luka_outcome") == "surrendered":
        “I’m packing,” says Luka, putting inscribed shell casings into a sack. There’s a line of text on each.
      - else:
        Luka looks north through his scope. “There’s another one. Red eye. You know, iron’s even more satisfying.”
    }
    -> END
}
{ ch6_luka_met:
    “You again. Don’t block my sector.”
  - else:
    ~ ch6_luka_met = true
    On the top landing, among pigeon feathers, a skinny man lies with a rifle. He doesn’t turn around.
    “I heard you from the first step. I didn’t shoot: you’re not wearing gray. Luka. Copyist. Former.”
    “They burned my dictionary. Eleven years, forty thousand words. Now I’m crossing them out one at a time.”
}
{ quest_status("ch6_side_bell_tower") == "none":
    ~ start_quest("ch6_side_bell_tower")
}
-> hub

= hub
+ {get_flag("ch6_asya_note")} [Asya pulled your dictionary out of the fire. Here.]
    He takes the scorched notebook and doesn’t open it for a long time. Then he opens it at A.
    “Abbey… alphabet… Asya.” The rifle stays lying on the boards. “She went into the fire for the words that start with A.”
    -> surrender
+ [Every acolyte you kill is somebody’s dictionary too. #check: speech 70 #lock]
    Luka is silent. Across the square an acolyte in gray carries two buckets, spilling both.
    “That one’s about sixteen,” Luka says at last. “I’ve had him in my scope for a week. He sings when he thinks he’s alone.”
    -> surrender
+ [Move his range marks to the Nabat scouts while he sleeps. #check: stealth 70 #lock]
    While Luka sleeps, you move the chalk range marks from the Scriptorium gate to the rooftops where the drones’ red eyes hang. In the morning he aims by the marks. And hits.
    -> redirect
+ [I won’t disturb you. #exit]
    “You will. Just not now.”
    -> END

= surrender
“Take it. I never wrote anything good with it.” He hands you the rifle, stock first.
~ give_item("ch6_scribe_rifle", 1)
~ set_flag("ch6_luka_outcome", "surrendered")
~ add_rep("order", 10)
-> END

= redirect
“Iron ones,” says Luka, examining a downed drone. “Red eye. Where did… never mind. These I don’t mind crossing out.” He takes a second rifle from its case, the better one. “For the tip. Yes, I noticed.”
~ give_item("ch6_scribe_rifle", 1)
~ set_flag("ch6_luka_outcome", "redirected")
-> END

=== ch6_bt_safe ===
# speaker: The Observer’s Safe
# portrait: ch6_bell_tower
A prewar safe, set into the wall under the stairs. On top of it is a nest, and in the nest a displeased jackdaw.
+ [Crack the safe. #check: lockpick 65 #lock]
    The dial turns with a crunch. Four digits, all of them ones.
    -> open
+ [Blow the door off. #check: explosives 60 #lock]
    The jackdaw leaves in advance. Smart bird.
    -> open
+ {get_flag("ch6_luka_outcome")} [Ask Luka for the code.]
    “One-one-one-one,” says Luka. “I didn’t believe it at first either.”
    -> open
+ [Step away. #exit]
    -> END

= open
Inside: binoculars with no lenses and a thin booklet. “UNIT ‘CATALOG.’ PASSPORT. COPY NO. 1.”
~ give_item("ch6_catalog_passport", 1)
~ set_flag("ch6_passport_found", true)
~ set_flag("poiDone:ch6_bell_tower:ch6_bt_safe", true)
-> END
