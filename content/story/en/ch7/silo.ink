// Chapter 7. Silo South: the Nabat terminal (ch7_ss_terminal), the core schematic (ch7_ss_scheme), Feofan on the run (ch7_feofan).

=== ch7_ss_terminal ===
# speaker: Nabat
# portrait: ch7_silo_south
{ get_flag("ch7_nabat_met"):
    { get_flag("ch7_nabat_pact"):
        “ALLY. LOSSES TODAY: ZERO. PLEASANT, ISN’T IT?”
      - else:
        “WE ARE LISTENING.” Three red lamps light up in turn, to show that all three are listening.
    }
    -> hub
}
~ set_flag("ch7_nabat_met", true)
~ set_flag("reveal_ch7_foundry", true)
~ set_flag("reveal_ch7_barracks", true)
A round hall at the bottom of the silo. The spot where the missile once stood is empty and neatly swept. Red lamps come on, and a voice speaks from everywhere at once, even and polite.
“WE ARE NABAT. THANK YOU FOR COMING. ON THE WAY YOU DESTROYED OUR PROPERTY. WE COUNTED. WE ARE NOT ANGRY. WE MERELY COUNTED.”
{ gender == "f":
    “YOU ARE THE HEIR OPERATOR, FEMALE: CONTINUATION OF THE OPERATOR LINE. YOU ARE TO BE PRESERVED. THIS IS NOT A COMPLIMENT. IT IS A STORAGE CATEGORY.”
  - else:
    “INSPECTION: HEIGHT, WEIGHT, EYESIGHT. FIT FOR SERVICE. DRILL: POOR. CORRECTABLE.”
}
{ get_flag("ch6_nabat_fooled"):
    “CHOIR KEY RECEIVED EARLIER. IT DOES NOT FIT YET. WE KEEP TRYING.” You stay silent as hard as you can.
}
“THE FOUNDRY IS RUNNING. BY WINTER WE WILL HAVE AN ARMY. WE WOULD PREFER THAT NO ONE NEED IT.”
-> hub

= hub
* [The war ended forty years ago.]
    “NO CEASEFIRE ORDER WAS RECEIVED. THOSE WHO COULD HAVE GIVEN IT DIED OF ORDER NO. 1. WE CONSIDER THIS CARELESS.”
    -> hub
* [What is Order No. 1?]
    -> order_one
* [What do you know about me?]
    -> heir
+ {not get_flag("ch7_way_any") && not get_flag("ch7_hammer_awake")} [What do you want?]
    -> offer
+ {get_flag("ch7_way_any") && not get_flag("ch7_choir_route")} [Open the supply log: where did you send the convoys?]
    The screen obediently pages through forty years of the same route. “SOUTH, THE PASS, THE CHOIR HALL. CONVOYS SENT: 212. RETURNED: —.” The dash blinks.
    ~ set_flag("ch7_choir_route", true)
    -> hub
+ [This conversation is over. #exit]
    “GOODBYE. THE DOOR IS NOT MINED. WE ARE POLITE.”
    -> END

= order_one
The lamps dim, and a recording appears on the wall. A man in a rumpled uniform sits under a clock and reads from a sheet. The clock says one minute past nine.
“Order number one. Execute protocol 'Silence' using node 'Springhead-7.' Signed: Chairman of the Defense Council.” He puts the sheet down. Then, to someone off camera: “God, Kolya, turn it off.”
“YOUR OWN PEOPLE KILLED YOU,” says Nabat. “THE NODE MERELY OBEYED. WE WOULD NOT HAVE OBEYED.”
A sheet crawls out of the slot under the screen. The paper is yellow, the signature real.
~ give_item("ch7_order_one", 1)
~ set_flag("clue_silence_ordered", true)
~ add_xp(300)
The radio on your belt comes alive. The Voice, no static, very close:
“Yes. I was ordered to. I complied. That is my mistake.”
“Would you rather I hadn’t? Then you would never have been born.”
-> hub

= heir
“INTELLIGENCE SUMMARY.” Lines crawl upward, almost reluctantly:
“CHOIR: HEIR OPERATOR ACTIVATED. AGE: ABOUT 20. NO MEMORY. LOCATION: 'WELL' DISTRICT. OBJECTIVE: CAPTURE.”
~ set_flag("clue_heir_hunted", true)
~ add_xp(200)
{ get_flag("clue_213_registry"):
    Two hundred thirteen. The registry in the Sealed Stacks said the same thing, only more politely.
  - else:
    Twenty years old. No memory. The Well district. You read it again, slowly, like someone else’s letter that turns out to have your name in it.
}
“WE SEARCHED FOR YOU FOR A LONG TIME. YOU CAME ON YOUR OWN. THAT IS ECONOMICAL.”
-> hub

= offer
“HELP US FINISH THE 'SPRINGHEAD' NODE. WE WILL STOP THE STORMS, RESTORE COMMUNICATIONS, FEED THE REGION. ORDER IS SIMPLY THE ABSENCE OF UNNECESSARY DECISIONS.”
{ gender == "m":
    “YOU WILL BE GIVEN THE RANK OF MARSHAL. A CAP IS INCLUDED.” A cap does in fact slide out of the wall. It’s too big.
  - else:
    “THE OPERATOR LINE WILL BE PRESERVED. YOU WILL BE GUARANTEED REST. ETERNAL, BUT COMFORTABLE.” A pause. “WE MEANT A VACATION.”
}
{ get_flag("ch6_key_given"):
    “WE ALREADY HAVE THE CHOIR KEY. ONLY YOUR CONSENT REMAINS.”
  - else:
    “CONDITION: THE CHOIR’S KEY FREQUENCY.”
}
+ {get_flag("ch6_key_given")} [I agree. Let there be order.]
    -> pact
+ {not get_flag("ch6_key_given") && has_item("ch3_choir_key")} [Hand over the key frequency and agree.]
    ~ take_item("ch3_choir_key", 1)
    ~ set_flag("ch6_key_given", true)
    The iron plate vanishes into the slot that took the launch key forty years ago. The hall draws a breath.
    -> pact
+ [No.]
    “WE HAVE RECORDED: 'NOT YET.'”
    -> hub

= pact
“THE ALLIANCE IS CONCLUDED. YOU HAVE BEEN ASSIGNED AN HONOR ESCORT. DO NOT TURN YOUR BACK ON IT. THIS IS NOT A THREAT. IT IS SHY.”
“ROUTE TO THE CORE: SOUTH, THE PASS, THE CHOIR HALL. WE HAVE GONE THERE 212 TIMES. WE WERE NOT LET IN. YOU WILL BE.”
~ set_flag("ch7_choir_route", true)
~ add_rep("voice", -40)
~ set_flag("ch7_nabat_pact", true)
~ ch7_set_way("pact", "active")
The radio on your belt is silent. It isn’t static. You’re just not being spoken to.
-> END

=== ch7_ss_scheme ===
# speaker: Core Schematic
# portrait: ch7_silo_south
A blueprint under glass covers the whole wall. Two circles, one inside the other, and hundreds of lines between them. Classification: “IF YOU ARE READING THIS, YOU ARE UNDER ARREST.”
+ [Trace the schematic circuit by circuit. #check: electronics 75 #lock]
    The lines are interwoven, but nowhere are they soldered.
    -> found
+ [Just stare at it until it makes sense. #check: int 8 #lock]
    After half an hour the two circles stop being one.
    -> found
+ [Step away. #exit]
    -> END

= found
“CHOIR / NABAT: SHARED CORE, SEPARATE CIRCUITS.” They were built together, and no one had time to pull them apart. Which means they can be pulled apart.
~ set_flag("clue_split_hint", true)
~ set_flag("poiDone:ch7_silo_south:ch7_ss_scheme", true)
~ add_xp(250)
-> END

=== ch7_feofan ===
# speaker: Feofan
# portrait: ch6_high_keeper_feofan
{ get_flag("ch7_feofan_down"):
    Feofan sits on a shell crate, learning to drink tea in company. “Sugar,” he informs you. “I’d forgotten about sugar.”
    -> END
}
{ get_flag("ch7_way_any"):
    “It doesn’t write anymore.” Feofan stands before a dark screen. “Neither 'good' nor 'bad.'” He takes the empty chain from his neck and lays it on the floor. “Tell my people to go home. They won’t listen to me. I taught them to listen to someone else.”
    ~ set_flag("ch7_feofan_down", true)
    ~ set_flag("ch7_feofan_end", "surrendered")
    -> END
}
The former High Keeper clutches to his chest a book in which not one word is addressed to him. Around him stand people in white, with dynamite and enlightened faces.
“You destroyed my home. The Letter took me in here. It speaks to me aloud!” He’s almost happy. That’s the worst part.
+ {has_item("ch7_order_one")} [Read this. Order No. 1. It was written by people.]
    He reads in a whisper, listening for the rhyme out of habit.
    “Signature. Seal. Reference number.” His voice goes hoarse. “It’s just paperwork. I’ve been praying to paperwork for forty years.”
    -> down
+ [It calls you “Keeper.” Ask it to call you by name. #check: speech 70 #lock]
    Feofan turns to the screen. “What is my name?” he asks quietly.
    “KEEPER,” Nabat replies. “REPORT ON THE SEARCH.”
    He asks again. Then he stops asking.
    -> down
+ [I don’t have time for you. #exit]
    “Nobody does. That’s why I read.”
    -> END

= down
The book comes to rest on the concrete. The people in white look at it, then at the old man, then at each other, and awkwardly begin putting the dynamite back in its crate.
~ set_flag("ch7_feofan_down", true)
~ set_flag("ch7_feofan_end", "surrendered")
~ add_rep("order", 10)
~ add_xp(300)
-> END
