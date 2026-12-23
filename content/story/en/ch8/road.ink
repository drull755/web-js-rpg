// Chapter 8: around the Well. Hatch and pipeline (path B), the Signal Warden (path D), the tower (Vik’s side quest),
// Rusty’s confession and the cache under the tarp. Object knot = POI id.

VAR ch8_rusty_told = false
VAR ch8_rusty_toy_seen = false

// ── The hatch under the well ───────────────────────────────────────

=== ch8_hub_hatch ===
# speaker: Hatch by the Well
# portrait: hub_well
{ not ch8_siege():
    The hatch cover is in place. The air seeping up from under it is cold and damp and smells of old iron.
    -> END
}
{ get_flag("ch8_lure") != 0:
    The hatch is open. The hunters are already down in the pipeline: you can hear them clanking along it, looking for you. Get down there before they scatter.
    -> END
}
A cast-iron cover stamped “Springhead. Pipeline. 40”. Under it are rungs and darkness: this is the pipe that brings the Well its water from the station, all twelve kilometers of it.
If you step outside the gate, let the hunters see you and dive in here, every last one of them will follow. It isn’t the Well they need, it’s you. And down there is a sluice with a great deal of water behind it.
{ get_flag("act1_choice") == "blackmail" && not ch8_marta_settled:
    A brand-new padlock hangs on the cover. The tag says, in an even bookkeeper’s hand: “Talk to me first, climb down after. M.”
    -> END
}
+ [Show yourself and quietly draw them after you. #check: stealth 80 #lock]
    You let them notice you for exactly half a second: a shadow on the wall, a glint on a barrel. It’s enough, and every optic turns your way.
    After that you play them like a fish: gone, a flicker, gone. When the last clank goes underground, what’s left at the gate is silence and a very surprised Bogdan.
    ~ set_flag("ch8_lure", "quiet")
    ~ add_xp(250)
    -> go
+ [Fire into the air and run like hell.]
    A shot, a shout, and you’re flying for the hatch while something behind you clatters like a kitchen giving chase.
    Right at the hatch something sharp goes across your shoulder. Never mind: every one of them is coming after you, and wounded bait is more convincing anyway.
    ~ set_flag("ch8_lure", "loud")
    -> go
+ [Step away. #exit]
    -> END

= go
The rungs are slick. Below is the pipeline: a pipe twice your height, water to the ankle and not a single lamp.
(Head for “The Pipeline”: it’s on the world map.)
-> END

// ── The pipeline ───────────────────────────────────────────────────

=== ch8_pipe_fork ===
# speaker: Pipeline Fork
# portrait: ch8_pipe
{ get_flag("ch8_lure") == 0:
    The pipe splits three ways, and somewhere in the dark water is dripping. There’s no reason to go further yet, unless you’re after eels.
    -> END
}
The pipe splits three ways, and the hunters are clanking along behind you. { get_flag("ch8_lure") == "loud": They’re very close: you ran loud, and there’s hardly any lead left. | They’re still far off, so there’s time to think. }
+ [Read the scum on the walls and find the dry branch. #check: survival 70 #lock]
    Where water has stood for years the walls are green, and where the pumps drive it they’re clean. You want the green branch: that’s the one that ends in a sluice.
    ~ add_xp(200)
    -> found
+ [Follow the draught. #check: per 7 #lock]
    You wet a finger and hold it up to each branch in turn. The left one breathes damp and ozone, so there’s a mechanism down there, and it still has power.
    ~ add_xp(150)
    -> found
+ [Run blind.]
    The first branch ends in a grate, the second ends in eels. You tumble into the third soaked to the skin, having left the eels one sleeve of your jacket.
    ~ set_flag("ch8_pipe_wet", true)
    -> found
+ [Go back. #exit]
    -> END

= found
~ set_flag("ch8_pipe_found", true)
~ set_flag("poiDone:ch8_pipe:ch8_pipe_fork", true)
Ahead, around the bend, is a rusted wheel the size of a cart’s. That’s the sluice.
-> END

=== ch8_pipe_valve ===
# speaker: Sluice Gate
# portrait: ch8_pipe
{ get_flag("ch8_pipe_flooded"):
    The gate is torn off. Water still runs through the pipe, and now and then somebody’s iron hand floats by.
    -> END
}
Behind the steel plate stands all of Springhead’s water, forty years of pressure. Lay your palm on the metal and you can feel it humming, waiting.
{ get_flag("ch8_lure") == 0:
    Open the sluice now and the water will wash away a couple of eels and leave the Well dry for a week. First you need to bring down the ones all this is meant for.
    -> END
}
{ not get_flag("ch8_pipe_found"):
    The clanking comes from everywhere at once: the pipe branches, and the hunters have scattered down it. Go back to the fork and lead them all one way, or the water won’t reach them.
    -> END
}
The clanking is getting closer. Optics light up in the dark: two at first, then six, then fourteen.
+ [Set a charge under the hinges. #check: explosives 70 #lock]
    The hinges are old and the plate is heavy, so it takes a little powder and a little patience. You count optics and wait for the last one to enter the pipe.
    -> flood
+ [Break the stop and turn the wheel. #check: repair 75 #lock]
    You knock out the stop, the pin and half a bucket of rust. The wheel doesn’t want to turn, and you explain to it that there’s plenty you don’t want either.
    -> flood
+ {has_item("ch8_pipe_bomb")} [Shove a pipe bomb under the plate and stand well back.]
    ~ take_item("ch8_pipe_bomb", 1)
    It isn’t elegant. Bogdan wouldn’t approve, but he would lend you a second one.
    -> flood
+ {has_item("grenade")} [Shove a grenade under the plate and stand well back.]
    ~ take_item("grenade", 1)
    It isn’t elegant, but it’s reliable. You cover your ears and open your mouth, the way somebody taught you, who knows where.
    -> flood
+ [Not yet. #exit]
    -> END

= flood
The plate sighs and goes up.
Forty years of water go past you in a single minute. You hang from a rung and watch white arms, tails and optics tumble by below. Not one of them screams.
{ get_flag("ch7_nabat_pact"):
    You spotted the sleeping people before the water came. They had fallen behind and were walking last, so the wave only knocked them off their feet. Now the Voice is leading them back, wet, alive and still not awake.
}
Then it goes quiet. And far, far away, in the Well, somebody lowers a bucket and hears it knock on the dry bottom.
~ set_flag("ch8_pipe_flooded", true)
~ set_flag("poiDone:ch8_pipe:ch8_pipe_valve", true)
~ add_xp(450)
~ ch8_lift("pipe")
-> END

// ── The Signal Warden ──────────────────────────────────────────────

=== ch8_sb_warden ===
# speaker: Warden-1
# portrait: signal_bunker
{ get_flag("ch8_warden_ally"):
    The niche is empty. A clean square is left on the floor: the Warden walked off wearing twenty years of dust.
    -> END
}
{ not get_flag("act1_warden_offline") && not get_flag("act1_turrets_turned"):
    In the niche by the reception hall lies what’s left of the Warden. Its casing is split and its core is burned out. You did this yourself, and you were thorough.
    There’s nothing left here to raise.
    -> END
}
{ get_flag("act1_warden_offline"):
    The Warden stands in its charging niche, where you left it. The floodlight is dark, and a line blinks on its chest: “MAINTENANCE MODE. WARDEN IS AWAITING OPERATOR’S ORDERS.”
  - else:
    The Warden sits propped against the wall on one shoulder. Its own turrets shot half of it away, but the other half still hums.
    A line blinks on its chest: “WARDEN IS AWAITING OPERATOR’S ORDERS.”
}
{ not ch8_siege():
    The siege is over and there’s nobody left to fight. Let it rest.
    -> END
}
+ {not get_flag("clue_213")} [Rewrite its orders: guard the Well. #check: electronics 85 #lock]
    -> coded
+ {get_flag("clue_213")} [“Operator two-thirteen. On your feet.” #check: electronics 75 #lock]
    -> coded
+ {not has_item("ch8_capsule_battery")} [Strip the actuators and raise it by hand. #check: repair 80 #lock]
    -> fixed
+ {has_item("ch8_capsule_battery")} [Fit the capsule battery and strip the actuators. #check: repair 70 #lock]
    ~ take_item("ch8_capsule_battery", 1)
    -> fixed
+ [Step away. #exit]
    -> END

= coded
“STATE THE PASSWORD TO CHANGE ORDERS,” the Warden requests. You try “0000”, and it works. Pre-war engineers never did grow up.
{ get_flag("clue_213"):
    “VOICE MATCHES THE RECORD. HELLO, OPERATOR 213.” The Warden pauses. “YOU HAVE GROWN SINCE THE LAST CHECK.”
  - else:
    “VOICE MATCHES THE RECORD. OPERATOR CONFIRMED.” The Warden pauses. “YOU HAVE GROWN SINCE THE LAST CHECK.” You decide you misheard.
}
-> up

= fixed
It takes two hours and three torn fingernails, and at the end there’s one part left over. You put it in your pocket and tell no one.
The actuators sigh and start to work.
-> up

= up
The Warden gets up slowly, the way old men do: first the knee, then the temper, then everything else.
“NAME THE SITE THAT IS TO BE GUARDED.”
“The Well,” you say. “Forty mouths live there, and somebody else’s machines have come for them.”
“ORDER ACCEPTED. TAKING THE WELL AND FORTY MOUTHS UNDER GUARD.”
It walks ahead of you to the exit, ducking under every beam. You used to hide from it.
~ set_flag("ch8_warden_ally", true)
~ set_flag("ch8_plan", "warden")
~ set_flag("poiDone:signal_bunker:ch8_sb_warden", true)
~ add_xp(450)
(The Warden is waiting at the Well’s gate. Tell Bogdan it’s time.)
-> END

// ── The tower ──────────────────────────────────────────────────────

=== ch8_rt_mast ===
# speaker: Relay
# portrait: radio_tower
{ get_flag("ch8_tower_fixed"):
    The relay hums steadily. Vik’s coil is still in its socket, only now it’s overgrown with new solder.
    -> END
}
{ not get_flag("ch8_tower_clear"):
    -> busy
}
The tower is quiet, and you can work. The relay has been opened up, its wires are torn out, and there’s somebody’s iron fingernail on the board.
+ [Rebuild the circuit. #check: repair 70 #lock]
    You put back everything you remember and invent what you don’t.
    -> done
+ [Bypass the burnt block. #check: electronics 65 #lock]
    The burnt block’s only purpose was to complicate life. You route the signal around it, and it all works better without.
    -> done
+ {item_count("wires") >= 3} [Wind a new coil out of wire. Slow, but simple.]
    ~ take_item("wires", 3)
    It needs three hundred turns. You lose count at two hundred, but the antenna doesn’t seem to have been counting.
    -> done
+ [Step away. #exit]
    -> END

= busy
There are strange flyers on the tower platforms. They cling to the antenna like wasps to a jam jar, and their hum makes your teeth ache.
{ get_flag("ch7_nabat_pact"):
    Below stand the sleeping people. They’ve all turned to face the mast, shoulder to shoulder, like a concert crowd.
}
+ [Drive them off.]
    You slam your stock against a strut. The hum cuts out, and every optic looks down at once.
    ~ set_flag("ch8_tower_fight", true)
    -> END
+ [Step away. #exit]
    -> END

= done
~ set_flag("ch8_tower_fixed", true)
~ set_flag("poiDone:radio_tower:ch8_rt_mast", true)
~ add_xp(200)
The needle twitches and swings to the right: there’s a signal. Somewhere far off, Vik has probably dropped his headphones.
-> END

// ── Rusty ──────────────────────────────────────────────────────────

=== rusty_confession ===
# speaker: Old Rusty
# portrait: mentor_rusty
Rusty sits by the fire with his back to you and an empty mug in his hand. Beside him lies a broken receiver, the very one he found you with.
“I heard those iron things yelling at the gate: two-thirteen. Twenty years I never said that number out loud, and now the whole waste knows it.”
{ get_flag("ch8_capsule_found"):
    He sees the tag in your hand. “Had a look under the tarp, then. Just as well. Twenty times I meant to show you myself, and every time I found something more pressing to do.”
}
-> ask

= ask
* {get_flag("clue_rusty_ledger")} [“Catcher R.” I saw your name in the supply book.]
    “R. is me, I won’t deny it.” He doesn’t even flinch. “Handsome book the Rust had, properly bound. They wrote me in very neatly, not like some.”
    -> truth
* {get_flag("clue_rusty_radio") || clue_rusty_radio} [You said you found me with the receiver. That’s not the whole truth.]
    “It isn’t even a third of the truth. If I’d only been lying about a third of it, I’d have made a neater job.”
    -> truth
* [Tell me. All of it.]
    “All of it takes a while, and there’s not much good in it. Sit down by the fire, that’s not a thing to hear standing up.”
    -> truth

= truth
“I was a catcher for the Voice. It called people to the station, and I hurried along the ones who walked slow or thought better of it. Thirty-one head, that’s my count, and I remember every one. The Voice paid fair, I’ll give it that.”
“Then it offered me other work: hauling cargo instead of catching people. I was glad, fool that I am. Thought cargo would sit easier on my conscience.”
“And the cargo was you. The first time you were this big, in a blanket.” He shows with his hands. “I was told to take you to Zaton to finish growing, and when things went bad there I fetched you back to the station. The second time was last spring, and you were full grown. I unloaded you here, pulled the tarp over, put the receiver in your hands and sat down to wait for you to open your eyes.”
“I’m sorry I lied to you all this time, kid. If I’d told you the truth straight off, you wouldn’t have believed me. And if you had, you’d have lost your mind.”
~ ch8_rusty_told = true
~ set_flag("ch8_rusty_confessed", true)
{ gender == "m":
    -> father
}
-> verdict

= father
He turns the empty mug around in his hands for a long time.
“There’s one more thing, and this part’s not about work. That first time I was hauling you, you didn’t howl. All babies howl, and you just lay there looking at me. And I thought: I’ll turn south right now, and there’ll be no more Voice. I’ll tell people you’re mine.”
“I didn’t turn. I lost my nerve. But that’s when I first called you kid, back in the blanket, because I wanted you to be mine, understand? That’s my real secret. All the rest was just work.”
-> verdict

= verdict
* {gender == "m"} [Then I was yours. Father.]
    ~ set_flag("ch8_g_rusty_father", true)
    ~ set_flag("ch8_rusty_forgiven", true)
    ~ set_flag("ch8_rusty_fate", "forgiven")
    ~ add_xp(100)
    Rusty opens his mouth to tell some easy lie, and finds he can’t.
    “It’s the smoke,” he says at last, rubbing his eyes. “Damn wood’s damp, that’s why it stings.”
    The fire hasn’t been lit since morning.
    -> way
* [You delivered me. Twice. That’s enough.]
    ~ set_flag("ch8_rusty_forgiven", true)
    ~ set_flag("ch8_rusty_fate", "forgiven")
    “Enough, you say,” he repeats. “Listen to that. Thirty-one head on my account, and for the kid it’s enough that I got one person there alive.” But he holds out his mug to you. It’s clean: he washed it before you came.
    -> way
* [Get out. I don’t want to see you anywhere near the Well.]
    ~ set_flag("ch8_rusty_fate", "exiled")
    “That’s fair.” He gets up, looks around the camp and sits back down. “Only I’ve nowhere to go, so I’ll stay here by the fire. But I won’t come near the Well, you have a catcher’s word on it. Yes, I know what that’s worth.”
    -> way
* [That’s not mine to decide. Let the Well judge you.]
    ~ set_flag("ch8_rusty_fate", "judged")
    ~ add_rep("settlers", 5)
    The trial is short. Rusty gives the thirty-one names himself, from memory, without a single slip. Bogdan reads the sentence with his eyes on the ground: the Well is closed to him from now on.
    “They went soft on me,” says Rusty, back at his own fire. “If I’d been the judge, I’d have given more.”
    -> way

= way
“Now listen carefully. There are floors under Springhead you’ve never seen, and that’s where I picked you up. There’s a lift down there, and it’ll only open to your palm. I tried mine once and got a jolt for my trouble.”
“The Voice is waiting for you down there. It won’t be in any hurry. Waiting is the thing it does best.”
-> END

// Rusty’s line after the confession; his usual talk follows.
=== ch8_rusty_after ===
{ not ch8_rusty_told:
    ->->
}
{
  - get_flag("ch8_g_rusty_father"):
    {~“Ah, there you are, son.” Rusty tries the word carefully, like hot tea.|“Have you eaten today?” asks Rusty. “And don’t lie. I’m the only one in this family who knows how.”}
  - get_flag("ch8_rusty_forgiven"):
    {~“Ah, it’s you, kid.” Rusty shifts over to make room by the fire. “Sit down, don’t loom over an old man.”|“I keep waiting for you to change your mind about forgiving me,” says Rusty. “And you keep not doing it. Takes some getting used to.”}
  - else:
    {~Rusty looks into the fire. “I don’t go near the Well, like we agreed. So there’s no need to check up on me.”|“What brings you here?” Rusty doesn’t turn around. “Say what you need and be on your way.”}
}
* {has_item("ch8_wire_toy") && quest_status("ch8_side_rusty_cache") == "active"} [Show him the wire toy.]
    ~ ch8_rusty_toy_seen = true
    Rusty looks at the little wire animal on your palm. It has four legs and, apparently, ears.
    “That’s a horse,” he says. “Or a dog, I don’t rightly remember any more. I twisted it up in the cab while I was hauling you to Zaton. You’d grabbed my finger and wouldn’t let go, so I had to work one-handed.”
    “They took it off you at the station, said it was a foreign object. For twenty years I kept going back there and seeing it on the same shelf. Then on the last trip I went and pinched it, so it could ride along with you.”
    * * [I’ll keep it.]
        “That’s right, you keep it,” he nods. “It’s yours. I was only looking after it, and not very well.”
        ~ set_flag("ch8_toy_done", "kept")
    * * [You take it. You remembered it longer.]
        ~ take_item("ch8_wire_toy", 1)
        He takes it with two fingers and stands it close to the fire, so it’ll be warm.
        ~ set_flag("ch8_toy_done", "returned")
+ ->
- ->->

// ── The cache under the tarp ───────────────────────────────────────

=== ch8_rc_capsule ===
# speaker: Under the Tarp
# portrait: ch8_rusty_cache
{ get_flag("ch8_capsule_found"):
    The pod is empty, and the tarp over it slaps in the wind.
    -> END
}
Behind the old camp, under a tarp and a layer of branches, lies a pod. It’s a transport pod, built for one person, and its glass is broken from the inside.
Inside is a padded cradle, and it’s made exactly to your measure. There are finger marks on the rails, and your fingers fit them without a gap.
A tag with three digits is wired to the lock.
* [Take the tag.]
- ~ give_item("ch8_tag_213", 1)
~ set_flag("ch8_capsule_found", true)
“Number 213. Received at the station. Dispatched with courier R. Recipient: point Well-1.”
The tag doesn’t say “found” or “picked up”. It says “dispatched”, like a parcel.
* {attr("int") <= 3} [And the return address?]
    There’s a return address too: “Springhead-7, lower level.”
* [Check the cradle.]
- Something small is stuck in the gap between the cushions: an animal twisted out of wire. It has four legs, one tail, and a face the maker will have to answer for. The wire is old and dull. It’s the kind of thing you make for a child.
~ give_item("ch8_wire_toy", 1)
~ set_flag("poiDone:ch8_rusty_cache:ch8_rc_capsule", true)
~ add_xp(150)
-> END
