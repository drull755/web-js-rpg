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
    {~Halt, who goes there? Oh, you. Go on.|Keep it down. Long night.|Gate’s here, I’m here. Talk.}
  - else:
    ~ bogdan_met = true
    A broad-shouldered man with a shotgun slung over his back watches you from the gate’s shadow. The bags under his eyes are the color of a thundercloud.
    “Bogdan. I answer for the fence. The fence is winning so far, but we’re heading for a draw.”
}
-> hub

= hub
+ {quest_status("side_bogdan_night") == "none"} [You look like you haven’t slept in a week.]
    -> offer
+ {quest_status("side_bogdan_night") == "active" && not bogdan_tracks_found} [What’s with the gate?]
    “Raiders come down the north trail, in threes. Thing is, mornings the bolt’s been slid back from inside. Inside, you get me?”
    “Either meet them on the trail or find who’s letting them in. Whichever’s faster — your call.”
    -> hub
+ {quest_status("side_bogdan_night") == "active" && not bogdan_tracks_found && not bogdan_inspected} [Check the bolt and the ground by the gate. #check: per 6]
    ~ bogdan_inspected = true
    { check("per", 6):
        Crouching by the bolt, you spot a print in the dust: a sole worn down on the left side. Whoever stood here walks like a sentry who’s done too many night shifts.
        ~ complete_objective("side_bogdan_night", "trace")
        Bogdan comes over and looks at the print.
        “I’ve seen those before. By the tower.”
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
    “Go on. And close the doors behind you.”
    -> END

= offer
“At night they come in from the north. Rust, scavs, who knows. I’m alone on the gate — Kesha up in the tower doesn’t count, he sleeps with his eyes open.”
“Somebody’s sliding the bolt from inside. Find them — or meet the ones coming in. There’s a reward. Even the dead won’t get up for free around here.”
+ [I’ll do it.]
    ~ start_quest("side_bogdan_night")
    “Just no heroics. I don’t need pretty corpses, I need a gate in one piece.”
    -> hub
+ [Not my night.]
    “Well, our nights are long. Change your mind — I’m here.”
    -> hub

= verdict
“Talk. Facts only. I’m short on facts and shorter on nerves.”
You tell him about the tracks. Bogdan says nothing for a while, then breathes out through his nose.
“Kesha. The kid with the binoculars. I gave him my spare rounds.”
“And he bragged about it, too.” Bogdan looks away. “Said the Rust promised him a spot at their fire and water with no ration. I thought he was lying.”
+ [Throw him out of the Well.]
    ~ bogdan_spared = false
    ~ bogdan_verdict_given = true
    “Agreed. It’s a shame, but agreed.”
    He shoulders the shotgun and heads for the tower.
    -> END
+ [Let him work it off. We’ll need him yet.]
    ~ bogdan_spared = true
    ~ bogdan_verdict_given = true
    “You sure? Fine. But I won’t take my eyes off that tower.”
    “And tell him you vouched for him. Let him know he owes you.”
    -> END
+ [Let me think.]
    -> hub

= aftermath
{ get_flag("side_bogdan_night_outcome"):
  - "raid_repelled":
    “Those three don’t come anymore, and the bolt’s shut every morning. Guess whoever was opening it took the hint.”
  - "culprit_exposed":
    “Kesha’s gone. Tower’s empty. Nights are quieter without him, and the days feel guilty.”
  - "culprit_spared":
    “Kesha’s up in the tower, looking at you like a dog nobody chased off. Make sure he doesn’t let you down.”
  - else:
    “The gate’s holding.”
}
-> hub

= rumors
{ shuffle:
  - “The radio on Rusty’s table whispers at night. He says it’s static. I say it’s the Voice. Rusty changes the subject.”
  - “Past the north ridge there’s a bunker, they say. A door this big, thick iron. People go in. Fewer come back.”
  - “The Rust take tribute on the trail. Tribute, toll, tax, call it what you like — it’s always the one without a knife who pays.”
}
-> hub
