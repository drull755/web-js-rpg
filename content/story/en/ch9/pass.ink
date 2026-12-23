// ch9_pass: ch9_ps_cairn, ch9_hermit. ch9_echo_1..5.

=== ch9_ps_cairn ===
# speaker: Stone Cairn
# portrait: ch9_pass
Somebody has piled a cairn on the ridge. Under the top stone there’s a note, bleached to white. You can see every switchback from here.
{ get_flag("ch9_avalanche_down"):
    Below, what used to be Avalanche is smoking. The snow around it has melted, and grass shows through for the first time in forty years.
    -> END
}
{ get_flag("ch9_sally_down"):
    The choir guards lie in the snow in even rows, just as they marched. Nabat’s machines step around them without slowing.
    -> END
}
{ ch9_with_nabat():
    -> escort
}
{ get_flag("ch9_siege"):
    The machines are already coming up the pass. It’s too late to leave, and there’s nowhere to go: the gate is behind you.
    -> siege_hub
}
Lights are climbing the switchbacks, steady and evenly spaced: it’s Nabat’s vanguard. Behind them crawls something the size of a house, and you feel every step it takes through your soles.
-> hub

= hub
+ {get_flag("ch9_council_heard")} [Hold the pass and wait for the vanguard.]
    ~ set_flag("ch9_siege", true)
    You pick a nice thick rock. The first lights are already on the last bend.
    { get_flag("ch7_foundry") == "active":
        There are more of them than you’d counted on: the foundry in the south is still running, and it doesn’t sleep.
    }
    { get_flag("ch7_drones_allied"):
        Familiar drones hum up and hang above you. One of them tips a wing.
    }
    -> siege_hub
* {not get_flag("ch9_council_heard")} [Talk to the people waiting at the gate first.]
    It’s stupid to stand here alone. The camp is higher up, right by the gate.
    -> END
+ [Leave. #exit]
    -> END

= siege_hub
* {get_flag("ch7_officer_code") && not get_flag("ch9_wave1_down")} [Step onto the ridge and call out Kolyvan’s officer code.]
    “OFFICER CLEARANCE ACCEPTED,” the switchbacks answer from a dozen speakers. “FIRST ECHELON WILL CEASE ITS ADVANCE AND RETURN TO ITS STARTING POSITIONS.”
    The leading lights stop, think and turn back. The ones behind keep coming: Avalanche’s orders outrank yours.
    ~ set_flag("ch9_wave1_down", true)
    -> END
+ [Get ready. #exit]
    -> END

= escort
Nabat’s machines stand below on the switchbacks. They aren’t hiding. They’re waiting for you to lead them to the gate.
+ {get_flag("ch9_council_heard") && not get_flag("ch9_sally")} [Lead them to the gate.]
    ~ set_flag("ch9_sally", true)
    You raise a hand and the rows start moving. Golden figures come out of the gate to meet you: the choir guards. They line up across the road and link arms.
    “Please, stop here,” they say in chorus. “Three hundred thousand people are asleep behind this gate, and they have done you no harm.”
    -> END
+ {get_flag("ch9_sally")} [Break through the guards. #exit]
    -> END
+ [Let them wait. #exit]
    -> END

// ── Hermit ───────────────────────────────────────────────────
=== ch9_hermit ===
# speaker: The Hermit
# portrait: ch9_hermit
{ ch9_hermit > 1:
    -> again
}
A hut made of sailcloth and stones. A barrel and one eye look out at you.
“I don’t charge a toll for the pass, and I’m not after company,” says the eye. “I can sell you an axe or some armour. There’s liquor too, but that’s not for sale. I need it myself.”
-> hub

= again
“Ah, it’s you again. Well, since you got here in one piece, tell me what you came for.” The eye warms by half a degree.
-> hub

= hub
* [Are you a Drifter?]
    “I was, once. Then I took a caravan by the short road, and that’s where the road ended for everyone who followed me.” He goes quiet. “Since then I’ve stood on this pass and pointed people to the long one. That one at least gets you there.”
    { rep("drifters") >= 30:
        “Sayan was asking after you down there,” you say. The Hermit spends a long time wiping a barrel that’s already clean.
    }
    -> hub
* {quest_status("ch9_side_hermit") == "none"} [Machines will be coming through here soon. Leave.]
    “They’re already here: three of Nabat’s scouts, and every night they get closer to the hut.” He nods at fresh scratches on the rock. “But I’m not leaving, because somebody has to show people the long road. If you want to help, help me fight them off. If you don’t, buy an axe and be on your way.”
    ** [I’ll help. Where are they?]
        ~ start_quest("ch9_side_hermit")
        ~ set_flag("ch9_hermit_raid", true)
        “Right there, behind that rock. They’re here already,” he says, and puts out the lamp.
        -> END
    ** [That’s your war.]
        “It’s mine, like everything else on this pass,” he agrees. “I never really thought you’d stay.”
        -> hub
* {get_flag("ch9_hermit_raid") && not get_flag("ch9_hermit_saved") && ch9_with_nabat()} [(To the machines) Leave this post alone. That’s an order.]
    Three shadows on the ridge freeze and walk away. The Hermit isn’t looking at them. He’s looking at you.
    “So that’s how it is. They take orders from you,” he says. “I don’t want to know what you paid for that. But they’ve left me alone, and I thank you for it.”
    ~ set_flag("ch9_hermit_saved", true)
    -> hub
* {get_flag("ch9_hermit_saved") && quest_status("ch9_side_hermit") == "active"} [They won’t be coming back.]
    He comes all the way out of the hut, for the first time in a year by the look of it. He walks around the wreckage and kicks a piece.
    “All right then, you can have the thermal armour at an honest price,” he says. “Three thousand and not a token less: it’s worth that much, and I’ve still got my pride.”
    ~ set_flag("ch9_hermit_friend", true)
    ~ add_rep("drifters", 5)
    ~ complete_quest("ch9_side_hermit", "saved")
    -> hub
+ {get_flag("ch9_hermit_friend") && not get_flag("ch9_hermit_armor") && money() >= 3000} [Take the thermal armour. (3000 tokens)]
    ~ take_money(3000)
    ~ give_item("ch9_thermal_armor", 1)
    ~ set_flag("ch9_hermit_armor", true)
    “Wear it in good health. It’s so warm you can even cry in it in a hard frost. I’ve tested that.”
    -> hub
+ [Show me your goods.]
    ~ start_trade("ch9_hermit")
    -> END
+ [See you. #exit]
    -> END

// ── Echoes ───────────────────────────────────────────────────
=== ch9_echo_1 ===
-> ch9_echo_any(1)
=== ch9_echo_2 ===
-> ch9_echo_any(2)
=== ch9_echo_3 ===
-> ch9_echo_any(3)
=== ch9_echo_4 ===
-> ch9_echo_any(4)
=== ch9_echo_5 ===
-> ch9_echo_any(5)

=== ch9_echo_any(n) ===
# speaker: Echo
# portrait: ch9_pass
{ get_flag("ch9_echo_done_" + n):
    There’s only snow here. It lies as if someone had been standing on it.
    -> END
}
{ n:
    - 1: A woman made of light stands a meter above the snow. “Mum, I’m home, open up,” she tells a door that isn’t there. “Mum, it’s me, I’m home now. Mum…”
    - 2: A boy glows inside the ice, holding his hands apart to show someone the fish he caught. “It was this big! No, even bigger, this big!” There’s no fish, but he’s happy.
    - 3: A man with flowers waits on the cable car platform. He checks his watch, straightens the bouquet and checks his watch again. “She’s late again,” he tells you. “She’s always late, but she always comes.”
    - 4: A soldier stands by the wall, reading aloud from someone else’s list. When he gets to the end he blushes and starts again.
    - else: Behind the tents someone unseen is baking bread. There’s no smell, but your mouth waters. “Careful, don’t burn yourself, it’s still hot,” says the empty air.
}
{ get_flag("ch8_voice_stance") == "reject":
    Then the figure turns to you, and its voice changes, as if many were speaking at once: “Wake us. We’ve been dreaming the same dream for too long.”
}
{ quest_status("ch9_side_echoes") == "none":
    ~ start_quest("ch9_side_echoes")
}
-> hub(n)

= hub(n)
+ [Record the signal on your radio. #check: electronics 60 #lock]
    The radio catches the carrier, and the dream goes onto the tape whole, pauses and all.
    -> got(n)
+ [Memorise it word for word. #check: per 7 #lock]
    You close your eyes and repeat it, once, twice, until the words are yours.
    -> got(n)
+ [Step into the light and listen for as long as you can.]
    It’s like putting your head into somebody else’s life. When you come up, your nose is bleeding, but you remember everything.
    ~ hurt(15)
    -> got(n)
+ [Leave it be. #exit]
    -> END

= got(n)
~ set_flag("ch9_echo_done_" + n, true)
~ set_flag("ch9_echo_count", get_flag("ch9_echo_count") + 1)
~ give_item("ch9_echo_record", 1)
~ add_xp(120)
{ get_flag("ch9_echo_count") >= 5:
    The fifth recording joins the others and they begin to sound together. You can’t make out words any more: five strangers’ dreams have become one chord.
    Something clicks in the rock nearby, and a tray slides out of a niche you’d taken for a crack. On it lies a blade as thin as a tuning fork. It sings when you touch it.
    { get_flag("ch8_voice_stance") == "reject":
        “This blade is the only sharp thing we have,” says the chord. “Use it to cut whatever keeps us asleep, and wake us.”
      - else:
        “Thank you for listening to our dreams to the end,” says the chord. “Take this blade from all of us.” Then it scatters into three hundred thousand voices.
    }
    ~ take_item("ch9_echo_record", 5)
    ~ give_item("ch9_choir_blade", 1)
    ~ set_flag("ch9_echoes_done", true)
  - else:
    The light goes out. Recordings: {get_flag("ch9_echo_count")} of five.
}
-> END
