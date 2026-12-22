// Act 1. Ilya the Scribe: Order of the Letter (order). The keycard route through the Order: trust, eloquence,
// or promising the Order the bunker's memory. Clue: the Springhead to the Well pipe schematic in the archive.

VAR ilya_met = false
VAR ilya_told_rodnik = false
VAR act1_promised_order = false   // promised the Order the station's data
VAR act1_order_paid = false       // the Order got the data (or bought it)
VAR ilya_scorned = false          // promise broken, the Order remembers

=== scribe_ilya ===
# speaker: Ilya the Scribe
# portrait: scribe_ilya
{ get_flag("ch7_done"):
    -> ch8_line_ilya ->
}
// Chapter 6: the invitation to the Scriptorium (once); after that Ilya lives there, knot ch6_ilya.
{ get_flag("ch5_done") && not get_flag("ch6_ilya_invited"):
    -> ch6_ilya.invite
}
{ ilya_met:
    { rep("order") >= 20:
        {~Ilya sets down his pen. “Ah, a friend of the Order. How can I help?”|“For you, no waiting. I’m listening.”}
      - else:
        {~Ilya doesn’t raise his head from the scroll. “Request?”|“Keep it short. Ink is expensive.”}
    }
  - else:
    ~ ilya_met = true
    At a desk made from a door laid across two barrels sits a young man in a gray robe with the letter L embroidered on it. Before him: a stack of closely written paper and an ink bottle he shields from the dust with his palm.
    “Ilya the Scribe, Order of the Letter. I keep the inventory of everything the Well knows. It’s a short inventory.”
}
{ get_flag("act1_done") && act1_promised_order && not act1_order_paid && not ilya_scorned:
    -> broken_promise
}
-> hub

= hub
* [What does the Order do?]
    “We keep knowledge. Prewar books, schematics, frequencies, formulas.”
    “Knowledge is like water. Let everyone scoop it up uncounted, and by spring there’s only mud. So we ration it.”
    -> hub
+ {quest_status("main_01_signal") != "none" && not ilya_told_rodnik} [What does the Order know about the Voice?]
    -> rodnik
* {ilya_told_rodnik && attr("int") >= 7} [A pipe running south… What lies south of Springhead?]
    -> pipe_guess
+ {quest_status("main_02_bunker") == "active" && not has_item("bunker_keycard") && not get_flag("act1_door_hacked")} [I need the keycard for Springhead.]
    -> card
+ {get_flag("act1_order_data") && not act1_order_paid} [I have the Springhead station’s memory.]
    -> data
+ [I won’t keep you. #exit]
    “You’re not keeping me. You’re distracting me. Those are different things.” He bends over the paper again.
    -> END

= rodnik
~ ilya_told_rodnik = true
~ set_flag("reveal_order_archive", true)
For the first time Ilya looks up at you. The interest in his eyes is real, and that’s more unsettling than any contempt.
“The Voice. In our inventory it’s number seven-forty. ‘Springhead alert and water supply station. Purpose: reception of evacuees.’”
“Before the war they built these in case of disaster. Disaster, as you see, arrived. Then it passed. Nobody notified the station, so it’s still receiving.”
“The detailed schematic is in our archive, west of here. I’ll mark it on your map. Tell the keeper I sent you. If he’s awake. He usually isn’t.”
“One thing I remember for certain: a water main ran south from the station. Where to, the inventory doesn’t say.”
-> hub

= pipe_guess
~ clue_archive_pipe = true
~ add_xp(40)
You unfold the map in your head. Twelve kilometers southwest of the bunker. Wasteland, a gully… and the only clean source within two days’ walk.
Ilya watches your face and slowly puts down his pen.
“An interesting thought. An unpleasant one. I’ll write it down. Under seal.”
-> hub

= card
{ rep("order") >= 20:
    -> card_trusted
}
“The keycard.” Ilya steeples his fingers. “The Order holds a service card for the Springhead-series stations. One. In the inventory, in a case, under lock.”
* [The Voice threatens the Order too. Whoever enters Springhead first gets to write down what’s there. #check: speech 55 #lock]
    “You mean if not us, then the Rust.” He winces like he’s bitten something sour. “Unpleasant, but logical.”
    -> give_card
* {act1_clues() >= 3} [I know more about the Voice than the Order does. I’ll share, in exchange for the card.]
    You tell him about the relay, the batteries, the pipe. Ilya writes so fast the ink spatters.
    ~ add_rep("order", 5)
    -> give_card
+ [What does the Order want for the card?]
    “Everything stored in the station’s memory. Logs, schematics, lists of those admitted. To us. First. All of it.”
    ++ [Deal. The station’s memory goes to the Order.]
        ~ act1_promised_order = true
        “Noted.” And he really does note it. “The Order remembers promises. Especially the broken ones.”
        -> give_card
    ++ [We’ll see what’s there.]
        “Then the card will see about leaving this drawer.” He rests his palm on it.
        -> hub
+ [I’ll think about it.]
    -> hub

= card_trusted
“For a friend of the Order… The Springhead station service card. The only one in the inventory. Sign here.”
-> give_card

= give_card
~ give_item("bunker_keycard", 1)
~ set_flag("act1_card_order", true)
A plastic card with a worn-off label and a stranger’s photo appears from the drawer. Ilya marks the inventory: ‘Issued.’
“Return it when you’re done. Of course, we both know you won’t. But I’m obliged to say it.”
-> hub

= data
{ act1_promised_order:
    Ilya takes the dusty drive with both hands, like a relic.
    “Promise kept. The Order will remember this. In the good way. That happens too.”
    ~ add_rep("order", 15)
    ~ add_xp(100)
  - else:
    “No promises, no conditions, you just brought it?” Ilya squints suspiciously, then counts out tokens. “The Order pays for knowledge. Stingily, but it pays.”
    ~ give_money(120)
    ~ add_rep("order", 10)
}
~ act1_order_paid = true
~ set_flag("act1_order_got_data", true)
-> hub

= broken_promise
~ ilya_scorned = true
~ add_rep("order", -10)
Ilya greets you without looking up from the paper.
“The station’s memory. You promised. I wrote it down.” He turns the page toward you: next to your name is a neat check mark and the word ‘debtor.’
-> hub
