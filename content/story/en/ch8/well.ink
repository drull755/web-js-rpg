// Chapter 8, The Cradle: the Well under siege and after it. Vik, Bogdan, Marta, Frosya and residents’ lines.
// Waves and allies on the map are in src/world/scenarios.ts: ink sets ch8_squad_<id>, ch8_plan, ch8_siege_battle.

VAR ch8_vik_met = false
VAR ch8_bogdan_met = false
VAR ch8_marta_met = false
VAR ch8_marta_settled = false     // settling up for the pipeline after blackmail
VAR ch8_marta_bread_given = false
VAR ch8_quartermaster_met = false
VAR ch8_bogdan_axe_given = false

// The siege is on: the chapter is open and no path has lifted it yet.
=== function ch8_siege() ===
~ return get_flag("ch7_done") && not get_flag("ch8_siege_over")

// Who answers Vik’s call (§2.8, path C). Marta with her stick and the Well’s old debt count as a squad too.
=== function ch8_will_come() ===
~ return b2i(ch8_has_listeners()) + b2i(get_flag("ch2_g_silent_brother")) + b2i(get_flag("ch3_captives_freed")) + b2i(get_flag("ch3_rust_ally")) + b2i(rep("woken") >= 30) + b2i(ch8_has_drifters()) + b2i(get_flag("ch6_order_schism")) + b2i(get_flag("ch7_rada_ally")) + b2i(get_flag("ch8_squad_well")) + b2i(get_flag("ch8_squad_caravan"))

=== function ch8_has_listeners() ===
~ return get_flag("ch2_listeners_fate") == "allied" || get_flag("ch2_g_daughter_of_ether")

=== function ch8_has_drifters() ===
~ return get_flag("ch5_drifters_ally") || get_flag("ch5_g_blood_brother")

=== function ch8_mark(ok, squad) ===
{ ok:
    ~ set_flag("ch8_squad_" + squad, true)
}

=== function ch8_gather() ===
~ ch8_mark(ch8_has_listeners(), "listeners")
~ ch8_mark(get_flag("ch2_g_silent_brother"), "silent")
~ ch8_mark(get_flag("ch3_captives_freed"), "volnaya")
~ ch8_mark(get_flag("ch3_rust_ally"), "rust")
~ ch8_mark(rep("woken") >= 30, "woken")
~ ch8_mark(ch8_has_drifters(), "drifters")
~ ch8_mark(get_flag("ch6_order_schism"), "order")
~ ch8_mark(get_flag("ch7_rada_ally"), "sappers")
~ set_flag("ch8_allies", ch8_will_come())

// The siege is lifted by path way (the path flag goes last: the quest moves on by it).
=== function ch8_lift(way) ===
~ set_flag("ch8_way", way)
~ set_flag("ch8_siege_broken", true)
~ set_flag("ch8_siege_over", true)
~ set_flag("ch8_way_" + way, true)

// ── Vik ────────────────────────────────────────────────────────────

=== ch8_vik ===
# speaker: Vik
# portrait: radio_vik
{ ch8_vik_met:
    {~Vik is talking into two radios at once and waves a third at you. “Come on over, I can hear everybody.”|“We’re still alive, and that’s not bad going. What are we doing about the machines at the gate?”|Vik adjusts the headphones over his helmet. “Talk, I’m listening with both ears, even if one of them’s busy with the radio.”}
  - else:
    ~ ch8_vik_met = true
    Vik has dragged the receiver right up to the well and walled it in with sandbags. He’s wearing a helmet, and the helmet is wearing an antenna.
    “You made it! I’ve been yelling into the air for three hours, and I’d just about given up. There are machines at the gate. Not a gang, not looters, you can at least talk to those. Actual machines. And it’s you they’re looking for.”
    { get_flag("act1_voice_off"):
        “And we’ve got no water. Ever since the Voice went quiet, the pipe’s been spitting nothing but sand. People are angry, they get a mug a day, and they’re holding the wall on their word of honor.”
    }
    { get_flag("ch5_storm") == "stopped":
        He jabs a finger upward: the storm is gone, and for the first time the sky over the Well is clear. “Pretty, isn’t it? Only the dust used to hide us, and now it’s like standing under a floodlight. Those iron things can see us from a hundred kilometers.”
    }
}
-> hub

= hub
* [Who’s at the gate?]
    { get_flag("ch7_nabat_pact"):
        “That’s the odd thing. I thought Nabat had found us, but it’s not his hardware: it’s blue, with the Springhead mark. And there are people walking with the machines, barefoot, with their eyes shut. They walk right over the rocks and don’t wake up.”
        “So it must be the Voice that sent them for you. You made a deal with Nabat, and Nabat is its enemy. So now the Voice has come to ask what you meant by it.”
      - else:
        “They’re Nabat’s seekers. They’re thin and fast, and they look at a person the way a tailor looks at a length of cloth. Behind them come hounds and hired men. There’s one in charge, bigger than the rest, and they call it the Prime Seeker.”
        “They keep yelling the same thing: ‘Surrender the operator.’ At first I figured they meant me, seeing as I’m the radio operator around here.”
        { get_flag("clue_heir_hunted"):
            -> hunted
          - else:
            “And then they named a number: two-thirteen. Nobody here knows whose number that is. Have you got any ideas? No? Me neither.”
        }
    }
    -> hub
+ {not get_flag("ch8_rally_done")} [Call everyone who owes us.]
    -> rally
+ {get_flag("act1_warden_offline") || get_flag("act1_turrets_turned")} [What became of that robot at Springhead?]
    { get_flag("ch8_warden_ally"):
        “It’s standing at the gate, buzzing, and the kids have already hung a wreath on it. I’ll be honest with you: you haven’t done a better thing for us all year.”
      - else:
        { get_flag("act1_warden_offline"):
            “Warden-1? It’s still standing on the charger where you parked it, safe and sound. It isn’t mean by nature, only by the manual.”
          - else:
            “Warden-1? Its own turrets chewed it up badly that time, but the core’s alive, I can hear it in the background noise. Half of it is left. But we could use even half of a brute like that.”
        }
        “If you get it on its feet, we’ll have our own machine against their machines. For that you need to know electronics or be good at fixing hardware. And if you can dig up a capsule battery, it’ll go a lot easier.”
        “You remember the way: Springhead bunker, the niche by the reception hall.”
    }
    -> hub
* {not get_flag("act1_warden_offline") && not get_flag("act1_turrets_turned")} [We could use a machine like that one from Springhead.]
    “It’s a shame that Warden at Springhead got wrecked back then. I’m not blaming you, it would’ve wrecked you first. It’s just that we could really do with it now.”
    -> hub
+ {quest_status("ch8_side_vik_tower") == "none"} [Why can’t anyone hear us?]
    -> tower_offer
+ {quest_status("ch8_side_vik_tower") == "active" && get_flag("ch8_tower_fixed") && get_flag("ch8_tower_clear")} [The antenna’s working.]
    -> tower_done ->
    -> hub
+ {quest_status("ch8_side_vik_tower") == "active" && not (get_flag("ch8_tower_fixed") && get_flag("ch8_tower_clear"))} [Remind me about the antenna.]
    “It’s the same tower where you put my coil. Now there are flyers sitting on it, jamming us. You need to drive them off, fix the relay, and then come back alive. That last part’s the most important one.”
    -> hub
+ [What do you suggest?]
    “Bogdan wants to meet them at the gate and fight. With Bogdan everything always gets settled at the gate. If you’re for it, he’s behind the barricade, by the fire barrel.”
    “It can be done without a fight. There’s a hatch under the well that leads into the old pipeline. If you let the machines see you, lead them into the pipe and open the sluice down there, the water will do the rest.”
    “Or we could get on the radio and call in everyone who owes us. Or get that iron fellow at Springhead back on his feet, if there’s anything left of him. You choose, I’ll be on the radio.”
    -> hub
+ [Hang in there. #exit]
    “I’m hanging in there. Mostly by the antenna, but I’m hanging in.”
    -> END

= hunted
* [They’re after me. I’ve seen their report.]
    Vik blinks. “So it’s an operator they want, but not the radio kind. Well, that’s good. I mean, it’s bad for you. What I’m trying to say is, I’m glad you came, and I’m glad you’re with us.”
* [We’ll sort it out.]
    “We’ll have to do it fast, though. They’re already counting the bricks in our wall, and I think they know which one to pull out first.”
- -> hub

= rally
Vik puts his fingers on the switch. “Who do I yell to? I know the frequency of everyone you’ve ever said hello to. Some of them might even answer.”
{ ch8_will_come() >= 2:
    -> come
}
{ ch8_will_come() == 1:
    He listens. “Only one answered. One doesn’t make us an army, one just means we’ll have a witness. You talk to them. They’ll listen to you sooner than to me.”
  - else:
    He listens, and his face falls. “It’s quiet. Either we’re being jammed, or nobody owes us anything. You say something into the microphone. Maybe somebody’s passing by and they’ll hear.”
}
+ [Give me the microphone. I’ll tell them myself. #check: speech 85 #lock]
    You take the microphone and tell them about forty mouths, about the well, and about where the machines will go once they’re finished with it. You don’t look for fine words. They’d only get in the way.
    The air is silent for a long time. Then it clicks.
    “This is the Fifth Outpost caravan,” a tired voice answers. “We’re an hour away from you. We’ll help, if there’s water in it for us afterwards.”
    ~ set_flag("ch8_squad_caravan", true)
    ~ add_xp(300)
    -> come
+ [We’ll try later.]
    “Later’s fine. As long as there’s still somebody left to try by then.”
    -> hub

= come
~ set_flag("ch8_rally_done", true)
~ ch8_gather()
The radio clicks once, twice, a third time, and comes alive like a hive.
{ ch8_has_listeners():
    “The Listeners hear you,” Mother Static rustles from the speaker. “For forty years we sat and listened to the air. Now we’ll get up and come.”
}
{ get_flag("ch2_g_silent_brother"):
    Three short knocks come over the air, then silence. The mute brothers can’t say yes, but they’re already on their way.
}
{ get_flag("ch3_captives_freed"):
    “This is Free Camp,” says Tamara. “You led us out of the pens, and we haven’t forgotten it. Tell us where you want us to stand.”
}
{ get_flag("ch3_rust_ally"):
    “The Rust are in,” says someone with iron in their voice. “Mother Vera told us not to let anyone eat a debtor, because the dead don’t pay what they owe.”
}
{ rep("woken") >= 30:
    “This is the village of the woken. We’re bad shots,” Sabina warns honestly. “But we’re quick learners, and there are plenty of us.”
}
{ ch8_has_drifters():
    You can hear a sail crack. “The wind’s behind us, we’ll be there soon,” laughs Sayan. “Don’t start without us.”
}
{ get_flag("ch6_order_schism"):
    “This is the Order of the Letter.” Ilya’s voice breaks like a boy’s. “That is, the part of it that reads books instead of hiding them. We’re on our way to you.”
}
{ get_flag("ch7_rada_ally"):
    “Rada here. Stay right where you are and don’t step on any fresh dirt until I say so. I’m on my way, and I’m bringing mines.”
}
{ get_flag("ch8_squad_well"):
    Your own people come up from the houses with boat hooks, pitchforks and one frying pan. “What are you staring at?” says the old woman with the pan. “It’s our well, so it’s ours to defend.”
}
{ get_flag("ch8_allies") >= 3:
    -> lifted
}
~ set_flag("ch8_plan", "rally")
Vik counts on his fingers. “It’s not an army, but with them we’ll hold the wall. Go to Bogdan, he’ll put everyone in place and tell you when to open the gate.”
-> hub

= lifted
By sunset strangers’ fires burn on the hills around the Well, and all those strangers have come for us. The machines at the gate swivel their optics left, right, and left again.
They’re counting, and counting is something they’re good at.
{ get_flag("ch7_nabat_pact"):
    The blue sentinels pull back first. The sleeping people turn and follow them, step for step, without ever opening their eyes.
  - else:
    Then the Prime Seeker lowers its blade, and the whole pack slips into the dust without a sound. It hasn’t been beaten. A fight just doesn’t pay today.
}
“They’re gone,” says Vik. “They left on their own, and not one shot fired.” He takes off his helmet and sits down right in the mud. “I think I’m going to cry now. Don’t look, all right?”
~ add_xp(400)
~ ch8_lift("rally")
-> END

= tower_offer
“Because we’re being jammed. The machines’ flyers are sitting on my tower, humming across the whole band. Our signal doesn’t get past the third hill.”
“If someone drove them off and fixed the relay, I could call the whole waste for help. Whoever’s closest will come, even if we’ve never met.”
+ [I’ll go to the tower.]
    ~ start_quest("ch8_side_vik_tower")
    “That’ll be the second time in your life you’ve fixed my antenna. If it ever comes to a third, I owe you a cake.”
    -> hub
+ [Not now.]
    “All right, the air can wait. After forty years it’s used to everybody being busy.”
    -> hub

= tower_done
~ set_flag("ch8_tower_on", true)
Vik listens. All across the band, from end to end, there are voices, distant, unfamiliar and alive. Somebody’s haggling, somebody’s swearing, and somebody’s singing.
“There are so many of them,” he says quietly. “I thought we were nearly alone out here, and they were there the whole time. We just couldn’t hear them.”
He pulls a long bundle out from under the workbench. “Here’s a rifle, that’s for the antenna. I spent three years building it out of the best bits I came across. I’d feel bad shooting it, but it’ll suit you fine.”
~ set_flag("ch8_squad_caravan", true)
{ get_flag("ch8_rally_done") || get_flag("ch8_siege_over"):
    ~ set_flag("ch8_allies", get_flag("ch8_allies") + 1)
}
{ ch8_siege():
    “The Fifth Outpost caravan heard us, and they’re already on their way. They haven’t got many guns, but they’re real ones, not like our pipes and wire.”
  - else:
    “The Fifth Outpost caravan wants to be our neighbors. They say if we’ve got a signal like that, we must be here to stay.”
}
->->

// After the siege: a line and new topics, then the usual act 1 talk.
=== ch8_vik_after ===
{ get_flag("ch8_done"):
    { get_flag("ch8_secret_kept"):
        Vik turns a pencil in his fingers. “You went down into that station and came back with different eyes. I’m not asking about anything. But if you ever want to tell someone, I’ve got a microphone and no habit of gossiping.”
      - else:
        “Two-thirteen, come in,” says Vik, and laughs at himself. “Sorry, I still can’t get used to it. I spent three years listening to that signal like a fan, and it turns out you’re its own child.”
    }
  - else:
    “It’s so quiet at the gate now that I keep wanting to check the wiring.” Vik takes off his helmet and examines the dent in it.
}
+ {quest_status("ch8_side_vik_tower") == "none"} [Why’s the air so empty?]
    “The flyers left the gate, but they didn’t leave my tower. They sit there humming across the whole band. If somebody drove them off and fixed the relay, we’d hear the whole waste, and it would hear us.”
    + + [I’ll go.]
        ~ start_quest("ch8_side_vik_tower")
        “That’ll be the second time you’ve fixed my antenna. If it ever comes to a third, I owe you a cake.”
    + + [Later.]
        “All right, the air can wait. The flyers don’t seem to be in any hurry either.”
+ {quest_status("ch8_side_vik_tower") == "active" && get_flag("ch8_tower_fixed") && get_flag("ch8_tower_clear")} [The antenna’s working.]
    -> ch8_vik.tower_done ->
+ {quest_status("ch8_main_cradle") == "active" && not get_flag("ch8_core_done")} [Two-thirteen. What is that number?]
    “I don’t know, but I know who to ask. Rusty. When the machines shouted that number he dropped his mug, and in forty years he’s never dropped one.”
    “He went straight back to his camp, so that’s where you’ll find him. And have a look under the tarp behind it: Rusty circles it like a cat around a bowl, and he won’t say what’s in there.”
+ [Something else.]
    “Something else, then. I’m sick of talking about the siege myself.”
- ->->

// ── Bogdan ─────────────────────────────────────────────────────────

=== ch8_bogdan ===
# speaker: Bogdan
# portrait: guard_bogdan
{ ch8_bogdan_met:
    {~“The wall’s holding, and my people are in place. What are we waiting for?”|Bogdan checks his bolt for the hundredth time. “Well, have you decided how we’re going to fight them off?”|“It’s quiet at the gate for now. I don’t like it: it means they’re out there thinking.”}
  - else:
    ~ ch8_bogdan_met = true
    Bogdan stands behind a barricade of concrete and other people’s hopes. The bags under his eyes are still there, only now they’ve been joined by a scrape across his whole cheek.
    “Here are the facts. I’ve got eighteen guns, but only twelve of them shoot. We’ve thrown them back three times. The fourth time those iron things will bring ladders, or just chew through the wall.”
    { gender == "m":
        -> command
    }
}
{ get_flag("ch8_siege_wave") > 0:
    “We’ve beaten that wave. Bandage up and reload while there’s time. We’ll meet the next one when you say so.”
}
-> hub

= command
He holds out a whistle on a cord. It’s old, it’s brass, and it has teeth marks in it.
“My people aren’t looking at me, they’re looking at you, because you came back from a place nobody comes back from. So you take command. I’ll stand at your right shoulder and see to it that they listen.”
* [Take the whistle.]
    ~ set_flag("ch8_g_militia_command", true)
    ~ set_flag("ch8_squad_command", true)
    You hang the whistle around your neck. A rustle runs along the wall: people straighten up.
    “That’s it,” says Bogdan. “Now there are more than twelve of us. The ones who were hiding in the cellar saw you with that whistle and climbed out.”
* [You command. I’ll be right here.]
    Bogdan puts the whistle away and seems to grow a little taller. “Then hold the left end. There’s always a hole in the wall there, and I can’t be everywhere at once.”
- -> hub

= hub
+ [{get_flag("ch8_siege_wave") > 0:Bring on the next one.|Open up. We’ll meet them at the gate.}]
    -> open_gate
+ [What can we do about them besides fight?]
    “Vik’s whispering with his radio, he wants to call for help. And Marta says there’s a pipe under the well where you could lure them. I don’t fight in pipes myself, but I won’t stand in your way.”
    { get_flag("ch7_nabat_pact"):
        “I couldn’t make out who’s in charge: it’s just machines and sleeping people. If you can’t bring yourself to shoot the sleepers, hit them with the stock. They drop, but they keep breathing. I checked.”
      - else:
        “And another thing. I’ve seen their commander, the Prime Seeker: it’s tall and white, and their camp’s past the ravine. Cut off the head and the body will fall by itself. Only that head’s damn quick.”
    }
    -> hub
+ [Something else.]
    -> guard_bogdan.hub
+ [I’ll be right back. #exit]
    “Go on, but don’t be long. When I hear ‘right back’, I take it to mean right back.”
    -> END

= open_gate
{ get_flag("ch8_plan") == 0:
    ~ set_flag("ch8_plan", "fight")
}
{ get_flag("ch8_plan"):
  - "warden": The Warden steps forward, and suddenly it’s very calm behind its back.
  - "rally": Strangers take their places among your own. Somebody shares ammo with a person they wouldn’t have shared water with yesterday.
  - else: The militia line up along the rocks. Some cross themselves, some spit over their shoulder, and a few do both.
}
“Open the gate!” roars Bogdan, and the bolt slides aside.
~ set_flag("ch8_siege_battle", true)
-> END

=== ch8_bogdan_after ===
{ not ch8_bogdan_axe_given && get_flag("ch8_siege_over"):
    ~ ch8_bogdan_axe_given = true
    { get_flag("ch8_way"):
      - "fight": “The wall’s standing, but we buried seven. I remember them all by name, and you should too. They stood up for us.”
      - "warden": Bogdan glances at the Warden by the gate. “It walks patrol with me at night. I shout ‘halt, who goes there’, and it answers ‘security active’. Best partner I’ve had in ten years.”
      - "rally": “All those strangers at the gate, and not one of them fired a shot. I’m not used to that. But it’s something I’m willing to get used to.”
      - "pipe": “The water carried those iron things off, and our own supply along with them. We’ll put up with it for a week. But I counted our people, and every last one’s alive. Understand? All of them.”
      - else: “The wall’s standing and the people are in place. For us that’s a good day.”
    }
    He takes an axe down from the wall and lays it in your hands. “Take it, it’s yours. I’ve no reason to swing it any more. At least I hope not.”
    ~ give_item("ch8_bogdan_axe", 1)
}
{ get_flag("ch8_done"):
    { get_flag("ch8_secret_kept"):
        “I don’t know what you found down there, and I’m not going to question you. But here’s a fact: when you’re inside the walls, I sleep better.”
      - else:
        “Marta told me whose grandchild you are. And here I’ve been treating you like a stranger all this time, checking you, searching you. Come on in, you’re home.”
    }
}
->->

// ── Marta ──────────────────────────────────────────────────────────

=== ch8_marta ===
# speaker: Elder Marta
# portrait: elder_marta
{
  - ch8_siege():
    -> siege
  - quest_status("ch8_main_cradle") == "active" && get_flag("ch8_core_done"):
    -> home
  - get_flag("ch8_done"):
    -> after
  - else:
    -> between
}

= siege
{ ch8_marta_met:
    {~“Haven’t they gone yet?” asks Marta. She doesn’t say who, and she doesn’t need to.|Marta is handing out water, a mug to each person. Yours is already poured. “Drink. I won’t have anyone fighting with a dry throat.”}
  - else:
    ~ ch8_marta_met = true
    { get_flag("act1_choice"):
      - "expose": Marta stands in the bucket line like everyone else, with no stick and no title. “The Well decided for itself that it won’t hand you over. Nobody asked me, and quite right too. They decided well.”
      - "blackmail": Marta looks at you the way people look at a bill. “Have you come for your share or to defend us? Say so right away. I need to know what to write down.”
      - "conspire": “So you came after all.” Marta lets out a breath. “Then the Council of the Well is all present. There are still two of us, and it’s up to us again.”
      - else: Marta sits on the well frame, watching the gate. “You came back. I thought you’d hear who they were looking for and head the other way.”
    }
    { get_flag("act1_choice") == "expose":
        ~ set_flag("ch8_squad_well", true)
        “There are women with boat hooks around the corner, waiting for someone to command them. I’m not allowed to any more, but they’ll listen to you. Say the word and they’ll man the wall.”
    }
}
-> siege_hub

= siege_hub
+ {gender == "f" && not get_flag("ch8_g_tally_heir") && not get_flag("ch8_g_tally_refused")} [Why are you looking at me like that?]
    -> tally
+ {quest_status("ch8_side_marta") == "none"} [Still counting?]
    -> ledger
+ {get_flag("act1_choice") == "blackmail" && not ch8_marta_settled} [I need the hatch under the well.]
    -> settle
+ {get_flag("act1_choice") != "blackmail" || ch8_marta_settled} [I need the hatch under the well.]
    “Climb in, it’s open. In forty years it’s hardly ever been locked. I used to hide batteries in there.” Marta points at the hatch with her chin. “There are twelve kilometers of pipe under it, all the way to the station. If you open the sluice, the water will go, and we’ll spend a week on whatever’s in the barrels. But if you have to, open it.”
    -> siege_hub
* {get_flag("clue_well_priority")} [The storms hide the Well on purpose. You have the highest protection priority.]
    The mug goes still in Marta’s hand.
    “The highest priority, for us? We’re forty mouths and a crooked barrel.” She’s silent for a long time. “For twenty years I thought the station put up with us because I brought it batteries. And it turns out it was looking after us.”
    -> siege_hub
+ [Hold on. #exit]
    “We’re holding on. It’s all we’ve done for forty years.”
    -> END

= tally
{ get_flag("act1_choice") == "expose" && not get_flag("ch8_tally_opened"):
    -> tally_shy
}
-> tally_tell

= tally_shy
Marta turns away. “I’m not looking at anybody, you’re imagining it. They took my post away, so I’m not even entitled to look any more.”
+ [You’ve been looking since the first day. Tell me. #check: speech 60 #lock]
    ~ set_flag("ch8_tally_opened", true)
    -> tally_tell
+ [Suit yourself.]
    -> siege_hub

= tally_tell
“You’ve got my daughter’s chin. My Nata’s. And you stand the way she did, as if you’re about to leave and won’t even slam the door. That’s just how she left.”
“Ever since the first day I’ve been looking at you and telling myself: don’t make things up, old woman, plenty of people look alike. And now these iron things are yelling a number, and I can’t help counting. Nata went to the signal nineteen winters ago. That last month she never took off my thick coat, and I, old fool, decided she was just cold.”
She pulls the stick from her belt. The wood is dark, with so many notches in it that there’s nowhere for a finger to lie smooth.
“This is the stick the Well counts its water by. The tallywoman before me taught me, and the one before that taught her. They taught daughters, granddaughters, whoever was near. I don’t know for certain what you are to me. But if I don’t live till morning, you’ll be the one counting the water.”
* [Take the stick.]
    ~ set_flag("ch8_g_tally_heir", true)
    ~ set_flag("ch8_squad_well", true)
    ~ give_item("ch8_tally_stick", 1)
    The stick is lighter than it looks. By the well somebody takes off their hat, and then somebody else does. The women with boat hooks exchange looks and walk to the wall.
    “There, did you see that?” says Marta. “Twenty years I gave them orders, and every time there was an argument. And you don’t even have to open your mouth, they just went.”
    -> siege_hub
* [You’ll live. Do your own counting.]
    ~ set_flag("ch8_g_tally_refused", true)
    Marta puts the stick away. She seems pleased. “Talking back. You get that from her too.”
    -> siege_hub

= ledger
“I am. There are two hundred and twelve people lying in that station. I know the number, but I don’t know the names. For twenty years I carried batteries there, and I never once asked what those people were called.”
“If you find yourself down in the Springhead depths, look for three terminals with the intake lists. Bring me the names, and I’ll write every one of them in the ledger. Somebody here should at least remember at whose expense we drink.”
+ [I’ll bring them.]
    ~ start_quest("ch8_side_marta")
    “That’s two hundred and twelve lines. There’s enough ink, I’ve already checked.”
    -> ledger_back
+ [I can’t promise.]
    “And quite right. I never promise anybody anything either. Otherwise you have to look them in the eye afterwards.”
    -> ledger_back

= ledger_back
{ ch8_siege():
    -> siege_hub
}
-> between_hub

= settle
“The hatch is mine and the pipe is mine, but the water in it is everybody’s. You’ll cut it off for a week, and everyone will have to drink from barrels. And I’m the one who pays for the barrels again?”
“Every season I counted you out a hundred and fifty tokens for your silence. It’s time you settled up with me too.”
+ [It isn’t me who needs it. It’s forty mouths. #check: speech 70 #lock]
    ~ ch8_marta_settled = true
    Marta looks at you for a long time. “Forty-one,” she corrects you. “I’ve got you written down too. Go on, I’ll take the lock off.”
    -> siege_hub
+ {money() >= 300} [Here’s three hundred. Two of your payments, back.]
    { take_money(300):
        ~ ch8_marta_settled = true
        Marta counts the tokens twice. “It all adds up, and we’re even. Go on, I’ll take the lock off.”
    }
    -> siege_hub
+ [You don’t owe me anything any more. Ever.]
    ~ ch8_marta_settled = true
    ~ set_flag("ch8_marta_released", true)
    ~ set_flag("marta_owes", false)
    At first she doesn’t believe it, and then she does. The bundle of tokens she’d already taken out goes back into her pocket.
    “My conscience has been costing me dear, and here you are, giving it back for nothing.” She nods at the well. “Go on, I’ll take the lock off.”
    -> siege_hub
+ [Later.]
    -> siege_hub

= between
{ get_flag("ch8_pipe_flooded"):
    Marta turns an empty bucket over and sits on it. “The well’s dry, and it’ll be dry for another week. But I’m sitting here alive and complaining, and it could have been worse.”
  - else:
    { get_flag("act1_voice_off"):
        Marta shakes sand out of a bucket. “The wall’s in one piece and so are the people, and we’ve you to thank for it. Now if only we had water instead of sand.”
      - else:
        Marta is scrubbing the well frame. She goes at it with sand, so thoroughly you’d think it could all come off the wood at once: the soot, the blood and the years gone by.
    }
}
-> between_hub

= between_hub
* [They were looking for two-thirteen. What does that mean?]
    “I don’t know. The station received two hundred and twelve people. I know that by heart, because I counted our water by them. There’s no two hundred and thirteenth on the lists.”
    “Ask Rusty. He’s known that station longer than he admits. I never pressed him about it, because there were things I wasn’t telling him either.”
    -> between_hub
* {get_flag("act1_choice") == "conspire" && not get_flag("ch8_cradle_open") && get_flag("reveal_ch8_rodnik_deep")} [Do you know another way down?]
    Marta wipes her hands. “I do. There’s a service lift behind the third pump room. The last elder took me to it. At the bottom there’s a door, and I never once opened it. I was afraid I’d see Nata behind it, my daughter. Or that I wouldn’t.”
    “Come on, I’ll take you as far as the door. After that you’re on your own. My legs won’t carry me any further.”
    ~ set_flag("reveal_ch8_cradle", true)
    ~ set_flag("ch8_marta_guide", true)
    ~ set_flag("ch8_cradle_open", true)
    She marks a spot on your map. Her hand doesn’t shake at all, and that’s a bad sign.
    -> between_hub
+ {quest_status("ch8_side_marta") == "none"} [Still counting?]
    -> ledger
+ {quest_status("ch8_side_marta") == "active" && has_item("ch8_name_list")} [Here are the names. All two hundred and twelve.]
    -> names
+ {get_flag("marta_owes")} [You don’t owe me anything any more.]
    -> release
+ [Time I went down. #exit]
    “Go on. And eat something on the way, it hurts to look at you.” She pushes bread into your hands, wrapped in a rag.
    { not ch8_marta_bread_given:
        ~ ch8_marta_bread_given = true
        ~ give_item("ch8_marta_bread", 2)
    }
    -> END

= release
~ set_flag("ch8_marta_released", true)
~ set_flag("marta_owes", false)
{ get_flag("ch8_home_done") && not get_flag("ch8_secret_kept"):
    “You don’t owe me anything, Grandma. We’re family.”
    Marta tastes the word “Grandma”, not aloud, just with her lips.
  - else:
    Marta raises her eyebrows. “And why’s that?” “Because it’s been enough.” She thinks the explanation over and accepts it.
}
“Then I’ve got a hundred and fifty tokens a season going spare. I’ll buy myself glasses, so I can see who I’m forgiving.”
{ not has_item("ch8_tally_stick"):
    She holds out the notched stick. “And take this. The last notch on it is yours. From here on, let somebody younger count the water.”
    ~ give_item("ch8_tally_stick", 1)
}
{ get_flag("ch8_done"):
    -> after_hub
}
-> between_hub

= names
Marta takes the sheets in both hands and reads them aloud, in a whisper, without skipping a single name: Pyotr Abramov, Inna Avdeeva, Azimov… She gets to the end in the dark, and nobody dares light the lamp before she does.
~ take_item("ch8_name_list", 1)
~ set_flag("ch8_names_given", true)
“Two hundred and twelve,” she says. “It all adds up. Only now it isn’t a number to me. It’s people.”
By morning a board with all the names stands by the well. The letters are uneven, because the whole Well took turns carving them.
{ get_flag("ch8_done"):
    -> after_hub
}
-> between_hub

// The return: Grandma.
= home
{ get_flag("ch8_nata") == "awake":
    -> home_nata
}
Marta sits on the doorstep. Beside her stand two mugs, both full and both long gone cold.
“You’ve been down there, and you’ve seen my Nata.”
It isn’t a question.
* {get_flag("ch8_nata") == "failed"} [I tried to wake her. It didn’t work. She’s alive, but she’s sleeping deeper.]
    Marta closes her eyes. “You tried, at least. In twenty years I never even opened the door. So don’t you dare eat yourself up. In this family, that’s my job.”
* {get_flag("ch8_nata") != "failed"} [She’s asleep. She’s safe. I decided not to wake her while there’s a war on.]
    “That’s right.” Marta nods too quickly. “Let her sleep. Let her wake when it isn’t frightening to live here.”
- -> home_truth

= home_nata
Nata crosses the yard slowly, holding on to your shoulder. The sun is too bright for her and the people are too loud. She looks at everything as if she were reading a book with the middle torn out.
Marta rises from the doorstep. Her stick falls, and nobody picks it up.
“Mama,” says Nata uncertainly, “why’s your hair gone so gray? I was only away for one night.”
Marta opens her mouth and doesn’t make a sound. Then she takes the four steps she hasn’t been able to take in nineteen years.
The whole Well turns away at once, to give them a moment. Even the children turn away. Even the chickens.
{ not has_item("ch8_tally_stick"):
    Later Marta presses the notched stick into your palm. “You have it. I’ve nobody left to count: all of mine are home.”
    ~ give_item("ch8_tally_stick", 1)
}
-> home_truth

= home_truth
{ has_item("ch8_cradle_record"):
    You lay the record from the Cradle on the well frame. It’s a black disc, and on it somebody has written, in an even hand: “213”.
}
* [I’m two-thirteen. Nata is my mother.]
    Marta doesn’t gasp and doesn’t cross herself. She looks at your chin in silence.
    “A {g("grandson", "granddaughter")},” she says, testing whether the word will hold. “I’ve got a {g("grandson", "granddaughter")}, grown up and armed. And the very first day I told {g("him", "her")}: if you work, you drink.”
    She laughs, for the first time since you’ve known her. Her laugh is rusty, but it works.
* [I was born down there. You’re my grandmother.]
    “Sit down,” says Marta. “No, better stand. No, sit down after all.” She doesn’t know what to do with her hands, and in the end she lays them on your shoulders.
    “And on the very first day I called you the forty-first mouth. I met my own {g("grandson", "granddaughter")} and started working out how much {g("he", "she")} would drink. Forgive an old woman.”
- “The water in the Well comes from the Voice,” you say, nodding downward. “And it was the Voice that hid you from Nabat for forty years. And for the last nineteen, it was for my sake as well.”
Marta is silent for a long time. “I thought I was the one feeding her,” she says at last. “And it turns out she was feeding me.”
-> tell

= tell
“People ought to be told who you are and where the water comes from. Will you tell them, or shall I?”
* [Let everyone know. About me, the Voice, the water.]
    ~ set_flag("ch8_told_well", true)
    ~ add_rep("settlers", 10)
    Marta strikes the rail. The Well gathers, grumbling as always, and leaves in silence. In the morning there are gifts from the neighbors on the threshold of your corner: a jar of jam, socks and one boot.
    The other boot arrives by lunchtime, with apologies.
* [Nobody, for now. Let it stay in the family.]
    ~ set_flag("ch8_secret_kept", true)
    “Let it stay in the family,” Marta repeats. She seems to like how it sounds. “All right, I know how to keep secrets. I used to keep the wrong ones, but this one at least I’m not ashamed of.”
- { get_flag("ch8_voice_stance"):
  - "trust": “So you’ve put your trust in the one down there.” Marta shrugs. “I trusted her for twenty years too, only I did it out of fear. Maybe it’ll go better for you without the fear.”
  - "reject": “So soon there’ll be no more Voice, and no more free water.” Marta looks into the well. “We’ll have to stock up on barrels and learn to live without a miracle. It’s about time.”
  - "use": “So now you’re her master.” Marta says it without a smile. “I thought I had her on a leash too, and I was the one being led. Watch yourself: first you get used to giving orders, and then you can’t do without her.”
  - "nabat": “So you’ve chosen Nabat, who wants the one down there dead?” Marta doesn’t shout. “I’m not turning you out. You don’t turn out your own. But you’ll be the one explaining it to forty mouths who drink her water.”
  - else: “And where will you go now?”
}
~ add_xp(300)
~ set_flag("ch8_home_done", true)
“Vik says somebody’s singing over the air in the mountains up north, and that’s where you’re headed.” Marta straightens your collar as easily as if she’d been doing it all her life. “Go, but be sure to come back. I’m writing you into the ledger as one of my own now.”
-> END

= after
{ get_flag("ch8_nata") == "awake":
    {~Marta and Nata sit shoulder to shoulder, peeling one potato between them. “Sit with us,” says Marta. “There are only two knives, but there’s plenty of talk.”|“She asked me again where our cat is.” Marta sighs. “The cat died the decade before last, and I told her he’s out for a walk.”}
  - else:
    {~Marta sits by the well. There are still two mugs beside her. “The other one’s for Nata,” she says. “Let it stand there.”|“Eat first, then you can tell me about it,” says Marta instead of hello.}
}
-> after_hub

= after_hub
+ {quest_status("ch8_side_marta") == "none"} [Still counting?]
    “I am. There are two hundred and twelve people lying in that station, and I don’t know their names. Down in the Springhead depths there are three terminals with the intake lists. Bring me the names, and I’ll write them all in the ledger.”
    ~ start_quest("ch8_side_marta")
    -> after_hub
+ {quest_status("ch8_side_marta") == "active" && has_item("ch8_name_list")} [Here are the names. All two hundred and twelve.]
    -> names
+ {get_flag("marta_owes")} [You don’t owe me anything any more.]
    -> release
+ [I’m off. #exit]
    “Go on. But put your hat on, it’s windy out there.”
    -> END

// ── Frosya ─────────────────────────────────────────────────────────

=== ch8_quartermaster ===
# speaker: Frosya
# portrait: ch8_quartermaster
{ ch8_quartermaster_met:
    {~“What, have you shot it all already? I only issued it yesterday.”|Frosya licks her pencil. “Tell me what you need, I’m writing it down.”}
  - else:
    ~ ch8_quartermaster_met = true
    A small woman in a red cap sits on a crate of ammo with her feet on a crate of bombs.
    “I’m Frosya, I run the militia stores. I used to count sacks of flour, and now I count ammo. Flour doesn’t explode, but otherwise it’s the same job.”
}
+ [Show me what you’ve got.]
    { ch8_siege():
        “Our own people get a discount, seeing as there may be no tomorrow. But you sign for every round.”
      - else:
        “The war’s over, and the stores are still here. Help yourselves before I swap the lot back for flour.”
    }
    ~ start_trade("ch8_quartermaster")
    -> END
+ [How are people doing?]
    { ch8_siege():
        “They’re scared, of course. But they line up for ammo nice and straight, and nobody shoves. So we’ll live.”
      - else:
        “They’re sleeping off the siege, in three shifts, because there aren’t enough cots to go round. I make sure nobody oversleeps.”
    }
    -> END
+ [I’m off. #exit]
    “Bring the casings back after! I’ve got every one of them counted.”
    -> END

// ── Other residents: a line before their talk ──────────────────────

=== ch8_line_lena ===
{
  - ch8_siege():
    Lena has moved her surgery out under the awning by the well. Her coat isn’t white any more. “If you can stand, help me. If you can’t, lie down and I’ll help you.”
  - get_flag("ch8_done") && get_flag("ch8_nata") == "awake":
    “Your Nata eats, sleeps and complains about my coat, so I’d call her a healthy woman,” says Lena. “She spent twenty years on ice, and her blood pressure’s better than mine.”
  - get_flag("ch8_siege_over"):
    “Everyone who could be stitched up, I’ve stitched up,” says Lena, and sits down for the first time in a week.
}
->->

=== ch8_line_gleb ===
{ get_flag("ch8_siege_over"):
    { get_flag("ch8_pipe_flooded") && not get_flag("ch8_done"):
        “There’s no water for now,” Gleb informs a squash. “But you and I aren’t proud, we’ll get through a week somehow.”
      - else:
        “During the siege a hound ran right across the third bed,” says Gleb. “And would you believe it, that’s the very one that sprouted. Maybe I should use hounds for fertilizer?”
    }
}
->->

=== ch8_line_sanya ===
{ get_flag("ch8_siege_over"):
    { get_flag("ch8_done") && not get_flag("ch8_secret_kept"):
        “So you’re really from that station?” Sanya looks at you the way he looks at a receiver. “And did the Voice talk to you when you were little? What did it say?”
      - else:
        “I spent the whole siege in the cellar,” Sanya admits. “But I counted the shots, and it came to two hundred and six. And that’s only ours.”
    }
}
->->

=== ch8_line_zoya ===
{ get_flag("ch8_siege_over"):
    { get_flag("ch8_way") == "rally":
        “Half the waste slept in my cellar,” says Zoya. “They drank everything and paid for half. Invite them again, they’re good company.”
      - else:
        “While you lot were fighting, forty souls in my cellar were finishing off the strategic reserve,” says Zoya. “I’m putting the victory on Bogdan’s tab.”
    }
}
->->

=== ch8_line_ilya ===
{ get_flag("ch8_siege_over"):
    { get_flag("ch8_done") && not get_flag("ch8_secret_kept"):
        “Two-thirteen.” Ilya puts down his pen. “Just think: for twenty years I’ve been copying out other people’s history, and the real thing was walking right past me, asking for a keycard.”
      - else:
        “I’ve written up the siege. It came to three pages, and two and a half of them are about how frightening it was,” says Ilya.
    }
}
->->

=== ch8_line_kos ===
{ get_flag("ch8_siege_over"):
    “Nobody even tried to storm my gate, by the way,” says Kos. “That’s reputation for you. Or else there’s so much junk piled up there that you can’t see the gate.”
}
->->
