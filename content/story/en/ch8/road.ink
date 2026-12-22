// Chapter 8: around the Well. Hatch and pipeline (path B), the Signal Warden (path D), the tower (Vik’s side quest),
// Rusty’s confession and the cache under the tarp. Object knot = POI id.

VAR ch8_rusty_told = false
VAR ch8_rusty_toy_seen = false

// ── The hatch under the well ───────────────────────────────────────

=== ch8_hub_hatch ===
# speaker: Hatch by the Well
# portrait: hub_well
{ not ch8_siege():
    The hatch cover is in place. Cold air rises from below, and something that smells of iron.
    -> END
}
{ get_flag("ch8_lure") != 0:
    The hatch is open. The seekers are already down there: you can hear them clanking along the pipe. Catch up.
    -> END
}
A cast-iron cover stamped “Springhead. Pipeline. 40”. Under it, rungs and darkness. Twelve kilometers to the station.
If you step outside the gate, let them see you and dive in here, they’ll follow. All of them. They don’t need the Well. They need you.
{ get_flag("act1_choice") == "blackmail" && not ch8_marta_settled:
    A brand-new padlock hangs on the cover. The tag is written in an even bookkeeper’s hand: “Talk to me first. M.”
    -> END
}
+ [Show yourself and quietly draw them after you. #check: stealth 80 #lock]
    You let them notice you for exactly half a second. A shadow on the wall, a glint on a barrel. The optics turn.
    After that you play them like a fish: gone, a flicker, gone. When the last clank goes underground, what’s left at the gate is silence and a very surprised Bogdan.
    ~ set_flag("ch8_lure", "quiet")
    ~ add_xp(250)
    -> go
+ [Fire into the air and run like hell.]
    A shot, a shout, and you’re flying for the hatch while something behind you clatters like a kitchen giving chase.
    Right at the hatch something sharp goes across your shoulder. Never mind. They’re all coming. Wounded bait is more convincing anyway.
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
    The pipe splits three ways. Something drips somewhere. No reason to walk it yet, unless you’re after eels.
    -> END
}
The pipe splits three ways. Clanking behind you: they’re gaining. { get_flag("ch8_lure") == "loud": Close. You ran loud, and there’s hardly any lead left. | Still far. There’s time to think. }
+ [Read the scum on the walls and find the dry branch. #check: survival 70 #lock]
    Where water has stood for years the walls are green. Where pumps drive it, they’re clean. You want green: it ends in a sluice.
    ~ add_xp(200)
    -> found
+ [Follow the draught. #check: per 7 #lock]
    You wet a finger. The left branch breathes damp and ozone. So there’s a mechanism down there, and it still has power.
    ~ add_xp(150)
    -> found
+ [Run blind.]
    The first branch ends in a grate. The second ends in eels. You tumble into the third soaked, having left the eels a sleeve. Your jacket’s, luckily.
    ~ set_flag("ch8_pipe_wet", true)
    -> found
+ [Go back. #exit]
    -> END

= found
~ set_flag("ch8_pipe_found", true)
~ set_flag("poiDone:ch8_pipe:ch8_pipe_fork", true)
Ahead, around the bend, a rusted wheel the size of a cart’s. The sluice.
-> END

=== ch8_pipe_valve ===
# speaker: Sluice Gate
# portrait: ch8_pipe
{ get_flag("ch8_pipe_flooded"):
    The gate is torn off. Water still runs through the pipe, and now and then somebody’s iron hand floats by.
    -> END
}
Behind the steel plate is pressure. You can hear it with your palm: all of Springhead’s water, forty years of it, standing and waiting.
{ get_flag("ch8_lure") == 0:
    Open it now and it’ll wash away a couple of eels. And leave the Well dry for a week. First you need to bring somebody here.
    -> END
}
{ not get_flag("ch8_pipe_found"):
    The clanking comes from everywhere at once: the pipe branches, and the hunters have scattered down it. Go back to the fork and lead them one way.
    -> END
}
The clanking is closer. Optics light up in the dark. Two. Six. Fourteen.
+ [Set a charge under the hinges. #check: explosives 70 #lock]
    The hinges are old, the plate is heavy. A little powder, a little patience. You count optics and wait for the last one to enter the pipe.
    -> flood
+ [Break the stop and turn the wheel. #check: repair 75 #lock]
    The stop, the pin, half a bucket of rust. The wheel doesn’t want to. You explain that there’s plenty you don’t want either.
    -> flood
+ {has_item("ch8_pipe_bomb")} [Shove a pipe bomb under the plate and stand well back.]
    ~ take_item("ch8_pipe_bomb", 1)
    Not elegant. Bogdan wouldn’t approve. Bogdan would lend you a second one.
    -> flood
+ {has_item("grenade")} [Shove a grenade under the plate and stand well back.]
    ~ take_item("grenade", 1)
    Not elegant, but audible. You cover your ears and open your mouth, the way you were taught who knows where.
    -> flood
+ [Not yet. #exit]
    -> END

= flood
The plate sighs and goes up.
Forty years of water pass you in a single minute. You hang from a rung and watch white arms, tails and optics tumble by below. They don’t scream. Not one of them screams.
{ get_flag("ch7_nabat_pact"):
    You saw the sleepers before the water did. They were walking at the back, they’d fallen behind, and the wave only knocked them off their feet. The Voice leads them home. Wet, alive, still not awake.
}
Then it’s quiet. Then, far, far away, in the Well, somebody lowers a bucket and hears it knock on the bottom.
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
    The niche is empty. A clean square is left on the floor: somebody walked off wearing twenty years of dust.
    -> END
}
{ not get_flag("act1_warden_offline") && not get_flag("act1_turrets_turned"):
    In the niche by the reception hall lies what’s left of the Warden. Casing split, core burned out. You did this yourself, and you were thorough.
    There’s nothing left here to raise.
    -> END
}
{ get_flag("act1_warden_offline"):
    The Warden stands in its charging niche, just as you left it. The floodlight is dark. A line blinks on its chest: “MAINTENANCE. AWAITING OPERATOR.”
  - else:
    The Warden sits by the wall, propped on one shoulder. Its own turrets shot half of it away. The other half still hums.
    A line blinks on its chest: “AWAITING OPERATOR.”
}
{ not ch8_siege():
    The siege is over. Let it rest.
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
“PASSWORD,” the Warden requests. You try “0000”. Pre-war engineers never did grow up.
{ get_flag("clue_213"):
    “OPERATOR 213. VOICE CONFIRMED.” A pause. “YOU HAVE GROWN.”
  - else:
    “OPERATOR CONFIRMED.” A pause. “YOU HAVE GROWN.” You decide you misheard.
}
-> up

= fixed
Two hours, three torn fingernails and one part left over. You put it in your pocket and tell no one.
The actuators sigh.
-> up

= up
The Warden gets up. Slowly, the way old men do: first the knee, then the temper, then everything else.
“SITE TO BE GUARDED?”
“The Well,” you say. “Forty mouths.”
“ACCEPTED. FORTY MOUTHS.”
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
    The relay hums steadily. Vik’s coil is still in its socket, only now it’s overgrown with somebody else’s solder.
    -> END
}
{ not get_flag("ch8_tower_clear"):
    -> busy
}
Quiet. You can work. The relay is open, the wires are torn out, and there’s somebody’s iron fingernail on the board.
+ [Rebuild the circuit. #check: repair 70 #lock]
    You put back everything you remember and invent what you don’t.
    -> done
+ [Bypass the burnt block. #check: electronics 65 #lock]
    The block is dead, but its only purpose was to complicate life. You route the signal around it.
    -> done
+ {item_count("wires") >= 3} [Wind a new coil out of wire. Slow, but simple.]
    ~ take_item("wires", 3)
    Three hundred turns. You lose count at two hundred, but the antenna doesn’t seem to have been counting.
    -> done
+ [Step away. #exit]
    -> END

= busy
There are strangers on the tower platforms. They cling to the antenna like wasps to a jar, and they hum.
{ get_flag("ch7_nabat_pact"):
    Below stand the sleepers. Facing the mast, shoulder to shoulder, like a concert crowd.
}
+ [Drive them off.]
    You slam your stock against a strut. The hum cuts out. Every optic looks down.
    ~ set_flag("ch8_tower_fight", true)
    -> END
+ [Step away. #exit]
    -> END

= done
~ set_flag("ch8_tower_fixed", true)
~ set_flag("poiDone:radio_tower:ch8_rt_mast", true)
~ add_xp(200)
The needle twitches, swings to the right and stays there. Somewhere far off, Vik has probably dropped his headphones.
-> END

// ── Rusty ──────────────────────────────────────────────────────────

=== rusty_confession ===
# speaker: Old Rusty
# portrait: mentor_rusty
Rusty sits by the fire with his back to you. His mug is empty. Beside him lies a broken receiver. That one.
“Heard them shouting the number. I haven’t said that number out loud in twenty years.”
{ get_flag("ch8_capsule_found"):
    He sees the tag in your hand. “Had a look under the tarp, then. Just as well. I’d never have got round to pulling it off myself.”
}
-> ask

= ask
* {get_flag("clue_rusty_ledger")} [“Catcher R.” I saw your name in the supply book.]
    “R. is me.” He doesn’t even flinch. “Nice book they had. Proper binding.”
    -> truth
* {get_flag("clue_rusty_radio") || clue_rusty_radio} [You said you found me with the receiver. That’s not the whole truth.]
    “It isn’t even a third. A third I’d have lied about better.”
    -> truth
* [Tell me. All of it.]
    “All of it takes a while. Sit.”
    -> truth

= truth
“I was a catcher. Thirty-one head. The signal called, and I hurried along the ones who walked slow. The Voice paid fair. It’s good at that.”
“Then it offered me other work. Hauling, not catching. I was glad, fool that I am. Thought it’d be easier.”
“I hauled you. Twice. The first time you were this big, in a blanket.” He shows with his hands. “To Zaton, to finish growing, and then back again when things went bad there. The second time was last spring. All grown. I unloaded you, pulled the tarp over, put the receiver in your hands. And sat down to wait for you to open your eyes.”
“I’m sorry I lied, kid. You wouldn’t have believed me. And if you had, you’d have lost your mind.”
~ ch8_rusty_told = true
~ set_flag("ch8_rusty_confessed", true)
{ gender == "m":
    -> father
}
-> verdict

= father
He turns the mug around. For a long time.
“There’s more. This part’s not about work. That first time I was hauling you, you didn’t howl. They all howl, and you just looked. And I thought: I’ll turn south right now, and that’s that. No Voice. I’ll say he’s mine.”
“I didn’t turn. Lost my nerve. But that’s when I started calling you kid. Back in the blanket. I wanted you to be mine, understand? That’s my whole secret. The rest was work.”
-> verdict

= verdict
* {gender == "m"} [Then I was yours. Father.]
    ~ set_flag("ch8_g_rusty_father", true)
    ~ set_flag("ch8_rusty_forgiven", true)
    ~ set_flag("ch8_rusty_fate", "forgiven")
    ~ add_xp(100)
    Rusty opens his mouth to tell some easy lie, and can’t.
    “Smoke,” he says at last, rubbing his eyes. “Damn fire’s damp.”
    The fire hasn’t been lit since morning.
    -> way
* [You delivered me. Twice. That’s enough.]
    ~ set_flag("ch8_rusty_forgiven", true)
    ~ set_flag("ch8_rusty_fate", "forgiven")
    “Enough,” he repeats. “Listen to that. Thirty-one head, and the kid says it’s enough.” But he holds out his mug to you. It’s clean. He washed it before you came.
    -> way
* [Get out. I don’t want to see you anywhere near the Well.]
    ~ set_flag("ch8_rusty_fate", "exiled")
    “Fair.” He gets up, looks around the camp and sits back down. “Only I’ve nowhere to go. I’ll be here. I won’t come near the Well. A catcher’s word. Yes, I know what that’s worth.”
    -> way
* [That’s not mine to decide. Let the Well judge you.]
    ~ set_flag("ch8_rusty_fate", "judged")
    ~ add_rep("settlers", 5)
    The trial is short. He gives the thirty-one names himself, from memory, without a single slip. Bogdan reads the sentence with his eyes on the ground: the Well is closed to him.
    “Soft,” says Rusty, back at his own fire. “I’d have given more.”
    -> way

= way
“Now listen. There are more floors under Springhead. That’s where I picked you up, from the bottom. There’s a lift, and the door will only open to your palm. I tried mine and got a jolt for it.”
“The Voice is waiting. It’s always waiting. It’s the thing it does best.”
-> END

// Rusty’s line after the confession; his usual talk follows.
=== ch8_rusty_after ===
{ not ch8_rusty_told:
    ->->
}
{
  - get_flag("ch8_g_rusty_father"):
    {~“Ah, son.” Rusty tries the word like hot tea.|“Eaten?” asks Rusty. “Don’t lie. I’m the only one around here who knows how.”}
  - get_flag("ch8_rusty_forgiven"):
    {~“Kid.” Rusty shifts over to make room by the fire. “Sit, don’t loom.”|“I keep waiting for you to change your mind about forgiving me,” says Rusty. “And you keep not doing it.”}
  - else:
    {~Rusty looks into the fire. “I don’t go to the Well. Like we agreed.”|“What do you want?” Rusty doesn’t turn around. “Say it and go.”}
}
* {has_item("ch8_wire_toy") && quest_status("ch8_side_rusty_cache") == "active"} [Show him the wire toy.]
    ~ ch8_rusty_toy_seen = true
    Rusty looks at the little wire animal on your palm. It has four legs and, apparently, ears.
    “That’s a horse,” he says. “Or a dog. I made it in the cab while I was hauling you. You’d grabbed my finger and wouldn’t let go, so I twisted it one-handed.”
    “They took it off you at the station. Said it was a foreign object. For twenty years I kept seeing it on the same shelf. Last trip, I pinched it.”
    * * [I’ll keep it.]
        “Keep it,” he nods. “It’s yours. It always was.”
        ~ set_flag("ch8_toy_done", "kept")
    * * [You take it. You remembered it longer.]
        ~ take_item("ch8_wire_toy", 1)
        He takes it with two fingers and stands it by the fire, so it’ll be warm.
        ~ set_flag("ch8_toy_done", "returned")
+ ->
- ->->

// ── The cache under the tarp ───────────────────────────────────────

=== ch8_rc_capsule ===
# speaker: Under the Tarp
# portrait: ch8_rusty_cache
{ get_flag("ch8_capsule_found"):
    The pod is empty. The tarp slaps in the wind.
    -> END
}
Behind the old camp, under a tarp and a layer of branches, lies a pod. A transport pod, for one. The glass is broken from the inside.
Inside is a cradle made to measure. To your measure. There are finger marks on the rails, and your fingers fit them without a gap.
A tag is wired to the lock. On the tag are three digits.
* [Take the tag.]
- ~ give_item("ch8_tag_213", 1)
~ set_flag("ch8_capsule_found", true)
“213. Received: at the station. Dispatched: courier R. Recipient: Well-1.”
Not “found”. Not “picked up”. Dispatched. Like a parcel.
* {attr("int") <= 3} [And the return address?]
    There is a return address. “Springhead-7, lower level.”
* [Check the cradle.]
- Something small is stuck in the gap between the cushions. Wire twisted into a beast. Four legs, one tail, and a face the maker will have to answer for. The wire is old and dull. It’s the kind of thing you make for a child.
~ give_item("ch8_wire_toy", 1)
~ set_flag("poiDone:ch8_rusty_cache:ch8_rc_capsule", true)
~ add_xp(150)
-> END
