// Chapter 5 "The Dust Wall". The Drifter camp: Chief Sayan, windreader Ilga, the sail race.

VAR ch5_duel_hits = 0
VAR ch5_race_hits = 0

=== function ch5_begin() ===
{ quest_status("ch5_main_dustwall") == "none":
    ~ start_quest("ch5_main_dustwall")
}
~ return 0

=== function ch5_crossed() ===
~ return get_flag("ch5_way") != 0

=== function ch5_fated() ===
~ return get_flag("ch5_storm") != 0

// The wall was crossed this way: a boolean flag, ch5_way (the first that worked), the station on the map.
=== function ch5_cross(w) ===
{ w:
  - "assault":
    ~ set_flag("ch5_way_assault", true)
  - "stormwalk":
    ~ set_flag("ch5_way_stormwalk", true)
  - "drifters":
    ~ set_flag("ch5_way_drifters", true)
  - "beacons":
    ~ set_flag("ch5_way_beacons", true)
  - "nabat_code":
    ~ set_flag("ch5_way_nabat_code", true)
}
{ get_flag("ch5_way") == 0:
    ~ set_flag("ch5_way", w)
}
~ set_flag("reveal_ch5_storm_eye", true)
~ return 0

=== function ch5_sayan_need() ===
{ get_flag("ch3_rust_ally"):
    ~ return 85
}
~ return 75

// ── Chief Sayan ────────────────────────────────────────────────────

=== ch5_chief_sayan ===
# speaker: Chief Sayan
# portrait: ch5_chief_sayan
~ ch5_begin()
~ set_flag("reveal_ch5_glass_dunes", true)
~ set_flag("reveal_ch5_beacon_line", true)
{ ch5_fated():
    -> after
}
{ get_flag("ch5_sayan_met"):
    {~Sayan looks at the sky, then at you. He finds the sky more interesting.|“Talk while we move. We don’t stand still.”|Sayan checks a knot on the sail, though the knot is tied just fine.}
    -> hub
}
~ set_flag("ch5_sayan_met", true)
The camp stands in a circle: forty wagons under sail, and not one wheel taken off. A man with a face burned black by the wind doesn’t get up to greet you.
“I’m Sayan. We are the Drifters. We live where you people die. You want to go past the wall.”
“Everyone wants to go past the wall. It’s forty years old and it has seen plenty like you. Their bones ring in the dunes. Come and listen.”
{ get_flag("ch3_rust_ally"):
    He draws air through his nose. “You reek of the Rust. A friend of slavers has to talk longer here, and I listen less.”
}
-> hub

= hub
* [What’s in those dunes?]
    “Glass. Lightning hits the sand and the sand turns to glass. It makes the scorpions clear. It makes the Stormrunners mean. And the Maw lives under it.”
    “If the ground sighs, move. Don’t think. Move.”
    -> hub
+ {not ch5_crossed()} [How do I get past the wall?]
    “Straight through, past the Maw: a short road, and for many the last. By the song: Ilga knows where the wind breathes. By the beacons, if you know your way around dead iron. Or on my wagon.”
    “The wagon is for our own. You become one of us in the race, in the ring, or by talking. I like talking least of all.”
    -> hub
+ {not get_flag("ch5_drifters_ally") && quest_status("ch5_side_sail_race") == "none"} [I want in on the race.]
    “You? Under sail?” All around, people stop mending and start listening. “I’ll give you the Limper. She has three wheels and a temper. My son will run against you.”
    ~ start_quest("ch5_side_sail_race")
    “There’s a post at the edge of camp. Walk up to it and we begin.”
    -> hub
+ {not get_flag("ch5_drifters_ally")} [Let’s step into the ring. To first blood.]
    -> duel
+ {not get_flag("ch5_drifters_ally")} [No race, no fight. Just hear me out. #check: speech {ch5_sayan_need()} #lock]
    You don’t praise his wagons and you don’t promise money. You tell him where the water went, who has been holding the storm for forty years, and why his grandchildren don’t have to be born in masks.
    Sayan is quiet for a long time: the sail above him goes slack and fills again, twice.
    “You keep it short, for a talker. The seat on the wagon is yours.”
    -> earned
* {get_flag("ch5_maw_dead")} [The Maw is dead.]
    Sayan stands up for the first time. “My grandfather went after it. And my father. I didn’t, because someone had to lead the wagons.”
    He takes the knife from around his neck and cuts a notch in his own sail. “That one’s yours. Everybody will see it.”
    ~ add_rep("drifters", 15)
    -> hub
+ [A steady wind to you. #exit]
    “And to you, whatever wind you’ve earned.”
    -> END

= duel
~ ch5_duel_hits = 0
They draw the ring with a heel. Sayan drops his cloak and picks up a short staff with a hook. Someone throws you one just like it.
“To first blood. There’s never a second: the first explains everything.”
-> round1

= round1
He starts simple: the hook comes from below, for the back of your knee.
-> strike ->
-> round2

= round2
Now he circles with his back to the sun. The hook vanishes in the glare and comes back from above.
-> strike ->
-> round3

= round3
He’s breathing harder. So are you. One last pass, and this time he means it.
-> strike ->
{ ch5_duel_hits >= 2:
    -> won
}
The hook leaves you a neat dot above the eyebrow. Sayan takes a step back.
“Blood. Not bad. Lie down, eat something, come back. The ring isn’t going anywhere.”
~ hurt(15)
-> hub

= strike
+ [Catch it on the shaft and counter. #check: melee 65]
    { check("melee", 65):
        Wood knocks on wood, and the end of your staff finds his shoulder.
        ~ ch5_duel_hits = ch5_duel_hits + 1
      - else:
        Your shaft arrives where the hook no longer is.
        ~ hurt(5)
    }
+ [Step off the line and sweep him. #check: agi 7]
    { check("agi", 7):
        He hits the sand where you were just standing, and for a moment he’s on one leg. A moment is enough.
        ~ ch5_duel_hits = ch5_duel_hits + 1
      - else:
        The sand slides under your heel. The hook catches up.
        ~ hurt(5)
    }
+ [Take the hit and step in close. #check: end 7]
    { check("end", 7):
        It hurts. But now he’s within reach of your elbow, and your elbow is hard.
        ~ ch5_duel_hits = ch5_duel_hits + 1
      - else:
        It hurts. That’s all.
        ~ hurt(5)
    }
- ->->

= won
Sayan is on his back. There’s a thin red line on his cheekbone. The camp is silent. Your staff is raised, and everyone waits to see what you do with it.
+ [Lower the staff and give him your hand.]
    { gender == "m":
        -> brother
    }
    He looks at your palm, grunts, and takes it. He gets up easily, as if he’d never been down.
    “A strong hand. My wife had one like that. She put me on my back once too, and I married her.” The ring laughs, and it gets easier to breathe.
    -> earned
+ [Hit him once more, so he remembers.]
    A second blow in the ring is one too many, and you can hear it in the silence. Sayan gets up by himself.
    “You won. The seat on the wagon is yours. You’ll sit in the back.”
    ~ set_flag("ch5_sayan_humbled", true)
    -> earned

= brother
He holds your hand longer than it takes to stand up.
“You could have finished me. I have no brothers: the wind took one, the Rust took the other. Cut your palm, if you aren’t afraid. We’ll mix the blood, and the wind won’t know which of us to take.”
+ [Cut your palm.]
    ~ hurt(5)
    The knife is dull, so it really hurts. The whole camp breathes out at once. Someone ties a red ribbon to your staff.
    “Now you have forty sails. Call and I’ll come. Whoever you were drinking with before.”
    ~ set_flag("ch5_g_blood_brother", true)
    ~ add_rep("drifters", 10)
    -> earned
+ [We already understand each other.]
    “True enough. An extra hole in the hand makes it hard to hold a sail.”
    -> earned

= earned
~ set_flag("ch5_drifters_ally", true)
~ add_rep("drifters", 25)
{ quest_status("ch5_side_sail_race") == "active":
    ~ set_flag("ch5_race_done", "skipped")
}
{ not ch5_crossed():
    At dawn the wagon dives into the wall. Three hours of rust-red roar, sand, a rope around your waist. Then the wind breaks off, like a song cut short mid-word, and the sun is above you.
    “The eye,” says Sayan. “We don’t go farther. There’s a dome over there. It talks.”
}
~ ch5_cross("drifters")
-> hub

= after
{ get_flag("ch5_storm"):
  - "stopped":
    Sayan sits without a mask and squints. The children have been herded under an awning: they burn. “Forty years we swam in the storm like fish in water. You drained the sea. I haven’t decided whether to thank you.”
  - "narrowed":
    “The wall is a ring now. Wind inside, road outside. Three traders have already asked me for guides.” He almost smiles.
  - "kept":
    “The wall stands. We’re inside, you’re outside. Fair.” Sayan checks a knot. “You know the way. Come back the same way.”
  - else:
    Sayan nods.
}
{ get_flag("ch5_g_blood_brother"):
    He raises the palm with the scar. You raise yours.
}
-> after_hub

= after_hub
+ {not get_flag("ch5_drifters_ally")} [I still want to be one of you. Into the ring.]
    -> duel
* {get_flag("ch5_maw_dead")} [The Maw is dead.]
    Without a word Sayan cuts a notch in the sail. “Yours.”
    ~ add_rep("drifters", 15)
    -> after_hub
+ [A steady wind to you. #exit]
    -> END

// ── The sail race ──────────────────────────────────────────────────

=== ch5_dc_track ===
# speaker: The Racing Post
# portrait: ch5_drifter_camp
{ get_flag("ch5_race_done") != 0:
    A post, with wheel tracks all around. Somebody has already hung your ribbon on it.
    ~ set_flag("poiDone:ch5_drifter_camp:ch5_dc_track", true)
    -> END
}
{ quest_status("ch5_side_sail_race") != "active":
    A post full of notches, one for everyone who came back from the race. Next to it, a shorter post for the rest. Sayan is the one to talk to.
    -> END
}
~ ch5_race_hits = 0
The Limper stands by the post and creaks, though there’s no wind. Sayan’s son, sixteen or so, checks your ropes and reties one. He says nothing.
+ [Start the race.]
    -> leg1
+ [Not now. #exit]
    -> END

= leg1
A minute to the start. The sail hangs crooked, and even you can see it.
+ [Reset the sail for three wheels. #check: repair 60]
    { check("repair", 60):
        The Limper stops creaking. She seems surprised.
        ~ ch5_race_hits = ch5_race_hits + 1
      - else:
        It’s a beautiful knot. Now the sail hangs crooked the other way.
    }
+ [Leave it as it is.]
    The Limper creaks with approval.
- -> leg2

= leg2
A band of storm. You can see your own hand and nothing past it. Ahead the way splits: along the ridge or down below.
+ [Read the sand and pick the way. #check: survival 60]
    { check("survival", 60):
        The sand on the ridge lies in teeth: the wind tears sails to shreds up there. You go low and hear your rival losing speed above.
        ~ ch5_race_hits = ch5_race_hits + 1
      - else:
        “Below” turns out to be a pit, not a road. The wagon jumps out of it, though not all of it does.
        ~ hurt(8)
    }
+ [Follow the other sail.]
    You eat his dust. It tastes just like yours.
- -> leg3

= leg3
The last turn. The sails run side by side, the post is in sight.
+ [Slip into his blind side and steal the wind. #check: stealth 55]
    { check("stealth", 55):
        By the time he looks back, his sail has gone slack. You wave at him.
        ~ ch5_race_hits = ch5_race_hits + 1
      - else:
        He notices and squeezes you against the rocks. Politely, but firmly.
        ~ hurt(8)
    }
+ [Just hold the sail and pray.]
    You hold. You pray in your own words. Short ones.
- { ch5_race_hits >= 1:
    -> win
}
The other sail passes the post first, by half a wagon. The boy waits for you to roll in and says his first word of the day: “Again?”
+ [Again. But later. #exit]
    -> END

= win
The Limper flies past the post on two wheels; the third arrives on its own. The camp roars. Sayan’s son carves your notch in the post, deeper than the ones beside it.
Sayan is waiting at the edge. “Three wheels,” he says. “My father never raced on three. Ride with me. We’re going past the wall.”
~ set_flag("ch5_race_done", "won")
~ set_flag("poiDone:ch5_drifter_camp:ch5_dc_track", true)
~ set_flag("ch5_drifters_ally", true)
~ add_rep("drifters", 25)
{ not ch5_crossed():
    Three hours of rust-red roar, a rope around your waist. Then the wind breaks off, and the sun is above you. The eye of the storm. Ahead, a dome.
}
~ ch5_cross("drifters")
-> END

// ── Ilga, the windreader ───────────────────────────────────────────

=== ch5_windreader_ilga ===
# speaker: Ilga
# portrait: ch5_windreader_ilga
~ ch5_begin()
~ set_flag("reveal_ch5_glass_dunes", true)
{ get_flag("ch5_ilga_met"):
    {~Ilga holds a glass tube to her ear and raises a finger: hush.|“You think too loud. You’re talking over the wind.”|Ilga writes something in the sand and the wind wipes it at once. She’s pleased: it must have read it.}
    -> hub
}
~ set_flag("ch5_ilga_met", true)
Behind the wagons, in a circle of glass tubes stuck in the sand, sits a woman with her eyes closed. The tubes whistle, each in its own key.
“Don’t step on the third from the left. It lies, but I’m used to it. I’m Ilga. I read the wind. The men think it’s witchcraft and I don’t argue: people bring food to a witch.”
{ gender == "f":
    She opens her eyes and looks at you more closely than people look at guests. “You can hear it. Not with your ears. Sit down.”
}
-> hub

= hub
+ {gender == "f" && not get_flag("ch5_g_wind_sister")} [What do you mean, I can hear it?]
    -> sister
+ {not get_flag("ch5_song")} [Teach me the wind song. #check: speech 60 #lock]
    “The song’s no secret. The secret is that nobody asks for it: they ask for a charm.” She whistles you eight bars. You repeat them until the tubes start to answer.
    -> song
+ {quest_status("ch5_side_glass_chime") == "none"} [Anything I can help with?]
    “Six fulgurites. Glass roots, left by lightning, out in the dunes. I want to build a bell they can hear past the wall. Tell the men it’s for looks.”
    ~ start_quest("ch5_side_glass_chime")
    -> hub
+ {quest_status("ch5_side_glass_chime") == "active" && item_count("ch5_fulgurite") >= 6} [Here are six fulgurites.]
    ~ take_item("ch5_fulgurite", 6)
    Ilga hangs them one by one. On the sixth, every tube in the circle suddenly picks up the same note.
    “Hear that? It’s an antenna. Just don’t tell anyone I know the word.”
    ~ set_flag("ch5_chime_built", true)
    { not get_flag("ch5_song"):
        -> song
    }
    -> hub
+ {has_item("ch5_maw_tooth")} [Can you make something out of the Maw’s tooth?]
    She weighs the tooth in her hand. “I can make it so they’re afraid of you.” By evening the tooth sits on a shaft, and glass runs along the edge.
    ~ take_item("ch5_maw_tooth", 1)
    ~ give_item("ch5_glass_spear", 1)
    -> hub
* [Where does the wind get its words?]
    “Four voices, always the same four. They sing in turn, like sentries. Wind can’t do that. Wind can’t do anything, it’s just fast.”
    ~ set_flag("reveal_ch5_beacon_line", true)
    “They’re beacons. Somebody set them there to hold the wall. I tell no one: our people think the storm is alive, and they love it. Why take that away?”
    -> hub
+ {(get_flag("ch5_song") || get_flag("ch5_chime_built")) && ch5_crossed() && not ch5_fated() && not get_flag("ch5_ilga_helps")} [The storm can be narrowed instead of put out. Will you help?]
    Ilga listens for a long time to the third tube from the left, the one that lies.
    “Forty years it’s been howling alone. I’ll help. I’ll tell you which beat it catches its breath on. Cut there.”
    ~ set_flag("ch5_ilga_helps", true)
    -> hub
+ [I’ll be going. #exit]
    “Walk against the wind. Anyone can walk with it.”
    -> END

= sister
“Windreaders are always women. Men can hear that it’s loud, and that’s as far as they get. My pupil went off to the Stormrunners. There’s an empty place in the circle.”
“One night by a beacon. If you hear what it says, you’re my sister. If you don’t, at least you’ll get some sleep.”
+ [Listen to the beacon. #check: per 6]
    { check("per", 6):
        By midnight the whistle breaks into shorts and longs. By dawn you realize they repeat. Every eight bars the beacon says: “I’m here, I’m here, I’m here.”
        -> sworn
      - else:
        Wind. Just wind. Toward morning you fall asleep, and Ilga covers you with sailcloth.
        -> hub
    }
+ [Work out what it’s sending. #check: electronics 50]
    { check("electronics", 50):
        It isn’t a song, it’s a call sign. Eight bars, a checksum, a pause. You tap an answer on the tube with a fingernail, and the beacon loses its beat in surprise.
        -> sworn
      - else:
        You count pulses to a hundred, lose track, and start over. By morning you have three different hundreds.
        -> hub
    }
+ [Not tonight.]
    “The circle can wait. It’s round.”
    -> hub

= sworn
In the morning the women of the circle braid a glass bead into your hair. It’s cold, and it sings quietly when you turn your head.
“Sister. Now hear the real thing. There is no wind. There are four beacons, and they hold the wall. If someone tells you it’s witchcraft, nod.”
~ set_flag("ch5_g_wind_sister", true)
~ set_flag("reveal_ch5_beacon_line", true)
~ add_rep("drifters", 10)
~ add_xp(150)
{ not get_flag("ch5_song"):
    -> song
}
-> hub

= song
~ set_flag("ch5_song", true)
~ give_item("ch5_wind_charm", 1)
“Wear the charm outside, keep the song inside. When the wall breathes out, you walk. When it breathes in, you stand. Start from Windbreak: the edge is thinnest there.”
-> hub

=== ch5_trader_temir ===
# speaker: Temir
# portrait: ch5_trader_temir
A young nomad is mending a crossbow and doesn’t look up when you walk over. His goods hang on the wagon’s sides, tied with triple knots.
“Take what holds. What doesn’t hold isn’t mine anymore.”
+ [Show me.]
    ~ start_trade("ch5_trader_temir")
    “Touch the spear by the shaft. Don’t ask how I know.”
    -> END
* [Is it hard to trade on the move?]
    “It’s easy. Unhappy customers can’t catch up.”
    -> ch5_trader_temir
+ [A steady wind to you. #exit]
    “And to you.”
    -> END
