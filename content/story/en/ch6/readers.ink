// Chapter 6. The den under the bridge: Nina (leader of the Readers), Asya (trade, the sniper's sister), Brother Mikhey (witness).

VAR ch6_nina_met = false
VAR ch6_mikhey_met = false

=== ch6_reader_nina ===
# speaker: Nina
# portrait: ch6_reader_nina
{ get_flag("ch6_order_fate") != 0 && get_flag("clue_nabat_alive"):
    -> after
}
{ ch6_nina_met:
    {~Nina feeds paper to the press. “Talk over the noise. I hear better that way.”|“If you came to read, sit. If you came to chat, hold this edge.”}
    -> hub
}
~ ch6_nina_met = true
Under the bridge clatters a printing press built from a sewing machine and somebody’s bed. At the press stands a woman with rolled-up sleeves and lead dust on her cheekbones.
“Nina. Yes, that arch-heretic. In the Order’s inventory I’m between 'rats' and 'damp.'”
{ gender == "f":
    She looks you over and nods, not to you but to her people. Five more women step out from behind the shelves, all with ink on their fingers.
    “Copyists. The Charter says: 'The Letter is not for a woman’s hand.' Copying it is fine, twelve hours a day. Reading it is not. So we read it.”
    “We call ourselves the sisters of the copy. The doors in the Scriptorium open from the inside, and we’re the ones who open them. If you want, we’ll open them for you.”
    ~ set_flag("ch6_g_sisters", true)
  - else:
    “We copy what they hide and give it away. The penalty is anathema. We printed the anathema too. It sells well.”
}
-> hub

= hub
* [What’s in the Sealed Stacks?]
    “The thing that hums. Feofan goes there alone at night and comes back with orders. Once he came back with an order to burn a primer. A primer!”
    -> hub
+ {not get_flag("ch6_nina_route") && not get_flag("ch6_way_any")} [I need to get into the Sealed Stacks. Quietly.]
    -> route
+ {get_flag("ch6_nina_route") && not get_flag("ch6_way_any")} [Remind me about the catacombs.]
    “A grate, then a wire, then a post. The grate: a key and a gentle touch. The wire: your eyes. The post: tiptoes. Don’t pet the mites.”
    -> hub
+ {quest_status("ch6_side_forbidden_book") == "none"} [How can I help the Readers?]
    -> book_offer
+ {quest_status("ch6_side_forbidden_book") == "active" && has_item("ch6_agronomy_book") && not get_flag("ch6_book_copied")} [Here’s the Agronomist’s Manual.]
    -> book_copy
+ {has_item("ch6_printing_plate") && not get_flag("ch6_plate_given")} [Found a printing plate. Any use?]
    ~ take_item("ch6_printing_plate", 1)
    ~ set_flag("ch6_plate_given", true)
    ~ give_item("ch6_focus_drops", 1)
    ~ add_xp(80)
    “A type case! With a proper apostrophe!” Nina hugs it to her chest. “We’ve been printing 'dont' for a year. Take these drops, with our typeface everyone here lives on them.”
    -> hub
+ {get_flag("clue_nabat_alive") && get_flag("ch6_order_fate") == 0 && not get_flag("ch6_order_hostile")} [The Letter is a Nabat terminal.]
    -> letter
+ [I’ll go. #exit]
    “Take a leaflet. Take two, one’s good for starting a fire.”
    -> END

= route
~ set_flag("ch6_nina_route", true)
~ set_flag("reveal_ch6_catacombs", true)
“There are catacombs under the Scriptorium. They dumped discarded books there for a century. Now there are mites the size of dogs, every one of them well-read.”
“The passage leads straight to the stacks. There’s a grate at the start; here’s the key to the upper lock. The lower one is on you. Then the alarm. Then a guard post.”
{ gender == "f":
    “The sisters will lift the lower latch, and they’ve already cut the wire. All that’s left for you is an easier lock and a quiet step.”
}
(The Book Catacombs are marked on your map.)
-> hub

= letter
The press stops. In the silence you can hear the bridge dripping.
“Forty years,” says Nina. “They burned books on the orders of an antiaircraft gun.”
{ not has_item("ch6_letter_copy"):
    “I need a copy. Without paper it’s just one more heresy. Go back to the terminal and take an impression.”
    -> hub
}
“You have the copy with you? Give it here. By morning the whole city will have read it. The Order won’t fall. It’ll crumble. On its own, page by page.”
+ [Print it. Let people decide.]
    ~ take_item("ch6_letter_copy", 1)
    ~ set_flag("ch6_readers_ally", true)
    ~ add_xp(400)
    ~ ch6_set_way("readers")
    ~ ch6_set_fate("readers")
    The press clatters until dawn. Nina gives you the first sheet, still wet: “OPERATING MANUAL, or Who You’ve Been Praying To.”
    -> END
+ [Wait. I haven’t decided what to do with this yet.]
    “Decide. But my lead is getting cold.”
    -> hub

= book_offer
“There’s an Agronomist’s Manual in the vault. It tells you how to grow food almost without water. The Order keeps it on a chain. Literally.”
“Bring it out. We’ll make a copy, and you give the original to someone who knows how to dig. There’s one at the Well, isn’t there?”
+ [I’ll get it.]
    ~ start_quest("ch6_side_forbidden_book")
    “Third shelf on the left. The chain is new: they’re afraid of it.”
    -> hub
+ [Not now.]
    -> hub

= book_copy
~ set_flag("ch6_book_copied", true)
~ give_item("ch6_reader_cloak", 1)
~ add_xp(120)
The book goes from hand to hand, six pens scratching at once. An hour later the manual comes back to you, and Nina keeps its double, warm from the lamp.
“Now it can’t be burned: they’d have to burn all of us. Take the real one to your farmer. And take the cloak. The nights are cold, and you’re one of us now.”
{ get_flag("ch6_order_fate") != 0 && get_flag("clue_nabat_alive"):
    -> END
}
-> hub

= after
{ get_flag("ch6_order_fate"):
  - "readers": “Third printing.” Nina points at an empty shelf that held leaflets yesterday. “The acolytes come at night. They’re shy about it, they say it’s for a friend.”
  - "schism": “Your new Keeper sent an official paper: 'we request your return.' With a seal. I replied that I’d think about it. Also with a seal. I carved it myself.”
  - "purged": “You can walk into the Scriptorium now and take a book. Just walk in. The girls have been crying for three days. From joy, and because there’s blood on the card index.”
  - "puppet": “Feofan walks around smiling. I don’t like it. He never knew how.”
  - else: “Their Letter’s gone mute. The brothers wander around lost and, can you imagine, they’ve started reading.”
}
{ get_flag("ch6_catalog_freed"):
    Between the crates, buzzing busily, the Catalog rolls around lending books to anyone who doesn’t dodge.
}
{ not (quest_status("ch6_side_forbidden_book") == "active" && has_item("ch6_agronomy_book") && not get_flag("ch6_book_copied")):
    -> END
}
+ [Here’s the Agronomist’s Manual.]
    -> book_copy
+ [I'll be going. #exit]
    -> END

// ── Asya ───────────────────────────────────────────────────────────

=== ch6_reader_asya ===
# speaker: Asya
# portrait: ch6_reader_asya
{~Asya gives books away. Everything else, she sells.|“The truth is free. Grenades cost money. We have to print the truth on something.”}
-> hub

= hub
+ [Show me your goods.]
    ~ start_trade("ch6_reader_asya")
    -> END
* {quest_status("ch6_side_bell_tower") == "none"} [Who’s shooting from the Bell Tower?]
    Asya stops smiling.
    “Luka. My brother. He was a copyist until they burned his life’s work. Now he writes with a different instrument. On the Order’s patrols, one a day.”
    “Get him down from there. Alive. Please.”
    ~ start_quest("ch6_side_bell_tower")
    ~ set_flag("reveal_ch6_bell_tower", true)
    -> hub
+ {quest_status("ch6_side_bell_tower") == "active" && not get_flag("ch6_asya_note")} [What do I say to make him listen?]
    ~ set_flag("ch6_asya_note", true)
    She digs in a crate for a long time and pulls out a scorched notebook.
    “They didn’t burn all of it. I pulled it out. Show him. He thinks every word is gone.”
    -> hub
+ {get_flag("ch6_luka_outcome") != 0 && not get_flag("ch6_asya_thanked")} [About Luka.]
    ~ set_flag("ch6_asya_thanked", true)
    { get_flag("ch6_luka_outcome") == "surrendered":
        “He’s asleep. Second day running. Swears in Church Slavonic in his sleep. Thank you.”
      - else:
        “Shooting at iron spiders? Well… that’s Luka too. Alive. Thank you.”
    }
    -> hub
+ [See you. #exit]
    -> END

// ── Brother Mikhey ─────────────────────────────────────────────────

=== ch6_mikhey ===
# speaker: Brother Mikhey
# portrait: ch5_brother_mikhey
{ get_flag("ch6_order_fate"):
    “They’ve put me back on the list of the living,” says Mikhey. “Backdated. I could have skipped two years of candle dues.”
    -> END
}
{ ch6_mikhey_met:
    {~Mikhey mends a spine and murmurs something tender to it.|“I’m useful here. Books don’t ask who I ran from.”}
  - else:
    ~ ch6_mikhey_met = true
    At the workbench sits Mikhey, the same one from Windbreak. He’s put on weight, and his eyes have stopped darting.
    “Wind, dust, and suddenly paper again. Nina took me on as a bookbinder. Funny: a binder. You’ll see why when you go down to the stacks.”
}
+ {not get_flag("ch6_mikhey_witness")} [Will you tell the Capitul what you told me?]
    He’s silent long enough for the glue to dry.
    “They held my funeral there. All right. Let them listen to a dead man. When you ring the bell, I’ll come.”
    ~ set_flag("ch6_mikhey_witness", true)
    -> END
+ [Good to see you. #exit]
    -> END
