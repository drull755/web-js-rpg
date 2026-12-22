// ch9_ice_caves: ch9_ic_crack, ch9_ic_lock. ch9_cable_station: ch9_cs_ledge, ch9_cs_winch, ch9_cs_panel, ch9_engineer_lev.

=== function ch9_ice_cut() ===
{ get_flag("ch5_g_wind_sister") || get_flag("ch9_two_breaths"):
    ~ return 10
}
~ return 0

=== ch9_ic_crack ===
# speaker: Ice Crack
# portrait: ch9_ice_caves
{ get_flag("ch9_ice_passed"):
    A crack like any other. Now you know where it leads: to the airlock, deeper in.
    -> END
}
{ get_flag("ch9_ic_ambush"):
    { get_flag("ch9_ic_ambush_down"):
        The crawlers aren’t in the way any more. You squeeze through the crack without hiding.
        ~ set_flag("ch9_ice_passed", true)
        -> END
      - else:
        The ice is cracking. You’ll have to deal with the crawlers first.
        -> END
    }
}
The ice here is as blue as an old photograph. There’s a crack in the wall with warm air coming out. Crawlers sleep curled up on the floor, each as big as a sheep with jaws like garden shears.
{ get_flag("ch5_g_wind_sister"):
    You hum Ilga’s song under your breath, and the wind answers: a breath. And another, further right. That’s where the door is.
  - else:
    { get_flag("ch9_two_breaths"):
        You stand and count the breaths, as Sayan advised. The second is further right.
    }
}
-> hub

= hub
~ temp s = 85 - ch9_ice_cut()
~ temp v = 80 - ch9_ice_cut()
* [Walk between the sleepers. #check: stealth {s}]
    { check("stealth", s):
        You only step where the ice doesn’t creak. One crawler sighs in its sleep. So do you.
        -> through
      - else:
        -> noise
    }
* [Follow the draught to find a way round. #check: survival {v}]
    { check("survival", v):
        You lick a finger, hold it up, wait. The way round is tighter than you’d like, but you skipped breakfast.
        -> through
      - else:
        -> noise
    }
+ [Back off. #exit]
    -> END

= through
~ set_flag("ch9_ice_passed", true)
~ add_xp(250)
Past the crack the ice ends and concrete begins. Further in is a service airlock.
-> END

= noise
~ set_flag("ch9_ic_ambush", true)
An icicle drops and shatters with a clear, lovely, very loud ring.
The crawlers unfold like pocket knives.
-> END

=== ch9_ic_lock ===
# speaker: Service Airlock
# portrait: ch9_ice_caves
{ not get_flag("ch9_ice_passed"):
    Through the cloudy ice you can make out a hatch. You can’t get at it from here: the way is through the crack.
    -> END
}
{ get_flag("ch9_way_ice"):
    The airlock is open. It smells of ozone and very old paint.
    -> END
}
{ ch9_with_nabat():
    “NO DETOUR REQUIRED,” the radio remarks in Nabat’s voice. You look the hatch over anyway.
  - else:
    A hatch marked “SERVICE. NO NEED TO KNOCK”. A mechanical lock and a panel below it, both intact.
}
-> hub

= hub
+ {get_flag("ch9_council_heard")} [Pick the lock. #check: lockpick 80 #lock]
    They built this lock properly. It surrenders with dignity, one pin at a time.
    -> open
+ {get_flag("ch9_council_heard")} [Trick the panel. #check: electronics 75 #lock]
    You convince the panel this is a drill. It believes you. It always liked drills.
    -> open
+ [Step back. #exit]
    -> END

= open
~ ch9_take_way("ice")
~ add_xp(500)
You’re in. The vanguard on the pass never saw you, and you leave it behind you, whole and patient.
-> END

=== ch9_cs_ledge ===
# speaker: The Ledge
# portrait: ch9_cable_station
{ get_flag("ch9_nest_down"):
    It’s quiet under the ledge. It smells of wet fur and powder.
    -> END
}
A concrete ledge on three pillars hangs over the platform. Under it snore ridge brutes, white, shaggy and well fed. What they’re fed on is lying next to them.
~ temp e = 70
{ get_flag("ch9_rada_tip"):
    ~ e = 60
    The third pillar, Rada said. It does look like the most honest one, which means it’s lying.
}
+ [Set a charge under a pillar. #check: explosives {e} #lock]
    You walk off twenty paces, then twenty more to be safe. The ledge sinks down like a tired man into an armchair.
    ~ set_flag("ch9_nest_down", true)
    ~ add_xp(300)
    -> END
+ [Tiptoe away. #exit]
    -> END

=== ch9_cs_winch ===
# speaker: The Winch
# portrait: ch9_cable_station
{ get_flag("ch9_winch_ok"):
    The winch hums at idle, pleased with itself.
    -> ch9_ride
}
{ not get_flag("ch9_nest_down"):
    You can’t get to the winch: there are brutes asleep under the ledge beside it.
    -> END
}
A drum as tall as a man. The cable’s snapped in three places, and the gearbox is packed with ice and somebody’s nest.
~ temp r = 85
{ has_item("ch9_cable_spool"):
    ~ r = r - 10
}
{ get_flag("ch9_lev_on") == "winch":
    ~ r = r - 10
    Lev is already up to his elbows in the gearbox, humming.
}
+ [Repair the winch. #check: repair {r} #lock]
    First the drum refuses. Then it refuses louder. Then it turns over and drops a forty-year-old icicle on your boot.
    { has_item("ch9_cable_spool"):
        ~ take_item("ch9_cable_spool", 1)
    }
    ~ set_flag("ch9_winch_ok", true)
    ~ add_xp(300)
    -> ch9_ride
+ [Step away. #exit]
    -> END

=== ch9_cs_panel ===
# speaker: Cable Car Controls
# portrait: ch9_cable_station
{ get_flag("ch9_panel_ok"):
    The green lamps on the console burn steadily.
    -> ch9_ride
}
{ not get_flag("ch9_nest_down"):
    Flicking switches five meters from sleeping brutes is a bad idea.
    -> END
}
The console’s intact, but it remembers only one command: “STOP. WIND HAZARD.” The wind died down forty years ago.
~ temp r = 80
{ get_flag("ch9_lev_on") == "panel":
    ~ r = r - 10
    Lev stands at your shoulder giving hints: “Not that one. That one’s for the sauna.”
}
+ [Reprogram the controls. #check: electronics {r} #lock]
    “WIND HAZARD LIFTED,” the console types with evident relief.
    ~ set_flag("ch9_panel_ok", true)
    ~ add_xp(300)
    -> ch9_ride
+ [Step away. #exit]
    -> END

=== ch9_ride ===
{ not (get_flag("ch9_winch_ok") && get_flag("ch9_panel_ok")):
    That’s only half of it: you need both the winch and the controls.
    -> END
}
{ get_flag("ch9_way_cable"):
    The car sways at the upper airlock.
    -> END
}
{ not get_flag("ch9_council_heard"):
    The cable car’s ready. But you should hear out the people waiting at the gate first.
    -> END
}
The car glides up to the platform. Inside there’s plush upholstery and a sign: “Do not rock.”
+ [Ride to the upper airlock.]
    Lev sits opposite, both hands on the rail. “I designed a network of three hundred thousand minds,” he says, staring firmly at the ceiling. “And I’m afraid of heights. Don’t laugh.”
    The drop beneath you glows from inside. Somewhere below there’s singing.
    ~ set_flag("ch9_lev_helps", true)
    ~ give_item("ch9_lev_pistol", 1)
    “Take this,” he says at the top, holding out a pistol. “I built it myself. I never did work up the nerve to fire it.”
    ~ ch9_take_way("cable")
    ~ add_xp(500)
    -> END
+ [Not now. #exit]
    -> END

=== ch9_engineer_lev ===
# speaker: Lev
# portrait: ch9_engineer_lev
{ ch9_engineer_lev > 1:
    -> again
}
A man in pre-war overalls and two scarves drops his soldering iron.
“A living person!” he says. “Sorry, I mean, the living do come by, but they usually eat rather than say hello. Lev. Engineer. Slept through the end of the world, woken for minor repairs.”
{ gender == "m" && get_flag("ch4_g_called_lev"):
    -> called_lev
}
-> hub

= called_lev
He leans forward suddenly. “Wait. The Zaton node told me Lev had come to see her. A young one. And here I am, old. Was that you she meant?”
“It was,” you say.
“Then there’s something in you. She doesn’t make mistakes, she only mixes things up.” Lev wipes his hands. “Sit down. I’m going to teach you. I have to hand this to somebody before I fall asleep again.”
-> apprentice

= apprentice
~ set_flag("ch9_g_apprentice", true)
~ set_flag("ch9_lev_helps", true)
~ add_xp(400)
He draws in the snow until dark. Two hands, one body. Power, memory, eyes. By evening you understand half of it and know how to ask about the rest.
“The split,” he says. “This is where you cut. If your hand shakes, it all burns. Mine shakes. Yours doesn’t.”
-> hub

= again
“Oh, it’s you. Careful, that’s solder.”
-> hub

= hub
* {not get_flag("ch9_done")} [You built the Choir?]
    “I built a hospital,” he says. “Three hundred thousand people would wait it out, wake up and go home. Then the phone rang: while they’re at it, let them think. Then: while they’re at it, let them fight. I signed every time. I have good handwriting.”
    -> hub
* {gender == "m" && not get_flag("ch9_g_apprentice") && not get_flag("ch9_done")} [Teach me. I pick things up fast. #check: int 7 #lock]
    He sets you a problem about three pumps and one pipe. You solve it two ways. Lev looks at the second and slowly smiles: “At your age I only found the first.”
    -> apprentice
* {gender == "m" && not get_flag("ch9_g_apprentice") && not get_flag("ch9_done")} [Hand me the iron, I’ll show you. #check: electronics 70 #lock]
    You resolder his board in a minute. Lev silently takes off his second scarf and gives it to you. It appears to be a diploma.
    -> apprentice
* {gender == "f" && not get_flag("ch9_lev_helps")} [Nata. Do you remember her? She was an operator candidate.]
    “The girl with the lullaby!” Lev sits down. “She sang, and forty nodes went quiet. I thought, there’s someone I’d hand all this to. And you… hold on. Say something else.”
    “What should I say?”
    “That’ll do,” he says, and blows his nose into his scarf for a long time.
    -> hub
* {not get_flag("ch9_lev_helps") && not get_flag("ch9_done")} [You built it, so you help take it apart. #check: speech 70 #lock]
    “I knew somebody would say that,” he sighs. “I’ve been rehearsing my answer for three years. It’s yes.”
    ~ set_flag("ch9_lev_helps", true)
    -> hub
* {get_flag("ch9_nest_down") && not get_flag("ch9_winch_ok") && not get_flag("ch9_panel_ok") && get_flag("ch9_lev_on") == 0} [Shall we get the cable car running together?]
    “I have two hands and there are two things broken,” he says. “But my hands are frozen, so call it one. Where do you want me?”
    ** [On the winch.]
        ~ set_flag("ch9_lev_on", "winch")
    ** [On the controls.]
        ~ set_flag("ch9_lev_on", "panel")
    --
    “Right. It’s been a while since anyone told me where to stand.”
    -> hub
* {not get_flag("ch9_nest_down")} [Does the cable car work?]
    “It would. But there are… neighbours under the ledge. I say hello, they haven’t answered yet. And there’s the winch. And the controls. So, no.”
    -> hub
* {get_flag("ch9_way") != 0 && not get_flag("ch9_key_voice")} [The Regent wants the key frequency.]
    “The key? The metal one?” Lev waves a hand. “That was for the bosses. I set the frequency myself. My wife’s birthday, in megahertz.” He writes the figures on a scrap. “She laughed. She said a ring would’ve been more romantic.”
    ~ set_flag("ch9_key_voice", true)
    -> hub
+ [What have you got to trade?]
    ~ start_trade("ch9_engineer_lev")
    -> END
+ [See you later. #exit]
    -> END
