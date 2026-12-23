// Act 1. Elder Marta (settlers). Kind, tired, and the one who has fed the Voice batteries for twenty years.
// Hints before the twist: she quotes the end of the message (“and a doctor”), acid burns, the “don’t go there” bribe.
// Resolution of main_03_truth: expose, blackmail, or conspire (flag act1_choice).

VAR marta_met = false
VAR clue_marta_quote = false    // Marta quoted the end of a message nobody heard
VAR clue_marta_hands = false    // burns on her fingers: battery acid
VAR marta_bribe = ""            // "" | "took" | "refused"
VAR marta_leverage = false      // the player has something to press her with
VAR marta_confessed = false

=== elder_marta ===
# speaker: Elder Marta
# portrait: elder_marta
// Chapter 7: the letter “to the settlement by the well” (ch7/barracks.ink).
-> ch7_marta_letter ->
// Chapter 8: siege, return, home (ch8/well.ink).
{ get_flag("ch7_done"):
    -> ch8_marta
}
{ get_flag("act1_done"):
    -> after_act
}
{ marta_met:
    { rep("settlers") >= 30:
        {~Marta smiles at you like you’re one of her own. “Sit down by me and rest a while. The water came up cold and clean today, and that’s one good thing at least.”|“Ah, here comes our great hope. Sit down and tell me what an old woman can do for you.”}
      - else:
        {~Marta looks up from her ledger. “Go on, I’m listening. The books can wait. They’ve been waiting for me for twenty years.”|“If it’s about water, the ration hasn’t changed and I can’t give you more. If it’s about something else, let’s hear it.”}
    }
  - else:
    ~ marta_met = true
    An old woman in a faded jacket sits under the awning by the well frame, counting notches on a stick. Every notch is a bucket.
    “A new face. We haven’t had one of those in a while. I’m Marta, the elder, and I answer for the people here and for the water. There’s enough of it for exactly forty mouths, and yours makes forty-one, so the rule is simple: if you work, you drink.”
}
-> hub

= hub
* [Tell me about the Well.]
    “Our Well is the only clean source within two days’ walk. The water comes up from deep down, cold, with no aftertaste. It’s been flowing for forty years, and in all that time it hasn’t run dry once.”
    “Plenty of people have their eye on it. The Rust want to sell it, the Order wants to ‘preserve’ it, and we’d just like to drink it and go on living. We’re modest folk.”
    -> hub
* [What do you make of the Voice?]
    -> voice_opinion
* {check("per", 6)} [Your fingers are burned. How’d that happen?]
    ~ clue_marta_hands = true
    Marta tucks her hands into her sleeves. Quick, practiced.
    “That’s from lye. I make our soap with it. Without soap the whole place would be scratching inside a month, and Lena doesn’t have enough salve for everybody.”
    The burns are small, pinpoint, like from spatter. Lye can do that. So can battery acid.
    -> hub
+ {quest_status("main_01_signal") == "active"} [Vik asked me to fix the antenna on the tower.]
    “So Vik asked you.” She sighs. “He’s a good boy, and a clever one, but that clever head is in those headphones day and night. I’d rather he looked after the pump than went fishing for voices on the air.”
    “Go, then, since you promised him. But be careful up there. Scavengers have settled under the tower, and lately they’re not afraid of anything.”
    -> hub
* {quest_status("main_02_bunker") == "active"} [The signal’s coming from a bunker to the northeast.]
    -> bribe
+ {get_flag("act1_core_seen") && quest_status("main_03_truth") == "active" && not marta_confessed} [We need to talk about “Springhead.”]
    -> confront
+ {marta_confessed && quest_status("main_03_truth") == "active"} [About “Springhead.” I’ve decided.]
    -> decision
+ [I’ll be going. #exit]
    “Go on, if you must. And don’t waste water washing your face. The dust falls off on its own, sooner or later.”
    -> END

= voice_opinion
Marta stares down the well a long while, as if the answer were lying at the bottom.
“Don’t you listen to that Voice. Six of ours followed its signal and never came back, and the way I see it, they must be better off there. They’ve got a roof, water and a doctor now. What more does a person need?”
~ clue_marta_quote = true
“And we’re fine right here, where we belong. Aren’t we?”
-> hub

= bribe
Marta sets aside the notched stick.
“So it’s the bunker. Is that right.” The pause runs too long. “Listen to an old woman and don’t go there.”
“I’m not asking you to do it for nothing.” She pulls a rag bundle from under the ledger. Tokens clink inside. “There’s fifty here. Buy yourself some ammo and live a little longer. And leave the signal to Vik. Let him sit and listen to it, there’s no harm in that.”
* [Take the tokens.]
    ~ give_money(50)
    ~ marta_bribe = "took"
    ~ set_flag("act1_marta_bribe", true)
    “There’s a clever one. It’ll be quieter for everybody this way.” She pats your hand. Her fingers are cold as well water.
    The entry about the bunker is still there in your journal, though. And so is the bunker.
    -> hub
* [Why are you so scared of that place?]
    “I’m not scared, I’m just old. Those are two different things, though they’re easy to mix up from the outside.”
    “Six people from the Well went there, and I walked every one of them to the gate myself. Every one of them promised to come back and tell us what it was like. I’ve had enough of those goodbyes.”
    -> bribe_refuse
* [Keep it. I’m going.]
    -> bribe_refuse

= bribe_refuse
~ marta_bribe = "refused"
She puts the bundle away. Her face isn’t angry. Just tired.
“Do as you like, I won’t hold you here. But at least come back. There’s a line in my ledger for the ones who followed the signal, and I’d rather not have to add you to it.”
-> hub

= confront
~ marta_leverage = false
Marta doesn’t even look up. The notched stick goes still in her hand.
“You’ve been down there, under the hill. And you’ve seen all of it.”
It isn’t a question.
* {act1_clues() >= 2} [Lay out everything you’ve gathered.]
    ~ marta_leverage = true
    -> evidence
* {has_item("maintenance_log")} [Put the log from the tower in front of her.]
    ~ marta_leverage = true
    You set the log on the well frame. Marta knows it at once, by the stain on the cover she put there herself, long ago.
    “That ‘M.’ is me. I meant to leave it out, but my hand wrote it on its own. I’ve kept the books all my life, and every entry has to be signed.”
    -> confession
* [The terminal calls the operator “Well-1.” Only one person here decides everything. #check: speech 60 #lock]
    ~ marta_leverage = true
    “‘Well-1’ is my post.” Marta smiles bitterly. “In twenty years I haven’t heard it from anyone but that machine down there.”
    -> confession
* [Tell her about the pods and what the terminal said.]
    Marta listens without interrupting. When you finish, she’s quiet a long time.
    “The terminal doesn’t give any names. I could have kept my mouth shut, and maybe you’d never have guessed.”
    “But you’d have gone around the Well asking everybody, and then Vik would have started asking too, and he’s stubborn.” She sets the stick down. “All right. Better you hear it from me.”
    -> confession

= evidence
{ clue_marta_quote && vik_heard_full:
    “When I asked you about the Voice, you said, ‘A roof, water and a doctor.’ But nobody at the Well has ever heard the word ‘doctor,’ because the static eats the end of the message. And somehow you knew it.”
}
{ clue_marta_hands:
    “You’ve got burns on your fingers, and they’re not from lye like you told me. Battery acid leaves marks like that.”
}
{ clue_kos_batteries:
    “Every season Kos sells you two power cells for the pump. But the Well has a hand pump, and it doesn’t need batteries.”
}
{ clue_vik_dips:
    “Three times a year the Voice goes quiet for a couple of days. And every time, that’s right when you’ve gone off ‘to the far plots.’”
}
{ clue_archive_pipe:
    “There’s a schematic of the station in the Order’s archive. A pipe runs here all the way from Springhead, and it comes out in your well.”
}
{ clue_bunker_note:
    “And there was a note in the bunker, signed ‘M.’ It says, ‘Forgive me, Nata.’”
}
Marta closes her eyes. When she opens them again, there’s no anger in them, no fear. Only relief, the kind that’s hard to look at.
-> confession

= confession
~ marta_confessed = true
~ set_flag("act1_marta_confessed", true)
“Everybody thinks the water in the Well is a gift from the earth.” She raps her knuckles on the frame. “It’s just a pipe. They laid it before the war, and the water in it comes from Springhead.”
“The station gives us water as long as people keep coming to it. That’s called a quota. In forty years two hundred-odd people have gone there, and all that time forty mouths here have had clean water to drink. Work out for yourself what each bucket costs. I did. I keep the books.”
“The Voice isn’t meant for our own. It calls strangers: refugees, drifters, the ones the dust would have eaten anyway. There’s a relay on the tower so they can hear it, and I’m the one who changes its batteries. I buy them from Kos and tell him they’re for the pump.”
“The elder before me took me down to that bunker, and the one before had taken him. We don’t kill anybody. People lie there in the pods and sleep. At least, that’s what I tell myself every time, that they’re asleep.”
{ clue_bunker_note:
    “Nata is my daughter. She followed the signal the very first year I was elder. Nobody sent her, she believed the Voice all on her own, and I never got the chance to tell her what was really down there.”
  - else:
    She falls silent, as if she meant to say one more name and thought better of it.
}
“If you shut off the Voice, in a season the water will stop and the Well will be drinking sand. If you tell everyone, they’ll hang me from this very frame, and then they’ll drink sand anyway. It’s up to you. Now you know as much as I do.”
-> decision

= decision
* [The Well deserves the truth. (Expose)]
    -> expose
* {marta_leverage} [You’ll pay for my silence. (Blackmail)]
    -> blackmail
* {not marta_leverage} [You’ll pay for my silence. (Blackmail) #check: speech 50 #lock]
    -> blackmail
* [Then the Voice has to keep calling. I’ll help. (Conspire)]
    -> conspire
+ [I need to think. #exit]
    “Think it over, it deserves that much. Just don’t take too long. The batteries on that tower run down faster than people make up their minds.”
    -> END

= expose
~ set_flag("act1_choice", "expose")
~ set_flag("marta_deposed", true)
You bang on the rail by the gate. The Well gathers slowly, grumbling as always, and goes quiet when Marta steps forward on her own.
She tells it all in a level voice, without tears, as if she were reading out the ledger: the pipe, the quota, the batteries. And Nata.
Nobody hangs her. Bogdan the guard takes the notched stick from her without a word. That seems to be enough.
“You did the right thing,” she tells you at the end. “Only you can’t water forty mouths with the truth, and when the well starts to drop, you’re the one they’ll come to with their questions. Remember that too.”
-> act_end

= blackmail
~ set_flag("act1_choice", "blackmail")
~ set_flag("marta_owes", true)
Marta looks at you a long while. Then she pulls that same bundle from under the ledger and sets a second one beside it.
“There’s a hundred and fifty here, and you’ll get the same every season for as long as I live. So that’s what my conscience costs. I’d thought it would be more.”
“Just remember that from today you’re feeding the Voice too. You’re doing it with my hands, but you’re feeding it.”
-> act_end

= conspire
~ set_flag("act1_choice", "conspire")
~ set_flag("act1_conspirator", true)
{ get_flag("act1_voice_off"):
    ~ set_flag("act1_voice_off", false)
    “You shut the transmitter down, and it has to go back on, or the station will cut our water. I know the code, and now you’ll know it too.”
}
Marta nods. Not gladly. Businesslike, as if you were talking about cleaning the settling tank.
“From this season on you carry the batteries up the tower, because my knees aren’t what they were. Kos will think they’re for the pump. Vik will think the signal runs itself. And the whole Well will think the water is a gift from the earth.”
“Welcome to the Well council, the one that really decides things. There are two of us on it now.”
-> act_end

= act_end
Somewhere to the northeast, twelve kilometers of dust away, a level voice with no breath behind it repeats its invitation. Or stays silent. You know which of the two is your doing.
Vik comes running toward the awning, tripping over his own cord. He’s waving the headphones and shouting something about the north. Marta looks at him, then at you.
“Go to him before he breaks his neck. I think it’s you they want again.”
-> END

= after_act
{ get_flag("act1_choice"):
  - "expose": Marta sits by the gate, no stick, mending someone’s basket. “They count the water without me now, and I’m just an old woman with a basket. It turns out that’s a much easier way to live.”
  - "blackmail": “Here’s your share for keeping quiet, as agreed.” Marta doesn’t look at you, just slides a couple of tokens across the frame. “Be on time next season. I’ve never once been late with it.”
  - "conspire": “Pick up the power cells from Kos, two of them, same as always.” Marta straightens the notched stick. “And don’t look up at the tower when you walk past it. People notice that sort of thing, and then they start thinking.”
  - else: Marta nods to you.
}
-> ch2_marta

// How many clues against Marta the player has gathered (before the twist).
=== function act1_clues() ===
~ temp n = 0
{ clue_marta_quote && vik_heard_full:
    ~ n = n + 1
}
{ clue_marta_hands:
    ~ n = n + 1
}
{ clue_kos_batteries:
    ~ n = n + 1
}
{ clue_vik_dips:
    ~ n = n + 1
}
{ clue_archive_pipe:
    ~ n = n + 1
}
{ clue_bunker_note:
    ~ n = n + 1
}
{ clue_tower_log:
    ~ n = n + 1
}
~ return n
