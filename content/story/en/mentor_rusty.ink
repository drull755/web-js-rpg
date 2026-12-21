// Old Rusty: mentor at the Well. Kind, useful, and not entirely honest (spec 9.3, item 2).

VAR rusty_met = false
VAR clue_rusty_radio = false

=== mentor_rusty ===
# speaker: Old Rusty
# portrait: mentor_rusty
{ rusty_met:
    {~You again. Well, talk.|Ah, it’s you. Water won’t pump itself.|What are you standing there for? Ask.}
    -> hub
}
~ rusty_met = true
A grey-haired man in a jacket stitched from an old tire squints at you over a tin mug.
“So you’re up. Thought the storm had buried you for good. Three days you lay under that tarp.”
-> hub

= hub
* [Where am I?]
    “The Well. Last clean water for forty miles, if they’re not lying. And everybody lies around here, except me.”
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
* {attr("int") <= 3} [Are you my dad?]
    Rusty chokes on his water and coughs for a long time.
    “I wish. My kid would’ve fixed the pump by now.”
    -> hub
+ [I’ll be going. #exit]
    “Go. And watch your feet: the wastes love a yawner.”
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
