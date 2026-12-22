// Глава 3 «Ржавый крюк». Шлагбаум и Ржавое море: вход в Крюк (стадия gate).

// Внутрь пустили: дальше разговаривают Вера и рынок.
=== function ch3_pass() ===
~ set_flag("ch3_gate_passed", true)
~ set_flag("poiDone:ch3_scrap_sea:ch3_ss_drain", true)

=== ch3_toll_keeper ===
# speaker: Splinter
# portrait: ch3_toll_keeper
{ get_flag("ch3_toll_fight") && not get_flag("ch3_toll_cleared"):
    Splinter sits under the table with the cash box on his knees. “I’m the bookkeeper! Shoot the ones with the clubs!”
    -> END
}
{ get_flag("ch3_gate_passed"):
    {~“Move along, move along. You’re holding up the freight.”|Splinter lifts the barrier with his foot without looking up from his crossword. “‘Fee for passage,’ five letters. ‘Toll’ doesn’t fit.”}
    -> END
}
{ get_flag("ch3_toll_met"):
    “You again. A hundred tokens, same as before. Inflation starts tomorrow.”
  - else:
    ~ set_flag("ch3_toll_met", true)
    The barrier is made from the boom of a harbor crane. A skinny man with a cash box and a nail behind his ear sits under the awning. Behind him, three men with clubs stand around looking bored.
    “Splinter. Getting into the Hook is a hundred. Getting out is free, but not everybody lives that long. Kidding. Almost everybody does.”
}
{ get_flag("act1_kos_threatened"):
    He checks a list and stops smiling. “Oh. You’ve got a line all to yourself. Kos’s orders: this one doesn’t get in. Not for a hundred, not for two.”
}
-> hub

= hub
* {get_flag("ch2_lark_friend")} [Lark sent me.]
    “The redhead? And you’re alive?” Splinter whistles and the barrier creeps up. “She doesn’t vouch for just anybody. Go on in, no toll, or I’m the one who’ll catch it.”
    ~ ch3_pass()
    -> END
* {get_flag("act1_kos_favor") && not get_flag("act1_kos_threatened")} [Kos will vouch for me.]
    “I see, I see. There’s a check mark by your name and the word ‘debtor.’ From Kos that’s the best reference there is.”
    ~ ch3_pass()
    -> END
+ {money() >= 100 && not get_flag("act1_kos_threatened")} [A hundred tokens. Here.]
    ~ take_money(100)
    ~ set_flag("ch3_toll_paid", true)
    Splinter counts it twice and hangs a tin tag around your neck. “Don’t lose it. Without a tag, around here you’re merchandise.”
    ~ ch3_pass()
    -> END
* {not get_flag("act1_kos_threatened")} [A hundred is for caravans. On foot it’s fifty. #check: barter 55 #lock]
    { money() >= 50:
        ~ take_money(50)
        ~ set_flag("ch3_toll_paid", true)
        “You read the rules,” says Splinter, crestfallen. “Nobody reads the rules. Fifty, go on.”
        ~ ch3_pass()
        -> END
      - else:
        “Fifty. Agreed. And where is it?” Nowhere. Splinter sympathizes. The barrier doesn’t.
        -> hub
    }
* [What if I go around?]
    “Going around means the Scrap Sea. It’s a dump. There’s dogs, and riflemen, and a drain under the fence that I know nothing about and don’t recommend.”
    ~ set_flag("reveal_ch3_scrap_sea", true)
    -> hub
* [Raise the barrier. Or I will.]
    ~ set_flag("ch3_toll_fight", true)
    ~ set_flag("ch3_rust_hostile", true)
    ~ add_rep("rust", -20)
    “Boys, we’ve got a self-service customer!” Splinter yells and dives under the table with the cash box.
    -> END
+ [Later. #exit]
    “Take your time. There’s nobody in line behind you.”
    -> END

=== ch3_ss_drain ===
# speaker: Drain under the fence
# portrait: ch3_scrap_sea
{ get_flag("ch3_gate_passed"):
    The drain under the fence. You already know a more comfortable way in.
    -> END
}
A concrete drain runs under the Hook’s fence. Up top a sentry walks with a lantern: twenty steps one way, twenty back, spit.
* [Slip through between spits. #check: stealth 55]
    { check("stealth", 55):
        The spit goes down, you go forward. The other side of the fence smells of frying and machine oil.
        ~ add_xp(150)
        ~ ch3_pass()
        -> END
      - else:
        The lantern jerks. Dogs. You scramble out through the wire, leaving part of your sleeve on it, and part of yourself. But when you get out, you’re inside.
        ~ hurt(15)
        ~ add_rep("rust", -5)
        ~ ch3_pass()
        -> END
    }
+ [Step away. #exit]
    -> END
