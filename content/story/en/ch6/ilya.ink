// Chapter 6. Ilya the Scribe: the invitation (still at the Well), doubts, the Capitul seal, witness, aftermath.
// Entered from scribe_ilya (act1/scribe_ilya.ink) once ch5_done is set.

VAR ch6_ilya_met = false
VAR ch6_ilya_forgave = false       // the act 1 grudge (ilya_scorned) is settled
VAR ch6_ilya_told_errand = false

=== ch6_ilya ===
# speaker: Ilya the Scribe
# portrait: scribe_ilya
{ get_flag("ch7_done"):
    -> ch8_line_ilya ->
}
{ get_flag("ch6_order_fate") != 0 && get_flag("clue_nabat_alive"):
    -> after
}
{ ch6_ilya_met:
    {~Ilya writes without raising his head, but the pen freezes when you come up. “I’m listening. Let me just put in the full stop, or I’ll never remember where I left off.”|“Go ahead, you’re not disturbing me. I’ve already made a mistake in line three, so the whole sheet has to be done again.”}
    -> hub
}
~ ch6_ilya_met = true
{ get_flag("ch6_order_hostile"):
    Ilya sits on a crate of leaflets looking at his clean hands. Without ink they seem to belong to someone else.
    “I walked out of the Order in my robe, without even taking my inkwell. The Charter calls that heresy, and I believe it happened on a Tuesday. I can’t be more exact: nobody here among the Readers writes down the days.”
  - else:
    In the Scriptorium Ilya looks younger than he did at the Well: here he’s a student again. He has a desk of his own, a real one, no barrels.
    “I hoped you’d come, because I have no one here to ask for advice. And I hoped you wouldn’t, because you’d have been safer. I recorded both options.”
}
{ ilya_scorned && not ch6_ilya_forgave:
    “And one more thing, since you’re here. You promised the Order the memory of Springhead station and never handed it over. I wrote that down at the time, and the entry is still there.”
}
~ set_flag("reveal_ch6_readers_den", true)
-> doubts

= invite
~ set_flag("ch6_ilya_invited", true)
{ quest_status("ch6_main_letter") == "none":
    ~ start_quest("ch6_main_letter")
}
Ilya is packing papers into a travel case. The door he used as a desk is just a door again.
“I’m being recalled from the Well to the Scriptorium, the Order’s mother house. You’re wanted there too: High Keeper Feofan wishes to speak with you in person. In forty years he hasn’t invited anyone. I checked the log.”
{ get_flag("ch2_voice_answer") == "trust":
    “He knows you trusted the Voice, and he writes: ‘one last chance to come to your senses.’ I wouldn’t take offense. He writes that way to everyone, even the man who sells us candles.”
  - else:
    “He offers you ‘an alliance against the Voice.’ What he wants from you in return, he doesn’t say. I’d make a separate note of that: when the Keeper leaves something out, that tells us something too.”
}
“The Scriptorium stands in the City of the Letter, to the northwest, beyond Dead Air. I’ll set out first, since I have crates to sign over. You’ll find me there, and please, talk to me before you promise him anything.”
-> END

= doubts
“The Keeper wants your key frequency to the Choir, supposedly for study. I’ve kept inventories for twelve years, and I know how many things taken for study have come back to the shelf. None.”
“And beneath us, in the Sealed Stacks, where no one but him may enter, something hums at night. Books, you know, don’t hum.”
He lowers his voice. “There are people living under the bridge whom we call heretics. Their leader, Nina, knows more about the stacks than I do. I’ve marked the place on your map. If anyone asks, I did no such thing.”
-> hub

= hub
* {ilya_scorned && not ch6_ilya_forgave && get_flag("act1_order_data") && not act1_order_paid} [Here’s Springhead’s memory. You wrote it down, so I brought it.]
    ~ ch6_ilya_forgave = true
    ~ ilya_scorned = false
    ~ act1_order_paid = true
    ~ add_rep("order", 10)
    Ilya takes the drive, finds the line “debtor” in the inventory, and neatly crosses it out. With a ruler.
    “I won’t send this drive up. It can stay with me. First I want to know who up there really asked for the station’s memory, and what they want it for.”
    -> hub
* {ilya_scorned && not ch6_ilya_forgave} [I broke my word. Write that down too. #check: speech 60 #lock]
    ~ ch6_ilya_forgave = true
    ~ ilya_scorned = false
    “I’m writing: ‘broke a promise, admits it.’ You know, in twelve years you’re the first person who has asked me to put that down.” He blows on the ink. “The debt is forgiven. But the record stays, or what kind of inventory would this be?”
    -> hub
+ {has_item("ch6_feofan_letters") && not ch6_ilya_told_errand} [Read this. It’s about you.]
    -> errand
+ {get_flag("ch6_g_brother") && not get_flag("ch6_ilya_brother_talk")} [You won’t look at me.]
    ~ set_flag("ch6_ilya_brother_talk", true)
    “You took the vow of a Brother of the Letter for the sake of a lie: you needed to get downstairs. I took mine for the sake of the truth, and it seems there hasn’t been any here for forty years. So we both had the wrong building.”
    “I’m angry with you, and I won’t pretend otherwise. But if it comes to putting the Keeper on trial, call me as a witness. People believe an angry witness more than they believe a friend.”
    ~ set_flag("ch6_ilya_witness", true)
    -> hub
+ {not get_flag("ch6_order_hostile") && not has_item("ch6_capitul_seal") && not ch6_trial_called && not get_flag("ch6_way_trial")} [How does one put a Keeper on trial?]
    -> trial_advice
+ {get_flag("clue_nabat_alive") && not get_flag("ch6_ilya_knows")} [I’ve seen the Letter. It’s a machine.]
    ~ set_flag("ch6_ilya_knows", true)
    ~ set_flag("ch6_ilya_witness", true)
    The pen snaps. Ilya looks at the pieces, then lays them exactly parallel to the edge of the desk.
    “So it’s an operating manual. I’ve known the canon by heart since I was nine, and there’s a line in it: ‘check power.’ All my life I thought it meant the power of the spirit. And it meant the wiring.”
    “If you convene the Capitul, our twelve elders, I’ll tell them this aloud, with the Keeper in the room. I’m scared. But I’ve already written down that I will, and I don’t alter my records.”
    -> hub
+ [Take care of yourself. #exit]
    “What could happen to me? I’m a copyist. There’s never been anything in my life more dangerous than paper, and the worst it does is cut your finger. Until you arrived, at least.”
    -> END

= errand
~ ch6_ilya_told_errand = true
~ set_flag("ch6_ilya_witness", true)
Ilya reads the letter once. Once is enough.
“It says here: ‘Do not tell him the purpose.’ ‘Him’ is me.” He puts the letter down and wipes his hands on his robe, though they’re dry. “I asked you for the station’s memory, and I thought I was saving it for people. They’d simply lowered me into the Well like a bucket on a rope and waited for me to come up full.”
“I’m ashamed to face you, and I’m very angry with the Keeper. For twelve years I’ve been sorting everything into columns, and I don’t know which one this goes in.”
~ add_xp(100)
-> hub

= trial_advice
“Only the Capitul can try a Keeper: twelve elder brothers. If the charge holds up, they’ll remove him. To summon them you ring the bell in the hall, and then you lay out your evidence. Bring everything you can find: those old men trust paper more than people.”
{ ilya_scorned && not ch6_ilya_forgave:
    “I’m the one who keeps the seal, and no one may ring the bell without it. But I have you down as a debtor, and debtors aren’t issued seals. Let’s settle that business with the station’s memory first.”
    -> hub
}
{ rep("order") >= 20 || get_flag("ch6_ilya_witness"):
    He takes a heavy bronze disc from his sleeve. “This is the Capitul seal. No one may ring the bell without it. The scribe is supposed to keep it, and nobody remembers why anymore. I think I’ve worked it out: so there’d be someone to hand it to you.”
    ~ give_item("ch6_capitul_seal", 1)
    ~ set_flag("ch6_ilya_witness", true)
    -> hub
}
“I keep the seal that summons the Capitul. But to the Order you’re still nobody, and if I simply hand it over, they’ll throw us both out. Bring me something worth the risk: a paper with the Keeper’s signature. He keeps those in his cell.”
(Order reputation of 20 or more, or the letters from the Keeper’s cell.)
-> hub

= after
{ get_flag("ch6_ilya_keeper"):
    Ilya sits at Feofan’s lectern on a pile of books: the lectern was built for a different height.
    { get_flag("clue_silence_ordered"):
        “It was the military itself that ordered the Silence, and for forty years we hunted a key for its machine. We were working for the very people who would have burned us. I’ve had that carved above the entrance. The brothers agree with everything except the typeface. They’ve been arguing about that for two weeks.”
      - else:
        “We’ve opened a reading room, and on Tuesdays we let everyone in, no coupons. Yesterday three people came, though one of them only wanted to get warm. I wrote down three: he did take a book off the shelf, after all, so we wouldn’t throw him out.”
    }
    { get_flag("ch6_women_allowed"):
        “The women copyists are allowed at the canon now, and they’ve already found forty errors in it. Feofan copied it out with his own hand. I thought he’d be offended, but he’s asked to be shown every one.”
    }
    “If it comes to war with Nabat, the Order will come to your aid. You have my word as Keeper. We’re poor shots. But there are many of us, and we can hold a line for hours: we learned that queuing for candles.”
    -> END
}
{ get_flag("ch6_order_fate"):
  - "purged": “The Scriptorium has been empty since you were there, but the books are intact. I go at night and check the shelves against the inventory. There’s no one left to read them, but someone still has to check.”
  - "readers": Ilya holds a leaflet by two fingers. “There’s a typo in line four. I asked Nina to reprint the whole run, and she said to let it be, people will read it typo and all. I didn’t sleep that night. I think she’s right.”
  - "puppet": “The Keeper is happy, and the whole Order is happy with him. But I’ve read the reception log: you’re the one who gave him the Choir’s key frequency.” He isn’t asking. He’s already written it down.
  - else: “The Letter has gone silent, and the brothers have decided it’s angry with them. I’m the only one who knows it’s simply been cut off. It’s hard to walk among them and be the only one who knows. How do you manage it?”
}
{ get_flag("clue_silence_ordered"):
    “And it was the military itself that ordered the Silence, while for forty years we hunted a key for its machine. We were working for the very people who would have burned us. I’ve made a record of that too. I just don’t have anyone to show it to yet.”
}
-> END
