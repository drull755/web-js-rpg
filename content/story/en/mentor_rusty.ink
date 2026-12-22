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
    {~You again. Well, talk.|Ah, it’s you. That water won’t pump itself.|What are you standing there for? Ask.}
    -> tut_router
}
~ rusty_met = true
A gray-haired man in a jacket stitched from an old tire squints at you over a tin mug.
“So you’re up. Thought the storm had buried you for good. Three days you lay under that tarp.”
-> tut_router

// ── Tutorial (M7, src/tutorial): quest tut_basics, flags tut:* ──────

= tut_router
{ not get_flag("tut:skip") && quest_status("tut_basics") == "none": -> tut_offer }
{ quest_status("tut_basics") == "active": -> tut_active }
-> hub

= tut_offer
“You’re not too steady on your feet. Ever been out in the wastes before?”
+ [I have. I’ll manage.]
    ~ set_flag("tut:skip", true)
    ~ set_flag("tut:hints", false)
    “Well, if you have — take this, so you’re not wandering empty-handed.”
    He pulls a sawed-off and a handful of shells from under the tarp.
    ~ give_item("sawed_off", 1)
    ~ give_item("ammo_shell", 6)
    “The Well’s further down the road, you’ll find it on the map. People and work there.”
    -> hub
+ [No. I don’t remember anything.]
    “Figured. Fine, I’ll teach you while I’m feeling kind.”
    “Stretch your legs first: my toolbox is in the shed by the camp. Bring it here. There’s a sawed-off lying around too — take it, you need it more than me.”
    ~ start_quest("tut_basics")
    “The box is heavy, mind. Don’t lug junk around — you’ll break your back.”
    + + [I’ll bring it. #exit]
        “Go on. Move it.”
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
“The toolbox. In the shed, right nearby. What are you waiting for?”
+ [On my way. #exit]
    “Go on, go on.”
    -> END
+ {get_flag("tut:shed_filled")} [I… lost it.]
    “Butterfingers. Fine, I’ll put together another, not the first time.” He waves it off.
    ~ set_flag("tut:toolbox", true)
    “Make yourself useful, then: a rat’s scratching at the fence. Get rid of it. Hit first, and if it gets bad — run.”
    + + [I’ll handle it. #exit]
        “Watch your feet.”
        -> END
+ [Wait, I want to ask something.]
    -> hub

= tut_toolbox
Rusty takes the box and grunts under its weight.
~ take_item("tut_toolbox", 1)
~ set_flag("tut:toolbox", true)
“Good. Now hush… Hear that? A rat’s scratching at the fence. Big one, size of a dog.”
“Get rid of it. Hit first, before it smells you. And if it gets bad — run, rats won’t follow you out of camp.”
+ [I’ll handle it. #exit]
    “Watch your feet.”
    -> END

= tut_fight_remind
“The rat’s still scratching. Go on, don’t drag it out.”
+ [On my way. #exit]
    “Go on, go on.”
    -> END
+ [Wait, I want to ask something.]
    -> hub

= tut_report
~ set_flag("tut:reported", true)
“Saw that. Your hands remember how to hold a gun.”
“One more thing. Talking to people takes skill too. Sometimes it’s a smooth tongue that helps, sometimes a sharp eye. Try it.”
* [Rats don’t come here on their own. Something driving them? #check: per 4]
    { check("per", 4):
        “Sharp eyes. Something’s pushing them in from the east. Don’t go there yet.”
      - else:
        “They come and go. Don’t trouble your head about it.”
    }
* [Lend me some shells, for old times’ sake. #check: speech 50 #lock]
    “Smooth talker. Fine, here’s a couple.”
    ~ give_item("ammo_shell", 2)
* [Got it.]
- “You’re on your own now. Sell your junk to Jay — she’s greedy, but honest. Mostly.”
“When you’re ready — the way out of camp is at the edge. Head for the Well: people, water and work.”
-> hub

= hub
* [Where am I?]
    “By the Well. Last clean water for forty miles, if they’re not lying. And everybody lies around here, except me.”
    He snorts, but his eyes don’t laugh.
    -> hub
* [Where do I start?]
    “With the crates by the fence. Whatever you find is yours, I said so. Long tap on a thing to look it over.”
    “Anybody comes at you with iron — hit first. Nobody asks twice out here.”
    -> hub
+ {quest_status("q_water_pump") == "none"} [How can I help the settlement?]
    -> pump_offer
+ {quest_status("q_water_pump") == "active"} [Remind me about the pump.]
    “Gears worn down, belt snapped. Parts are in the old garage past the gully. I gave you the key.”
    “You could trade Jay for them, but the Rust don’t give anything away. And Bors says he can rebuild it by hand. Bors says a lot of things.”
    -> hub
* [You’re holding something back. #check: speech 60 #lock]
    -> radio_slip
* {quest_status("q_water_pump") == "completed"} [The pump’s running again.]
    { get_flag("q_water_pump_outcome"):
      - "rust_deal":
        Rusty fills a mug to the brim and doesn’t drink. “It’s running. And now some of it runs to the Rust. You saved us for a week and sold us for a year. I’m not angry. I’d have done the same.”
      - "repaired":
        “I heard. Second day now Bors walks around pretending it was meant to go like that.” Rusty looks at your hands. “Wonder where they taught you that. Don’t remember? Well, never mind.”
      - else:
        Rusty holds a mug under the chute, tastes it and squints. “Hardly any sand. Know what that means? Means we’ll live a while yet.”
    }
    -> hub
* {attr("int") <= 3} [Are you my dad?]
    Rusty chokes on his water and coughs for a long time.
    “I wish. My kid would’ve fixed the pump by now.”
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
    “Go. And watch your feet: the wastes love a daydreamer.”
    -> END

= pump_offer
“Help?” He sets down the mug. “The pump at the water tower quit. Without it, in a week the Well’ll be drinking sand.”
“There are parts in the garage past the gully. Nobody’s been in since the war, and the lock’s solid.”
* [I’ll go.]
    ~ start_quest("q_water_pump")
    ~ give_item("garage_key", 1)
    He pulls a rusty key on a string from inside his coat and presses it into your palm.
    “Gears and a belt. Don’t touch anything else — there could be something nasty under every scrap of iron.”
    -> hub
+ [Not now.]
    “Sure, sure. Thirst won’t wait, though.”
    -> hub

= radio_slip
~ clue_rusty_radio = true
~ add_xp(25)
You look at him and say nothing. Rusty looks away first.
“…Fine. We didn’t find you in the storm. You were sitting by the old tower with a radio in your hands. It was crackling, and you were talking back.”
“I smashed it. Don’t ask why. Some voices are better left unheard.”
-> hub
