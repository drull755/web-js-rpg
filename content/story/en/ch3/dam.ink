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
    “The gates are ours now, and we’ll hold the pens without you. You go to the machine hall at the Dam: the Craneman’s in there, and the plate you’re after is hanging around his neck. Bring him down and the rest will scatter, because without him they’re not fighters, they’re a line at the pay window.”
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
    {~Tamara speaks almost without moving her lips. “Don’t look at me while we talk, look at the bowl. The catchers think you’re here to feed us, so let them go on thinking it.”|“We’re still alive, all thirty of us. I count heads every morning and every night, so nobody disappears on the quiet, the way they like it here.”}
  - else:
    ~ set_flag("ch3_tamara_met", true)
    Behind the wire a woman of about forty sits on the straw, her back straight, as if she were driving a caravan. The people around her hold themselves a little straighter than the rest.
    “My name’s Tamara. I ran caravans until one of them got sold to the Rust with me in it. There are thirty of us here. Every week they ship thirty people out to Zaton on the barge, and not one has ever come back, and then they bring in thirty new ones to fill the space. They haven’t touched me so far, because the pens stay quiet with me around.”
    “The Dam pays for us in batteries, forty for each person: hand over the people, and the machine pays out. I asked a catcher myself what we go for. I wanted to know if we were expensive.”
    ~ set_flag("clue_zaton_barges", true)
    ~ set_flag("reveal_ch3_dam_hall", true)
}
{ get_flag("ch3_g_captive_disguise") && get_flag("ch3_way") == 0:
    -> inside
}
-> hub

= hub
+ {get_flag("ch3_way") == 0 && not get_flag("ch3_arms_in")} [What would it take for you to rise up?]
    “We need weapons: a dozen knives and a couple of guns. You can get them in through the guards’ gate, over there, where the catcher sits. Wait for the change of guard, hide the iron under some bread, or just pay him. Then come back to me and we’ll start. The rest we worked out last winter.”
    ~ set_flag("ch3_plan_told", true)
    -> hub
+ {get_flag("ch3_arms_in") && get_flag("ch3_way") == 0} [The weapons are in. Let’s start.]
    -> uprising
* {gender == "f" && get_flag("ch3_way") == 0 && not get_flag("ch3_g_captive_disguise")} [What if I ended up on this side of the wire?]
    For the first time Tamara looks straight at you.
    “They hardly guard the women’s pen, because the catchers are sure women don’t riot. Funny, right?” She isn’t laughing. “Getting in here is easy. Gus at the market will write anyone into a shipment for money. Or you can do it for free: mouth off to the catcher at the gate and he’ll lock you up himself. From in here we could start without any smuggled guns.”
    -> hub
+ {get_flag("ch3_way") != 0 && not get_flag("ch3_pens_decided")} [It’s up to me what happens to you now.]
    -> decide
* {quest_status("ch3_side_kos_due") == "active" && get_flag("act1_kos_favor") && not get_flag("act1_kos_threatened")} [I need Rita. Kos’s sister.]
    A young woman steps out from behind Tamara, with the same squint as Kos. This is Rita.
    -> rita
+ [Hang in there. #exit]
    “I’m hanging in, what else would I do. I’ve got twenty-nine people looking at me in here, and if I fall apart, they all will.”
    -> END

= rita
* [Walk her out while the catcher’s back is turned. #check: stealth 50]
    { check("stealth", 50):
        Two shadows slip along the wire, through a side gate and out onto the road. Rita promises herself she won’t look back, and then she does.
      - else:
        The catcher turns around too soon. Rita bites his hand, you finish the job, and the two of you run all the way to the road. Your ribs will remember this.
        ~ hurt(12)
    }
    ~ set_flag("ch3_rita_out", true)
    -> hub
+ {money() >= 60} [Slip the catcher sixty tokens.]
    ~ take_money(60)
    “One of them got away while my back was turned. Well, it happens,” the catcher tells himself, and writes it in the log in the same words. Rita is already outside the gate.
    ~ set_flag("ch3_rita_out", true)
    -> hub
+ [Not now.]
    -> hub

= inside
The wire looks very different from the inside. The straw prickles, and the place smells of fear and cabbage. Tamara moves over to make room beside her, and nobody asks anything.
“You didn’t have to come here,” she says at last. “People don’t usually end up in this place by choice. Tell me when to start, and we’ll all get up at once.”
* [Crack the guards’ weapons locker. #check: lockpick 55 #lock]
    The weapons locker stands right by the women’s pen: it never occurred to anyone to keep it away from women. At midnight the lock gives a quiet click, and the knives go from hand to hand.
    -> uprising
* [Hit the guard when he opens the door. #check: melee 45 #lock]
    The guard comes in with a bucket and never works out what happened. The bucket makes more noise going down than he does.
    -> uprising
+ [Wait for the shift change: two of them open the door, and there are thirty of us.]
    The door opens, and thirty people get up against two guards. It’s over quickly, but you take your share of knocks in the scramble.
    ~ hurt(12)
    -> uprising
+ [Leave: it isn’t time yet. #exit]
    ~ set_flag("ch3_g_captive_disguise", false)
    Gus signs you back out and writes “defective” in the box marked “reason.” He seems proud of himself.
    -> END

= uprising
~ set_flag("ch3_uprising", true)
~ set_flag("ch3_captives_freed", true)
~ add_rep("settlers", 5)
~ ch3_storm()
~ ch3_pens("freed")
Nobody shouts, and that’s the most frightening part. Thirty people stand up in silence, and the gate simply stops being closed.
{ get_flag("ch3_g_captive_disguise"):
    “She sat on the same straw as us,” someone says behind you, and it gets passed along like a password. The catchers don’t even get to whistle.
}
A searchlight comes on above the Dam. In the machine hall they’re starting up the exoskeleton of the Craneman, Mother Vera’s best fighter, and you can hear it even from here.
“Here’s how it goes: you take the Dam, we take the pens,” says Tamara, picking up somebody else’s club. “When the alarm sounds, the Craneman hangs that plate of yours around his neck, so go to the machine hall and take it off him. As for us, we’ve done enough sitting.”
-> END

= decide
Tamara waits to hear what you’ve decided. Twenty-nine more people wait with her and pretend not to listen.
+ {has_item("ch3_pen_key") || get_flag("ch3_wardens_down") || get_flag("ch3_crane_down")} [You’re free. All of you.]
    ~ set_flag("ch3_captives_freed", true)
    ~ ch3_pens("freed")
    The gate opens, and for the first few seconds nobody comes out. Then a child does, and everyone after.
    -> END
* [Open the gate at night while the guard’s asleep. #check: lockpick 60 #lock]
    ~ set_flag("ch3_captives_freed", true)
    ~ add_rep("rust", -15)
    ~ ch3_pens("freed")
    By morning there’s nobody left in the pens, only straw and two words in charcoal across the whole wall: “Thank you.”
    -> END
+ [Mother Vera will name a price.]
    “Go and haggle,” Tamara agrees evenly. “She sells us by the head, so she’ll sell us to you too, if you can agree on a price. We’ll wait. We’re in no hurry to go anywhere before the next barge.”
    -> END
+ [There’s nothing I can do.]
    ~ ch3_pens("remain")
    “I see. At least you said it to my face.” She turns back to her people and starts dividing the bread. Nobody looks at you anymore, and that’s fair.
    -> END

= free
{ get_flag("ch3_g_captive_disguise"):
    Tamara hugs you with one arm, briefly, caravan style. “You and I slept on the same straw, and among caravan folk that counts as blood. So you’re family now. Get used to it.”
  - else:
    Tamara is tightening a strap on somebody else’s vest. “You came after all. We had a bet going on whether you’d come back for us, and I bet you wouldn’t. I lost two crackers, and thank God for that.”
}
“We’re heading out past the old riverbed to build a settlement of our own. We’ll call it Freehold, since there’s nobody out there to argue.” She holds out her hand. “If things get rough, call and we’ll come. We know how to keep track of a debt. The Rust were good teachers.”
{ get_flag("ch3_way") == 0 && not get_flag("ch3_dam_storm"):
    “There’s nobody left here to riot, so you’ll have to get that plate without us. It’s in the machine hall at the Dam, in a safe on the gallery above the turbines. You can crack the safe, or talk the engineer, Pavel, into giving you the key. If you don’t mind a fight, throw the alarm switch in the same hall: the Craneman will come running with the plate around his neck, and you can take it off him. Or try bargaining for it with Mother Vera.”
}
-> END

=== ch3_pn_gate ===
# speaker: Guards’ gate
# portrait: ch3_pens
{ get_flag("ch3_pens_open"):
    The gate to the pens stands wide open. On the ground lie a dropped club and a list thirty lines long.
    ~ set_flag("poiDone:ch3_pens:ch3_pn_gate", true)
    -> END
}
{ get_flag("ch3_arms_in"):
    This is the guards’ gate. The weapons are already inside, hidden under the straw. The rest is up to Tamara: tell her it’s time to start.
    -> END
}
{ get_flag("ch3_way") != 0:
    A bored catcher stands by the locked gate. What happens to the pens isn’t his call: that’s a matter for Mother Vera or Tamara.
    { get_flag("ch3_pens_decided") || get_flag("ch3_wardens_down") || get_flag("ch3_pens_fight"):
        -> END
    }
    -> fight
}
At the gate a catcher with a net on his belt sits behind a table with a bowl and a kerosene lamp. “Visits are on even days. Today’s even, but I’m odd, so you won’t be seeing any captives until I change my mind.”
* {get_flag("ch3_plan_told")} [Slip the bundle under the wire at the change of guard. #check: stealth 60]
    { check("stealth", 60):
        The change of guard lasts half a minute: one catcher has already left, and the other is still lying to his boss about why he’s late. Twenty seconds are enough for you to push the bundle through.
        -> armed
      - else:
        “And what’s this little present?” The catcher takes the bundle of weapons, and you get a boot in the ribs. This way won’t work again, so you’ll have to find another: hide the iron under some bread, or pay.
        ~ hurt(10)
        ~ add_rep("rust", -5)
        -> END
    }
* {get_flag("ch3_plan_told")} [Bread for the captives. Are you going to check it, or shall we split it? #check: barter 60 #lock]
    The bread on top is real. The catcher helps himself to two loaves and doesn’t ask why the rest are so heavy.
    -> armed
+ {get_flag("ch3_plan_told") && money() >= 150} [A hundred and fifty, and you saw nothing.]
    ~ take_money(150)
    “Well, I don’t see well at all,” the catcher agrees, scooping up the tokens. “It’s plagued me since I was a boy, and it’s worst on even days. Take your bundle in while I give this lamp a wipe.”
    -> armed
* {gender == "f" && not get_flag("ch3_g_captive_disguise") && get_flag("ch3_tamara_met")} [Mouth off until they lock you up. #check: speech 50 #lock]
    ~ set_flag("ch3_g_captive_disguise", true)
    You explain to the catcher in detail what he is, who his mother is, and where he can put that net. At the third sentence a gate clicks. “You can do your talking in the women’s pen, they’re all talkers in there.” He didn’t even check you for weapons: “What’s she going to do? She’s just a woman.”
    -> END
+ [Step away. #exit]
    -> END

= fight
+ [Then you and I will settle it. The hard way.]
    ~ set_flag("ch3_pens_fight", true)
    ~ add_rep("rust", -10)
    The catcher sighs and reaches for his net. “I had half an hour left on my shift, that’s all. Couldn’t you have picked a fight with the next guy?” A second one steps out of the booth.
    -> END
+ [Step away. #exit]
    -> END

= armed
~ set_flag("ch3_arms_in", true)
~ add_xp(150)
A minute later somebody deep in the pen coughs loudly, twice. That means “thanks” and “soon.” Now you just have to tell Tamara the weapons are in place.
-> END

// ── Плотина ─────────────────────────────────────────────────────────

=== ch3_engineer_pavel ===
# speaker: Pavel “Cog”
# portrait: ch3_engineer_pavel
{ get_flag("ch3_quota_broken"):
    Pavel sits on the floor in front of the Dispenser, watching it silently hand out filters. “It’s giving them away for free, you understand? It doesn’t need a single person for it. All this time it could have worked for free, and I stood right next to it and never once tried.”
    -> END
}
{ get_flag("ch3_pavel_met"):
    {~Pavel wipes his hands on a rag, though they’re clean. “Go ahead, just keep it short. I’m with this machine from morning till night, and they keep an eye on me, too.”|“Keep your voice down, he doesn’t like noise around him.” It’s unclear whether he means the boss or the machine.}
  - else:
    ~ set_flag("ch3_pavel_met", true)
    A balding engineer with a cog on a chain stands by a steel wall. In the wall there’s a window, a tray and a sign: “DISPENSER No. 2. ISSUE UPON INTAKE.”
    “I’m Pavel, but they call me Cog. Not because I’m clever, but because other people do the turning.” He nods at the wall. “For every person handed over, this machine gives out forty power cells. It beeps, and the tray slides out. I’ve started hearing that beep at home, over dinner. Now the tray keeps jamming, and Mother Vera would give anything to have it fixed, even that plate from the safe up on the gallery. I’m in no hurry to fix it.”
    ~ set_flag("clue_quota_math", true)
}
-> hub

= hub
* [Do you know where they’re taken?]
    “I know. They’re taken to Zaton on the barge, and I get a salary for it. I tell my daughter that Daddy fixes refrigerators.” He touches the cog on its chain. “Technically, it’s true. If somebody taught this machine to work without people, I wouldn’t stand in the way.”
    -> hub
+ {not get_flag("ch3_pavel_agreed") && get_flag("ch3_way") == 0} [It can be reflashed. Let it give without taking people. #check: speech 50 #lock]
    Pavel is silent, and it’s a long silence, with forty years’ service behind it.
    “You change the firmware with a factory key, and it’s in the service tray. Every day I look at it, and every day I slide the tray shut again.” He takes a step back from the console. “I’m going out for a smoke now, for twenty minutes or so. The key’s in the tray, and nobody will be watching the Dispenser’s console. Go up to it and do what you came to do, I won’t see a thing. I don’t actually smoke.”
    ~ set_flag("ch3_pavel_agreed", true)
    -> hub
* {not get_flag("ch3_safe_key") && get_flag("ch3_way") == 0} [I need the key to the safe. Nobody will know. #check: speech 60 #lock]
    “They’ll find out, they always do. But they’ll think it was Gus, they always think it’s Gus.” He unhooks a little key hidden behind the cog on his chain. “The safe’s upstairs, on the gallery above the turbines. Wait until the shift has moved well away. And forgive me, Gus.”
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
    “UNRESTRICTED ISSUE: NO INTAKE OF PERSONS REQUIRED. QUOTA CANCELED BY OPERATOR.” The tray slides out and back in, as if breathing.
    ~ set_flag("poiDone:ch3_dam_hall:ch3_dh_dispenser", true)
    -> END
}
{ get_flag("ch3_way") != 0:
    “ITEMS ARE ISSUED ONLY AFTER INTAKE OF PERSONS. AWAITING NEXT DELIVERY.” The machine waits, and it’s good at waiting.
    -> END
}
“DISPENSER No. 2. ITEMS ARE ISSUED AFTER INTAKE OF PERSONS. TOTAL TAKEN IN DURING SERVICE PERIOD: 41,206.” The digits on the screen flicker: the tray jams, and one issue in three fails. Mother Vera would give anything for this repair, even the Choir Key.
* [Fix the mechanism: let it work the way it did. #check: repair 70 #lock]
    ~ add_rep("rust", 10)
    ~ set_flag("poiDone:ch3_dam_hall:ch3_dh_dispenser", true)
    The drive and the belt take you three hours, but the tray runs like new. An hour later Mother Vera’s people bring the plate, wrapped in a napkin, with a note: “For good work.”
    Somewhere above, something beeps: the machine has taken in a person and paid out forty cells. You fixed that, too.
    ~ ch3_take_key("engineer")
    -> END
* {get_flag("ch3_pavel_agreed")} [Reflash it: let it just give. #check: electronics {ch3_quota_thr()} #lock]
    -> reflash
+ {not get_flag("ch3_pavel_agreed")} [Examine the service tray.]
    The factory firmware key is in the tray. But Pavel slides it shut, gently and firmly: as long as he’s standing at the console, you can’t reflash the machine. Talk to him first and persuade him to step away.
    -> END
+ [Step away. #exit]
    -> END

= reflash
You go through the firmware line by line, strike out “ISSUE UPON INTAKE” and write “ISSUE UPON REQUEST.” The machine asks: “ENTER OPERATOR NUMBER.” You type “213,” just to see what happens.
“NUMBER ACCEPTED. CHANGES SAVED.” The machine didn’t even stop to think.
The speaker above the tray clicks. “You are taking voices away from me,” says the Voice. “No more people will be brought here, and I will have no new voices.” There’s no anger in it. There’s something worse: arithmetic. “Each of those people would have been alive. In a way.”
~ add_rep("voice", -15)
~ set_flag("ch3_quota_broken", true)
~ set_flag("poiDone:ch3_dam_hall:ch3_dh_dispenser", true)
By evening Mother Vera comes in person, looks at the tray handing out filters for nothing, and does the math in her head. Then she gives you the plate and has the pens opened: feeding thirty people nobody pays for anymore is a dead loss.
The kindest deed in the history of the Hook was booked under “optimization.”
~ ch3_take_key("engineer")
~ ch3_pens("released")
-> END

=== ch3_dh_safe ===
# speaker: The Dam safe
# portrait: ch3_dam_hall
{ get_flag("ch3_way") != 0:
    The safe is locked, but you don’t need it anymore: you already have the Choir Key. Nobody has told the watchman, so he goes on guarding the safe.
    ~ set_flag("poiDone:ch3_dam_hall:ch3_dh_safe", true)
    -> END
}
This is the gallery above the turbines. The night shift walks below, and up here stands a steel safe with a plate reading “PROPERTY OF MOTHER.” This is where Mother Vera keeps the Choir Key.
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
    It takes seven minutes, four clicks and one drop of sweat. The safe door opens without a sound.
    -> plate
+ [Leave. #exit]
    -> END

= plate
The toothed plate lies on velvet, next to somebody’s baby teeth in a matchbox. So Mother Vera once had something besides the Hook.
* [Make a copy on the bench and put the original back. #check: electronics 55 #lock]
    ~ set_flag("ch3_key_copied", true)
    The bench hums, burning tooth after tooth, and the copy comes out still warm. You put the original back on the velvet just as it lay.
    Nobody will notice anything missing. But someone was seen on the gallery that night, and Mother Vera needs a name. In a week she’ll settle on Gus, because he has the face for it.
    ~ ch3_take_key("theft")
    -> END
+ [Take the original.]
    ~ add_rep("rust", -15)
    The velvet is bare. In the morning the Dam will be in an uproar, they’ll start looking for the biggest coward around, and they’ll find Gus before breakfast.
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
    The searchlight sweeps the hall. The Craneman is in here somewhere: you can hear the hydraulics of his exoskeleton hiss.
    -> END
}
{ get_flag("ch3_way") != 0:
    The searchlight stares lazily at the ceiling. You already have the key, and there’s nobody left to fight here.
    -> END
}
Here’s an alarm switch and a microphone with a sign: “ALERT. CALL THE CRANEMAN.” The Craneman is Mother Vera’s best fighter. When the alarm goes, the first thing he does is take the plate from the safe and hang it around his neck like a medallion.
+ [Throw the switch and take the key by force.]
    ~ ch3_storm()
    A siren wails, and below, an exoskeleton built from a harbor crane and a bad temper comes to life. There’s no way back, but there wasn’t one before either.
    -> END
+ [Leave it alone. #exit]
    -> END

// ── Баржа «Надежда» ─────────────────────────────────────────────────

=== ch3_gb_log ===
# speaker: Wheelhouse of the Hope
# portrait: ch3_ghost_barge
{ quest_status("ch3_side_ghost_barge") == "none":
    The wheelhouse is buried in sand up to the windows. A rusty plate on the door reads “Hope,” and something rustles inside. Gus, the dockmaster at the market, might know something about this barge.
    -> END
}
The captain’s log lies under a compass whose needle still points to water.
“Run 1. The cargo is thirty people. I was told they were settlers. A woman asked me if there’d be a school there, and I said there would.”
“Run 2. I refused to take them, and my crew stands with me.” Below, in another hand: “Captain replaced, crew replaced. Run 2 completed.”
~ set_flag("clue_zaton_barges", true)
~ set_flag("ch3_barge_log", true)
~ set_flag("poiDone:ch3_ghost_barge:ch3_gb_log", true)
A harpoon gun hangs on two hooks over the bunk. The captain was evidently getting ready to talk to management.
~ give_item("ch3_harpoon", 1)
~ give_item("ammo_harpoon", 6)
-> END
