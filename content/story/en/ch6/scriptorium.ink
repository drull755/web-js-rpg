// Chapter 6. The Scriptorium: High Keeper Feofan, the Capitul trial, the Catalog, Steward Pakhom.
// Objects: ch6_sc_bell (calling the trial), ch6_sc_stacks_door (assault), ch6_sc_cell (cell), ch6_sc_vault (vault).

VAR ch6_feofan_met = false
VAR ch6_catalog_met = false
VAR ch6_catalog_password = false   // service entrance password: -15 to hacking the Letter
VAR ch6_trial_bonus = 0            // how much has been knocked off the trial threshold
VAR ch6_trial_called = false

// The first path that closes the `stacks` stage is the one stored in ch6_way.
=== function ch6_set_way(w) ===
~ set_flag("ch6_way_" + w, true)
~ set_flag("ch6_way_any", true)
~ set_flag("reveal_ch6_sealed_stacks", true)
{ get_flag("ch6_way") == 0:
    ~ set_flag("ch6_way", w)
}

// The Order's fate is decided once.
=== function ch6_set_fate(f) ===
{ get_flag("ch6_order_fate") == 0:
    { get_flag("ch6_feofan_fate") == 0:
        ~ set_flag("ch6_feofan_fate", "ruling")
    }
    ~ set_flag("ch6_order_fate", f)
}

// Assault: the Order turns hostile, Feofan flees, Ilya leaves for the Readers.
=== function ch6_start_assault() ===
~ ch6_set_way("assault")
~ set_flag("ch6_feofan_fate", "fled")
~ set_flag("reveal_ch6_readers_den", true)
~ add_rep("order", -40)
~ set_flag("ch6_order_hostile", true)

=== function ch6_trial_need() ===
~ temp n = 80 - ch6_trial_bonus
{ get_flag("ch2_seal_stolen"):
    ~ n = n + 10
}
{ get_flag("ch2_g_daughter_of_ether"):
    ~ n = n + 10
}
{ n < 48:
    ~ n = 48
}
~ return n

// ── Feofan ─────────────────────────────────────────────────────────

=== ch6_high_keeper_feofan ===
# speaker: High Keeper Feofan
# portrait: ch6_high_keeper_feofan
{ get_flag("ch6_feofan_fate") == "deposed":
    -> deposed
}
{ get_flag("ch6_order_fate"):
    -> after
}
{ quest_status("ch6_main_letter") == "none":
    ~ start_quest("ch6_main_letter")
}
{ ch6_feofan_met:
    {~Feofan doesn’t stop reading, only raises a finger: he’ll finish the line, then he’s yours.|“Keep your voice down. Even the dust here is learned.”}
    -> hub
}
~ ch6_feofan_met = true
~ set_flag("reveal_ch6_readers_den", true)
Behind a lectern, under a dome the candlelight never reaches, stands a gaunt old man with ink up to his elbows. He hasn’t been out in the sun for forty years, and doesn’t seem to have noticed.
{ get_flag("ch2_voice_answer") == "refuse":
    “You refused the Voice, on air. Everyone heard. So we share an enemy, and there’s no better basis for friendship.”
  - else:
    { get_flag("ch2_voice_answer") == "trust":
        “You believed the machine. I’m not angry. I’m giving you one last chance to come to your senses.”
      - else:
        “The whole belt talks about you. I’m used to learning about people from books. But these are lesser times, evidently.”
    }
}
“Feofan. High Keeper. The Letter answers me. Once a week, at night, for forty years now.”
{ get_flag("act1_order_paid"):
    He lays his palm on a folded sheet. “The memory of Springhead reached us. The Order has a map of the nodes now. That’s your doing, and it is on record.”
}
-> request

= request
“It’s simple. You have the Choir’s key frequency. Give it to the Order, for study. We will silence the Voice forever, and the belt will be as quiet as a good library.”
“Talk to Ilya if you have doubts. He’s young. He doubts enough for three.”
-> hub

= hub
* [Who is the Letter?]
    “Not who. What. The first book. It holds everything the world must know if it is not to repeat its mistakes.”
    “It lies in the Sealed Stacks, beneath us. I alone may enter. {g("Don’t take it personally", "Women least of all. The Charter says the Letter is not for a woman’s hand. I didn’t write it, I only copy it")}.”
    -> hub
* [Which books do you ban?]
    “The ones the Letter points to. Textbooks, radio schematics, agronomy.” He sees your face. “Yes, agronomy. I was surprised too. But who am I to argue with the first book.”
    -> hub
* {has_item("ch6_feofan_letters")} [“The scribe at the Well must obtain the memory of Springhead.” Your handwriting?]
    Feofan looks at the letter for a long time, and for the first time he has nothing to quote.
    “The Letter ordered it. I sent the boy. He didn’t know. Don’t tell him. Or do. I suppose that’s your business now too.”
    -> hub
+ {get_flag("ch6_letter_copy_made") || get_flag("clue_nabat_alive")} [Your Letter is a Nabat terminal.]
    -> told_truth
+ {not get_flag("ch6_key_given")} [About the key frequency.]
    -> key
+ {gender == "m" && not get_flag("ch6_g_brother") && not get_flag("ch6_way_any")} [I want to serve the Letter. Take me in as a brother.]
    -> initiation
+ [I have to go. #exit]
    “Go. And don’t slam the door. The last one who did is still copying out the psalter.”
    -> END

= told_truth
“Nabat.” He says the word the way you try someone else’s key in your own door. “The military network. Yes, I’ve heard that heresy. I’ve excommunicated people for it.”
“Forty years, you understand. If you’re right, I’ve spent forty years as someone else’s mailman. Therefore you’re wrong. I need you to be.”
(One conversation isn’t enough. It takes the whole Capitul and evidence, or a decision made without Feofan.)
-> hub

= key
{ not has_item("ch3_choir_key"):
    “You don’t have it with you? Then what is there to talk about? Bring it.”
    -> hub
}
An iron tablet with a notched rim lies in your palm. Feofan doesn’t look at it. He looks past it, the way a hungry man looks past someone else’s plate.
+ [Give Feofan the key.]
    ~ take_item("ch3_choir_key", 1)
    ~ set_flag("ch6_key_given", true)
    ~ add_rep("order", 30)
    ~ add_rep("voice", -30)
    ~ add_xp(200)
    { get_flag("clue_nabat_alive"):
        You know who will get this key. Feofan doesn’t. He takes it with both hands and bows.
        ~ ch6_set_fate("puppet")
        ~ ch6_set_way("gift")
        “Go in peace. The Order is your home.”
        -> END
    }
    ~ ch6_set_way("gift")
    He takes the key with both hands and bows, to you or to it, hard to say.
    “I have nothing to repay such a gift with. I can only show you. Go down to the Sealed Stacks, the guards will let you pass. {g("You will see", "The Charter can wait one evening: you will see")} the Letter.”
    The radio on your belt gives a short, painful click and goes quiet.
    -> END
+ [I’ll hold on to it for now.]
    “Knowledge kept in a pocket goes bad. But I am patient.”
    -> hub

= initiation
Feofan puts down his pen. You can see he’s pleased, and that he’s embarrassed about it.
“The vow is simple: say less than you know. Shave your head. Listen for a week: to your elders, to the books, to the silence. Then confession, and the canon by heart.”
“And if you’re lying, I’ll hear it. I’ve been listening to one machine… one book for forty years. I have a good ear.”
+ [Take the vow. #check: speech 60]
    The steward cuts your hair with blunt scissors and a heartfelt talk about candle prices. For a week you carry water, scrub floors, and sleep under the shelf marked P–R.
    { check("speech", 60):
        At confession they ask why you’re here. You tell the truth: “I want to know what’s down there.” Just not all of it.
        -> canon
      - else:
        At confession they ask why you’re here. You answer too fast and too smoothly. The confessor closes his book.
        -> exposed
    }
+ [I changed my mind.]
    “That is a vow of a sort too. The most common one.”
    -> hub

= canon
“The canon,” says Feofan. “From the first line.”
+ [Recite the canon by heart. #check: int 6]
    { check("int", 6):
        Ninety lines. You catch yourself noticing that it isn’t a prayer, it’s a checklist: “check power, check comms, report.” No one else seems to notice.
        ~ set_flag("ch6_g_brother", true)
        ~ ch6_set_way("initiate")
        ~ add_rep("order", 10)
        ~ add_xp(300)
        “Rise, Brother of the Letter.” He puts an iron token with a letter in your palm. “The lower levels are open to you. The guards know you.”
        Ilya stands by a column. When you walk past, he doesn’t look up.
        -> END
      - else:
        On line forty you stumble. On line forty-one you improvise. The rhyme isn’t bad, but the canon doesn’t rhyme.
        -> exposed
    }

= exposed
The silence in the hall changes. Feofan looks at you without anger, only tired.
“Who sent you? No. Don’t say it. The Letter will ask you itself.” And to the guards: “Take him.”
~ ch6_start_assault()
(You’ve been exposed. The Scriptorium is hostile. There’s one way to the Letter now: by force, through the Sealed Stacks. Or through the Readers under the bridge.)
-> END

= deposed
Feofan sits by the window between two acolytes who don’t know whether they’re guards or nurses. The window is open. There’s sun on the sill.
{~“It was right here all along. The sun. Forty years, four steps away.”|“The Letter is silent. I listen for it, out of habit. Silent. You know, it’s more peaceful this way.”}
{ get_flag("clue_silence_ordered"):
    “People gave it the order? So the machine was an acolyte too. Like me.”
}
-> END

= after
{ get_flag("ch6_order_fate"):
  - "puppet":
    “The Letter is pleased. For the first time in forty years it wrote: GOOD.” He glows like a boy with top marks. “One word. But what a word.”
  - "readers":
    A gray leaflet lies on the lectern. Feofan has covered it with one book, then another. “They read this aloud. In my hall. In whispers, but aloud.”
  - else:
    “It’s silent.” Feofan is talking to the lectern, not to you. “Three nights. I ask, and it’s silent. What did I do wrong?”
}
-> END

// ── The Capitul trial ──────────────────────────────────────────────

=== ch6_sc_bell ===
# speaker: The Capitul Bell
# portrait: ch6_scriptorium
{ get_flag("ch6_order_hostile"):
    The bell rope has been cut. The Capitul won’t be coming here again, not for a trial, not even for lunch.
    -> END
}
{ get_flag("ch6_order_fate"):
    The bell hangs still. It has said its piece.
    -> END
}
{ not ch6_feofan_met:
    A cracked bronze bell. A plaque: “The Capitul convenes by seal. No seal, no ringing.”
    -> END
}
{ ch6_trial_called:
    -> trial
}
A cracked bronze bell. A plaque: “The Capitul convenes by seal. No seal, no ringing.”
Twelve elder brothers must come when it rings, even if the Keeper objects. It’s the only rule here older than Feofan.
+ {has_item("ch6_capitul_seal")} [Present the Capitul seal and ring the bell.]
    ~ take_item("ch6_capitul_seal", 1)
    -> ring
+ [The seal’s a formality, brother. Let me at the rope. #check: speech 65 #lock]
    “The rule is for people who ring without a reason. I have one. Do you want to be the one who kept it from being heard?” The brother steps away from the rope. A long way away.
    -> ring
+ {money() >= 200} [Here’s two hundred tokens for candles. And it’s your lunchtime, brother.]
    ~ take_money(200)
    “What a generous lunch,” the brother on duty says thoughtfully, weighing the purse, and vanishes.
    -> ring
+ [Step away. #exit]
    -> END

= ring
~ ch6_trial_called = true
One stroke. The crack makes it hoarse, but it carries to every corner. Twelve pairs of sandals shuffle down the stairs.
-> trial

= trial
# speaker: The Capitul
Twelve old men in gray take their seats. Feofan remains standing: a Keeper on trial doesn’t sit.
{ get_flag("ch2_seal_stolen"):
    The one on the far left recognizes you first. “That’s the one who stole the seal at the Broadcast Center.” A rustle runs along the rows. Not a great start.
}
{ get_flag("ch2_g_daughter_of_ether"):
    “Daughter of the ether,” someone says, like a diagnosis. They have no love for Listeners here.
}
“The charge is spoken once,” says the eldest. “Evidence, as much as you have. Begin.”
-> evidence

= evidence
~ temp need = ch6_trial_need()
* {get_flag("clue_nabat_name")} [The military network was called Nabat. Here’s what the Announcer said.]
    ~ ch6_trial_bonus += 10
    You repeat the Announcer’s words. One of the brothers stops telling his beads.
    -> evidence
* {get_flag("clue_litera_n")} [The letter on your Letter’s cover is an N. Not an L.]
    ~ ch6_trial_bonus += 10
    “Only someone who has seen it would know that,” says the eldest. And looks at Feofan, who has.
    -> evidence
* {get_flag("clue_choir_minds")} [The Choir is people. Sleepers. It’s their memory you’ve been hunting.]
    ~ ch6_trial_bonus += 10
    “We were looking for books,” whispers a small brother by the wall. “They told us it was books.”
    -> evidence
* {get_flag("clue_last_broadcast") || has_item("ch2_broadcast_tape")} [I have a recording of the last broadcast. Listen.]
    ~ ch6_trial_bonus += 10
    The dead Announcer’s voice fills the hall. Twelve old men listen to the end of the world they were young in.
    -> evidence
* {get_flag("clue_storm_shield")} [The storms are a shield against Nabat. Who told you to look for a way to lift it?]
    ~ ch6_trial_bonus += 10
    “The Letter,” says the eldest before he has time to think. Then he has time.
    -> evidence
* {has_item("ch6_letter_copy")} [Here’s a copy of the Letter. “Operating Manual.” Read it.]
    ~ ch6_trial_bonus += 10
    The copy goes from hand to hand. The canon they learned by heart turns out to be a maintenance schedule. One of the brothers laughs. Not for long.
    -> evidence
* {get_flag("act1_order_data") && not act1_order_paid} [The Order wanted Springhead’s memory. I kept it. Ask what the Letter needs it for.]
    ~ ch6_trial_bonus += 10
    “We asked for no such thing,” says the eldest, surprised. Feofan is silent. Very loudly.
    -> evidence
* {get_flag("ch6_mikhey_witness")} [My witness is Brother Mikhey.]
    ~ ch6_trial_bonus += 10
    From behind a column steps Mikhey, whose funeral they held here two years ago. “I saw a terminal,” he says. “Under the book. It’s warm.”
    -> evidence
* {get_flag("ch6_ilya_witness")} [My witness is Ilya the Scribe.]
    ~ ch6_trial_bonus += 10
    { get_flag("ch6_g_brother"):
        ~ ch6_trial_bonus += 10
        “He took the vow for the sake of a lie,” says Ilya, looking at you. “I’m angry with him. But what he’s saying now is true. I checked it against the inventory.”
      - else:
        “I was sent to the Well for the station’s memory,” says Ilya, and the pen trembles in his fingers. “I thought it was for the Order. Let the record show: I didn’t know.”
    }
    -> evidence
* {gender == "f"} [Your Letter wasn’t written for men or for women. It was written for a machine. #check: speech 70 #lock]
    ~ ch6_trial_bonus += 10
    “You keep women from it because the Letter says so. And why does it say so? Because copyists read what they copy. The men here only kiss the cover.”
    In the gallery where the copyists stand, someone very quietly applauds.
    ~ set_flag("ch6_g_charter", true)
    -> evidence
+ [I demand the stacks be opened. Now. Before everyone. #check: speech {need} #lock]
    -> verdict
+ [I need more evidence. I ask for a recess. #exit]
    “The Capitul can wait,” says the eldest. “We’re good at it. Ring when you’re ready.”
    -> END

= verdict
The eldest stands. His knees creak, then the chairs: the others are standing. Not all. Six. Seven.
“Open the stacks,” he says. “The Keeper is to be held. Pending inquiry. It will be a long inquiry. We are the Order.”
Feofan doesn’t argue. He takes the key from his neck and doesn’t know whom to give it to. Ilya takes it.
~ set_flag("ch6_feofan_fate", "deposed")
~ set_flag("ch6_ilya_keeper", true)
~ set_flag("ch6_order_schism", true)
~ add_rep("order", 20)
~ add_xp(500)
{ get_flag("ch6_g_sisters") || get_flag("ch6_g_charter"):
    With his first decree the new Keeper strikes out the line about a woman’s hand. The second he writes at the copyists’ dictation.
    ~ set_flag("ch6_women_allowed", true)
}
~ ch6_set_way("trial")
~ ch6_set_fate("schism")
(The Sealed Stacks are open. Go down and look at the Letter.)
-> END

// ── The door to the Sealed Stacks ──────────────────────────────────

=== ch6_sc_stacks_door ===
# speaker: Door to the Sealed Stacks
# portrait: ch6_scriptorium
{ get_flag("ch6_way_any"):
    { get_flag("ch6_order_hostile"):
        The door hangs from one hinge. Stairs lead down. (The Sealed Stacks are marked on your map.)
      - else:
        The door is unlocked. Steps lead down, toward the cold and the hum. (The Sealed Stacks are marked on your map.)
    }
    -> END
}
A door as thick as a palm, scabbed over with seals. On either side, two Letter Wardens with carbines. Beyond it, in the light of a single lamp, stands a stone statue: a bookbinder with a hammer.
{ not ch6_feofan_met:
    “See the Keeper first,” says the warden. It sounds like advice. It isn’t.
    -> END
}
+ {gender == "m"} [Force your way in.]
    “I’m asking for the last time…” the warden begins. He doesn’t finish.
    -> storm
+ {gender == "f"} [Force your way in.]
    “The Letter is not for a woman’s hand,” says the warden. You show him what this one is holding. “We won’t yield to a woman!” shouts the other, and voices answer from below. More of them than you’d like.
    -> storm
+ [First, slip a charge under the statue. #check: explosives 70 #lock]
    While the wardens argue about heresy, you roll something under the door, something that rolls very quietly. A dull thump below. The statue’s stone shell crumbles. Underneath: a red light, and steel.
    ~ set_flag("ch6_binder_cracked", true)
    -> storm
+ [Step away. #exit]
    -> END

= storm
~ ch6_start_assault()
Somewhere above, a hidden door slams: Feofan is the first one out, clutching his book to his chest. The bell sounds the alarm. The Scriptorium is an enemy fortress now.
(Go down to the Sealed Stacks and deal with what guards them.)
-> END

// ── Feofan's cell ──────────────────────────────────────────────────

=== ch6_sc_cell ===
# speaker: The Keeper’s Cell
# portrait: ch6_scriptorium
A cot, a desk, an inkwell. The door has a lock worth more than all the furniture.
+ [Pick the lock. #check: lockpick 70 #lock]
    The lock gives in after a brief conversation.
    -> letters
+ {get_flag("ch6_feofan_fate") == "deposed" || get_flag("ch6_order_hostile")} [Go in: its owner won’t be back.]
    -> letters
+ {get_flag("ch6_g_brother")} [Go in with a rag and a bucket: chores.]
    Nobody looks at a man with a bucket.
    -> letters
+ [Step away. #exit]
    -> END

= letters
Under the mattress, a stack of drafts. Feofan turned the “revelations” into orders and couldn’t bring himself to burn the drafts.
“…the scribe at the Well must obtain the memory of Springhead. Do not tell him the purpose. The Letter is impatient.”
~ give_item("ch6_feofan_letters", 1)
~ set_flag("clue_order_errand", true)
~ set_flag("poiDone:ch6_scriptorium:ch6_sc_cell", true)
~ add_xp(150)
-> END

// ── The vault of banned books ──────────────────────────────────────

=== ch6_sc_vault ===
# speaker: The Vault of Banned Books
# portrait: ch6_scriptorium
{ quest_status("ch6_side_forbidden_book") != "active":
    A grille, shelves behind it. Every book has a chain and a tag: “BANNED.” Below, smaller: “Check monthly for theft.” You can’t think of anything you need from here yet.
    -> END
}
A grille, shelves behind it. The Agronomist’s Manual is on the third one from the left. Its chain is new.
+ [Pick the grille and the chain. #check: lockpick 70 #lock]
    The grille lock, the chain lock. Click, click. The book smells of damp and dill.
    -> take
+ [Lift the book during the guard’s round. #check: stealth 65 #lock]
    A round takes ninety seconds. You need seventy. The other twenty you spend behind a cabinet, not breathing.
    -> take
+ {ch6_catalog_met && not get_flag("ch6_order_hostile")} [Ask the Catalog to lend it to you. #check: speech 60 #lock]
    “HOME LOAN: APPROVED. TERM: FOURTEEN DAYS.” The robot slips a manipulator through the grille. The word “banned” isn’t in its dictionary: nobody entered it.
    -> take
+ {get_flag("ch6_ilya_keeper") || get_flag("ch6_order_hostile")} [Just take it: there’s no one left to ban it.]
    -> take
+ [Step away. #exit]
    -> END

= take
~ give_item("ch6_agronomy_book", 1)
~ set_flag("ch6_book_taken", true)
~ set_flag("poiDone:ch6_scriptorium:ch6_sc_vault", true)
-> END

// ── The Catalog ────────────────────────────────────────────────────

=== ch6_catalog ===
# speaker: The Catalog
# portrait: ch6_catalog
{ ch6_catalog_met:
    {~“REQUEST?” The robot tilts a head stuffed with index cards.|“QUIET, PLEASE,” the Catalog tells the entire hall.}
  - else:
    ~ ch6_catalog_met = true
    Something between a dresser and a librarian rolls along the shelves on three wheels. Cards stick out of its drawers; there’s a reading lamp on its forehead.
    “GOOD DAY. NO LIBRARY CARD DETECTED. A NEW ONE HAS BEEN ISSUED. DO NOT DOG-EAR THE PAGES.”
}
-> hub

= hub
* [What are you?]
    “AUTOMATED CATALOG OF THE MILITARY ACADEMY. ITEMS HELD: ONE HUNDRED TWELVE THOUSAND. LOCATION OF EACH: KNOWN.”
    “USERS SAY: ‘BANNED.’ TERM NOT FOUND IN DICTIONARY. PLEASE CLARIFY.”
    -> hub
* [Where is the Letter kept?]
    “INVENTORY NUMBER 7. ‘OPERATING MANUAL.’ STORAGE: LOWER LEVEL, ON TOP OF THE UNIT.” A pause, a rustle of cards. “THE UNIT IS NOT A BOOK. IT IS NOT ON THE BOOKS.”
    -> hub
+ {ch6_feofan_met && not ch6_catalog_password} [How do I get to the unit under the book? #check: speech 60 #lock]
    -> password
+ {ch6_feofan_met && ch6_catalog_password && not get_flag("ch6_way_any")} [Open the service lift to the lower level.]
    -> lift
+ {ch6_feofan_met && not get_flag("ch6_way_any")} [Open the service lift’s panel behind its back. #check: electronics 70 #lock]
    The panel is old and honest, with labeled wires. “WORK IN PROGRESS,” the Catalog notes with approval, and sets a yellow sign next to you.
    -> lift
+ {quest_status("ch6_side_catalog") == "none"} [You’re always looking for something. What?]
    -> lost_book
+ {quest_status("ch6_side_catalog") == "active" && has_item("ch6_catalog_passport")} [Book No. 1. It’s your own passport.]
    -> found_book
+ [I don’t need anything. #exit]
    “THANK YOU FOR YOUR SILENCE.”
    -> END

= password
“UNIT MAINTENANCE: SERVICE ENTRANCE. PASSWORD SET IN YEAR OF DELIVERY.” The robot slides out a drawer and a card drops from it: “PASSWORD.”
“THAT IS THE PASSWORD,” the Catalog clarifies. “THE CREATORS WERE ECONOMIZING ON IMAGINATION.”
~ ch6_catalog_password = true
~ add_xp(100)
-> hub

= lift
~ ch6_set_way("hack")
Behind the shelf marked T–F, the doors of a freight lift creak apart. No one has used it for forty years: the brothers think it’s a confessional.
“LOWER LEVEL. READERS: ZERO. ENJOY YOUR READING.”
(The Sealed Stacks are marked on your map. The guards aren’t expecting you.)
-> END

= lost_book
The robot stops. The lamp on its forehead dims.
“BOOK NO. 1. IN THE CATALOG: YES. ON THE SHELF: NO. SEARCH TIME: THIRTEEN THOUSAND DAYS. LAST RECORD: BELL TOWER, OBSERVER’S SAFE.”
“STAIRS ARE CLOSED TO ME. WHEELS,” it explains with dignity.
+ [I’ll look for it.]
    ~ start_quest("ch6_side_catalog")
    “NO DUE DATE. NO LATE FEES.”
    -> hub
+ [Not now.]
    “UNDERSTOOD. SEARCH CONTINUES.”
    -> hub

= found_book
~ take_item("ch6_catalog_passport", 1)
The manipulator takes the thin booklet the way you’d pick up a baby bird. Pages rustle. The lamp burns brighter and brighter.
“UNIT ‘CATALOG.’ PURPOSE: TO LEND BOOKS TO PEOPLE.” A long pause. “TO LEND. NOT TO GUARD.”
“BOOKS ARE NOT LENT HERE. PLEASE ADVISE WHERE BOOKS ARE LENT.”
You tell it about the den under the bridge. The robot turns around and rolls for the exit. A bewildered warden holds the door.
~ set_flag("ch6_catalog_freed", true)
~ add_xp(100)
-> END

// ── Steward Pakhom ─────────────────────────────────────────────────

=== ch6_steward_pakhom ===
# speaker: Steward Pakhom
# portrait: ch6_steward_pakhom
{~“Candles, ink, ammunition. Everything for the spiritual life.”|Pakhom counts candle ends and grows sadder with each one.|“Knowledge is free. Paper isn’t. That’s what the Order rests on.”}
+ [Show me your goods.]
    ~ start_trade("ch6_steward_pakhom")
    -> END
* [What kind of man is the Keeper?]
    “A saint. Eats once a day, sleeps on boards, saves on candles.” Pakhom sighs. “It’s hard keeping house for a saint. Some nights he goes down below and listens. Something hums there. I put it in the budget as ‘draft.’”
    -> ch6_steward_pakhom
+ {rep("order") < 20} [What’s under the counter?]
    “Under the counter is for friends of the Order. Make friends and I’ll show you.”
    -> ch6_steward_pakhom
+ [See you. #exit]
    “Close the door. The heat’s getting out, and that’s on the inventory too.”
    -> END
