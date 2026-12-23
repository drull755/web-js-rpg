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
    {~Sayan looks at the sky, then at you, then at the sky again. He finds the sky more interesting.|“Talk while we’re harnessing the wind. Drifters don’t stand still, and I won’t hold up the camp for a guest.”|Sayan checks a knot on the sail, though the knot is tied just fine. “Ask, I’m listening. It’s my hands that are busy, not my ears.”}
    -> hub
}
~ set_flag("ch5_sayan_met", true)
The camp stands in a circle: forty wagons under sail, and not one has its wheels off, as if they could all leave this minute. A man with a face burned black by the wind doesn’t get up to greet you.
“I’m Sayan, chief of the Drifters. We roam along the storm and live in places that kill you settled folk in a day. I can see by your eyes why you’re here: you want to get to the other side of the dust wall.”
“Everyone does. But that wall has stood for forty years, and it has seen plenty of brave ones. Their bones lie in the dunes and ring in the wind. Go and listen to them before you ask for my help.”
{ get_flag("ch3_rust_ally"):
    He draws air through his nose. “And you reek of the Rust. They trade in people, and they’ve taken some of ours. A friend of slavers will have to talk longer to win me over, and I’ll be listening less.”
}
-> hub

= hub
* [What’s in those dunes?]
    “Glass. Lightning hits the sand and bakes it into glass roots. The scorpions there have grown so clear you don’t see them until they sting. The Stormrunners prowl there too, people the storm has turned mean. And under the sand itself lives the Maw, and it’s bigger than my wagon.”
    “Remember one thing: if the ground sighs under you, the Maw is coming up. Don’t think and don’t look back, just get off that spot.”
    -> hub
+ {not ch5_crossed()} [How do I get past the wall?]
    “You can go straight through the dunes, where the Maw lives: it’s a short road, and for many it’s the last. You can walk it by the song: our Ilga knows when the storm catches its breath. You can open a way with the beacons, if you understand dead iron. Or you can ride on my wagon.”
    “But only our own ride on my wagon. You become one of us by winning the sail race, by beating me in the ring, or by talking me into it. Talk is what I like least, so think about where to start.”
    -> hub
+ {not get_flag("ch5_drifters_ally") && quest_status("ch5_side_sail_race") == "none"} [I want in on the race.]
    “You mean to race under sail?” All around, people stop mending and start listening. “All right, I’ll give you a wagon. We call her the Limper: she has three wheels and a foul temper. My son will run against you, and he won’t go easy.”
    ~ start_quest("ch5_side_sail_race")
    “The race starts at the post on the edge of camp. The Limper is already there. When you’re ready, walk up to the post and we’ll begin. Come in first, and the seat on my wagon is yours.”
    -> hub
+ {not get_flag("ch5_drifters_ally")} [Let’s step into the ring. We fight to first blood.]
    -> duel
+ {not get_flag("ch5_drifters_ally")} [No race, no fight. Just hear me out. #check: speech {ch5_sayan_need()} #lock]
    You don’t praise his wagons and you don’t promise money. You tell him where the water went, who has been holding the storm for forty years, and why his grandchildren don’t have to be born in masks.
    Sayan is quiet for a long time: the sail above him goes slack and fills again, twice.
    “You know how to talk, and you didn’t waste words, and I respect that. I’d guessed about the water, and I’d had the same thoughts about my grandchildren, only never out loud. The seat on my wagon is yours.”
    -> earned
* {get_flag("ch5_maw_dead")} [The Maw is dead.]
    Sayan stands up for the first time. “My grandfather went out to kill it, and so did my father, and both of them stayed in the dunes. I didn’t go, because someone had to lead the wagons. I’ve been telling myself that all these years.”
    He takes the knife from around his neck and cuts a notch in his own sail. “This notch is yours. The chief’s sail is the tallest, so the whole camp will see it, and everyone will ask whose it is.”
    ~ add_rep("drifters", 15)
    -> hub
+ [A steady wind to you. #exit]
    “And to you, whatever wind you’ve earned. Among us that’s both a blessing and a threat, so take it as you like.”
    -> END

= duel
~ ch5_duel_hits = 0
They draw the ring with a heel. Sayan drops his cloak and picks up a short staff with a hook. Someone throws you one just like it.
“We fight to first blood: whoever bleeds first has lost. We never go on to a second, because the first one explains everything.”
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
He’s breathing harder, and so are you. This is the last pass, and now he means it.
-> strike ->
{ ch5_duel_hits >= 2:
    -> won
}
The hook leaves you a neat dot above the eyebrow. Sayan takes a step back.
“There’s the blood, so the ring is mine. But you held up well enough, I’ve seen worse. Lie down, eat at our fire, and come back for another try: the ring isn’t going anywhere.”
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
        You take the hit, but he doesn’t let you in close. All you get for it is the pain.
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
    “You’ve got a strong hand. My wife had one just like it: she put me on my back in this ring once too, and I married her. For you, a seat on the wagon will do.” The ring laughs, and it gets easier to breathe.
    -> earned
+ [Hit him once more, so he remembers.]
    A second blow in the ring is one too many, and you can hear it in the silence. Sayan gets up by himself.
    “You won, and I’ll keep my word: the seat on the wagon is yours. But you’ll ride in the back, in the dust. The ones who sit beside me know when to lower the staff.”
    ~ set_flag("ch5_sayan_humbled", true)
    -> earned

= brother
He holds your hand longer than it takes to stand up.
“You could have finished me, and you gave me your hand instead. I have no brothers left: the wind took one and the Rust took the other. If you aren’t afraid, cut your palm and be my brother. We’ll mix the blood, and the wind won’t know which of us two to take.”
+ [Cut your palm.]
    ~ hurt(5)
    The knife is dull, so it really hurts. The whole camp breathes out at once. Someone ties a red ribbon to your staff.
    “Now you’re my brother, and there are forty sails behind you. Call me and I’ll come, wherever you are. And I won’t ask who you were drinking with before, even if it was the Rust.”
    ~ set_flag("ch5_g_blood_brother", true)
    ~ add_rep("drifters", 10)
    -> earned
+ [We already understand each other.]
    “True enough, we understood each other without a knife. Besides, you can’t hold a sail with an extra hole in your palm, and I need whole hands in this camp.”
    -> earned

= earned
~ set_flag("ch5_drifters_ally", true)
~ add_rep("drifters", 25)
{ quest_status("ch5_side_sail_race") == "active":
    ~ set_flag("ch5_race_done", "skipped")
}
{ not ch5_crossed():
    At dawn the wagon dives into the wall. For three hours there’s nothing but rust-red roar and sand, and only the rope around your waist holds you. Then the wind breaks off, like a song cut short mid-word, and the sun is above you.
    “This is the eye of the storm, the very middle of it,” says Sayan. “Drifters don’t go any farther. There’s a dome over there, and it talks in a human voice. I know how to bargain with the wind, but I’m not about to try it with that thing.”
}
~ ch5_cross("drifters")
-> hub

= after
{ get_flag("ch5_storm"):
  - "stopped":
    Sayan sits without a mask and squints, and the children have been herded under an awning because the sun burns them. “For forty years we swam in the storm like fish in water, and then you drained our sea. The children are seeing the sky for the first time, and I don’t know where to lead the wagons. I haven’t decided yet whether to thank you.”
  - "narrowed":
    “The wall has shrunk into rings: there’s still wind inside them, and a clear road outside. We still have a place to live, and the traders have a place to travel. Three of them have already asked me for guides, and all three haggled.” He almost smiles.
  - "kept":
    “The wall stands as it always stood: we live inside, you live outside, and nobody owes anybody. I call that fair.” Sayan checks a knot. “You know the way through the storm now. If you need to go back, take the same road.”
  - else:
    Sayan nods to you, the way people nod to someone who no longer needs testing.
}
{ get_flag("ch5_g_blood_brother"):
    He raises the palm with the scar. You raise yours.
}
-> after_hub

= after_hub
+ {not get_flag("ch5_drifters_ally")} [I still want to be one of you. Into the ring.]
    -> duel
* {get_flag("ch5_maw_dead")} [The Maw is dead.]
    Without a word Sayan cuts a notch in the sail. “This one’s yours. My grandfather and my father both went after the Maw, and you’re the only one who came back.”
    ~ add_rep("drifters", 15)
    -> after_hub
+ [A steady wind to you. #exit]
    -> END

// ── The sail race ──────────────────────────────────────────────────

=== ch5_dc_track ===
# speaker: The Racing Post
# portrait: ch5_drifter_camp
{ get_flag("ch5_race_done") != 0:
    You can still see the wheel tracks around the post. Somebody has already hung your ribbon on it.
    ~ set_flag("poiDone:ch5_drifter_camp:ch5_dc_track", true)
    -> END
}
{ quest_status("ch5_side_sail_race") != "active":
    The post is covered in notches, one for everyone who came back from the race. Next to it stands a shorter post, for those who didn’t. If you want to race, talk to Sayan.
    -> END
}
~ ch5_race_hits = 0
The Limper stands by the post and creaks, though there’s no wind. Sayan’s son, sixteen or so, checks your ropes without a word and reties one.
+ [Start the race.]
    -> leg1
+ [Not now. #exit]
    -> END

= leg1
There’s a minute left before the start. The sail hangs crooked, and even you can see it.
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
The wagons enter a band of storm, and you can’t see anything past your own outstretched hand. Ahead the way splits: you can take the ridge or go down below.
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
    You hold the sail and pray in your own words. They’re short ones.
- { ch5_race_hits >= 1:
    -> win
}
The other sail passes the post first, by half a wagon. The boy waits for you to roll in and speaks for the first time all day: “You almost caught me. Want to go again?”
+ [Again. But later. #exit]
    -> END

= win
The Limper flies past the post on two wheels; the third arrives on its own. The camp roars. Sayan’s son carves your notch in the post, deeper than the ones beside it.
Sayan is waiting at the edge. “Even my father never raced on three wheels, and he raced on anything that rolled,” he says. “You won it fairly, so you’re one of us now. Climb up on my wagon, we’re going past the wall.”
~ set_flag("ch5_race_done", "won")
~ set_flag("poiDone:ch5_drifter_camp:ch5_dc_track", true)
~ set_flag("ch5_drifters_ally", true)
~ add_rep("drifters", 25)
{ not ch5_crossed():
    For three hours there’s nothing but rust-red roar, and only the rope around your waist holds you. Then the wind breaks off, and the sun is above you. This is the eye of the storm, and ahead of you shines a dome.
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
    {~Ilga holds a glass tube to her ear and raises a finger: hush.|“You think so loudly that you’re talking over the wind. Sit still for a minute, and then ask.”|Ilga writes something in the sand and the wind wipes it at once. She’s pleased: it must have read it.}
    -> hub
}
~ set_flag("ch5_ilga_met", true)
Behind the wagons, in a circle of glass tubes stuck in the sand, sits a woman with her eyes closed. The tubes whistle, each in its own key.
“Don’t step on the third tube from the left. It always lies, but I’m used to it. My name is Ilga, and I read the wind: I listen to the tubes and tell our people when to ride and when to wait. The men think it’s witchcraft, and I don’t argue, because people bring food to a witch.”
{ gender == "f":
    She opens her eyes and looks at you more closely than people look at guests. “You can hear it, you know, and not just with your ears. I saw you turn toward the tube that changed its note. Come and sit closer.”
}
-> hub

= hub
+ {gender == "f" && not get_flag("ch5_g_wind_sister")} [What do you mean, I can hear it?]
    -> sister
+ {not get_flag("ch5_song")} [Teach me the wind song. #check: speech 60 #lock]
    “The song is no secret, it’s just that nobody asks for it: they all want a charm that will do the walking for them. But the song tells you how many bars the storm blows and when it catches its breath.” She whistles you eight bars. You repeat them until the tubes start to answer.
    -> song
+ {quest_status("ch5_side_glass_chime") == "none"} [Anything I can help with?]
    “Bring me six fulgurites. They’re the glass roots that lightning leaves in the sand, and the Glass Dunes are full of them. I’ll build a bell out of them that can be heard even past the wall, and I’ll teach you the wind song, if you don’t know it yet. If the men ask, tell them it’s for looks.”
    ~ start_quest("ch5_side_glass_chime")
    -> hub
+ {quest_status("ch5_side_glass_chime") == "active" && item_count("ch5_fulgurite") >= 6} [Here are six fulgurites.]
    ~ take_item("ch5_fulgurite", 6)
    Ilga hangs them one by one. On the sixth, every tube in the circle suddenly picks up the same note.
    “Do you hear them singing with one voice? Now the tubes will catch what used to get lost in the noise. To tell the truth, it isn’t a bell at all, it’s an antenna. Just don’t tell anyone I know the word.”
    ~ set_flag("ch5_chime_built", true)
    { not get_flag("ch5_song"):
        -> song
    }
    -> hub
+ {has_item("ch5_maw_tooth")} [Can you make something out of the Maw’s tooth?]
    She weighs the tooth in her hand. “This will make a good spearhead. You won’t catch any fish with a spear like that, but people do start talking politely.” By evening the tooth sits on a shaft, and glass runs along the edge.
    ~ take_item("ch5_maw_tooth", 1)
    ~ give_item("ch5_glass_spear", 1)
    -> hub
* [Where does the wind get its words, if it’s only wind?]
    “That’s what I wondered too. There are four voices in the whistling, always the same four, and they sing in turn, like sentries at roll call. Wind can’t do that. Wind can’t do anything, it’s just fast.”
    ~ set_flag("reveal_ch5_beacon_line", true)
    “It’s the beacons that sing, iron masts out in the sands. Somebody put them there to hold the wall in place. I don’t tell our people: they believe the storm is alive, and they love it. Why take away something people love?”
    -> hub
+ {(get_flag("ch5_song") || get_flag("ch5_chime_built")) && ch5_crossed() && not ch5_fated() && not get_flag("ch5_ilga_helps")} [The storm can be narrowed instead of put out. Will you help?]
    Ilga listens for a long time to the third tube from the left, the one that lies.
    “It’s been howling alone for forty years, and nobody ever offered it a rest. I’ll help. After every eight bars the storm breathes in and goes weak, and I’ll teach you to recognize it. When you’re at the controls, cut on the in-breath, and the wall will come apart by itself.”
    ~ set_flag("ch5_ilga_helps", true)
    -> hub
+ [I’ll be going. #exit]
    “Go, and turn your face to the wind more often. Anyone can walk with it, but all they ever see is other people’s backs.”
    -> END

= sister
“It means there’s a place for you in my circle. Among us only women read the wind, because men hear that it’s loud and leave it at that. My pupil went off to the Stormrunners, and her place has been empty ever since.”
“The test is simple: you spend one night by a beacon and listen to it whistle. If you make out what it’s saying, you’ll be my sister. If you don’t, at least you’ll get some sleep.”
+ [Listen to the beacon. #check: per 6]
    { check("per", 6):
        By midnight the whistle breaks into short and long sounds, and by dawn you realize they repeat. Every eight bars the beacon says the same thing: “I’m here, I’m at my post, I’m here.”
        -> sworn
      - else:
        You hear wind and nothing but wind. Toward morning you fall asleep, and Ilga covers you with sailcloth.
        -> hub
    }
+ [Work out what it’s sending. #check: electronics 50]
    { check("electronics", 50):
        It isn’t a song, it’s a call sign: eight bars, a checksum, a pause. You tap an answer on the tube with a fingernail, and the beacon loses its beat in surprise.
        -> sworn
      - else:
        You count pulses to a hundred, lose track, and start over. By morning you have three different hundreds.
        -> hub
    }
+ [Not tonight.]
    “Then come back when you’ve made up your mind. The circle can wait: it’s round, so it has nowhere to hurry to.”
    -> hub

= sworn
In the morning the women of the circle braid a glass bead into your hair. It’s cold, and it sings quietly when you turn your head.
“You’re our sister now, so you may know the truth. The wind doesn’t talk to us at all. It’s four beacons talking, and they’re what holds the wall, and the circle has simply learned to listen to them. If anyone tells you it’s witchcraft, nod and don’t argue.”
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
“Hang the charm on the outside, so it can ring, and keep the song in your head. When the wall breathes out, walk. When it breathes in, stand and don’t move. Start from Windbreak, by the last bus: the edge of the storm is thinnest there.”
-> hub

=== ch5_trader_temir ===
# speaker: Temir
# portrait: ch5_trader_temir
A young nomad is mending a crossbow and doesn’t look up when you walk over. His goods hang on the wagon’s sides, tied with triple knots.
“I’m Temir. I mend the camp’s weapons and sell the spare ones. Take anything that’s still holding on to the wagon. Whatever fell off along the way belongs to the desert, not to me.”
+ [Show me.]
    ~ start_trade("ch5_trader_temir")
    “Only touch the spear by the shaft, because the rest of it cuts. Don’t ask how I know that. Count my fingers instead.”
    -> END
* [Is it hard to trade on the move?]
    “Quite the opposite, it’s easy. The wagon runs under sail, so an unhappy customer simply can’t catch me. And a happy one will find me by the wheel tracks.”
    -> ch5_trader_temir
+ [A steady wind to you. #exit]
    “And to you. Check your knots before you go, your left strap is hanging loose.”
    -> END
