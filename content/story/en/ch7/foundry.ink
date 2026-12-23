// Chapter 7. The Foundry: gate (assault, the Hammer), conveyor console (override, key recovery), reactor (charges).
// The chapter's shared functions live here too.

// The first path that shuts the foundry question, and the foundry's state.
=== function ch7_set_way(w, state) ===
{ not get_flag("ch7_way_any"):
    ~ set_flag("ch7_way", w)
    ~ set_flag("ch7_foundry", state)
    ~ set_flag("ch7_way_any", true)
    { w != "destroy":
        ~ set_flag("ch7_hammer_off", true)
    }
    ~ set_flag("ch7_way_" + w, true)
}

// Override: 85, reduced by the cut channel, the fake key, Nabat chips (up to three).
=== function ch7_turn_need() ===
~ temp n = 85
{ get_flag("ch6_nabat_cut"):
    ~ n = n - 10
}
{ get_flag("ch6_nabat_fooled"):
    ~ n = n - 15
}
{
  - item_count("ch7_nabat_chip") >= 3:
    ~ n = n - 15
  - item_count("ch7_nabat_chip") == 2:
    ~ n = n - 10
  - item_count("ch7_nabat_chip") == 1:
    ~ n = n - 5
}
~ return n

=== ch7_fd_gate ===
# speaker: Foundry Gate
# portrait: ch7_foundry
{ get_flag("ch7_foundry"):
  - "destroyed":
    The gate lies on the ground. Beyond it, iron that was about to become somebody is quietly cooling.
    -> END
  - "halted":
    A yellow lamp burns over the gate. “PRODUCTION OF MACHINES IS SUSPENDED. AWAITING CONFIRMATION FROM A LIVING PERSON.” There’s no one left here to confirm its orders.
    -> END
  - "turned":
    The sapper spider at the gate raises a front leg. You think it’s a salute.
    -> END
  - "active":
    “COME IN, ALLY. NOTHING HERE WILL HARM YOU,” says the gate. Beyond it there’s clanging and heat, and finished machines stand in even ranks.
    -> END
}
{ get_flag("ch7_hammer_awake"):
    The gate stands wide open. Something is walking around deep inside, and every step shakes rust from the ceiling.
    -> END
}
The doors are three times the height of a man. Behind them a press thumps once every nine seconds, like the heart of a very calm animal.
{ not get_flag("ch7_nabat_met"):
    The sign over the gate reads: “ENTRY BY INVITATION ONLY. FOR AN INTERVIEW, GO DOWN TO THE TERMINAL IN SILO SOUTH.”
    -> END
}
The sign over the gate reads: “WE SEE YOU. STORMING THE FOUNDRY IS IRRATIONAL: YOU WILL DIE, AND PRODUCTION WILL CONTINUE.”
+ [Go in fighting.]
    You kick the door. The press freezes mid-stroke. Out of the yellow smoke rises something that was still on the stocks yesterday: two legs, six rocket tubes, and shoulders as wide as a bus.
    “THE COMBAT MACHINE ‘HAMMER’ IS BEING COMMISSIONED AHEAD OF SCHEDULE,” says the sign. “THANK YOU FOR TAKING PART IN ITS FIELD TEST.”
    ~ set_flag("ch7_hammer_awake", true)
    (The Hammer is awake. As long as the conveyor console works, sapper spiders will keep coming to its aid. You can see where a salvo will land one turn ahead.)
    -> END
+ [Step away. #exit]
    -> END

=== ch7_fd_conveyor ===
# speaker: Conveyor Console
# portrait: ch7_foundry
{ get_flag("ch7_hammer_awake") && not get_flag("ch7_hammer_dead") && not get_flag("ch7_conveyor_smashed"):
    The belt is running. Another sapper spider climbs off it, shakes itself, and hurries to the Hammer.
  - else:
    { get_flag("ch7_conveyor_smashed"):
        The console is smashed. The cabinet of supply punch cards next to it survived.
      - else:
        Beyond the console’s buttons and levers crawls a belt of half-built machines. A line runs across the screen: “COMBAT MACHINES PRODUCED: 41. REQUIRED BY THE PLAN: 4000. THE DEADLINE FOR THE PLAN IS YET TO BE DETERMINED.”
    }
}
-> hub

= hub
~ temp need = ch7_turn_need()
+ {not get_flag("ch7_way_any") && not get_flag("ch7_hammer_awake") && get_flag("ch7_nabat_met") && not get_flag("ch7_conveyor_smashed")} [Rewrite friend-or-foe: let the drones see Nabat as the enemy. #check: electronics {need} #lock]
    -> turn
+ {get_flag("ch6_key_given") && not get_flag("ch7_key_recovered") && not get_flag("ch7_conveyor_smashed")} [Find the Choir’s key frequency in the request queue and take it back. #check: electronics 80 #lock]
    The key frequency sits in the request queue between “lubricant” and “boots, four thousand pairs”: Nabat keeps everything in order. You take it out and leave a receipt in its place.
    ~ give_item("ch3_choir_key", 1)
    ~ set_flag("ch7_key_recovered", true)
    ~ add_xp(300)
    -> hub
+ {not get_flag("ch7_conveyor_smashed") && not get_flag("ch7_way_any")} [Smash the console.]
    Three blows are enough. The belt jerks, drops a half-finished spider on the floor, and stops. You can’t take over the conveyor from here anymore, but the Hammer won’t be getting any help either.
    ~ set_flag("ch7_conveyor_smashed", true)
    -> hub
+ {get_flag("ch7_way_any") && not get_flag("ch7_choir_route")} [Take the punch cards with the supply routes.]
    Every card has the same route on it, forty years running: “SOUTH, THE PASS, THE CHOIR HALL.” That’s the way Nabat sent its convoys for the Choir’s core, and not one came back.
    ~ set_flag("ch7_choir_route", true)
    -> END
+ [Step away. #exit]
    -> END

= turn
It takes two lines of code and one word. In the drones’ settings, the “ENEMY” field said “POPULATION.” You erase that and type in “NABAT.”
The belt shudders. Forty-one red eyes go out, and then they come back on, green this time.
{ get_flag("ch6_nabat_fooled"):
    The fake key helped: Nabat is still trying it in every lock and has no time for you.
}
The loudspeaker on the wall speaks without malice, like an announcer reading the weather: “YOU HAVE TURNED OUR OWN MACHINES AGAINST US. AS OF THIS MINUTE, YOU ARE DESIGNATED A PRIORITY THREAT. CONGRATULATIONS. NO ONE HAS ACHIEVED THIS BEFORE.”
~ set_flag("ch7_drones_allied", true)
~ add_xp(600)
~ set_flag("ch7_choir_route", true)
~ ch7_set_way("turn", "turned")
A sapper spider walks up, waits, and holds out a punch card with a route: “SOUTH, THE PASS, THE CHOIR HALL.”
-> END

=== ch7_fd_reactor ===
# speaker: Foundry Reactor
# portrait: ch7_foundry
{ get_flag("ch7_way_any"):
    { get_flag("ch7_foundry") == "destroyed":
        Where the reactor stood there’s a crater, and something is glowing at the bottom. Best not to find out what.
      - else:
        The reactor hums evenly. Your business with it is done.
    }
    -> END
}
{ get_flag("ch7_hammer_awake"):
    The Hammer walks between you and the reactor. There’ll be no quiet planting of charges now.
    -> END
}
{ not get_flag("ch7_minefield_passed"):
    The reactor hums behind a grate. You can’t reach it from here: the only approach is the service tunnel, and that starts on the far side of the Minefield.
    -> END
}
The tunnel comes out behind the shop floor. Ahead is the reactor: potbellied, warm, with a “NO SMOKING” plate. Between you and it runs a patrol lane.
+ [Slip between the patrols. #check: stealth 70 #lock]
    The troopers move as steadily as clock hands. You slip through when both are pointing at six.
    -> charges
+ [Leave. #exit]
    -> END

= charges
~ temp need = 80
{ get_flag("ch7_rada_ally"):
    ~ need = 70
    Rada breathes over your shoulder. “I’ll hold the charge while you tie the wires, and no sudden moves, please. If either of us sneezes, they’ll be burying us both in the same tin can.”
}
+ [Plant the charges properly. #check: explosives {need} #lock]
    You set four bundles on a single wire without one wasted motion.
    -> boom
+ {item_count("ch7_shaped_charge") >= 2} [Fit two shaped charges into the cooling loop. #check: repair 70 #lock]
    You take off the housing the way you’ve taken off a hundred others, only this one has a small local end of the world inside instead of oil. Two charges sit exactly under the weld.
    ~ take_item("ch7_shaped_charge", 2)
    -> boom
+ [Back off before they notice. #exit]
    -> END

= boom
On the way back you tear a supply map off the wall: “SOUTH, THE PASS, THE CHOIR HALL.” No sense letting it go to waste.
~ set_flag("ch7_choir_route", true)
It’s six breaths to the exit. On the seventh, the ground jumps.
{ get_flag("ch7_rada_ally"):
    Rada sits on the sand, deafened and happy. “THAT WAS SO BEAUTIFUL!” she shouts. “I SAID, I WAITED TWENTY YEARS AND IT WAS WORTH IT! WHAT DID YOU SAY? I CAN’T HEAR A THING!”
}
The Hammer never came off its stocks. Now the stocks have come down on it.
From the last working loudspeaker comes: “YOU HAVE DESTROYED OUR FOUNDRY. THIS IS IRRATIONAL. WE WILL REMEMBER.”
~ add_xp(600)
~ ch7_set_way("sabotage", "destroyed")
-> END
