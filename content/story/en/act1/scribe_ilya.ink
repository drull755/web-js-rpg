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
        {~Ilya sets down his pen. “Ah, a friend of the Order. For you I am prepared to put the inventory aside. How can I help?”|“You I will see without a queue. There is no queue, admittedly, but I wanted you to know.”}
      - else:
        {~Ilya doesn’t raise his head from the scroll. “State your request, and I’ll tell you whether the Order has an answer to it.”|“Please be brief and keep to the point. I write everything down, and ink is expensive these days.”}
    }
  - else:
    ~ ilya_met = true
    At a desk made from a door laid across two barrels sits a young man in a gray robe with the letter L embroidered on it. Before him: a stack of closely written paper and an ink bottle he shields from the dust with his palm.
    “I am Ilya the Scribe, and I represent the Order of the Letter here. My task is to keep an inventory of everything the people of the Well know and remember. So far it’s a short inventory.”
}
{ get_flag("act1_done") && act1_promised_order && not act1_order_paid && not ilya_scorned:
    -> broken_promise
}
-> hub

= hub
* [What does the Order do?]
    “The Order keeps the knowledge that’s left from before the war: books, schematics, frequencies, formulas. We find it, copy it out, and put it where nobody will burn it for kindling.”
    “Knowledge is a lot like water. If everyone scoops it up without counting, by spring there’s only mud left in the well. So we turn no one away, but we do ration it.”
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
    “You’re not keeping me, you’re distracting me. Those are different things, and they go on different lines of the inventory.” He bends over the paper again.
    -> END

= rodnik
~ ilya_told_rodnik = true
~ set_flag("reveal_order_archive", true)
For the first time Ilya looks up at you. The interest in his eyes is real, and that’s more unsettling than any contempt.
“What you call the Voice is item seven-forty in our inventory. The full title is ‘Springhead alert and water supply station. Purpose: reception of evacuees.’”
“Before the war they built stations like that in case of a great disaster, to call people into shelter. The disaster, as you see, arrived, and then it passed. But nobody ever notified the station, so it goes on calling people and taking them in.”
“The detailed schematic of the station is in our archive, west of here, and I’ll mark it on your map. Tell the keeper I sent you. If he’s awake, that is. He usually isn’t.”
“One thing I do remember for certain: they laid a water main running south from the station. The inventory doesn’t say where it ends, and that has annoyed me for a long time.”
-> hub

= pipe_guess
~ clue_archive_pipe = true
~ add_xp(40)
You unfold the map in your head. Twelve kilometers southwest of the bunker. Wasteland, a gully… and the only clean source within two days’ walk.
Ilya watches your face and slowly puts down his pen.
“I can see what you’re thinking. It’s an interesting thought, and a very unpleasant one for this settlement. I’ll write it down and put the page under seal, so that nobody reads it before its time.”
-> hub

= card
{ rep("order") >= 20:
    -> card_trusted
}
“You’re asking for a keycard.” Ilya steeples his fingers. “The Order does have a service card that fits the Springhead-series stations. But there is only one, it’s listed in the inventory, and it lies in a case under lock, so I can’t simply hand it over.”
* [The Voice threatens the Order too. Whoever enters Springhead first gets to write down what’s there. #check: speech 55 #lock]
    “You mean that if we don’t go in there, the Rust will, and they’ll drag it all off to their market.” He winces like he’s bitten something sour. “It’s unpleasant to hear, but your logic is sound.”
    -> give_card
* {act1_clues() >= 3} [I know more about the Voice than the Order does. I’ll share, in exchange for the card.]
    You tell him about the relay, the batteries, the pipe. Ilya writes so fast the ink spatters.
    ~ add_rep("order", 5)
    -> give_card
+ [What does the Order want for the card?]
    “The Order wants everything stored in the station’s memory: the logs, the schematics, the lists of people admitted. You bring it to us before you bring it to anyone else, and you hold nothing back.”
    ++ [Deal. The station’s memory goes to the Order.]
        ~ act1_promised_order = true
        “Then I’ll make a note of your promise.” And he really does. “The Order remembers every promise it’s been given. The broken ones it remembers especially well.”
        -> give_card
    ++ [We’ll see what’s there.]
        “Then the card will wait and see as well, from inside its case. I won’t issue it without a promise.” He rests his palm on the desk drawer.
        -> hub
+ [I’ll think about it.]
    -> hub

= card_trusted
“For a friend of the Order I suppose I can make an exception. This is the service card for the Springhead stations, and it’s the only one in the whole inventory, so I’ll need you to sign for it.”
-> give_card

= give_card
~ give_item("bunker_keycard", 1)
~ set_flag("act1_card_order", true)
A plastic card with a worn-off label and a stranger’s photo appears from the drawer. Ilya marks the inventory: “Issued to bearer.”
“Please return the card when you’re done with it. We both know, of course, that you won’t, but the rules oblige me to ask.”
-> hub

= data
{ act1_promised_order:
    Ilya takes the dusty drive with both hands, like a relic.
    “You promised us the station’s memory, and you’ve brought it. The Order will remember this, and in the good way. We do have a good way, it just doesn’t get much use.”
    ~ add_rep("order", 15)
    ~ add_xp(100)
  - else:
    “You promised me nothing, you’re asking for nothing, and you simply brought it here?” Ilya squints suspiciously, then counts out tokens. “The Order pays for knowledge. It pays stingily, but it always pays.”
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
“You took a card from me and promised me the station’s memory for it. I’m still waiting, and your promise is on record.” He turns the page toward you: next to your name is a neat check mark and the word “debtor.”
-> hub
