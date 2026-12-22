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
        {~Marta smiles at you like you’re one of her own. “Sit. Water’s cold today. Good and cold.”|“Ah, our great hope. Tell me what you need.”}
      - else:
        {~Marta looks up from her ledger. “I’m listening.”|“If it’s about water, the ration hasn’t changed. If it’s not about water, I’m still listening.”}
    }
  - else:
    ~ marta_met = true
    An old woman in a faded jacket sits under the awning by the well frame, counting notches on a stick. Every notch is a bucket.
    “New face. I’m Marta, I run things here. We’ve got water for forty mouths. You’re the forty-first. So you work, you drink.”
}
-> hub

= hub
* [Tell me about the Well.]
    “Only clean source within two days’ walk. Comes up from deep down, cold, no aftertaste. Forty years it’s been flowing, and not once has it run dry.”
    “Everyone wants our water. The Rust want to sell it, the Order wants to “preserve” it. We just want to drink it. Modest folk, us.”
    -> hub
* [What do you make of the Voice?]
    -> voice_opinion
* {check("per", 6)} [Your fingers are burned. How’d that happen?]
    ~ clue_marta_hands = true
    Marta tucks her hands into her sleeves. Quick, practiced.
    “Lye. I boil soap. Without soap, give it a month and everyone here’s scratching.”
    The burns are small, pinpoint, like from spatter. Lye can do that. So can battery acid.
    -> hub
+ {quest_status("main_01_signal") == "active"} [Vik asked me to fix the antenna on the tower.]
    “Vik.” She sighs. “Good boy. Clever. Only his head’s always stuck in those headphones.”
    “Go on, since you promised. But watch yourself up there. The scavengers have lost all fear lately.”
    -> hub
* {quest_status("main_02_bunker") == "active"} [The signal’s coming from a bunker to the northeast.]
    -> bribe
+ {get_flag("act1_core_seen") && quest_status("main_03_truth") == "active" && not marta_confessed} [We need to talk about “Springhead.”]
    -> confront
+ {marta_confessed && quest_status("main_03_truth") == "active"} [About “Springhead.” I’ve decided.]
    -> decision
+ [I’ll be going. #exit]
    “Go. And don’t waste water washing your face. The dust falls off on its own.”
    -> END

= voice_opinion
Marta stares down the well a long while, as if the answer were lying at the bottom.
“Don’t listen to it. Whoever went to the signal, they’re better off there. A roof, water and a doctor. What more does a person need.”
~ clue_marta_quote = true
“And we’re fine right here. Aren’t we?”
-> hub

= bribe
Marta sets aside the notched stick.
“The bunker. Is that so.” The pause runs too long. “Don’t go there.”
“I’m not asking for nothing.” She pulls a rag bundle from under the ledger. Tokens clink inside. “Fifty. Buy ammo, live a little longer. Leave this to Vik. Let him keep listening, it’s good for him.”
* [Take the tokens.]
    ~ give_money(50)
    ~ marta_bribe = "took"
    ~ set_flag("act1_marta_bribe", true)
    “There’s a smart one.” She pats your hand. Her fingers are cold as well water.
    The quest log didn’t go anywhere, though. Neither did the bunker.
    -> hub
* [Why are you so scared of that place?]
    “I’m not scared. I’m old. Not the same thing, though from outside they look alike.”
    “Six went there. I walked every one of them to the gate. I’ve had enough of goodbyes.”
    -> bribe_refuse
* [Keep it. I’m going.]
    -> bribe_refuse

= bribe_refuse
~ marta_bribe = "refused"
She puts the bundle away. Her face isn’t angry. Just tired.
“Suit yourself. Then at least come back. I’d rather not write you on the same line.”
-> hub

= confront
~ marta_leverage = false
Marta doesn’t even look up. The notched stick goes still in her hand.
“You’ve been there. Down below.”
It isn’t a question.
* {act1_clues() >= 2} [Lay out everything you’ve gathered.]
    ~ marta_leverage = true
    -> evidence
* {has_item("maintenance_log")} [Put the log from the tower in front of her.]
    ~ marta_leverage = true
    You set the log on the well frame. Marta knows it at once, by the stain on the cover she put there herself, long ago.
    “Signed “M.” I almost didn’t sign it. Habit. I keep the books.”
    -> confession
* [The terminal calls the operator “Well-1.” Here, one person decides everything. #check: speech 60 #lock]
    ~ marta_leverage = true
    “Well-1.” Marta smiles bitterly. “Twenty years nobody’s called me by my post.”
    -> confession
* [Tell her about the pods and what the terminal said.]
    Marta listens without interrupting. When you finish, she’s quiet a long time.
    “The terminal doesn’t give names. You might never have guessed.”
    “But you’d keep asking. Everyone would. Vik would.” She sets the stick down. “All right.”
    -> confession

= evidence
{ clue_marta_quote && vik_heard_full:
    ““A roof, water and a doctor.” Nobody at the Well ever heard the word “doctor.” The static eats it. But you knew it.”
}
{ clue_marta_hands:
    “The burns on your fingers. Not lye. Battery acid.”
}
{ clue_kos_batteries:
    “Kos sells you two power cells every season. For a hand pump.”
}
{ clue_vik_dips:
    “The Voice goes quiet three times a year. Right when you head out “to the far plots.””
}
{ clue_archive_pipe:
    “There’s a schematic in the Order’s archive. A pipe runs from “Springhead” to here. Into your well.”
}
{ clue_bunker_note:
    “And the note in the bunker. “Forgive me, Nata.””
}
Marta closes her eyes. When she opens them again, there’s no anger in them, no fear. Only relief, the kind that’s hard to look at.
-> confession

= confession
~ marta_confessed = true
~ set_flag("act1_marta_confessed", true)
“You think the water in the Well is a gift from the earth.” She raps her knuckles on the frame. “It’s a pipe. Prewar. From “Springhead.””
“The station gives water to point “Well-1” as long as people keep coming to it. A quota. Two hundred and some people, for forty years of clean water for forty mouths. Do the math, if you can. I did. I keep the books.”
“The Voice calls the ones wandering the wastes. Not ours. Strangers. Refugees, drifters, folk the dust would’ve eaten anyway. The relay on the tower doesn’t run itself. I change the batteries. I get them from Kos and tell him they’re for the pump.”
“The elder before me brought me there. Someone before him brought him. We don’t kill. They’re asleep down there. I tell myself they’re asleep.”
{ clue_bunker_note:
    “Nata is my daughter. She went to the signal my very first year as elder. On her own. I never got the chance to tell her.”
  - else:
    She falls silent, as if she meant to say one more name and thought better of it.
}
“Shut off the Voice, and in a season the Well drinks sand. Tell everyone, and they hang me from this frame, and in a season they drink sand anyway. Your call. Now you know as much as I do.”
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
    “Think. Just not too long. Batteries run down faster than people make up their minds.”
    -> END

= expose
~ set_flag("act1_choice", "expose")
~ set_flag("marta_deposed", true)
You bang the rail by the gate. The Well gathers slowly, grumbling as always, and goes quiet when Marta steps forward on her own.
She tells it all. Level voice, no tears, like reading out the ledger. The pipe, the quota, the batteries. Nata.
Nobody hangs her. Bogdan the guard takes the notched stick from her without a word. That seems to be enough.
“You did right,” she tells you at the end. “Just remember, the truth has to be drunk too. Whether there’s enough of it for forty mouths, I don’t know.”
-> act_end

= blackmail
~ set_flag("act1_choice", "blackmail")
~ set_flag("marta_owes", true)
Marta looks at you a long while. Then she pulls that same bundle from under the ledger and sets a second one beside it.
“A hundred and fifty. And the same every season, as long as I live. So that’s what my conscience costs. Cheaper than I thought.”
“Just remember. Now you feed the Voice too. With my hands, but you feed it.”
-> act_end

= conspire
~ set_flag("act1_choice", "conspire")
~ set_flag("act1_conspirator", true)
{ get_flag("act1_voice_off"):
    ~ set_flag("act1_voice_off", false)
    “The transmitter has to go back on. I know the code. Now you will too.”
}
Marta nods. Not gladly. Businesslike, as if you were talking about cleaning the settling tank.
“From now on you carry the batteries. Kos will think they’re for the pump. Vik will think the signal runs itself. Everyone will think the water is a gift from the earth.”
“Welcome to the Well council. There are two of us.”
-> act_end

= act_end
Somewhere to the northeast, twelve kilometers of dust away, a level voice with no breath behind it repeats its invitation. Or stays silent. You know which of the two is your doing.
Vik comes running toward the awning, tripping over his own cord. He’s waving the headphones and shouting something about the north. Marta looks at him, then at you.
“Go. I think it’s for you again.”
-> END

= after_act
{ get_flag("act1_choice"):
  - "expose": Marta sits by the gate, no stick, mending someone’s basket. “Now I’m just an old woman. Turns out that’s easier.”
  - "blackmail": “Your cut.” Marta doesn’t look at you, just slides a couple of tokens across the frame. “Don’t be late next season. I never am.”
  - "conspire": “Cells are at Kos’s. Two. Same as always.” Marta straightens the notched stick. “And don’t look at the tower when you walk past. People notice.”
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
