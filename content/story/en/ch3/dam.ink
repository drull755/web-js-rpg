// Глава 3. Загоны (Тамара, бунт), Плотина (Павел, «Распределитель», сейф, штурм), баржа «Надежда».

// Порог перепрошивки «Распределителя»: схема «Хора», увиденное ядро «Родника», арифметика квоты.
=== function ch3_quota_thr() ===
~ temp cut = 0
{ get_flag("clue_choir_map"):
    ~ cut = cut + 10
}
{ get_flag("act1_core_seen"):
    ~ cut = cut + 10
}
{ get_flag("clue_quota_math"):
    ~ cut = cut + 10
}
~ return ch_thr(75, cut)

// Бунт начался: Плотина под штурмом, ключ — за Крановщиком.
=== function ch3_storm() ===
~ set_flag("ch3_rust_hostile", true)
~ set_flag("ch3_rust_ally", false)
~ add_rep("rust", -40)
~ set_flag("reveal_ch3_dam_hall", true)
~ set_flag("ch3_dam_storm", true)

=== ch3_captive_tamara ===
# speaker: Tamara
# portrait: ch3_captive_tamara
{ get_flag("ch3_uprising") && get_flag("ch3_way") == 0:
    “The gates are ours. We’ll hold the pens, you take the Dam. The Craneman’s up there. Without him they’re not fighters, they’re a line at the pay window.”
    -> END
}
{ get_flag("ch3_pens_fate"):
  - "freed":
    -> free
  - "released":
    -> free
  - "bought":
    -> free
}
{ get_flag("ch3_tamara_met"):
    {~Tamara speaks almost without moving her lips. “Don’t look at me. Look at the bowl.”|“Still alive. All thirty. I count twice a day.”}
  - else:
    ~ set_flag("ch3_tamara_met", true)
    Behind the wire a woman of about forty sits on the straw, her back straight, as if she were driving a caravan. The people around her sit a little straighter than the rest.
    “Tamara. I ran caravans until a caravan got sold with me in it. Thirty people here. Every week they ship thirty out on the barge and bring in thirty new ones.”
    “They get paid for us in batteries. Forty a head. I asked. I wanted to know if we were expensive.”
    ~ set_flag("clue_zaton_barges", true)
    ~ set_flag("reveal_ch3_dam_hall", true)
}
{ get_flag("ch3_g_captive_disguise") && get_flag("ch3_way") == 0:
    -> inside
}
-> hub

= hub
+ {get_flag("ch3_way") == 0 && not get_flag("ch3_arms_in")} [What would it take for you to rise up?]
    “Iron. A dozen knives, a couple of guns. You can get it in through the guards’ gate, over there. The rest we worked out last winter.”
    ~ set_flag("ch3_plan_told", true)
    -> hub
+ {get_flag("ch3_arms_in") && get_flag("ch3_way") == 0} [The weapons are in. Let’s start.]
    -> uprising
* {gender == "f" && get_flag("ch3_way") == 0 && not get_flag("ch3_g_captive_disguise")} [What if I ended up on this side of the wire?]
    For the first time Tamara looks straight at you.
    “They hardly guard the women’s pen. ‘Women don’t riot.’ Funny, right?” She isn’t laughing. “Gus will write anyone in for money. Or just mouth off to the catcher at the gate.”
    -> hub
+ {get_flag("ch3_way") != 0 && not get_flag("ch3_pens_decided")} [It’s up to me what happens to you now.]
    -> decide
* {quest_status("ch3_side_kos_due") == "active" && get_flag("act1_kos_favor") && not get_flag("act1_kos_threatened")} [I need Rita. Kos’s sister.]
    A young woman steps out from behind Tamara, with the same squint as Kos.
    -> rita
+ [Hang in there. #exit]
    “What else would I do.”
    -> END

= rita
* [Walk her out while the catcher’s back is turned. #check: stealth 50]
    { check("stealth", 50):
        Two shadows along the wire, then a gate, then the road. Rita doesn’t look back. Then she does.
      - else:
        The catcher turns around. Rita bites him, and you finish the job. You leave at a run, and your ribs will remember this.
        ~ hurt(12)
    }
    ~ set_flag("ch3_rita_out", true)
    -> hub
+ {money() >= 60} [Slip the catcher sixty tokens.]
    ~ take_money(60)
    “One got away. It happens,” the catcher tells himself, and writes the same in the log.
    ~ set_flag("ch3_rita_out", true)
    -> hub
+ [Not now.]
    -> hub

= inside
The wire is different from the inside. The straw prickles; it smells of fear and cabbage. Tamara moves over to make room beside her. Nobody asks anything.
“You didn’t have to come,” she says at last.
* [Crack the guards’ weapons locker. #check: lockpick 55 #lock]
    The locker stands right by the women’s pen. Who’d think to guard it here? And from whom? The lock clicks at midnight.
    -> uprising
* [Hit the guard when he opens the door. #check: melee 45 #lock]
    He comes in with a bucket. The bucket makes more noise going down than he does.
    -> uprising
+ [Wait for the shift change: two of them open the door, and there are thirty of us.]
    The door opens. Thirty against two is quick, but not free.
    ~ hurt(12)
    -> uprising
+ [Leave: it isn’t time yet. #exit]
    ~ set_flag("ch3_g_captive_disguise", false)
    Gus signs you back out under the heading “defective.” He seems proud of himself.
    -> END

= uprising
~ set_flag("ch3_uprising", true)
~ set_flag("ch3_captives_freed", true)
~ add_rep("settlers", 5)
~ ch3_storm()
~ ch3_pens("freed")
Nobody shouts. That’s the most frightening part: thirty people stand up in silence, and the gate simply stops being closed.
{ get_flag("ch3_g_captive_disguise"):
    “She sat with us,” someone says behind you, and it gets passed along like a password. The catchers don’t even get to whistle.
}
A searchlight comes on above the Dam. In the machine hall they’re starting up the Craneman’s exoskeleton, and you can hear it from here.
“The Dam’s yours,” says Tamara, picking up somebody else’s club. “We’ll hold the pens. We’ve done enough sitting.”
-> END

= decide
Tamara waits. Thirty people wait with her and pretend not to listen.
+ {has_item("ch3_pen_key") || get_flag("ch3_wardens_down") || get_flag("ch3_crane_down")} [You’re free. All of you.]
    ~ set_flag("ch3_captives_freed", true)
    ~ ch3_pens("freed")
    The gate opens, and for the first few seconds nobody comes out. Then a child does, and everyone after.
    -> END
* [Open the gate at night while the guard’s asleep. #check: lockpick 60 #lock]
    ~ set_flag("ch3_captives_freed", true)
    ~ add_rep("rust", -15)
    ~ ch3_pens("freed")
    By morning there’s nothing in the pens but straw and two big words in charcoal on the wall: “Thank you.”
    -> END
+ [Mother Vera will name a price.]
    “Go and haggle,” Tamara agrees evenly. “We’re not going anywhere just yet.”
    -> END
+ [There’s nothing I can do.]
    ~ ch3_pens("remain")
    “I see.” She turns back to her people and starts dividing the bread. Nobody looks at you anymore, and that’s fair.
    -> END

= free
{ get_flag("ch3_g_captive_disguise"):
    Tamara hugs you with one arm, briefly, caravan style. “We slept on the same straw. That’s family.”
  - else:
    Tamara is tightening a strap on somebody else’s vest. “You came after all. I bet you wouldn’t. I lost, thank God.”
}
“We’re going out past the old riverbed. We’ll put up a settlement. We’ll call it Freehold, there’s nobody to argue with.” She holds out her hand. “Call and we’ll come. We know how to keep track of a debt. We had good teachers.”
{ get_flag("ch3_way") == 0 && not get_flag("ch3_dam_storm"):
    “There’s nobody left here to riot, so you’ll have to get that plate without us. There’s a safe at the Dam, up above the turbines. Want it quiet, crack it. Want it loud, there’s an alarm switch in the same hall. The Craneman will come running with the plate around his neck.”
}
-> END

=== ch3_pn_gate ===
# speaker: Guards’ gate
# portrait: ch3_pens
{ get_flag("ch3_pens_open"):
    The gate stands wide open. On the ground: a dropped club and a list thirty lines long.
    ~ set_flag("poiDone:ch3_pens:ch3_pn_gate", true)
    -> END
}
{ get_flag("ch3_arms_in"):
    The guards’ gate. The iron is already inside, under the straw. The rest is up to Tamara.
    -> END
}
{ get_flag("ch3_way") != 0:
    The guards’ gate, a lock, a bored catcher. What happens to the pens isn’t his call.
    { get_flag("ch3_pens_decided") || get_flag("ch3_wardens_down") || get_flag("ch3_pens_fight"):
        -> END
    }
    -> fight
}
The guards’ gate: a catcher with a net on his belt, a table, a bowl, a kerosene lamp. “Visiting’s on even days. Today’s even, but I’m odd.”
* {get_flag("ch3_plan_told")} [Slip the bundle under the wire at the change of guard. #check: stealth 60]
    { check("stealth", 60):
        The change of guard lasts half a minute: one has already left, the other is still lying about why he’s late. Twenty seconds are enough for you.
        -> armed
      - else:
        “And what have we here?” They get the bundle, and you get a boot. You’ll have to find another approach.
        ~ hurt(10)
        ~ add_rep("rust", -5)
        -> END
    }
* {get_flag("ch3_plan_told")} [Bread for the captives. Are you going to check it, or shall we split it? #check: barter 60 #lock]
    The bread on top is real. The catcher takes two loaves and doesn’t ask why the rest are so heavy.
    -> armed
+ {get_flag("ch3_plan_told") && money() >= 150} [A hundred and fifty, and you saw nothing.]
    ~ take_money(150)
    “I don’t see well at all,” the catcher agrees. “Since childhood. Especially on even days.”
    -> armed
* {gender == "f" && not get_flag("ch3_g_captive_disguise") && get_flag("ch3_tamara_met")} [Mouth off until they lock you up. #check: speech 50 #lock]
    ~ set_flag("ch3_g_captive_disguise", true)
    You explain to the catcher what he is, who his mother is, and where he can put that net. At the third sentence a gate clicks. “You can do your talking in there.” The women’s pen. He didn’t even check you for weapons: “just a woman.”
    -> END
+ [Step away. #exit]
    -> END

= fight
+ [Then you and I will settle it. The hard way.]
    ~ set_flag("ch3_pens_fight", true)
    ~ add_rep("rust", -10)
    The catcher sighs and reaches for his net. “Half an hour. I had half an hour left on my shift.” A second one steps out of the booth.
    -> END
+ [Step away. #exit]
    -> END

= armed
~ set_flag("ch3_arms_in", true)
~ add_xp(150)
A minute later somebody deep in the pen coughs loudly. Twice. That means “thanks” and “soon.”
-> END

// ── Плотина ─────────────────────────────────────────────────────────

=== ch3_engineer_pavel ===
# speaker: Pavel “Cog”
# portrait: ch3_engineer_pavel
{ get_flag("ch3_quota_broken"):
    Pavel sits on the floor in front of the Dispenser, watching it silently hand out filters. “For free. You understand? Just… for free. All this time it could have been doing it for free.”
    -> END
}
{ get_flag("ch3_pavel_met"):
    {~Pavel wipes his hands on a rag, though they’re clean.|“Quietly. He doesn’t like noise.” It’s unclear whether he means the boss or the machine.}
  - else:
    ~ set_flag("ch3_pavel_met", true)
    A balding engineer with a cog on a chain stands by a steel wall. In the wall there’s a window, a tray and a sign: “DISPENSER No. 2. ISSUE UPON INTAKE.”
    “Pavel. They call me Cog. Not because I’m clever. Because other people do the turning.” He nods at the wall. “For every person taken in, forty cells. It beeps and the tray slides out. I hear that beep at home, over dinner.”
    ~ set_flag("clue_quota_math", true)
}
-> hub

= hub
* [Do you know where they’re taken?]
    “I know. I tell my daughter that Daddy fixes refrigerators.” He touches the cog. “Technically, it’s true.”
    -> hub
+ {not get_flag("ch3_pavel_agreed") && get_flag("ch3_way") == 0} [It can be reflashed. Let it give without taking people. #check: speech 50 #lock]
    Pavel is silent, and it’s a long silence, with forty years’ service behind it.
    “The firmware’s on a factory key. The key’s in the service tray. I look at it every day.” He takes a step back from the console. “I’m going for a smoke. Twenty minutes or so. I don’t smoke.”
    ~ set_flag("ch3_pavel_agreed", true)
    -> hub
* {not get_flag("ch3_safe_key") && get_flag("ch3_way") == 0} [I need the key to the safe. Nobody will know. #check: speech 60 #lock]
    “They will. But they’ll think it was Gus, they always think it’s Gus.” He unhooks a little key from the chain, from behind the cog. “Forgive me, Gus.”
    ~ set_flag("ch3_safe_key", true)
    -> hub
+ [Anything for sale?]
    ~ start_trade("ch3_engineer_pavel")
    -> END
+ [I’ll be going. #exit]
    -> END

=== ch3_dh_dispenser ===
# speaker: Dispenser No. 2
# portrait: ch3_dam_hall
{ get_flag("ch3_quota_broken"):
    “ISSUE: UNRESTRICTED. QUOTA: CANCELED BY OPERATOR.” The tray slides out and back in, as if breathing.
    ~ set_flag("poiDone:ch3_dam_hall:ch3_dh_dispenser", true)
    -> END
}
{ get_flag("ch3_way") != 0:
    “ISSUE UPON INTAKE. AWAITING DELIVERY.” The machine waits. It’s good at waiting.
    -> END
}
“DISPENSER No. 2. ISSUE UPON INTAKE. TAKEN IN DURING SERVICE PERIOD: 41,206.” The digits flicker: the tray jams, and one issue in three fails. Vera would give anything for this repair.
* [Fix the mechanism: let it work the way it did. #check: repair 70 #lock]
    ~ add_rep("rust", 10)
    ~ set_flag("poiDone:ch3_dam_hall:ch3_dh_dispenser", true)
    A drive, a belt, three hours. The tray runs like new. An hour later Vera’s people bring the plate, wrapped in a napkin: “For good work.”
    Somewhere above, something beeps. Forty cells. You fixed that, too.
    ~ ch3_take_key("engineer")
    -> END
* {get_flag("ch3_pavel_agreed")} [Reflash it: let it just give. #check: electronics {ch3_quota_thr()} #lock]
    -> reflash
+ {not get_flag("ch3_pavel_agreed")} [Examine the service tray.]
    The factory firmware key is in the tray. So is an engineer’s hand, gently but firmly sliding it shut. You’ll need to talk to Pavel first.
    -> END
+ [Step away. #exit]
    -> END

= reflash
Line by line. “ISSUE UPON INTAKE”: strike it. “ISSUE UPON REQUEST.” The machine asks: “OPERATOR?” You type “213,” just to see what happens.
“ACCEPTED.” It didn’t even stop to think.
The speaker above the tray clicks. “You are taking voices away from me,” says the Voice. There’s no anger in it. There’s something worse: arithmetic. “Each of them would have been alive. In a way.”
~ add_rep("voice", -15)
~ set_flag("ch3_quota_broken", true)
~ set_flag("poiDone:ch3_dam_hall:ch3_dh_dispenser", true)
By evening Vera comes in person. She looks at the tray, handing out filters for nothing. She does the math. Then she gives you the plate and has the pens opened: feeding thirty people who aren’t worth anything anymore is a loss.
The kindest deed in the history of the Hook was booked under “optimization.”
~ ch3_take_key("engineer")
~ ch3_pens("released")
-> END

=== ch3_dh_safe ===
# speaker: The Dam safe
# portrait: ch3_dam_hall
{ get_flag("ch3_way") != 0:
    The safe is locked. The plate isn’t in it anymore. Nobody has told the watchman.
    ~ set_flag("poiDone:ch3_dam_hall:ch3_dh_safe", true)
    -> END
}
A gallery above the turbines. The night shift walks below; up here is a steel safe with a plate reading “PROPERTY OF MOTHER.”
{ get_flag("ch3_dh_sneaked"):
    -> safe
}
* [Wait for the shift to move to the far end. #check: stealth 65]
    { check("stealth", 65):
        ~ set_flag("ch3_dh_sneaked", true)
        The footsteps recede. The gallery hums underfoot, but the turbines hum louder.
        -> safe
      - else:
        ~ set_flag("ch3_dh_sneaked", true)
        ~ hurt(15)
        A rivet skips out from under your boot and rings down the steps all the way to the bottom. They shoot at random, but one bullet finds you. You lie behind the safe for an hour until the shift decides it was rats.
        -> safe
    }
+ [Leave. #exit]
    -> END

= safe
* {get_flag("ch3_safe_key")} [Open it with Pavel’s key.]
    -> plate
* [Crack it. #check: lockpick 70 #lock]
    Seven minutes, four clicks, one drop of sweat. The door opens without a sound.
    -> plate
+ [Leave. #exit]
    -> END

= plate
The toothed plate lies on velvet, next to somebody’s baby teeth in a matchbox. So Mother Vera once had something besides the Hook.
* [Make a copy on the bench and put the original back. #check: electronics 55 #lock]
    ~ set_flag("ch3_key_copied", true)
    The bench hums, burning tooth after tooth. The copy is warm. The original goes back on the velvet just as it lay.
    Nobody will know. But someone was on the gallery that night, and Vera needs a name. In a week she’ll settle on Gus: he has the face for it.
    ~ ch3_take_key("theft")
    -> END
+ [Take the original.]
    ~ add_rep("rust", -15)
    The velvet is bare. In the morning the Dam will be in an uproar. They’ll look for the biggest coward around, and they’ll find Gus before breakfast.
    ~ ch3_take_key("theft")
    -> END

=== ch3_dh_gate ===
# speaker: The Dam searchlight
# portrait: ch3_dam_hall
{ get_flag("ch3_crane_down"):
    The searchlight is smashed. Under it cools a heap of iron that was the Craneman not long ago.
    ~ set_flag("poiDone:ch3_dam_hall:ch3_dh_gate", true)
    -> END
}
{ get_flag("ch3_dam_storm"):
    The searchlight sweeps the hall. The Craneman is in here somewhere; you can hear the hydraulics hiss.
    -> END
}
{ get_flag("ch3_way") != 0:
    The searchlight stares lazily at the ceiling. You have the key, and there’s nobody to fight.
    -> END
}
An alarm switch and a microphone: “ALERT. CALL THE CRANEMAN.” When the alarm goes, the first thing Mother Vera’s champion does is take the plate from the safe and hang it around his neck like a medallion.
+ [Throw the switch and take the key by force.]
    ~ ch3_storm()
    A siren. Below, an exoskeleton built from a harbor crane and a bad temper comes to life. There’s no way back, but there wasn’t one before either.
    -> END
+ [Leave it alone. #exit]
    -> END

// ── Баржа «Надежда» ─────────────────────────────────────────────────

=== ch3_gb_log ===
# speaker: Wheelhouse of the Hope
# portrait: ch3_ghost_barge
{ quest_status("ch3_side_ghost_barge") == "none":
    The wheelhouse is buried in sand up to the windows. A rusty plate on the door reads “Hope.” Something rustles inside.
    -> END
}
The captain’s log lies under a compass whose needle still points to water.
“Run 1. Cargo: 30 people. Settlers, I was told. A woman asked if there’d be a school there. I said there would.”
“Run 2. REFUSED. Crew stands with me.” Below, in another hand: “Captain replaced. Crew replaced. Run 2 completed.”
~ set_flag("clue_zaton_barges", true)
~ set_flag("ch3_barge_log", true)
~ set_flag("poiDone:ch3_ghost_barge:ch3_gb_log", true)
A harpoon gun hangs on two hooks over the bunk. The captain was evidently getting ready to talk to management.
~ give_item("ch3_harpoon", 1)
~ give_item("ammo_harpoon", 6)
-> END
