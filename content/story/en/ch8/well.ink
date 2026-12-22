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
    {~Vik is talking into two radios at once and waves a third at you.|“We’re alive. For now. What are we doing?”|Vik adjusts the headphones over his helmet. “Talk, I’m listening with both ears.”}
  - else:
    ~ ch8_vik_met = true
    Vik has dragged the receiver right up to the well and walled it in with sandbags. He’s wearing a helmet, and the helmet is wearing an antenna.
    “You made it! I’ve been yelling into the air for three hours. There are machines at the gate. Not a gang, not looters: machines. And they’re looking for you.”
    { get_flag("act1_voice_off"):
        “And there’s no water. Ever since the Voice went quiet the pipe’s been spitting sand. People are angry, they get a mug a day, and they’re holding the wall on their word of honour.”
    }
    { get_flag("ch5_storm") == "stopped":
        He jabs a finger upward. For the first time, the sky over the Well is clear. “Pretty, isn’t it? For them it’s a floodlight on the top of our heads. They can see us from a hundred kilometers.”
    }
}
-> hub

= hub
* [Who’s at the gate?]
    { get_flag("ch7_nabat_pact"):
        “That’s the odd thing. I thought it was Nabat. But that’s not his hardware. It’s blue, with the Springhead mark. And there are people with it. Barefoot, eyes shut. They walk and they don’t wake up.”
        “The Voice sent them for you. You made a deal with its enemy, so it’s come to ask about it.”
      - else:
        “Nabat’s seekers. Thin, fast, and they look at a person the way a tailor looks at cloth. Behind them come hounds and hired men. One bigger one’s in charge. They call it the Prime.”
        “They keep yelling the same thing: “Surrender the operator.” At first I thought they meant me. I’m the operator here.”
        { get_flag("clue_heir_hunted"):
            -> hunted
          - else:
            “And then they named a number. Two-thirteen. Any idea whose number that is? No. Me neither.”
        }
    }
    -> hub
+ {not get_flag("ch8_rally_done")} [Call everyone who owes us.]
    -> rally
+ {get_flag("act1_warden_offline") || get_flag("act1_turrets_turned")} [What became of that robot at Springhead?]
    { get_flag("ch8_warden_ally"):
        “Standing at the gate, buzzing. The kids have already hung a wreath on it. Best thing you’ve done all year, honestly.”
      - else:
        { get_flag("act1_warden_offline"):
            “Warden-1? Still standing on the charger where you parked it. In one piece. It’s only mean by the manual.”
          - else:
            “Warden-1? Its own turrets chewed it up that time, but the core’s alive, I can hear it in the background noise. Half of it’s left. Half of one of those is still pretty good.”
        }
        “Get it up and we’ll have our own machine against their machines. You’ll need a head for electronics or a way with metal. If you dig up a capsule battery, it’ll go easier.”
        “You remember the way. Springhead bunker, the niche by the reception hall.”
    }
    -> hub
* {not get_flag("act1_warden_offline") && not get_flag("act1_turrets_turned")} [We could use a machine like that one from Springhead.]
    “Shame that heap got wrecked back then. I’m not blaming you. It would’ve wrecked you first. Still a shame.”
    -> hub
+ {quest_status("ch8_side_vik_tower") == "none"} [Why can’t anyone hear us?]
    -> tower_offer
+ {quest_status("ch8_side_vik_tower") == "active" && get_flag("ch8_tower_fixed") && get_flag("ch8_tower_clear")} [The antenna’s working.]
    -> tower_done ->
    -> hub
+ {quest_status("ch8_side_vik_tower") == "active" && not (get_flag("ch8_tower_fixed") && get_flag("ch8_tower_clear"))} [Remind me about the antenna.]
    “Same tower where you put my coil. Now there are strangers sitting on it, jamming us. Drive them off, fix it, come back alive. The last one’s the important one.”
    -> hub
+ [What do you suggest?]
    “Bogdan wants to fight at the gate. With Bogdan everything’s at the gate. He’s by the fire barrel, behind the barricade.”
    “There’s another way. Under the well there’s a hatch, the old pipeline. If you lead them into the pipe after you and open the sluice, the water does the rest.”
    “Or yell into the air until somebody comes. Or get that iron fellow on his feet. You choose, I’m on the radio.”
    -> hub
+ [Hang in there. #exit]
    “I’m hanging. Onto the antenna.”
    -> END

= hunted
* [They’re after me. I’ve seen their report.]
    Vik blinks. “So not the radio man. Well, good. I mean, bad. I mean, I’m glad you came.”
* [We’ll sort it out.]
    “We’ll have to sort fast. They’re already counting bricks.”
- -> hub

= rally
Vik puts his fingers on the switch. “Who do I yell to? I know the frequency of everyone you’ve ever said hello to. Some of them might even answer.”
{ ch8_will_come() >= 2:
    -> come
}
{ ch8_will_come() == 1:
    He listens. “One answered. One isn’t an army, it’s a witness. You say it. They’ll listen to you sooner than me.”
  - else:
    He listens, and his face falls. “Quiet. Either we’re being jammed or nobody owes us anything. You say it. Maybe somebody’s passing by.”
}
+ [Give me the microphone. I’ll tell them myself. #check: speech 85 #lock]
    You take the microphone and tell them about forty mouths, about the well, and about what happens when the machines finish here and move on. No fine words. They’d only get in the way.
    The air is silent. Then it clicks.
    “Fifth Outpost caravan,” says a tired voice. “We’re an hour out. Got water to spare?”
    ~ set_flag("ch8_squad_caravan", true)
    ~ add_xp(300)
    -> come
+ [We’ll try later.]
    “Later only works while there’s somebody left to try.”
    -> hub

= come
~ set_flag("ch8_rally_done", true)
~ ch8_gather()
Click. Click. Click. The radio comes alive like a hive.
{ ch8_has_listeners():
    “The Listeners hear,” rustles Mother Static. “For forty years we listened. Now we’ll come.”
}
{ get_flag("ch2_g_silent_brother"):
    Three short knocks, then silence. The mute brothers don’t say yes. They’ve already left.
}
{ get_flag("ch3_captives_freed"):
    “Free Camp here.” Tamara’s voice. “You led us out of the pens. Tell us where to stand.”
}
{ get_flag("ch3_rust_ally"):
    “The Rust are in,” says someone with iron in their voice. “Mother Vera says: don’t let anyone eat a debtor. The dead don’t pay.”
}
{ rep("woken") >= 30:
    “This is the village. We’re bad shots,” Sabina warns honestly. “But we’re quick learners.”
}
{ ch8_has_drifters():
    A sail cracks. “Fair wind,” laughs Sayan. “Don’t start without us.”
}
{ get_flag("ch6_order_schism"):
    “Order of the Letter.” Ilya’s voice breaks like a boy’s. “That is, the part of it that reads. We’re coming.”
}
{ get_flag("ch7_rada_ally"):
    “Rada here. Stay where you are and don’t step on any fresh dirt. I’m on my way.”
}
{ get_flag("ch8_squad_well"):
    Your own people come up from the houses. Boat hooks, pitchforks, a frying pan. “What are you staring at?” says the old woman with the pan. “It’s our well.”
}
{ get_flag("ch8_allies") >= 3:
    -> lifted
}
~ set_flag("ch8_plan", "rally")
Vik counts on his fingers. “Not an army. But with them we’ll hold the wall. Go to Bogdan, he’ll place them.”
-> hub

= lifted
By sunset strangers’ fires burn on the hills around the Well. Strangers, and all of them ours. The machines at the gate swivel their optics: left, right, left again.
They’re counting. They’re good at counting.
{ get_flag("ch7_nabat_pact"):
    The blue sentinels pull back first. The sleeping people turn and follow them, step for step, without ever opening their eyes.
  - else:
    Then the Prime Seeker lowers its blade, and the whole pack slips into the dust without a sound. Not beaten. It just doesn’t pay today.
}
“They’re gone,” says Vik. “On their own. Without a single shot.” He takes off his helmet and sits down right in the mud. “I’m going to cry now. Don’t look.”
~ add_xp(400)
~ ch8_lift("rally")
-> END

= tower_offer
“Because we’re being jammed. Their flyers are sitting on my tower, humming across the whole band. Past the third hill nobody can hear us.”
“If someone drove them off and fixed the relay, I’d call the whole waste. Whoever’s closest will come, even if we’ve never met.”
+ [I’ll go to the tower.]
    ~ start_quest("ch8_side_vik_tower")
    “That’ll be the second time in your life you’ve fixed my antenna. Third time, I owe you a cake.”
    -> hub
+ [Not now.]
    “The air can wait. It’s used to it.”
    -> hub

= tower_done
~ set_flag("ch8_tower_on", true)
Vik listens. Across the band, from end to end, there are voices. Strange, distant, alive. Somebody’s haggling, somebody’s swearing, somebody’s singing.
“That’s… everyone,” he says quietly. “They were there the whole time.”
He pulls a long bundle out from under the workbench. “Here, a rifle. Three years I’ve been building it, out of the best bits I came across. I’d feel bad shooting it, but it’ll suit you fine.”
~ set_flag("ch8_squad_caravan", true)
{ get_flag("ch8_rally_done") || get_flag("ch8_siege_over"):
    ~ set_flag("ch8_allies", get_flag("ch8_allies") + 1)
}
{ ch8_siege():
    “The Fifth Outpost caravan heard us. They’re on their way. Not many guns, but real ones.”
  - else:
    “The Fifth Outpost caravan wants to be neighbours. They say if we’ve got a signal like that, we must be here to stay.”
}
->->

// After the siege: a line and new topics, then the usual act 1 talk.
=== ch8_vik_after ===
{ get_flag("ch8_done"):
    { get_flag("ch8_secret_kept"):
        Vik turns a pencil in his fingers. “You went down there and came back with different eyes. I’m not asking. But when you feel like it, I’ve got a microphone and no habit of gossiping.”
      - else:
        “Two-thirteen, come in,” says Vik, and laughs at himself. “Sorry. Still getting used to it. So you’re that signal’s own child, and I was its fan for three years.”
    }
  - else:
    “Quiet at the gate. That kind of quiet makes me want to check the wiring.” Vik takes off his helmet and looks at the dent.
}
+ {quest_status("ch8_side_vik_tower") == "none"} [Why’s the air so empty?]
    “The flyers left the gate, but not the tower. They sit there and hum. If somebody drove them off and fixed the relay, we’d hear the whole waste.”
    + + [I’ll go.]
        ~ start_quest("ch8_side_vik_tower")
        “That’ll be the second time you’ve fixed my antenna. Third time, I owe you a cake.”
    + + [Later.]
        “The air can wait.”
+ {quest_status("ch8_side_vik_tower") == "active" && get_flag("ch8_tower_fixed") && get_flag("ch8_tower_clear")} [The antenna’s working.]
    -> ch8_vik.tower_done ->
+ {quest_status("ch8_main_cradle") == "active" && not get_flag("ch8_core_done")} [Two-thirteen. What is that number?]
    “I don’t know. But I know who does. Rusty. When they shouted the number he dropped his mug. Forty years and he’s never dropped one.”
    “He went back to his camp. Ask him. And have a look under that tarp of his, he circles it like a cat around a bowl.”
+ [Something else.]
    “Something else, then.”
- ->->

// ── Bogdan ─────────────────────────────────────────────────────────

=== ch8_bogdan ===
# speaker: Bogdan
# portrait: guard_bogdan
{ ch8_bogdan_met:
    {~“We’re holding. What are we waiting for?”|Bogdan checks his bolt for the hundredth time. “Well?”|“Quiet so far. That’s them thinking.”}
  - else:
    ~ ch8_bogdan_met = true
    Bogdan stands behind a barricade of concrete and other people’s hopes. The bags under his eyes are still there, only now they’ve been joined by a scrape across his whole cheek.
    “Eighteen guns, twelve of them work. We’ve thrown them back three times. The fourth time they’ll bring ladders. Or just eat the wall.”
    { gender == "m":
        -> command
    }
}
{ get_flag("ch8_siege_wave") > 0:
    “That’s one wave beaten. Bandage up, reload. The next one comes when you say.”
}
-> hub

= command
He holds out a whistle on a cord. Old, brass, bitten.
“My people are looking at you. Not at me. At you. You came back from a place nobody comes back from. Take command. I’ll be at your right shoulder.”
* [Take the whistle.]
    ~ set_flag("ch8_g_militia_command", true)
    ~ set_flag("ch8_squad_command", true)
    You hang the whistle around your neck. A rustle runs along the wall: people straighten up.
    “That’s it,” says Bogdan. “Now there’ll be more than twelve. The ones who were hiding in the cellar have climbed out.”
* [You command. I’ll be right here.]
    Bogdan puts the whistle away and seems to grow a little taller. “Then hold the left end. There’s always a hole there.”
- -> hub

= hub
+ [{get_flag("ch8_siege_wave") > 0:Bring on the next one.|Open up. We’ll meet them at the gate.}]
    -> open_gate
+ [What can we do about them besides fight?]
    “Vik’s whispering with his radio. Marta says there’s a pipe under the well. I don’t fight in pipes, but I won’t stop you.”
    { get_flag("ch7_nabat_pact"):
        “I can’t see a leader. Machines and sleepers. If you can’t bring yourself to shoot the sleepers, use the stock. They drop and keep breathing. I checked.”
      - else:
        “And another thing. I’ve seen their commander. Tall, white. Their camp’s past the ravine. Cut off the head and the body falls by itself. Only that head’s damn quick.”
    }
    -> hub
+ [Something else.]
    -> guard_bogdan.hub
+ [I’ll be right back. #exit]
    “Go on. Only “right back” means right back.”
    -> END

= open_gate
{ get_flag("ch8_plan") == 0:
    ~ set_flag("ch8_plan", "fight")
}
{ get_flag("ch8_plan"):
  - "warden": The Warden steps forward, and suddenly it’s very calm behind its back.
  - "rally": Strangers take their places among your own. Somebody shares ammo with a person they wouldn’t have shared water with yesterday.
  - else: The militia line up along the rocks. Some cross themselves, some spit, some do both.
}
“Open up!” roars Bogdan, and the bolt slides aside.
~ set_flag("ch8_siege_battle", true)
-> END

=== ch8_bogdan_after ===
{ not ch8_bogdan_axe_given && get_flag("ch8_siege_over"):
    ~ ch8_bogdan_axe_given = true
    { get_flag("ch8_way"):
      - "fight": “The wall’s standing. We buried seven. I remember them all by name, and you should too.”
      - "warden": Bogdan glances at the Warden by the gate. “It walks patrol at night. I say “halt, who goes there”, it says “security active”. Best partner I’ve had in ten years.”
      - "rally": “That many strangers at the gate, and not one shot. I’m not used to it. But I’ll get used to it.”
      - "pipe": “The water took them. Took ours too. But I counted our people. All alive. Understand? All of them.”
      - else: “The wall’s standing.”
    }
    He takes an axe down from the wall and lays it in your hands. “I’ve no reason to swing it any more. I hope.”
    ~ give_item("ch8_bogdan_axe", 1)
}
{ get_flag("ch8_done"):
    { get_flag("ch8_secret_kept"):
        “I don’t know what you found down there. But I sleep better when you’re inside the walls.”
      - else:
        “Marta told me whose you are. And I thought: well, there you go, all this time I’ve been treating you like a stranger. Come in. It’s your home.”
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
    {~“Not gone yet?” Marta doesn’t specify who.|Marta is handing out water, a mug each. Yours is already poured.}
  - else:
    ~ ch8_marta_met = true
    { get_flag("act1_choice"):
      - "expose": Marta stands in the bucket line like everyone else. No stick, no title. “The Well decided for itself not to surrender. Nobody asked me. It decided well.”
      - "blackmail": Marta looks at you the way people look at a bill. “Here for your share? Or here for us?”
      - "conspire": “You came.” Marta lets out a breath. “The Council of the Well, all present. There are still two of us.”
      - else: Marta sits on the well frame, watching the gate. “You came back.”
    }
    { get_flag("act1_choice") == "expose":
        ~ set_flag("ch8_squad_well", true)
        “There are women with boat hooks around the corner. Waiting for someone to command them. Say the word and they’ll man the wall.”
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
    “It isn’t locked. Hasn’t been for forty years. I used to hide batteries in there.” Marta points with her chin. “Twelve kilometers of pipe. Open the sluice and we’ll be drinking rain for a week. We don’t get rain. But if you have to, open it.”
    -> siege_hub
* {get_flag("clue_well_priority")} [The storms hide the Well on purpose. You have the highest protection priority.]
    The mug goes still in Marta’s hand.
    “Priority. Us. Forty mouths and a crooked barrel.” She’s silent for a long time. “I thought she put up with me because I was useful.”
    -> siege_hub
+ [Hold on. #exit]
    “We’re holding. It’s what we do best.”
    -> END

= tally
{ get_flag("act1_choice") == "expose" && not get_flag("ch8_tally_opened"):
    -> tally_shy
}
-> tally_tell

= tally_shy
Marta turns away. “I’m not looking at anybody. I’m not entitled to look any more.”
+ [You’ve been looking since the first day. Tell me. #check: speech 60 #lock]
    ~ set_flag("ch8_tally_opened", true)
    -> tally_tell
+ [Suit yourself.]
    -> siege_hub

= tally_tell
“You’ve got her chin. And you stand the same way, as if you’re about to leave and won’t even slam the door. Nata stood like that.”
“Since the first day I’ve been looking and telling myself: you old fool, grief doesn’t have a face. And now these iron things are yelling a number, and I’m counting. Nata left nineteen winters ago. Nata wasn’t alone. I thought she’d put on weight.”
She pulls the stick from her belt. The wood is dark, with so many notches there’s nowhere for a finger to lie smooth.
“The tallywoman before me taught me. The one before her taught her. Daughters, granddaughters, whoever was near. I don’t know who you are. But if I don’t live till morning, you’ll be doing the counting.”
* [Take the stick.]
    ~ set_flag("ch8_g_tally_heir", true)
    ~ set_flag("ch8_squad_well", true)
    ~ give_item("ch8_tally_stick", 1)
    The stick is lighter than it looks. By the well somebody takes off their hat. Then somebody else. The women with boat hooks exchange looks and walk to the wall.
    “There,” says Marta. “See that? Twenty years I gave them orders. And you don’t even have to open your mouth.”
    -> siege_hub
* [You’ll live. Do your own counting.]
    ~ set_flag("ch8_g_tally_refused", true)
    Marta puts the stick away. She seems pleased. “Talking back. That’s hers too.”
    -> siege_hub

= ledger
“Two hundred and twelve. I know the number, but I don’t know the names. Twenty years I fed that station and never once asked what they were called.”
“If you end up down there, there are terminals. Intake lists. Bring me the names. I’ll write them all in the book. So that somebody at least remembers what we’re drinking for.”
+ [I’ll bring them.]
    ~ start_quest("ch8_side_marta")
    “Two hundred and twelve lines. There’s enough ink. I checked.”
    -> ledger_back
+ [I can’t promise.]
    “I never promised either. Anyone. That’s why I’m alive.”
    -> ledger_back

= ledger_back
{ ch8_siege():
    -> siege_hub
}
-> between_hub

= settle
“My hatch, my pipe. The water’s everybody’s. You’ll cut it off for a week, and I’m the one who pays for barrels again?”
“I counted you out a hundred and fifty a season. Time you settled up too.”
+ [It isn’t me who needs it. It’s forty mouths. #check: speech 70 #lock]
    ~ ch8_marta_settled = true
    Marta looks at you for a long time. “Forty-one,” she corrects you. “Go. It isn’t locked.”
    -> siege_hub
+ {money() >= 300} [Here’s three hundred. Two of your payments, back.]
    { take_money(300):
        ~ ch8_marta_settled = true
        Marta counts it. Twice. “It adds up. It isn’t locked.”
    }
    -> siege_hub
+ [You don’t owe me anything any more. Ever.]
    ~ ch8_marta_settled = true
    ~ set_flag("ch8_marta_released", true)
    ~ set_flag("marta_owes", false)
    She doesn’t believe it. Then she does. The bundle she’d already taken out goes back into her pocket.
    “My conscience cost me dear. And here it is, handed back for nothing.” She nods at the well. “It isn’t locked.”
    -> siege_hub
+ [Later.]
    -> siege_hub

= between
{ get_flag("ch8_pipe_flooded"):
    Marta turns an empty bucket over and sits on it. “Dry. It’ll be dry for a week. But I’m sitting, not lying down.”
  - else:
    { get_flag("act1_voice_off"):
        Marta shakes sand out of a bucket. “The wall’s in one piece, the people are in one piece. Now if only there were water.”
      - else:
        Marta is scrubbing the well frame. Thoroughly, with sand, as if everything could be scrubbed off it at once.
    }
}
-> between_hub

= between_hub
* [They were looking for two-thirteen. What does that mean?]
    “There were two hundred and twelve received. I know it by heart, I counted the water by them. There’s no two hundred and thirteenth on the lists.”
    “Ask Rusty. He’s known that station longer than he says. There’s a lot he leaves out.”
    -> between_hub
* {get_flag("act1_choice") == "conspire" && not get_flag("ch8_cradle_open") && get_flag("reveal_ch8_rodnik_deep")} [Do you know another way down?]
    Marta wipes her hands. “I do. There’s a service lift behind the third pump room. The last elder took me. There’s a door at the bottom, and I never once opened it. I was afraid I’d see Nata behind it. Or not see her.”
    “Come on. I’ll take you to the door. After that you’re on your own.”
    ~ set_flag("reveal_ch8_cradle", true)
    ~ set_flag("ch8_marta_guide", true)
    ~ set_flag("ch8_cradle_open", true)
    She marks a spot on your map. Her hand doesn’t shake at all. That’s a bad sign.
    -> between_hub
+ {quest_status("ch8_side_marta") == "none"} [Still counting?]
    -> ledger
+ {quest_status("ch8_side_marta") == "active" && has_item("ch8_name_list")} [Here are the names. All two hundred and twelve.]
    -> names
+ {get_flag("marta_owes")} [You don’t owe me anything any more.]
    -> release
+ [Time I went down. #exit]
    “Go. And eat.” She pushes bread into your hands, wrapped in a rag.
    { not ch8_marta_bread_given:
        ~ ch8_marta_bread_given = true
        ~ give_item("ch8_marta_bread", 2)
    }
    -> END

= release
~ set_flag("ch8_marta_released", true)
~ set_flag("marta_owes", false)
{ get_flag("ch8_home_done") && not get_flag("ch8_secret_kept"):
    “You don’t owe me anything, Grandma.”
    Marta tastes the word, not aloud, just with her lips.
  - else:
    Marta raises her eyebrows. “Why’s that?” “Because it’s enough.” She thinks it over and accepts the explanation.
}
“Then I’ve got a hundred and fifty tokens a season going spare. I’ll buy myself glasses. I’ll be able to see who I’m forgiving.”
{ not has_item("ch8_tally_stick"):
    She holds out the notched stick. “And take this. The last notch is yours. Let somebody younger do the counting from here.”
    ~ give_item("ch8_tally_stick", 1)
}
{ get_flag("ch8_done"):
    -> after_hub
}
-> between_hub

= names
Marta takes the sheet in both hands. She reads aloud, in a whisper, skipping nothing. Pyotr Abramov. Inna Avdeeva. Azimov… She gets to the end in the dark, and nobody dares light the lamp before she does.
~ take_item("ch8_name_list", 1)
~ set_flag("ch8_names_given", true)
“Two hundred and twelve,” she says. “It adds up. Now it isn’t a number.”
By morning a board stands by the well. The letters are uneven: the whole Well carved them.
{ get_flag("ch8_done"):
    -> after_hub
}
-> between_hub

// The return: Grandma.
= home
{ get_flag("ch8_nata") == "awake":
    -> home_nata
}
Marta sits on the doorstep. Beside her are two mugs. Both full, both gone cold.
“You saw her.”
It isn’t a question.
* {get_flag("ch8_nata") == "failed"} [I tried to wake her. It didn’t work. She’s alive, but she’s sleeping deeper.]
    Marta closes her eyes. “You tried. For twenty years I didn’t even try. Don’t you dare eat yourself up. In this family that’s my job.”
* {get_flag("ch8_nata") != "failed"} [She’s asleep. She’s safe. I decided not to wake her while there’s a war on.]
    “That’s right.” Marta nods too quickly. “That’s right. Let her wake when there’s something to wake for.”
- -> home_truth

= home_nata
Nata crosses the yard slowly, holding on to your shoulder. The sun’s too bright for her, the people too loud. She looks at everything as if she were reading a book with the middle torn out.
Marta rises from the doorstep. The stick falls. Nobody picks it up.
“Mum,” says Nata uncertainly. “Why’s your hair gone gray?”
Marta opens her mouth and doesn’t make a sound. Then she takes the four steps she hasn’t been able to take in nineteen years.
The whole Well turns away at once. Even the children. Even the chickens.
{ not has_item("ch8_tally_stick"):
    Later Marta presses the notched stick into your palm. “I’ve nothing left to count. Everyone’s home.”
    ~ give_item("ch8_tally_stick", 1)
}
-> home_truth

= home_truth
{ has_item("ch8_cradle_record"):
    You lay the record from the Cradle on the well frame. A black disc, and on it, in somebody’s even hand: “213”.
}
* [I’m two-thirteen. Nata is my mother.]
    Marta doesn’t gasp and doesn’t cross herself. She looks at your chin.
    “A {g("grandson", "granddaughter")},” she says, testing whether the word will hold. “I’ve got a {g("grandson", "granddaughter")}. Grown up. Armed. And I was paying {g("him", "her")} for water.”
    She laughs. For the first time since you’ve known her. The laugh is rusty, but it works.
* [I was born down there. You’re my grandmother.]
    “Sit,” says Marta. “No, stand. No, sit.” She doesn’t know what to do with her hands herself, and in the end she lays them on your shoulders.
    “I called you the forty-first mouth. On the very first day. Forgive an old woman.”
- “And the water’s from there too. From her.” You nod downward. “She’s been hiding you for forty years. The last nineteen because of me.”
Marta is silent for a long time. “I fed her,” she says at last. “And it turns out she fed me.”
-> tell

= tell
“Will you tell people? Or shall I?”
* [Let everyone know. About me, the Voice, the water.]
    ~ set_flag("ch8_told_well", true)
    ~ add_rep("settlers", 10)
    Marta strikes the rail. The Well gathers, grumbling as always. It leaves in silence. In the morning there are gifts on the threshold of your corner: a jar of jam, socks, one boot.
    The other boot arrives by lunchtime, with apologies.
* [Nobody, for now. Let it stay in the family.]
    ~ set_flag("ch8_secret_kept", true)
    “In the family,” Marta repeats. She seems to like how it sounds. “All right. I know how to keep things. I used to keep the wrong ones; at least now it’s for a reason.”
- { get_flag("ch8_voice_stance"):
  - "trust": “So you trusted her, down there.” Marta shrugs. “I trusted her for twenty years. Out of fear. You try it another way.”
  - "reject": “So she won’t be there any more.” Marta looks into the well. “We’ll have to stock up on barrels. And learn to live without a miracle. About time.”
  - "use": “The boss, then.” Marta says it without a smile. “I thought I had her on a leash too. Watch your fingers. They’ll be the first to tell you.”
  - "nabat": “You chose the ones who stood at our gate?” Marta doesn’t shout. “I’m not turning you out. You don’t turn out your own. But you’ll be the one explaining it to forty mouths.”
  - else: “Where to now?”
}
~ add_xp(300)
~ set_flag("ch8_home_done", true)
“Vik says there’s singing in the mountains up north.” Marta straightens your collar. Out of habit, as if she’d been doing it all her life. “Go. But come back. I’m writing you in now.”
-> END

= after
{ get_flag("ch8_nata") == "awake":
    {~Marta and Nata sit shoulder to shoulder, peeling one potato between them.|“She asked where the cat is again.” Marta sighs. “The cat died the decade before last. I said he’s out for a walk.”}
  - else:
    {~Marta sits by the well. There are still two mugs.|“Eat,” says Marta instead of hello.}
}
-> after_hub

= after_hub
+ {quest_status("ch8_side_marta") == "none"} [Still counting?]
    “Two hundred and twelve. I don’t know the names. There are intake lists down there, in the terminals. Bring them and I’ll write them in.”
    ~ start_quest("ch8_side_marta")
    -> after_hub
+ {quest_status("ch8_side_marta") == "active" && has_item("ch8_name_list")} [Here are the names. All two hundred and twelve.]
    -> names
+ {get_flag("marta_owes")} [You don’t owe me anything any more.]
    -> release
+ [I’m off. #exit]
    “Put your hat on.”
    -> END

// ── Frosya ─────────────────────────────────────────────────────────

=== ch8_quartermaster ===
# speaker: Frosya
# portrait: ch8_quartermaster
{ ch8_quartermaster_met:
    {~“What, shot it all already?”|Frosya licks her pencil. “Go on, I’m writing it down.”}
  - else:
    ~ ch8_quartermaster_met = true
    A small woman in a red cap sits on a crate of ammo with her feet on a crate of bombs.
    “Frosya. Militia stores. I used to count sacks of flour. Flour doesn’t explode, but otherwise it’s the same job.”
}
+ [Show me what you’ve got.]
    { ch8_siege():
        “For our own there’s a discount, seeing as there may be no tomorrow.”
      - else:
        “The war’s over, the stores are still here. Help yourselves.”
    }
    ~ start_trade("ch8_quartermaster")
    -> END
+ [How are people doing?]
    { ch8_siege():
        “Scared. But they queue in a straight line. So we’ll live.”
      - else:
        “Asleep. All of them. In three shifts. I’m counting.”
    }
    -> END
+ [I’m off. #exit]
    “Bring back the casings!”
    -> END

// ── Other residents: a line before their talk ──────────────────────

=== ch8_line_lena ===
{
  - ch8_siege():
    Lena has moved her surgery out under the awning by the well. Her coat isn’t white any more. “If you’re on your feet, help. If you’re not, lie down.”
  - get_flag("ch8_done") && get_flag("ch8_nata") == "awake":
    “Your Nata eats, sleeps and complains about my coat. Healthy woman,” says Lena. “Twenty years on ice, and her blood pressure’s better than mine.”
  - get_flag("ch8_siege_over"):
    “Everyone who could be stitched is stitched,” says Lena, and sits down for the first time in a week.
}
->->

=== ch8_line_gleb ===
{ get_flag("ch8_siege_over"):
    { get_flag("ch8_pipe_flooded") && not get_flag("ch8_done"):
        “There’s no water,” Gleb informs a marrow. “But you and I aren’t proud, we’ll put up with it.”
      - else:
        “A hound ran across the third bed,” says Gleb. “And you know what, it sprouted. Maybe hounds make good fertiliser?”
    }
}
->->

=== ch8_line_sanya ===
{ get_flag("ch8_siege_over"):
    { get_flag("ch8_done") && not get_flag("ch8_secret_kept"):
        “So you’re really from there?” Sanya looks at you the way he looks at a receiver. “And it talked to you when you were little? What did it say?”
      - else:
        “I was in the cellar,” Sanya admits. “But I counted the shots. Two hundred and six. All ours.”
    }
}
->->

=== ch8_line_zoya ===
{ get_flag("ch8_siege_over"):
    { get_flag("ch8_way") == "rally":
        “Half the waste slept in my cellar,” says Zoya. “Drank everything, paid for half. Invite them again.”
      - else:
        “While you lot were fighting, forty souls in my cellar were finishing off the strategic reserve,” says Zoya. “I’m putting the victory on Bogdan’s tab.”
    }
}
->->

=== ch8_line_ilya ===
{ get_flag("ch8_siege_over"):
    { get_flag("ch8_done") && not get_flag("ch8_secret_kept"):
        “Two-thirteen.” Ilya puts down his pen. “Twenty years I’ve been copying out other people’s history, and here it was walking past, asking me for a keycard.”
      - else:
        “I’ve written up the siege. Three pages. Two and a half are about how frightening it was,” says Ilya.
    }
}
->->

=== ch8_line_kos ===
{ get_flag("ch8_siege_over"):
    “Nobody stormed my gate, by the way,” says Kos. “Reputation. Or there’s just too much junk piled up there.”
}
->->
