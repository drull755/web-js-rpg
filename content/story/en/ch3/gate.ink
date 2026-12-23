// Глава 3 «Ржавый крюк». Шлагбаум и Ржавое море: вход в Крюк (стадия gate).

// Внутрь пустили: дальше разговаривают Вера и рынок.
=== function ch3_pass() ===
~ set_flag("ch3_gate_passed", true)
~ set_flag("poiDone:ch3_scrap_sea:ch3_ss_drain", true)

=== ch3_toll_keeper ===
# speaker: Splinter
# portrait: ch3_toll_keeper
{ get_flag("ch3_toll_fight") && not get_flag("ch3_toll_cleared"):
    Splinter sits under the table, hugging the cash box to his stomach. “I only count the money here, I’m the bookkeeper! If you have to shoot, shoot the three with the clubs!”
    -> END
}
{ get_flag("ch3_toll_cleared") && not get_flag("ch3_gate_passed"):
    Splinter raises the barrier himself and steps well back, just in case. “After you I’ve got no guards left, so there’s nobody to make you pay. Go through for free, only leave the cash box alone, I signed for it.”
    ~ ch3_pass()
    -> END
}
{ get_flag("ch3_gate_passed"):
    {~“Go on through, you’re all settled. Just don’t stand under the boom, you’re holding up my entire freight turnover.”|Splinter lifts the barrier with his foot without looking up from his crossword. “Help me out: fee for passage, five letters. ‘Toll’ doesn’t fit, and in ten years on this job I never learned another word for it.”}
    -> END
}
{ get_flag("ch3_toll_met"):
    “Ah, you again. Getting into the Hook costs a hundred tokens, same as last time. I wouldn’t put it off, because we’ve got inflation scheduled for tomorrow.”
  - else:
    ~ set_flag("ch3_toll_met", true)
    The barrier is made from the boom of a harbor crane. A skinny man with a cash box and a nail behind his ear sits under the awning. Behind him, three men with clubs stand around looking bored.
    “The name’s Splinter, and I collect the toll. It’s a hundred tokens to get into the Hook, and without that you won’t get to Mother Vera or her market. Getting out is free, only not everybody lives that long. I’m kidding. Almost everybody does.”
}
{ get_flag("act1_kos_threatened"):
    He checks a list and stops smiling. “Oh. You’ve got a line all to yourself. Kos holds a grudge against you, and his orders are not to let this one in for a hundred tokens or for two hundred. So money won’t get you past me, and there’s no use asking.”
}
-> hub

= hub
* {get_flag("ch2_lark_friend")} [Lark sent me.]
    “The redhead sent you? Lark? And you’re still alive?” Splinter whistles, and the barrier creeps up. “She doesn’t vouch for just anybody. Go on in, no toll, because if she hears I took your money, I’m the one who’ll catch it.”
    ~ ch3_pass()
    -> END
* {get_flag("act1_kos_favor") && not get_flag("act1_kos_threatened")} [Kos will vouch for me.]
    “I see it, I see it. There’s a check mark by your name on my list, and next to it Kos wrote ‘debtor’ in his own hand. He never says anything nicer about anyone, so go on in, no toll.”
    ~ ch3_pass()
    -> END
+ {money() >= 100 && not get_flag("act1_kos_threatened")} [A hundred tokens. Here.]
    ~ take_money(100)
    ~ set_flag("ch3_toll_paid", true)
    Splinter counts the tokens twice and hangs a tin tag around your neck. “There, now you’re a guest. Don’t lose the tag, because around here a person without one counts as merchandise, and merchandise doesn’t go to the market, it goes to the pens.”
    ~ ch3_pass()
    -> END
* {not get_flag("act1_kos_threatened")} [A hundred is for caravans. On foot it’s fifty. #check: barter 55 #lock]
    { money() >= 50:
        ~ take_money(50)
        ~ set_flag("ch3_toll_paid", true)
        “You read the rules,” says Splinter, crestfallen. “They’ve been hanging here for ten years and nobody ever reads them, that’s what keeps this cash box full. Fine, it’s fifty on foot. Go on in.”
        ~ ch3_pass()
        -> END
      - else:
        “All right, rules are rules, it’s fifty on foot. So where is it, this fifty?” Your pockets don’t have that much in them. Splinter is sincerely sorry for you, but the barrier stays down.
        -> hub
    }
* [What if I go around?]
    “Going around means crossing the Scrap Sea, that big dump along our fence. There are dogs roaming it, and riflemen too. There’s also a concrete drain under the fence that leads straight into the Hook, but I know nothing about it and I don’t recommend it.”
    ~ set_flag("reveal_ch3_scrap_sea", true)
    -> hub
* [Raise the barrier. Or I will.]
    ~ set_flag("ch3_toll_fight", true)
    ~ set_flag("ch3_rust_hostile", true)
    ~ add_rep("rust", -20)
    “Boys, we’ve got a self-service customer here, wants to open the barrier without us!” Splinter yells and dives under the table with the cash box.
    -> END
+ [Later. #exit]
    “Take your time, think it over. The barrier isn’t going anywhere, and as you can see, there’s nobody in line behind you.”
    -> END

=== ch3_ss_drain ===
# speaker: Drain under the fence
# portrait: ch3_scrap_sea
{ get_flag("ch3_gate_passed"):
    This is the drain under the fence that leads into the Hook. You don’t need it anymore: you have a more comfortable way in now.
    -> END
}
A concrete drain runs under the fence, straight into the Hook. Up top a sentry walks with a lantern: twenty steps one way, twenty back, and at the end of every round he spits over the edge.
* [Slip through between spits. #check: stealth 55]
    { check("stealth", 55):
        The spit goes down, the sentry turns away, and you crawl under the fence. The other side smells of frying and machine oil: you’re in the Hook.
        ~ add_xp(150)
        ~ ch3_pass()
        -> END
      - else:
        The lantern jerks your way, and the dogs start barking. You tear through the wire, leaving part of your sleeve on it, and part of yourself. But when you get clear, you’re on the far side of the fence, inside the Hook.
        ~ hurt(15)
        ~ add_rep("rust", -5)
        ~ ch3_pass()
        -> END
    }
+ [Step away. #exit]
    -> END
