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
    {~Ilya writes without raising his head, but the pen freezes when you come up.|“Go ahead. I’ve already made a mistake in line three.”}
    -> hub
}
~ ch6_ilya_met = true
{ get_flag("ch6_order_hostile"):
    Ilya sits on a crate of leaflets looking at his clean hands. Without ink they seem to belong to someone else.
    “I left. In the robe. I believe that’s called heresy. Or Tuesday. Nobody writes down the days here.”
  - else:
    In the Scriptorium Ilya looks younger than he did at the Well: here he’s a student again. He has a desk of his own, a real one, no barrels.
    “I hoped you’d come. And I hoped you wouldn’t. I recorded both options.”
}
{ ilya_scorned && not ch6_ilya_forgave:
    “One more thing. You owe me the station’s memory. I wrote it down. Remember?”
}
~ set_flag("reveal_ch6_readers_den", true)
-> doubts

= invite
~ set_flag("ch6_ilya_invited", true)
{ quest_status("ch6_main_letter") == "none":
    ~ start_quest("ch6_main_letter")
}
Ilya is packing papers into a travel case. The door he used as a desk is just a door again.
“I’m being recalled to the Scriptorium. And so are you. The High Keeper invites you in person. In forty years he hasn’t invited anyone. I checked.”
{ get_flag("ch2_voice_answer") == "trust":
    “He writes: ‘one last chance to come to your senses.’ I wouldn’t take offense. He’s like that with everyone.”
  - else:
    “He writes: ‘an alliance against the Voice.’ He doesn’t say what he wants from you. That tells us something too.”
}
“The City of the Letter is to the northwest, beyond Dead Air. I’ll set out first. See you there.”
-> END

= doubts
“He wants your key frequency. ‘For study.’ I’ve been keeping inventories for twelve years. Do you know how many things taken for study have come back to the shelf? I do. None.”
“And another thing: there’s a hum in the Sealed Stacks. Books don’t hum.”
He lowers his voice. “There are people living under the bridge. We call them heretics. Their leader is Nina. I marked the place on your map. I did no such thing.”
-> hub

= hub
* {ilya_scorned && not ch6_ilya_forgave && get_flag("act1_order_data") && not act1_order_paid} [Here’s Springhead’s memory. You wrote it down, so I brought it.]
    ~ ch6_ilya_forgave = true
    ~ ilya_scorned = false
    ~ act1_order_paid = true
    ~ add_rep("order", 10)
    Ilya takes the drive, finds the line “debtor” in the inventory, and neatly crosses it out. With a ruler.
    “I won’t send this up. Not until I know who’s really up there.”
    -> hub
* {ilya_scorned && not ch6_ilya_forgave} [I broke my word. Write that down too. #check: speech 60 #lock]
    ~ ch6_ilya_forgave = true
    ~ ilya_scorned = false
    “I’m writing: ‘admits it.’ You know, in twelve years that’s a first.” He blows on the ink. “The debt is forgiven. The record stays.”
    -> hub
+ {has_item("ch6_feofan_letters") && not ch6_ilya_told_errand} [Read this. It’s about you.]
    -> errand
+ {get_flag("ch6_g_brother") && not get_flag("ch6_ilya_brother_talk")} [You won’t look at me.]
    ~ set_flag("ch6_ilya_brother_talk", true)
    “You took the vow for the sake of a lie. I took mine for the sake of the truth. It seems we both had the wrong building.”
    “But if it comes to a trial, call me. People believe an angry witness more.”
    ~ set_flag("ch6_ilya_witness", true)
    -> hub
+ {not get_flag("ch6_order_hostile") && not has_item("ch6_capitul_seal") && not ch6_trial_called && not get_flag("ch6_way_trial")} [How does one put a Keeper on trial?]
    -> trial_advice
+ {get_flag("clue_nabat_alive") && not get_flag("ch6_ilya_knows")} [I’ve seen the Letter. It’s a machine.]
    ~ set_flag("ch6_ilya_knows", true)
    ~ set_flag("ch6_ilya_witness", true)
    The pen snaps. Ilya looks at the pieces, then lays them exactly parallel to the edge of the desk.
    “An operating manual. I’ve known the canon by heart since I was nine. ‘Check power.’ I thought it was about the spirit.”
    “If you convene the Capitul, I’ll say it. Aloud. Before everyone. I’m scared, but I’ve already written down that I will.”
    -> hub
+ [Take care of yourself. #exit]
    “I’m a copyist. Nothing in my life is more dangerous than paper. Or wasn’t.”
    -> END

= errand
~ ch6_ilya_told_errand = true
~ set_flag("ch6_ilya_witness", true)
Ilya reads the letter once. Once is enough.
“‘Do not tell him the purpose.’” He puts the letter down and wipes his hands on his robe, though they’re dry. “I asked you for the station’s memory. I thought I was saving it. And they just lowered me into the Well like a bucket.”
“I’m ashamed. And I’m angry. I don’t know which column that goes in.”
~ add_xp(100)
-> hub

= trial_advice
“The Capitul. Twelve elders. They can remove a Keeper if the charge holds up. You’ll have to ring the bell and bring evidence. The more the better: old men believe in paper.”
{ ilya_scorned && not ch6_ilya_forgave:
    “I have the seal to summon them. But I have you down as a debtor. Debtors aren’t issued seals.”
    -> hub
}
{ rep("order") >= 20 || get_flag("ch6_ilya_witness"):
    He takes a heavy bronze disc from his sleeve. “The Capitul seal. The scribe is supposed to keep it. No one remembers why. I think I’ve worked it out.”
    ~ give_item("ch6_capitul_seal", 1)
    ~ set_flag("ch6_ilya_witness", true)
    -> hub
}
“I have the seal. But to the Order you’re still nobody. Show me something worth the risk. Paper. With a signature.”
(Order reputation of 20 or more, or the letters from the Keeper’s cell.)
-> hub

= after
{ get_flag("ch6_ilya_keeper"):
    Ilya sits at Feofan’s lectern on a pile of books: the lectern was built for a different height.
    { get_flag("clue_silence_ordered"):
        “For forty years we searched for a key for those who would have burned us. I ordered that carved above the entrance. The brothers are arguing about the typeface.”
      - else:
        “We opened a reading room. On Tuesdays. Yesterday three people came, one of them to get warm. I wrote down: three.”
    }
    { get_flag("ch6_women_allowed"):
        “The copyists have already found forty errors in the canon. Feofan copied it out himself. He’s asked to be shown every one.”
    }
    “If it comes to war, the Order will come. We’re poor shots. But there are many of us, and we know how to stand in line.”
    -> END
}
{ get_flag("ch6_order_fate"):
  - "purged": “The Scriptorium is empty now. The books are intact. I go there at night and check them. Someone has to.”
  - "readers": Ilya holds a leaflet by two fingers. “There’s a typo in line four. Nina said: let it be. People read it typo and all. I didn’t sleep that night. I think she’s right.”
  - "puppet": “The Keeper is happy. The whole Order is happy. But I’ve read the reception log. You gave them the key.” He isn’t asking. He’s already written it down.
  - else: “The Letter has gone silent. The brothers say it’s angry. I’m the only one who knows it’s simply switched off. It’s a hard thing to know alone. How do you do it?”
}
{ get_flag("clue_silence_ordered"):
    “For forty years we searched for a key for those who would have burned us.”
}
-> END
