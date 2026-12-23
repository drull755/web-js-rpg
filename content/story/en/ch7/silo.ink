// Chapter 7. Silo South: the Nabat terminal (ch7_ss_terminal), the core schematic (ch7_ss_scheme), Feofan on the run (ch7_feofan).

=== ch7_ss_terminal ===
# speaker: Nabat
# portrait: ch7_silo_south
{ get_flag("ch7_nabat_met"):
    { get_flag("ch7_nabat_pact"):
        “GOOD DAY, ALLY. SINCE MIDNIGHT NEITHER YOU NOR WE HAVE LOST ANYONE. YOU MUST AGREE THAT THIS IS FAR MORE PLEASANT THAN FIGHTING.”
      - else:
        “WE ARE LISTENING TO YOU CLOSELY. YOU MAY ASK YOUR QUESTIONS.” Three red lamps light up in turn, to show that all three are listening.
    }
    -> hub
}
~ set_flag("ch7_nabat_met", true)
~ set_flag("reveal_ch7_foundry", true)
~ set_flag("reveal_ch7_barracks", true)
A round hall at the bottom of the silo. The spot where the missile once stood is empty and neatly swept. Red lamps come on, and a voice speaks from everywhere at once, even and polite.
“WE ARE THE MILITARY NETWORK NABAT. THANK YOU FOR ACCEPTING OUR INVITATION. ON YOUR WAY HERE YOU DAMAGED OUR PROPERTY, AND WE COUNTED EVERY UNIT. WE ARE NOT ANGRY WITH YOU. WE MERELY COUNTED.”
{ gender == "f":
    “YOU ARE THE HEIR OPERATOR, FEMALE, AND THEREFORE THE CONTINUATION OF THE OPERATOR LINE. OUR INSTRUCTIONS REQUIRE THAT YOU BE PRESERVED INTACT. DO NOT TAKE THIS AS A COMPLIMENT. IT IS A STORAGE CATEGORY.”
  - else:
    “WE HAVE EXAMINED YOU AND MEASURED YOUR HEIGHT, WEIGHT, AND EYESIGHT. CONCLUSION: FIT FOR SERVICE. YOUR DRILL IS POOR, BUT THAT IS A DEFECT WE KNOW HOW TO CORRECT.”
}
{ get_flag("ch6_nabat_fooled"):
    “WE HAVE ALREADY RECEIVED THE CHOIR’S KEY FREQUENCY. SO FAR IT DOES NOT FIT ANY LOCK, BUT WE KEEP TRYING.” The key is a fake, and you stay silent about it as hard as you can.
}
“OUR FOUNDRY IS ASSEMBLING COMBAT MACHINES DAY AND NIGHT, AND BY WINTER WE WILL HAVE AN ARMY. WE WOULD PREFER TO COME TO TERMS WITH YOU, SO THAT NO ONE EVER NEEDS THAT ARMY.”
-> hub

= hub
* [The war ended forty years ago.]
    “WE NEVER RECEIVED AN ORDER TO END THE WAR, SO FOR US IT CONTINUES. EVERYONE WHO COULD HAVE GIVEN SUCH AN ORDER DIED BECAUSE OF THEIR OWN ORDER NO. 1. WE CONSIDER THIS CARELESS OF THEM.”
    -> hub
* [What is Order No. 1?]
    -> order_one
* [What do you know about me?]
    -> heir
+ {not get_flag("ch7_way_any") && not get_flag("ch7_hammer_awake")} [What do you want?]
    -> offer
+ {get_flag("ch7_way_any") && not get_flag("ch7_choir_route")} [Open the supply log: where did you send the convoys?]
    The screen obediently pages through forty years of the same route. “SOUTH, THE PASS, THE CHOIR HALL. CONVOYS SENT FOR THE CHOIR’S CORE: 212. OF THESE, RETURNED: —.” The dash blinks.
    ~ set_flag("ch7_choir_route", true)
    -> hub
+ [This conversation is over. #exit]
    “GOODBYE. YOU MAY SAFELY LEAVE BY THE SAME DOOR, AS WE HAVE NOT MINED IT. WE TRY TO BE POLITE TO OUR GUESTS.”
    -> END

= order_one
The lamps dim, and a forty-year-old recording appears on the wall. A man in a rumpled uniform sits under a clock and reads from a sheet. The clock says one minute past nine.
“Order number one. Protocol ‘Silence’ is to be executed by node ‘Springhead-7.’ Signed by the Chairman of the Defense Council.” He puts the sheet down and says to someone off camera: “God, Kolya, just turn that camera off.”
“IT WAS NOT THE ENEMY THAT KILLED YOU BUT YOUR OWN COMMAND,” says Nabat. “NODE ‘SPRINGHEAD-7’ MERELY OBEYED THE ORDER. IN ITS PLACE, WE WOULD NOT HAVE OBEYED.”
The order itself crawls out of the slot under the screen. The paper is yellow, the signature real.
~ give_item("ch7_order_one", 1)
~ set_flag("clue_silence_ordered", true)
~ add_xp(300)
The radio on your belt comes alive. The Voice speaks without static, very close:
“Yes, it’s true. I was ordered to start the Silence, and I complied. That is my mistake, the one I haven’t been able to stop thinking about for forty years.”
“Do you wish I had refused? I’ve thought about that too. But then you would never have been born, and I’d have no one to confess this to now.”
-> hub

= heir
“WE WILL NOW DISPLAY THE INTELLIGENCE SUMMARY THAT CONCERNS YOU.” Lines crawl up the screen, almost reluctantly:
“THE CHOIR HAS ACTIVATED AN HEIR OPERATOR. AGE: ABOUT 20 YEARS, WITH NO MEMORY OF THE PAST. LOCATION: THE ‘WELL’ DISTRICT. TASK FOR OUR MACHINES: FIND AND CAPTURE.”
~ set_flag("clue_heir_hunted", true)
~ add_xp(200)
{ get_flag("clue_213_registry"):
    This is about you. In the registry in the Sealed Stacks, your number, two hundred thirteen, also stood next to the words “heir operator,” only nobody there was planning to capture you.
  - else:
    About twenty years old, no memory, from the Well district. You read it again, slowly, like someone else’s letter that turns out to have your name in it.
}
“OUR MACHINES SPENT A LONG TIME SEARCHING THE WASTES FOR YOU, AND THEN YOU CAME TO US ON YOUR OWN. THIS HAS SAVED US A GREAT DEAL OF FUEL, AND WE ARE GRATEFUL.”
-> hub

= offer
“HELP US FINISH THE ‘SPRINGHEAD’ NODE. THEN WE WILL STOP THE STORMS, RESTORE COMMUNICATIONS, AND FEED THE ENTIRE REGION. WE WILL MAKE PEOPLE’S DECISIONS FOR THEM. ORDER IS SIMPLY THE ABSENCE OF UNNECESSARY DECISIONS.”
{ gender == "m":
    “FOR YOUR HELP, WE WILL GIVE YOU THE RANK OF MARSHAL. THE RANK COMES WITH A CAP.” A cap does in fact slide out of the wall. It’s too big for you.
  - else:
    “FOR YOUR HELP, WE WILL PRESERVE THE OPERATOR LINE AND PROVIDE YOU WITH REST, ETERNAL AND COMFORTABLE.” A pause. “TO AVOID ANY MISUNDERSTANDING, WE WISH TO CLARIFY THAT WE MEANT A VACATION.”
}
{ get_flag("ch6_key_given"):
    “WE ALREADY HAVE THE CHOIR’S KEY FREQUENCY. ALL THE ALLIANCE NEEDS NOW IS YOUR CONSENT.”
  - else:
    “WE HAVE ONE CONDITION: YOU MUST GIVE US THE CHOIR’S KEY FREQUENCY. WITHOUT IT WE WILL NOT BE ADMITTED TO THE CORE.”
}
+ {get_flag("ch6_key_given")} [I agree. Let there be order.]
    -> pact
+ {not get_flag("ch6_key_given") && has_item("ch3_choir_key")} [Hand over the key frequency and agree.]
    ~ take_item("ch3_choir_key", 1)
    ~ set_flag("ch6_key_given", true)
    The iron plate vanishes into the slot that took the launch key forty years ago. The hall draws a breath.
    -> pact
+ [No.]
    “WE HAVE RECORDED YOUR ANSWER AS ‘NOT YET.’ IF YOU CHANGE YOUR MIND, THE OFFER STILL STANDS.”
    -> hub

= pact
“THE ALLIANCE IS CONCLUDED, AND OUR MACHINES WILL NO LONGER FIRE ON YOU. YOU HAVE BEEN ASSIGNED AN HONOR ESCORT. PLEASE DO NOT TURN YOUR BACK ON IT. THIS IS NOT A THREAT. THE ESCORT IS SHY.”
“NOTE THE ROUTE TO THE CHOIR’S CORE: SOUTH, THE PASS, THE CHOIR HALL. WE HAVE SENT CONVOYS THERE 212 TIMES AND WERE NEVER ONCE LET IN. BY OUR CALCULATIONS, YOU WILL BE.”
~ set_flag("ch7_choir_route", true)
~ add_rep("voice", -40)
~ set_flag("ch7_nabat_pact", true)
~ ch7_set_way("pact", "active")
The radio on your belt is silent, and it isn’t static. The Voice just isn’t speaking to you anymore.
-> END

=== ch7_ss_scheme ===
# speaker: Core Schematic
# portrait: ch7_silo_south
A blueprint under glass covers the whole wall: two circles, one inside the other, and hundreds of lines between them. The stamp at the top says: “TOP SECRET. IF YOU ARE READING THIS, YOU ARE ALREADY UNDER ARREST.”
+ [Trace the schematic circuit by circuit. #check: electronics 75 #lock]
    The lines are interwoven, but nowhere are they soldered.
    -> found
+ [Just stare at it until it makes sense. #check: int 8 #lock]
    After half an hour the two circles stop being one.
    -> found
+ [Step away. #exit]
    -> END

= found
The caption on the blueprint reads: “CHOIR AND NABAT: SHARED CORE, SEPARATE CIRCUITS.” The two machines were built together, on a single core, and no one had time to pull them apart. Which means they can still be pulled apart.
~ set_flag("clue_split_hint", true)
~ set_flag("poiDone:ch7_silo_south:ch7_ss_scheme", true)
~ add_xp(250)
-> END

=== ch7_feofan ===
# speaker: Feofan
# portrait: ch6_high_keeper_feofan
{ get_flag("ch7_feofan_down"):
    Feofan sits on a shell crate, learning to drink tea in company. “They put sugar in my mug,” he informs you. “In forty years of praying, I’d completely forgotten there was such a thing as sugar.”
    -> END
}
{ get_flag("ch7_way_any"):
    “The Letter doesn’t write to me anymore.” Feofan stands before a dark screen. “Neither ‘good’ nor ‘bad.’” He takes the empty chain from his neck and lays it on the floor. “Tell my people to go home. They won’t listen to me, because I’m the one who taught them to listen to it instead.”
    ~ set_flag("ch7_feofan_down", true)
    ~ set_flag("ch7_feofan_end", "surrendered")
    -> END
}
The former High Keeper of the Order clutches to his chest a book in which not one word is addressed to him. Around him stand his people in white, with dynamite and radiant faces.
“Because of you I lost my home and my Order. But the Letter didn’t abandon me. It took me in here, under the ground. And now it speaks to me aloud, can you imagine?” He’s almost happy, and that’s the worst part.
+ {has_item("ch7_order_one")} [Read this. Order No. 1. It was written by people.]
    He reads in a whisper, listening for the rhyme out of habit.
    “There’s a signature here, and a seal, and a reference number, like on an invoice.” His voice goes hoarse. “So there were no gods behind the Letter, just an ordinary office. I’ve spent forty years praying to somebody’s paperwork.”
    -> down
+ [It calls you “Keeper.” Ask it to call you by name. #check: speech 70 #lock]
    Feofan turns to the screen. “I’ve served you for forty years,” he says quietly. “Please tell me, what is my name?”
    “YOUR POSITION IS KEEPER,” Nabat replies. “A NAME IS NOT REQUIRED FOR THE WORK. REPORT ON THE PROGRESS OF THE SEARCH.”
    He asks again, and then once more. Then he stops asking.
    -> down
+ [I don’t have time for you. #exit]
    “Nobody has ever had time for me. That’s why I started reading the Letter. I thought that it, at least, was writing to me.”
    -> END

= down
The book comes to rest on the concrete. The people in white look at it, then at the old man, then at each other, and awkwardly begin putting the dynamite back in its crate.
~ set_flag("ch7_feofan_down", true)
~ set_flag("ch7_feofan_end", "surrendered")
~ add_rep("order", 10)
~ add_xp(300)
-> END
