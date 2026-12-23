// Old Rusty: mentor at the Well. Kind, useful, and not entirely honest (spec 9.3, item 2).

VAR rusty_met = false
VAR clue_rusty_radio = false

=== mentor_rusty ===
# speaker: Old Rusty
# portrait: mentor_rusty
// Chapter 8: the confession and lines after it (ch8/road.ink).
{ quest_status("ch8_main_cradle") == "active" && get_flag("ch8_siege_over") && not get_flag("ch8_rusty_confessed"):
    -> rusty_confession
}
{ get_flag("ch8_rusty_confessed"):
    -> ch8_rusty_after ->
}
{ rusty_met:
    {~“You again. Well, sit down and tell me what’s happened, just not all of it at once.”|“Ah, it’s you. Tell me what you came for, because that water won’t pump itself and I’ve got work to do.”|“What are you standing there for, all quiet? Ask, while I’m in the mood to answer.”}
    -> tut_router
}
~ rusty_met = true
A gray-haired man in a jacket stitched from an old tire squints at you over a tin mug.
“So you’re awake. And here I was thinking the storm had buried you for good. Three days you’ve been lying under that tarp, and you didn’t so much as twitch.”
-> tut_router

// ── Tutorial (M7, src/tutorial): quest tut_basics, flags tut:* ──────

= tut_router
{ not get_flag("tut:skip") && quest_status("tut_basics") == "none": -> tut_offer }
{ quest_status("tut_basics") == "active": -> tut_active }
-> hub

= tut_offer
“I see you’re still wobbling on your feet like a newborn calf. Have you ever been out in the wastes before, or do I have to teach you?”
+ [I have. I’ll manage.]
    ~ set_flag("tut:skip", true)
    ~ set_flag("tut:hints", false)
    “Well, if you have, I won’t bother teaching you. But take this with you, because nobody gets far around here with empty hands.”
    He pulls a sawed-off and a handful of shells from under the tarp.
    ~ give_item("sawed_off", 1)
    ~ give_item("ammo_shell", 6)
    “Our settlement’s called the Well. It’s further down the road, you’ll find it on the map. There are people there, and there’s always work for anybody with a decent pair of hands.”
    -> hub
+ [No. I don’t remember anything.]
    “I figured as much. Fine, I’ll teach you how not to die on your first day, while I’m feeling kind.”
    “Stretch your legs first. My toolbox is in the shed by the camp, so bring it here. There’s an old sawed-off lying around in there too, and you can keep it. You need it more than the dust does.”
    ~ start_quest("tut_basics")
    “The box is heavy, mind you. And don’t go lugging every bit of junk around either. With a full sack you can’t run and you can’t dodge.”
    + + [I’ll bring it. #exit]
        “Go on, then, move it, before the sun gets hot.”
        -> END

= tut_active
{
    - get_flag("tut:rat_dead"):
        -> tut_report
    - get_flag("tut:toolbox"):
        -> tut_fight_remind
    - item_count("tut_toolbox") > 0:
        -> tut_toolbox
    - else:
        -> tut_shed_remind
}

= tut_shed_remind
“I’m still waiting for my toolbox. It’s in the shed, right nearby, a blind man couldn’t get lost on the way. What’s keeping you?”
+ [On my way. #exit]
    “Go on, go on, I’m not going anywhere.”
    -> END
+ {get_flag("tut:shed_filled")} [I… lost it.]
    “What a butterfingers. Fine, I’ll put together another one, it won’t be the first time.” He waves it off.
    ~ set_flag("tut:toolbox", true)
    “Then make yourself useful some other way. There’s a rat scratching at the fence, and somebody has to get rid of it before it finds our supplies. Hit it first and hit it hard, and if it gets bad, there’s no shame in running.”
    + + [I’ll handle it. #exit]
        “Go on, just watch your feet. It’s all dust here, and you never know what’s lying under the dust.”
        -> END
+ [Wait, I want to ask something.]
    -> hub

= tut_toolbox
Rusty takes the box and grunts under its weight.
~ take_item("tut_toolbox", 1)
~ set_flag("tut:toolbox", true)
“Good work, you carried it here and didn’t break your back. Now hush… Hear that scratching at the fence? It’s a rat, and a big one, the size of a dog.”
“Get rid of it, and I’ll see what you’re worth. Go for it before it smells you. And if it gets bad, run, because rats won’t follow you out of camp.”
+ [I’ll handle it. #exit]
    “Go on, just watch your feet. It’s all dust here, and you never know what’s lying under the dust.”
    -> END

= tut_fight_remind
“That rat’s still scratching at the fence, I can hear it from here. Go on, don’t drag it out, or it’ll bring the family over for supper.”
+ [On my way. #exit]
    “Go on, go on, I’m not going anywhere.”
    -> END
+ [Wait, I want to ask something.]
    -> hub

= tut_report
~ set_flag("tut:reported", true)
“I saw how you handled that rat. Your head may be empty, but your hands remember how to hold a gun. That’s good. Around here the hands matter more.”
“And remember one more thing: talking to people takes skill too. Sometimes a smooth tongue will get you through, and sometimes a sharp eye, and then you won’t have to shoot. Go ahead, try it on me.”
* [Rats don’t come here on their own. Something driving them? #check: per 4]
    { check("per", 4):
        “You’ve got sharp eyes, and you’ll need them. Something really is driving them here from the east. They never used to come this close. Stay away from that side for now.”
      - else:
        “They’re just hungry, so they come. Don’t trouble your head about it.”
    }
* [Lend me some shells, for old times’ sake. #check: speech 50 #lock]
    “Listen to that smooth talker. We’ve been friends for half an hour, and already it’s old times. Fine, here’s a couple of shells.”
    ~ give_item("ammo_shell", 2)
* [Got it.]
- “From here you’ll manage on your own. If you pick up more junk than you need, sell it to Jay, she trades here. She’s greedy, but she’s honest. Well, mostly honest.”
“When you’re ready, the way out of camp is over there, at the edge. Follow the road to the Well. You’ll find people, water and work there, and nobody needs more than that to start with.”
-> hub

= hub
* [Where am I?]
    “You’re by the Well. They say it’s the last clean water for forty miles around, if they’re not lying. And everybody lies around here, except me.”
    He snorts, but his eyes don’t laugh.
    -> hub
* [Where do I start?]
    “Start with the crates by the fence. Whatever you find in there is yours, I said so. And if you can’t tell what a thing is, hold your finger on it a while and take a proper look.”
    “And if anybody comes at you with a piece of iron, hit first. In the wastes nobody asks you twice, and they don’t always ask you once.”
    -> hub
+ {quest_status("q_water_pump") == "none"} [How can I help the settlement?]
    -> pump_offer
+ {quest_status("q_water_pump") == "active"} [Remind me about the pump.]
    “The pump quit because the gears wore down and the belt snapped. There are parts in the old garage past the gully, and I gave you the key to it.”
    “You could trade Jay for the parts, but she’s with the Rust, and the Rust don’t give anything away. And then Bors swears you can rebuild that pump by hand, with no parts at all. But Bors swears to a lot of things.”
    -> hub
* [You’re holding something back. #check: speech 60 #lock]
    -> radio_slip
* {quest_status("q_water_pump") == "completed"} [The pump’s running again.]
    { get_flag("q_water_pump_outcome"):
      - "rust_deal":
        Rusty fills a mug to the brim and doesn’t drink. “The pump’s running, only now some of it runs to the Rust, every tenth barrel. You saved us for a week and sold us for good. I’m not angry. In your place I’d have done the same.”
      - "repaired":
        “I heard you rebuilt it with your bare hands. For two days now Bors has been walking around pretending that was the plan all along.” Rusty looks at your hands. “I wonder where they taught you that. You don’t remember? Well, never mind, maybe it’s for the best.”
      - else:
        Rusty holds a mug under the chute, tastes it and squints. “There’s hardly any sand in it, and it tastes good. Know what that means? It means we’re going to live a while yet, and you along with us.”
    }
    -> hub
* {attr("int") <= 3} [Are you my dad?]
    Rusty chokes on his water and coughs for a long time.
    “No, though it’s a nice thought. But a kid of mine would’ve fixed the pump by now instead of asking questions.”
    -> hub
* {get_flag("clue_213") && get_flag("ch2_done")} [The Voice calls me “two hundred thirteen.”]
    -> ch2_rusty_213
* {get_flag("clue_rusty_ledger")} [The Rust ledger lists a “Catcher R.” Is that you?]
    -> ch3_rusty_ledger
* {get_flag("clue_heir_cradle") && quest_status("ch4_side_ferry") == "completed" && not get_flag("ch8_rusty_confessed")} [Yakov at the ferry remembers a man in a jacket made from a tire.]
    -> ch4_rusty_boat ->
    -> hub
* {get_flag("clue_well_priority") && not get_flag("ch8_rusty_confessed")} [Why is it always calm over the Well when there’s a storm all around?]
    -> ch5_rusty_weather ->
    -> hub
+ [I’ll be going. #exit]
    “Go, if you have to. Just watch your feet. The wastes love a daydreamer, and they don’t let go of one easily.”
    -> END

= pump_offer
“So you want to help?” He sets down the mug. “Then listen. The pump at the water tower has quit, and without it, in a week the Well will be drinking sand instead of water.”
“We need parts, and there are some in the old garage past the gully. Nobody’s been inside since the war, because the lock on it is solid. But I’ve still got the key.”
* [I’ll go.]
    ~ start_quest("q_water_pump")
    ~ give_item("garage_key", 1)
    He pulls a rusty key on a string from inside his coat and presses it into your palm.
    “Take the gears and a belt and give them to Bors, he’ll fit them. Better not touch anything else in there. There could be something nasty sitting under every scrap of iron.”
    -> hub
+ [Not now.]
    “That’s up to you, I won’t force you. Just keep in mind that thirst doesn’t know how to wait.”
    -> hub

= radio_slip
~ clue_rusty_radio = true
~ add_xp(25)
You look at him and say nothing. Rusty looks away first.
“Fine, you win. No storm ever buried you, I lied about that. When I found you, you were sitting by the old tower with a radio in your hands. It was crackling, and you were answering it, like you’d answer a living person.”
“I smashed that radio. And don’t ask me why, because I won’t tell you. There are voices you’re better off not hearing, never mind talking back to them.”
-> hub
