// Bogdan: guard at the Well's gate. Quest side_bogdan_night (raid or investigation).

VAR bogdan_met = false
VAR bogdan_tracks_found = false
VAR bogdan_verdict_given = false
VAR bogdan_spared = false
VAR bogdan_inspected = false

=== guard_bogdan ===
# speaker: Bogdan
# portrait: guard_bogdan
// Chapter 8: siege and lines after it (ch8/well.ink).
{ ch8_siege():
    -> ch8_bogdan
}
{ get_flag("ch8_siege_over"):
    -> ch8_bogdan_after ->
}
{ bogdan_met:
    {~“Halt, who goes there? Oh, it’s you. Go on through, but next time say something first, because I had my finger on the trigger.”|“Talk if you want, just keep it down. It was a long night, and my head’s like an empty barrel.”|“The gate’s still here, and so am I. Tell me what you’ve got.”}
  - else:
    ~ bogdan_met = true
    A broad-shouldered man with a shotgun slung over his back watches you from the gate’s shadow. The bags under his eyes are the color of a thundercloud.
    “I’m Bogdan, and I answer for the gate and the fence here. Every night somebody out there tests how strong it is. The fence is winning so far, but we’re heading for a draw.”
}
-> hub

= hub
+ {quest_status("side_bogdan_night") == "none"} [You look like you haven’t slept in a week.]
    -> offer
+ {quest_status("side_bogdan_night") == "active" && not bogdan_tracks_found} [What’s with the gate?]
    “The raiders come down the north trail, always three of them. Thing is, in the mornings I find the bolt slid back from the inside. From the inside, you get me? That means one of our own is letting them in.”
    “You can meet them on the trail and teach them not to come here. Or look the gate over and find whoever’s opening it for them. The choice is yours, either one suits me.”
    -> hub
+ {quest_status("side_bogdan_night") == "active" && not bogdan_tracks_found && not bogdan_inspected} [Check the bolt and the ground by the gate. #check: per 6]
    ~ bogdan_inspected = true
    { check("per", 6):
        Crouching by the bolt, you spot a print in the dust: a sole worn down on the left side. Whoever stood here walks like a sentry who’s done too many night shifts.
        ~ complete_objective("side_bogdan_night", "trace")
        Bogdan comes over and looks at the print.
        “I’ve seen that sole before,” he says. “There are tracks just like it all around our lookout tower.”
        -> hub
      - else:
        Dust, cigarette butts, a couple of spent casings. Nothing that says more than “somebody was here.”
        -> hub
    }
+ {quest_status("side_bogdan_night") == "active" && bogdan_tracks_found && not bogdan_verdict_given} [I found out who’s opening the gate.]
    -> verdict
+ {quest_status("side_bogdan_night") == "completed"} [How’s the gate?]
    -> aftermath
+ [What’s the word past the wall?]
    -> rumors
+ [See you. #exit]
    “Go on, good luck to you. And close the doors behind you. We’ve got enough trouble with that already.”
    -> END

= offer
“That’s because I haven’t. At night they come at us from the north, the Rust, scavengers, all kinds of trash, and I’m alone on the gate. There’s Kesha up in the lookout tower too, but he doesn’t count. He’s learned to sleep with his eyes open.”
“And one of our own is opening the bolt for them from inside. Find him, or meet the ones who come down the trail. I’ll pay you for the work. Around here even the dead won’t get up for free.”
+ [I’ll do it.]
    ~ start_quest("side_bogdan_night")
    “Then it’s settled. Just no heroics, please. We’ve got plenty of good-looking corpses already, and what I need is a gate in one piece.”
    -> hub
+ [Not my night.]
    “That’s your business. The nights are long here, so if you change your mind, you’ll find me in the same place, at the gate.”
    -> hub

= verdict
“Tell me who it is. But give me facts, not guesses, because I’m the one who’ll have to look that person in the eye.”
You tell him about the tracks. Bogdan says nothing for a while, then breathes out through his nose.
“So it’s Kesha, our lookout. The kid with the binoculars. I gave him my own spare rounds, so he wouldn’t be so scared up there by himself.”
“And he bragged about it to my face.” Bogdan looks away. “He told me the Rust had promised him a spot at their fire and water with no ration. I thought he was making it up to sound older.”
+ [Throw him out of the Well.]
    ~ bogdan_spared = false
    ~ bogdan_verdict_given = true
    “Agreed. Anyone who opens the gate to strangers has no place behind it. I’m sorry for the kid, but I agree.”
    He shoulders the shotgun and heads for the tower.
    -> END
+ [Let him work it off. We’ll need him yet.]
    ~ bogdan_spared = true
    ~ bogdan_verdict_given = true
    “Are you sure? All right, he can stay and work it off. But I’m not taking my eyes off that tower from now on.”
    “I’ll tell him you vouched for him. Let him know who he owes, and who he’ll be letting down if he ever touches that bolt again.”
    -> END
+ [Let me think.]
    -> hub

= aftermath
{ get_flag("side_bogdan_night_outcome"):
  - "raid_repelled":
    “Those three don’t come down the north trail anymore, and the bolt’s shut every morning. Looks like whoever was opening it took the hint too. But nobody ever gave me a name, so now I sleep with one eye open.”
  - "culprit_exposed":
    “Kesha’s gone from the Well, and the tower’s empty. The nights are quieter without him, but in the daytime I look up there and feel guilty.”
  - "culprit_spared":
    “Kesha’s back up in the tower, and he looks at you like a dog nobody chased off. He does his job, I’ll give him that. But you’re the one who vouched for him, so make sure he doesn’t let you down.”
  - else:
    “The gate’s holding up, and I’m holding on to the gate.”
}
-> hub

= rumors
{ shuffle:
  - “The radio on Rusty’s table whispers at night. He says it’s static, and I tell him it’s the Voice. After that Rusty always wants to talk about the weather.”
  - “They say there’s a bunker past the north ridge, with an iron door as thick as my arm. Plenty of people go there, but I’ve let a lot fewer back in through this gate.”
  - “The Rust take money from people on the trail. One day they call it tribute, the next day a toll, then a tax, but it’s always the one without a knife who pays.”
}
-> hub
