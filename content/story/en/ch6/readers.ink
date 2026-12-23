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
    {~Nina feeds the press sheet after sheet. “Talk right over the noise, don’t wait for it to stop. After all these years I hear better with it than in silence.”|“If you came to read, sit by the lamp. If you came to chat, hold this edge: I’ve got two hands, and the press needs three.”}
    -> hub
}
~ ch6_nina_met = true
Under the bridge a printing press clatters away, built from a sewing machine and somebody’s bed. At the press stands a woman with rolled-up sleeves and lead dust on her cheekbones.
“I’m Nina. Yes, that arch-heretic. In the Order’s inventory I’m listed between ‘rats’ and ‘damp,’ under ‘threats to books.’”
{ gender == "f":
    She looks you over and nods, not to you but to her people. Five more women step out from behind the shelves, all with ink on their fingers.
    “We’re copyists for the Order. The Charter says: ‘The Letter is not for a woman’s hand.’ They let us copy books twelve hours a day, but not read them. So, naturally, we read them.”
    “We call ourselves the sisters of the copy. Some of us still work in the Scriptorium and open its doors from the inside. If you need it, we’ll open them for you too.”
    ~ set_flag("ch6_g_sisters", true)
  - else:
    “We’re the Readers: we copy the books the Order hides from people and give them away. For that they pronounced anathema on us. We printed that too, with a picture, and it’s going faster than the primer.”
}
-> hub

= hub
* [What’s in the Sealed Stacks?]
    “Whatever hums is down there, and none of us has ever seen what it is. Feofan goes down alone at night and comes back with orders. Once he came back with an order to burn a children’s primer. You tell me what kind of book would be afraid of a primer.”
    -> hub
+ {not get_flag("ch6_nina_route") && not get_flag("ch6_way_any")} [I need to get into the Sealed Stacks. Quietly.]
    -> route
+ {get_flag("ch6_nina_route") && not get_flag("ch6_way_any")} [Remind me about the catacombs.]
    “First there’s a grate: my key opens the upper lock, the lower one you’ll have to pick. Past it there’s an alarm wire strung across the passage, so watch your feet. Last comes a guard post with an acolyte, and you go by him on tiptoe. And don’t pet the mites, even if they come up to you.”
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
    “It’s a whole case of type, and it has a proper apostrophe!” Nina hugs it to her chest. “For want of one we’ve been printing ‘dont’ for a year, and I could hardly look people in the eye. Take these Focus Drops for it. With print this small, everyone here lives on them.”
    -> hub
+ {get_flag("clue_nabat_alive") && get_flag("ch6_order_fate") == 0 && not get_flag("ch6_order_hostile")} [The Letter is a Nabat terminal.]
    -> letter
+ [I’ll be off. #exit]
    “Take a leaflet with you. Better take two: one to read, and one to start your campfire with. Our paper’s nice and dry.”
    -> END

= route
~ set_flag("ch6_nina_route", true)
~ set_flag("reveal_ch6_catacombs", true)
“There are catacombs under the Scriptorium. The Order dumped its discarded books there for a century, and now mites the size of dogs live in them. They were raised on nothing but paper, so every one of them is well-read.”
“One passage leads straight to the Sealed Stacks. There’s a grate at the start: here’s the key to the upper lock, but the lower one you’ll have to pick yourself. Beyond that an alarm wire is strung across the passage, and past the wire, right by the door, sits an acolyte with a lantern.”
{ gender == "f":
    “It’ll be easier for you than for most: the sisters will lift the lower latch from the inside, and they’ve already cut the wire. All that’s left is a simpler lock and a quiet step past the guard post.”
}
(The Book Catacombs are marked on your map.)
-> hub

= letter
The press stops. In the silence you can hear the bridge dripping.
“So for forty years,” Nina says slowly, “they’ve been burning books on the orders of an antiaircraft gun.”
{ not has_item("ch6_letter_copy"):
    “I believe you, but I need a copy. Without paper it’s just one more heresy, and I could make up a dozen of those about the Order myself. Go back to the terminal in the stacks and make a copy of the Letter, and then I’ll print it.”
    -> hub
}
“You have the copy with you? Give it here, and by morning the whole city will have read it. Nobody will have to storm anything. The Order won’t fall, it’ll crumble on its own, page by page, once the brothers find out what they’ve been praying to.”
+ [Print it. Let people decide.]
    ~ take_item("ch6_letter_copy", 1)
    ~ set_flag("ch6_readers_ally", true)
    ~ add_xp(400)
    ~ ch6_set_way("readers")
    ~ ch6_set_fate("readers")
    The press clatters until dawn. Nina gives you the first sheet, still wet: “OPERATING MANUAL, or Who You’ve Been Praying To.”
    -> END
+ [Wait. I haven’t decided what to do with this yet.]
    “Take your time and decide. You found it, so it’s your call. Just don’t take too long: the lead for my type is getting cold.”
    -> hub

= book_offer
“There’s an Agronomist’s Manual in the Scriptorium vault. It explains how to grow food with almost no water, which means how half the belt could stop going hungry. And the Order keeps it on a chain. I’m not joking: a real iron chain.”
“Get it out of there and bring it to me first. We’ll make a copy, and then you give the manual itself to someone who knows how to work the soil. You’ve got a farmer like that at the Well, haven’t you?”
+ [I’ll get it.]
    ~ start_quest("ch6_side_forbidden_book")
    “Look on the third shelf from the left. The chain on it is new, they changed it not long ago, so that’s the book that scares them most.”
    -> hub
+ [Not now.]
    -> hub

= book_copy
~ set_flag("ch6_book_copied", true)
~ give_item("ch6_reader_cloak", 1)
~ add_xp(120)
The pages go from hand to hand, six pens scratching at once. An hour later the manual comes back to you, and Nina keeps its double, warm from the lamp.
“Now this book can’t be burned: they’d have to burn all of us along with the copies. Take the real manual to your farmer at the Well. And take this cloak. The nights are cold, and you’re one of us now.”
{ get_flag("ch6_order_fate") != 0 && get_flag("clue_nabat_alive"):
    -> END
}
-> hub

= after
{ get_flag("ch6_order_fate"):
  - "readers": “We’ve already given away the third printing of the Letter.” Nina points at an empty shelf that held leaflets yesterday. “The acolytes come for it at night. They’re shy about it. They say it’s for a friend.”
  - "schism": “Your new Keeper sent me an official paper: the Order lifts the anathema and requests our return. With a seal, all quite proper. I replied that I’d think about it, and I put a seal on mine too. I carved it myself out of a boot heel.”
  - "purged": “You can just walk into the Scriptorium off the street now and take any book off the shelf. The girls have been crying for three days. From joy, because they’ve waited for this all their lives, and because there’s blood all over the card index.”
  - "puppet": “Feofan is walking around the Scriptorium smiling at everyone. Our people have seen it themselves. I don’t like it. He hasn’t smiled once in forty years, and I want to know what he’s been promised.”
  - else: “Their Letter’s gone mute, and no one sends them orders anymore. The brothers wander the halls looking lost and, can you imagine, for want of anything better to do they’ve started reading the books.”
}
{ get_flag("ch6_catalog_freed"):
    Between the crates, buzzing busily, the Catalog rolls around lending books to anyone who doesn’t dodge.
}
{ not (quest_status("ch6_side_forbidden_book") == "active" && has_item("ch6_agronomy_book") && not get_flag("ch6_book_copied")):
    -> END
}
+ [Here’s the Agronomist’s Manual.]
    -> book_copy
+ [I’ll be going. #exit]
    -> END

// ── Asya ───────────────────────────────────────────────────────────

=== ch6_reader_asya ===
# speaker: Asya
# portrait: ch6_reader_asya
{~Asya gives books away. Everything else on her crates has a price, and she knows how to haggle.|“We give the truth away for free, but the grenades cost money. We have to print that truth on something, and paper isn’t cheap these days.”}
-> hub

= hub
+ [Show me your goods.]
    ~ start_trade("ch6_reader_asya")
    -> END
* {quest_status("ch6_side_bell_tower") == "none"} [Who’s shooting from the Bell Tower?]
    Asya stops smiling.
    “That’s Luka, my brother. He was the best copyist in the Scriptorium, and he spent eleven years compiling a dictionary, until the Order went and burned it. Now he sits up in the Bell Tower with a rifle and shoots at their patrols, one man a day.”
    “Sooner or later they’ll climb up there and kill him. Get him down before they do, only alive. Please.”
    ~ start_quest("ch6_side_bell_tower")
    ~ set_flag("reveal_ch6_bell_tower", true)
    -> hub
+ {quest_status("ch6_side_bell_tower") == "active" && not get_flag("ch6_asya_note")} [What do I say to make him listen?]
    ~ set_flag("ch6_asya_note", true)
    She digs in a crate for a long time and pulls out a scorched notebook.
    “The dictionary didn’t all burn. I managed to pull this notebook out of the fire. Show it to Luka. He’s sure that not one word is left of those eleven years, and I was too scared to go up there myself.”
    -> hub
+ {get_flag("ch6_luka_outcome") != 0 && not get_flag("ch6_asya_thanked")} [About Luka.]
    ~ set_flag("ch6_asya_thanked", true)
    { get_flag("ch6_luka_outcome") == "surrendered":
        “He came down to me, and he’s been asleep for two days now. He swears in Church Slavonic in his sleep, with all the stresses right. Thank you. I’d stopped hoping.”
      - else:
        “They say he’s shooting at the iron scouts now and leaving people alone? Well, that’s Luka too, he never could sit idle. What matters is that he’s alive. Thank you.”
    }
    -> hub
+ [See you. #exit]
    -> END

// ── Brother Mikhey ─────────────────────────────────────────────────

=== ch6_mikhey ===
# speaker: Brother Mikhey
# portrait: ch5_brother_mikhey
{ get_flag("ch6_order_fate"):
    “The Order has put me back on the list of the living,” says Mikhey, “and backdated it, too. So now it turns out I’ve been a brother for the past two years and haven’t paid my candle dues. They’ve sent me the bill.”
    -> END
}
{ ch6_mikhey_met:
    {~Mikhey mends a book’s spine and murmurs something tender to it.|“I’m finally useful here, gluing and stitching all day long. Books don’t care who I ran from or what scared me.”}
  - else:
    ~ ch6_mikhey_met = true
    At the workbench sits Mikhey, the same one from Windbreak. He’s put on weight, and his eyes have stopped darting.
    “For so long there was nothing but wind and dust, and now I’ve got paper all around me again. Nina took me on as a bookbinder. It’s funny, really: the Sealed Stacks have a bookbinder of their own, a stone one. Go down there and you’ll see why I’m not laughing much.”
}
+ {not get_flag("ch6_mikhey_witness")} [Will you tell the Capitul what you told me?]
    He’s silent long enough for the glue to dry.
    “At the Scriptorium they held my funeral long ago, lit a candle and crossed me off the lists. All right, let them listen to a dead man. When you ring the bell and gather the elders, I’ll come and tell them what I saw under the Letter.”
    ~ set_flag("ch6_mikhey_witness", true)
    -> END
+ [Good to see you. #exit]
    -> END
