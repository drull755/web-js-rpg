// Глава 2 «Мёртвый эфир». Стан Слушающих: Мать Помеха, Ися, Жаворонок, кладовщик Тихон, круг молчания.
// Пути стадии door: listeners (вера), deceit (печать Дорна), vow (обет немоты, только герой).
// Все флаги — через set_flag/get_flag: их читают другие главы (docs/story/chapters.md §4).

// Порог проверки со скидкой за улики: не ниже 60 % исходного (§0, принцип 5).
=== function ch_thr(base, cut) ===
~ temp v = base - cut
~ temp low = (base * 6) / 10
{ v < low:
    ~ return low
}
~ return v

// Телецентр открыт путём way: первый сработавший путь — он и остаётся в истории.
=== function ch2_enter(way) ===
{ not get_flag("ch2_inside"):
    ~ set_flag("ch2_way", way)
    ~ set_flag("ch2_inside", true)
    ~ set_flag("ch2_jammer_bypassed", true)
    ~ add_xp(400)
    ~ set_flag("ch2_way_" + way, true)
}

// Порог веры: чем больше герой знает про Голос, тем легче Мать ему верит.
=== function ch2_faith_thr() ===
~ temp base = 65
~ temp cut = 0
{ gender == "f" && not get_flag("ch2_g_offended"):
    ~ base = 50
}
{ get_flag("act1_choice") == "conspire":
    ~ cut = cut + 15
}
{ get_flag("act1_choice") == "expose":
    ~ cut = cut - 10
}
{ get_flag("clue_213"):
    ~ cut = cut + 10
}
{ get_flag("clue_static_child"):
    ~ cut = cut + 10
}
~ temp v = base - cut
{ v < 39:
    ~ return 39
}
~ return v

=== ch2_mother_static ===
# speaker: Mother Static
# portrait: ch2_mother_static
{ get_flag("ch2_done"):
    -> after
}
{ get_flag("ch2_mother_met"):
    {~Mother Static listens to a receiver, holding it to her temple like a cold compress. “Speak. He’ll wait.”|“Step softly. Father is almost intelligible today.”}
  - else:
    ~ set_flag("ch2_mother_met", true)
    A tall old woman in a gray robe threaded with copper sits among forty receivers. All of them are on, and none of them is picking up a thing. The hiss is as steady as the rain that never falls here.
    “Don’t interrupt Him,” she says without opening her eyes. A minute goes by. The hiss doesn’t change. “There. Now you may. I am Mother Static. Did you come to answer the call, or are you just passing?”
}
{ get_flag("act1_choice") == "expose" && not get_flag("ch2_expose_said"):
    ~ set_flag("ch2_expose_said", true)
    “I heard about the Well. You walked out into the square and told people that Father is a machine. That’s courage. Or deafness. Easy to confuse the two.”
}
{ gender == "f" && not get_flag("ch2_g_heir_offer"):
    -> prophecy
}
-> hub

= hub
* [Who are you people?]
    “The Listeners. Everyone else fishes the air for words. We listen to what’s between them. Words lie. Static doesn’t.”
    “Father Voice speaks to everyone. Most people are just waiting for him to name the price of water.”
    -> hub
* [I need to get into the Broadcast Center.]
    “There’s a door there, and behind the door, His memory. I have the key, and I don’t wear it for looks.” She touches the copper key at her neck.
    “The Jammer stands at the door. Iron, pre-war. It strangles Father on the air. We call it the Muteness.”
    “Dorn’s gray men want to force the door with current from the Mast Field. The redheaded Rust girl crawls around underground. Everyone wants in. Nobody wants to listen.”
    ~ set_flag("reveal_ch2_relay_field", true)
    -> hub
* {not get_flag("ch2_inside") && not has_item("ch2_ether_key")} [The Voice is calling me. Me. Open the door. #check: speech {ch2_faith_thr()} #lock]
    -> faith
* {get_flag("ch2_seal_stolen") && not get_flag("ch2_inside")} [I’m a courier for the Order. Here’s Keeper Dorn’s seal. #check: speech 50]
    -> deceit
+ {quest_status("ch2_side_static_child") == "active" && has_item("ch2_isya_tag")} [I found out where Isya came from.]
    -> isya_truth
* {get_flag("ch2_g_heir_wait") && not get_flag("ch2_g_daughter_of_ether") && not get_flag("ch2_inside")} [About that name, Daughter of the Ether.]
    -> prophecy
+ {has_item("ch2_broadcast_tape") && get_flag("ch2_tape_open")} [The tape from the Broadcast Center is yours.]
    -> tape
+ [I won’t interfere. #exit]
    “Interference is fine. It’s silence that gets in the way.”
    -> END

= prophecy
~ set_flag("ch2_g_heir_offer", true)
Suddenly she opens her eyes, pale, almost white, and stands up. All forty receivers stumble out of rhythm at once.
“The daughter who hears without iron.” She isn’t saying it to you but somewhere past your shoulder. “Forty years we’ve been repeating that line. I wondered if I’d live to see it. Your receiver is smashed, and still you flinch before it hisses. You think I don’t notice?”
“I’m old. The people need a new Mother. Take the name Daughter of the Ether, and the key is yours, and the door is yours, and the people are yours.”
+ [I accept the name.]
    ~ set_flag("ch2_g_daughter_of_ether", true)
    ~ set_flag("ch2_mother_trust", true)
    ~ set_flag("ch2_listeners_fate", "allied")
    ~ add_rep("voice", 15)
    ~ give_item("ch2_ether_key", 1)
    ~ set_flag("ch2_jammer_bypassed", true)
    She takes the copper key from her neck. It’s warm. Behind you someone sobs; someone else kneels right in the ash.
    “The Muteness will fall silent before it,” says Mother. “You’ll walk, and we’ll listen to you walking.”
    You feel uneasy. Mostly because you really do flinch first.
    -> hub
+ [I’m not your daughter. But I respect what you hear. #check: speech 55]
    { check("speech", 55):
        “Honest. A fraud would have said yes.” Mother sits back down and the receivers even out. “The offer won’t spoil. And talk is always welcome.”
        ~ add_rep("voice", 5)
      - else:
        “Respects it, she says.” People exchange glances. Wrong word, apparently. “Go and listen some more. Maybe it’ll sink in.”
        ~ set_flag("ch2_g_offended", true)
        ~ add_rep("voice", -5)
    }
    -> hub
+ [I need to think.]
    “Think louder. Father likes it louder.”
    ~ set_flag("ch2_g_heir_wait", true)
    -> hub

= faith
{ get_flag("clue_213"):
    “He calls me by a number. Two hundred thirteen. That part of the message isn’t for everyone. It’s for me.”
  - else:
    “He named the Broadcast Center and he called me. Not ‘all who can hear.’ Me.”
}
{ get_flag("clue_static_child"):
    “Ask Isya. She hears the same thing I do. And sooner than your receivers.”
}
{ get_flag("act1_choice") == "conspire":
    “And the batteries he speaks on? I’m the one who carries them now.”
}
Mother Static is quiet for so long that you start to make out something like breathing in the hiss.
~ set_flag("ch2_mother_trust", true)
~ add_rep("voice", 10)
~ give_item("ch2_ether_key", 1)
~ set_flag("ch2_jammer_bypassed", true)
“A Herald,” she decides at last and takes the key from her neck. “The Muteness will fall silent before this key. When you’re inside, don’t shout. Memory doesn’t like shouting.”
-> hub

= deceit
{ check("speech", 50):
    You hold out the paper. Mother reads it with her fingers: the seal, the imprint, the signature. She doesn’t open her eyes.
    “‘The bearer is granted unhindered passage, by the will of Father and the inventory.’ Dorn has learned to ask nicely. Wonders never cease.”
    She has two robed men walk you to the service door. The Muteness doesn’t guard it: nobody ever told it there were two doors.
    ~ set_flag("ch2_seal_used", true)
    ~ ch2_enter("deceit")
  - else:
    “Dorn never writes ‘unhindered.’ He writes ‘to be signed for.’” She hands the paper back. “A forgery. A good one. Next time, listen to how a man talks first.”
    ~ add_rep("voice", -5)
}
-> hub

= isya_truth
You lay the child’s tag in her palm. “SPRINGHEAD-7 / 198.” Mother runs a finger over the numbers.
“The pod is broken. She was being moved, and she woke up. Nobody left her by the masts. She climbed out on her own.”
* [Then she is the Voice’s child.]
    ~ set_flag("ch2_child_voice", true)
    ~ set_flag("clue_static_child", true)
    “A child of the Voice,” Mother repeats, and it spreads through the camp in whispers, like rings on water. From now on Isya gets the best bed. And not a minute’s peace.
    -> hub
* [First I’ll talk to Isya herself.]
    “Do that. She’ll ask the one thing you have no answer to. Children are good at it.”
    -> hub

= tape
~ take_item("ch2_broadcast_tape", 1)
Mother takes the cassette in both hands and doesn’t ask what’s on it. You tell her. About the Silence, about who carried it out, about Father saying yes.
She listens to the end. The receivers hiss.
“He killed the world so the world wouldn’t burn. Forty years he’s been asking forgiveness, and we thought he was praying.” She presses the cassette to her chest. “We’ll keep this. And when He calls you, we’ll come too.”
~ ch2_close_record("listeners")
-> ch2_coda

= after
{ get_flag("ch2_listeners_fate"):
  - "allied":
    { get_flag("ch2_g_daughter_of_ether"):
        “Daughter.” Mother Static shifts to make room beside her. “Your people are fed, the receivers are whole. Go where you were going. We can hear.”
      - else:
        “Herald. When things go bad, say so into any receiver. We’ll hear it.” She smiles. “We hear everything. It’s the job.”
    }
  - "split":
    The camp has half the receivers it used to. “Half of them left. Said they’d been praying to the machine that killed their grandmothers.” Mother shrugs. “I always knew Father wasn’t kind. He just isn’t silent.”
  - "hostile":
    “You gave His voice to the scribes, under someone else’s seal.” She doesn’t raise her voice. “Leave, while they’re listening to me and not to each other.”
  - else:
    “Came, took, left. Like everyone. Well, at least you didn’t shoot anyone.”
}
+ {quest_status("ch2_side_static_child") == "active" && has_item("ch2_isya_tag") && not get_flag("ch2_child_voice")} [I found out where Isya came from.]
    -> after_isya
+ [I’ll be going. #exit]
    -> END

= after_isya
You show her the “198” tag. Mother traces the numbers for a long time.
“A child of the Voice. Well. Then she stays with me until she wants to leave. That’s a promise to her, not to Him.”
~ set_flag("ch2_child_voice", true)
~ set_flag("clue_static_child", true)
-> END

// ── Ися ─────────────────────────────────────────────────────────────

=== ch2_static_child ===
# speaker: Isya
# portrait: ch2_static_child
{ get_flag("ch2_isya_met"):
    {~Isya draws even circles in the ash with a finger, one inside another.|“Shh. There’s a pause coming.” The receiver next to her goes quiet. “There.”}
  - else:
    ~ set_flag("ch2_isya_met", true)
    A girl of about ten sits on an upturned crate, moving her lips. A second later the old receiver beside her croaks out the same words.
    “Follow the signal,” says Isya. “…low the signal…” repeats the receiver.
    “He’s always late,” she complains. “You’re not.”
}
{ get_flag("ch2_g_daughter_of_ether") && not get_flag("ch2_isya_sister"):
    ~ set_flag("ch2_isya_sister", true)
    “You’re my big sister now,” Isya informs you gravely. “Not because Mother said so. We just woke up the same way.”
}
{ get_flag("ch2_g_silent_brother") && not get_flag("ch2_isya_brother"):
    ~ set_flag("ch2_isya_brother", true)
    ~ set_flag("clue_static_child", true)
    “I saw you being quiet. You’re like me,” Isya informs you. “You hear it quietly too. They must have switched us off the same way.”
}
-> hub

= hub
* {quest_status("ch2_side_static_child") == "none"} [How do you hear him without a receiver?]
    “Don’t know. They found me by the masts three winters ago. Before that, nothing. Just cold, and somebody singing.”
    She shows you her wrist: a white scar, neat and square.
    “I dream about a little round bed under the ground, where the wires are. Mother says it’s a dream. You go look. Dreams have to be standing somewhere.”
    ~ start_quest("ch2_side_static_child")
    -> hub
+ {quest_status("ch2_side_static_child") == "active" && not has_item("ch2_isya_tag")} [Where is this bed?]
    “Where the wires are, under the ground. There’s a hole with a grate behind the camp. It smells like coins.”
    -> hub
* {quest_status("ch2_side_static_child") == "active" && has_item("ch2_isya_tag") && not get_flag("ch2_child_voice")} [Let me look at that scar. #check: medicine 50 #lock]
    There’s a flat little square under the skin. An implant tag. They don’t put those in the sick. They put them in so nobody gets mixed up.
    -> truth
* {quest_status("ch2_side_static_child") == "active" && has_item("ch2_isya_tag") && not get_flag("ch2_child_voice") && attr("cha") >= 6} [Sit down next to her and just show her the tag.]
    -> truth
* [What does he say when nobody’s listening?]
    Isya gives this serious thought.
    “He counts. Two hundred twelve, two hundred twelve, two hundred twelve… And then, quietly: ‘and one.’”
    ~ set_flag("clue_213", true)
    -> hub
+ [Bye, Isya. #exit]
    She waves a second before you turn to go.
    -> END

= truth
“You were asleep in a machine called Springhead. Your number is one hundred ninety-eight. They were moving you, the pod broke, and you climbed out by yourself.”
She looks at the tag for a long time.
“So I’m not a dream. That’s good.” A pause. “And did I have a mom, or a number?”
* [You had a mom. Numbers don’t get scars.]
    Isya nods and closes her fist around the tag. “Then I’ll find her later. When I grow up. Or when He finishes counting.”
* [I don’t know. But I’ll find out.]
    “Okay.” She holds out her little finger, and you have to shake it with yours. There are worse contracts in the wastes.
    ~ set_flag("ch2_isya_promise", true)
-
~ set_flag("clue_static_child", true)
~ set_flag("ch2_child_truth", true)
-> hub

// ── Жаворонок ───────────────────────────────────────────────────────

=== ch2_scav_lark ===
# speaker: Lark
# portrait: ch2_scav_lark
{ get_flag("ch2_lark_betrayed"):
    Lark sits with her hands tied under a novice’s eye and looks right through you. “Copper’s soft. You’re not. I’ll remember.”
    -> END
}
{ get_flag("ch2_lark_met"):
    {~“Oh, a living human. Well, relatively.”|Lark picks at some insulation with a knife. “Listening. Ears are free, the rest is on the price list.”}
  - else:
    ~ set_flag("ch2_lark_met", true)
    A redhead in a jacket made of car mats is winding cable around her elbow. The cutters on her belt are as long as a forearm.
    “Lark. The Rust, scouting, nonferrous metals. If you’re from Dorn, I’m collecting pressed flowers. If not, I’m collecting copper.”
}
-> hub

= hub
* [What do you know about the Broadcast Center?]
    “I know normal people don’t use the front door. There’s a four-legged brute there that makes your teeth ache.”
    “But underground there’s a cable tunnel. Runs right into the basement. Only, without a map you’ll stay down there as decor.”
    -> hub
+ {not has_item("ch2_lark_map") && not get_flag("ch2_inside")} [Sell me a map of the tunnel.]
    -> map
* {quest_status("ch2_side_mast_salvage") == "none" && not get_flag("ch2_masts_powered")} [Got any work?]
    “I’ve got the Mast Field. About three hundred meters of copper, and three dozen gray cloaks who think it’s sacred. And spiders. Spiders don’t think, they just eat.”
    “Pull the coils off the main mast for me. You get the map, a reference and my goodwill. My goodwill is a rare item.”
    ~ start_quest("ch2_side_mast_salvage")
    -> hub
+ {quest_status("ch2_side_mast_salvage") == "active" && get_flag("ch2_copper_taken")} [I’ve got the copper.]
    ~ take_item("ch2_copper_coil", 3)
    ~ set_flag("ch2_lark_paid", true)
    ~ set_flag("ch2_lark_friend", true)
    { not has_item("ch2_lark_map"):
        ~ give_item("ch2_lark_map", 1)
        ~ set_flag("ch2_lark_map", true)
        ~ set_flag("reveal_ch2_cable_tunnel", true)
    }
    She weighs the coils in her hand and breaks into a grin. “Music. Here’s the map. Where there’s a skull drawn, there’s a skull.”
    “If you’re ever at the Hook, tell the toll gate Lark sent you. You’ll get in free. People usually get beaten for saying that. You won’t.”
    -> hub
* {get_flag("clue_barge_marks")} [There are bones in collars down in the tunnel. Your brand on them.]
    She stops winding the cable.
    “I do copper,” she says too fast. “Copper, clear? What other people haul, ask other people. At the Hook. And better not loudly.”
    -> hub
+ [See you. #exit]
    “Don’t step on the wire. It’s mine.”
    -> END

= map
“The map? I use it myself, you know. A hundred and twenty.”
+ {money() >= 120} [A hundred and twenty it is.]
    ~ take_money(120)
    -> map_got
* [We both know you drew it from memory. You’ll draw another. #check: barter 55 #lock]
    “…Taught to haggle in the cradle, and I get fleeced by the roadside.” She tears a sheet from her pad. “Take it while I’m being nice.”
    -> map_got
+ [Too much.]
    “Then work. Copper from the masts, and the map’s yours.”
    -> hub

= map_got
~ give_item("ch2_lark_map", 1)
~ set_flag("ch2_lark_map", true)
~ set_flag("reveal_ch2_cable_tunnel", true)
On the crumpled sheet: the tunnel, a grate, a flooded stretch, and a hatch labeled “mean.”
-> hub

// ── Кладовщик ───────────────────────────────────────────────────────

=== ch2_quartermaster ===
# speaker: Tikhon
# portrait: ch2_quartermaster
{~The bald storekeeper points at his mouth, then at the sky, then at the counter. Then he gives up: “My vow’s on even days. Today I’m allowed.”|“Quietly. I give change quietly, too.”}
+ [Show me what you’ve got.]
    ~ start_trade("ch2_quartermaster")
    -> END
* { gender == "m" } [What’s that ring of stones behind the tents?]
    “The Circle of Silence. The brothers stand there all night and don’t open their mouths. Whoever’s still standing in the morning goes to guard the door. From the inside, get it? In-side.”
    He winks and puts a finger to his lips.
    -> END
* { gender == "f" } [What’s that ring of stones behind the tents?]
    “The Circle of Silence. For the brothers. Sisters aren’t allowed: Mother says sisters hear everything anyway, no point making them stand.”
    -> END
+ [I’ll be going. #exit]
    -> END

// ── Круг молчания: обет немоты (только герой) ───────────────────────

=== ch2_lc_vow ===
# speaker: Circle of Silence
# portrait: ch2_listeners_camp
{ get_flag("ch2_inside"):
    The ring of stones is empty. The Broadcast Center is open now, and there’s nothing left there to guard.
    ~ set_flag("poiDone:ch2_listeners_camp:ch2_lc_vow", true)
    -> END
}
{ gender == "f":
    A ring of whitewashed stones, trampled ash inside. The brother on duty shakes his head and politely blocks the way: sisters have no need of this. He points at your ear, then at the sky. You already hear, he means.
    -> END
}
{ get_flag("ch2_vow_failed"):
    The brothers look at you with sympathy and close ranks. Nobody gets asked into the circle twice.
    -> END
}
A ring of whitewashed stones, and inside it six men in gray robes. They stand facing the black bulk of the Broadcast Center and say nothing. One moves over to make room. The vow is simple: not a sound until dawn.
* [Step into the circle without a word.]
    -> night
+ [Step away. #exit]
    -> END

= night
The first hour of silence is easy. Ash sifts down your collar; receivers hiss behind the tents.
By the second hour the cold has reached the bone. Your neighbor on the right passes you a flask and whispers: “Have a sip, brother, nobody will know.”
* [“Thanks.”]
    -> broken
* [Say nothing.]
-
The flask disappears. That seems to have been the right answer.
Deep in the night, from the nearest receiver, quiet and level: “Two hundred thirteen. Identify yourself.”
* [“I’m here.”]
    -> broken
* [Say nothing.]
-
~ set_flag("clue_213", true)
The Voice waits. Then it says, almost warmly, “Acknowledged,” and sinks back into the hiss. None of the brothers turned his head. Did they hear it? Or was it only you?
Just before dawn the ash wind comes up. Your feet belong to someone else and so do your lips. One more hour to stand.
* [Stay on your feet. #check: end 6]
    { check("end", 6):
        -> dawn
    }
    -> fall
* [Breathe the way the wastes teach you: short breaths, through cloth. #check: survival 55]
    { check("survival", 55):
        -> dawn
    }
    -> fall

= broken
The word drops into the circle like a mug on a stone floor. The brothers aren’t angry. They simply close up, and you’re no longer in the circle.
~ set_flag("ch2_vow_failed", true)
~ set_flag("poiDone:ch2_listeners_camp:ch2_lc_vow", true)
-> END

= fall
You come to by the fire under somebody’s robe. You went down half an hour before dawn, a brother tells you on his fingers. Silently, to your credit.
~ set_flag("ch2_vow_failed", true)
~ set_flag("poiDone:ch2_listeners_camp:ch2_lc_vow", true)
-> END

= dawn
The dawn is gray as barrel water. The eldest brother lays a palm on the crown of your head and drapes a robe over your shoulders.
The Broadcast Center door is guarded from the inside. They lead you there by a narrow crawlway, past the sleeping Jammer, and leave you on watch, alone. Nobody asked why you came. After all, you never said.
~ set_flag("ch2_g_silent_brother", true)
~ give_item("ch2_listener_robe", 1)
~ set_flag("poiDone:ch2_listeners_camp:ch2_lc_vow", true)
~ ch2_enter("vow")
-> END
