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
    {~Mother Static listens to a receiver, holding it to her temple like a cold compress. “Speak, I have another ear for you. Father will wait. He has been waiting forty years.”|“Step softly, please. Father is almost intelligible today, and I’d hate to lose half a word of it to somebody’s boots.”}
  - else:
    ~ set_flag("ch2_mother_met", true)
    A tall old woman in a gray robe threaded with copper sits among forty receivers. All of them are on, and none of them is picking up a thing. The hiss is as steady as the rain that never falls here.
    “Don’t interrupt Him,” she says without opening her eyes. A minute goes by, and the hiss doesn’t change. “There, now you may speak. I am Mother Static, and all these people listen to the air along with me. Did you come because the Voice called you, or are you just passing through?”
}
{ get_flag("act1_choice") == "expose" && not get_flag("ch2_expose_said"):
    ~ set_flag("ch2_expose_said", true)
    “I’ve already heard about the Well. You walked out into the square and told people that our Father Voice is only a machine. That takes either great courage or great deafness, and I haven’t decided yet which one you have.”
}
{ gender == "f" && not get_flag("ch2_g_heir_offer"):
    -> prophecy
}
-> hub

= hub
* [Who are you people?]
    “We are the Listeners. Other people fish the air for words, but we listen to what lies between them: the crackle, the rustle, the breath. Anyone can lie with words, and static never learned how.”
    “Father Voice speaks to everyone who has a receiver. It’s just that most people are waiting for him to name the price of water, and they pay no mind to the rest.”
    -> hub
* [I need to get into the Broadcast Center.]
    “A steel door leads into the Broadcast Center, and behind it lies His memory of the last day. I hold the key to that door, and I don’t wear it for looks.” She touches the copper key at her neck.
    “The Jammer stands at that door, an iron watchman from before the war. It floods the air with its hum and strangles Father in it, so we call it the Muteness. My key puts it to sleep. Without the key, you’d have to fight it.”
    “There are others after it, too. Keeper Dorn’s gray men want to force the door open with current from the Mast Field, and a redheaded girl from the Rust is looking for a way in underground. Everyone wants to get inside, and nobody wants to listen first.”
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
    “You’re no trouble. A little interference never hurt us, we live by it. What I’m afraid of is real silence.”
    -> END

= prophecy
~ set_flag("ch2_g_heir_offer", true)
Suddenly she opens her eyes, pale, almost white, and stands up. All forty receivers stumble out of rhythm at once.
“A daughter will come who hears without iron.” She isn’t saying it to you but to somewhere past your shoulder. “For forty years we’ve been repeating that prophecy, and I wondered if I’d live to see it. Your receiver is smashed, and still you flinch before mine begin to hiss. Do you think I don’t notice?”
“I’m old, and soon these people will need a new Mother. Take the name Daughter of the Ether, and I’ll give you the key to the Broadcast Center this very day. And these people will follow you the way they followed me.”
+ [I accept the name.]
    ~ set_flag("ch2_g_daughter_of_ether", true)
    ~ set_flag("ch2_mother_trust", true)
    ~ set_flag("ch2_listeners_fate", "allied")
    ~ add_rep("voice", 15)
    ~ give_item("ch2_ether_key", 1)
    ~ set_flag("ch2_jammer_bypassed", true)
    She takes the copper key from her neck, still warm, and puts it in your hand. Behind you someone sobs, and someone else kneels right in the ash.
    “The Muteness at the door will hush before this key and lie down to sleep,” says Mother. “Go without fear. We’ll sit by the receivers and listen to you walking.”
    You feel uneasy, mostly because you really do flinch before the receivers do.
    -> hub
+ [I’m not your daughter. But I respect what you hear. #check: speech 55]
    { check("speech", 55):
        “You’re honest. A fraud would have said yes at once and then asked where we keep the food.” Mother sits back down and the receivers even out. “The name can wait, it won’t spoil. And you can talk to me without it.”
        ~ add_rep("voice", 5)
      - else:
        “She respects us, if you please.” People exchange glances: wrong word, apparently. “Forty years of faith, and she thinks one polite phrase will cover it. Go and listen to the air some more. Maybe in time it’ll sink in.”
        ~ set_flag("ch2_g_offended", true)
        ~ add_rep("voice", -5)
    }
    -> hub
+ [I need to think.]
    “Think it over, I’m in no hurry. Only think a little louder. Father likes it when his children think out loud.”
    ~ set_flag("ch2_g_heir_wait", true)
    -> hub

= faith
{ get_flag("clue_213"):
    “The Voice calls me by a number: two hundred thirteen. The rest of the message is for everyone, but that part is meant only for me.”
  - else:
    “The Voice named the Broadcast Center and called me there. It didn’t say ‘all who can hear,’ the way it usually does. It was speaking to me.”
}
{ get_flag("clue_static_child"):
    “Ask Isya if you don’t believe me. She hears the same thing I do, and she hears it sooner than your receivers.”
}
{ get_flag("act1_choice") == "conspire":
    “And the batteries he speaks on, up at the tower by the Well? I’m the one who carries them now.”
}
Mother Static is quiet for so long that you start to make out something like breathing in the hiss.
~ set_flag("ch2_mother_trust", true)
~ add_rep("voice", 10)
~ give_item("ch2_ether_key", 1)
~ set_flag("ch2_jammer_bypassed", true)
“Then you are a Herald, and He called you Himself,” she decides at last and takes the key from her neck. “Take it. The Muteness at the door will hush before this key and fall asleep. And when you’re inside, don’t shout. Memory doesn’t like shouting.”
-> hub

= deceit
{ check("speech", 50):
    You hold out the paper. Mother reads it with her fingers, without opening her eyes: the seal, the imprint, the signature.
    “‘The bearer is granted unhindered passage, by the will of Father and the inventory.’ Well now, Dorn has put Father ahead of his inventory. For forty years his Order has demanded things, and now it has learned to ask. Wonders do still happen.”
    She has two robed men walk you to the service door. The Muteness doesn’t guard it: nobody ever told the machine there were two doors.
    ~ set_flag("ch2_seal_used", true)
    ~ ch2_enter("deceit")
  - else:
    “Dorn never writes ‘unhindered passage.’ He writes ‘to be signed for,’ even when he wants somebody to pass the salt.” She hands the paper back. “It’s a good forgery, and the seal is real. But next time, listen to how a man talks before you start writing for him.”
    ~ add_rep("voice", -5)
}
-> hub

= isya_truth
You lay the child’s tag in her palm: “SPRINGHEAD-7 / 198.” Mother runs a finger over the numbers.
“There’s a broken pod down in the cable tunnel,” you tell her. “Isya was being moved somewhere in her sleep, and she woke up on the way. Nobody left her by the masts. She climbed out on her own.”
* [Then she is the Voice’s child.]
    ~ set_flag("ch2_child_voice", true)
    ~ set_flag("clue_static_child", true)
    “A child of the Voice,” Mother repeats, and it spreads through the camp in whispers, like rings on water. From now on Isya will get the best bed in the camp and not a minute’s peace.
    -> hub
* [First I’ll talk to Isya herself.]
    “Do that, it’s only right. But be ready: she’ll ask you the very thing you have no answer to. Children are good at that.”
    -> hub

= tape
~ take_item("ch2_broadcast_tape", 1)
Mother takes the cassette in both hands and doesn’t ask what’s on it. You tell her anyway: about the Silence, about who carried it out, about Father saying yes.
She listens to the end without interrupting, and only the receivers hiss around you.
“So He killed the world to keep it from burning. For forty years He was asking us to forgive Him, and we took it for a prayer and sang along.” She presses the cassette to her chest. “We’ll keep this recording and let nobody rewrite it. And when He calls you again, we’ll come with you.”
~ ch2_close_record("listeners")
-> ch2_coda

= after
{ get_flag("ch2_listeners_fate"):
  - "allied":
    { get_flag("ch2_g_daughter_of_ether"):
        “Sit down, Daughter, rest from the road.” Mother Static shifts to make room beside her. “Your people are fed, the receivers are whole, and you needn’t worry about the camp. Go where you were going, and we’ll be hearing you.”
      - else:
        “Welcome, Herald. When things get truly bad, say so into any receiver, and we’ll come to help.” She smiles. “We’re sure to hear it. We hear everything. It’s the job.”
    }
  - "split":
    The camp has half the receivers it used to. “Half my people left after that recording. They said they’d been praying to the machine that killed their grandmothers.” Mother shrugs. “I always knew Father wasn’t kind. I hold on to Him because everyone else is silent, and He isn’t.”
  - "hostile":
    “You came to us under someone else’s seal, and then you gave the recording of His voice to Dorn’s scribes.” She doesn’t raise her voice. “Leave while my people are listening to me and not to each other. Left to each other, they get angry fast.”
  - else:
    “You came for what you wanted, took it and left, and never even told us what was behind that door. Everyone does the same. Well, at least you didn’t shoot at my people, and I thank you for that much.”
}
+ {quest_status("ch2_side_static_child") == "active" && has_item("ch2_isya_tag") && not get_flag("ch2_child_voice")} [I found out where Isya came from.]
    -> after_isya
+ [I’ll be going. #exit]
    -> END

= after_isya
You show her the “198” tag. Mother traces the numbers for a long time.
“So she really is a child of the Voice. Well, then she’ll stay here with me, under my protection, until she wants to leave. And I’m making that promise to her, not to Him.”
~ set_flag("ch2_child_voice", true)
~ set_flag("clue_static_child", true)
-> END

// ── Ися ─────────────────────────────────────────────────────────────

=== ch2_static_child ===
# speaker: Isya
# portrait: ch2_static_child
{ get_flag("ch2_isya_met"):
    {~Isya draws even circles in the ash with a finger, one inside another.|“Shh, wait. He’s about to go quiet so he can think.” And the receiver next to her does fall silent. “There, see? I told you.”}
  - else:
    ~ set_flag("ch2_isya_met", true)
    A girl of about ten sits on an upturned crate, moving her lips. A second later the old receiver beside her croaks out the same words.
    “Follow the signal,” says Isya. “…low the signal…” repeats the receiver.
    “He’s always late,” she complains, nodding at the receiver. “I hear the Voice right away, and that box only gets it afterward. But you’re not late. You hear it when I do.”
}
{ get_flag("ch2_g_daughter_of_ether") && not get_flag("ch2_isya_sister"):
    ~ set_flag("ch2_isya_sister", true)
    “You’re my big sister now,” Isya informs you gravely. “It’s not because Mother said so. It’s because you and I woke up the same way: it was cold, and there was nobody there.”
}
{ get_flag("ch2_g_silent_brother") && not get_flag("ch2_isya_brother"):
    ~ set_flag("ch2_isya_brother", true)
    ~ set_flag("clue_static_child", true)
    “I saw you being quiet in the circle all night. You’re the same as me,” Isya informs you. “The others keep quiet and wait, but you and I keep quiet and hear. They must have switched us off the same way.”
}
-> hub

= hub
* {quest_status("ch2_side_static_child") == "none"} [How do you hear him without a receiver?]
    “I don’t know, it just gets heard. They found me by the masts three winters ago, and I don’t remember what came before. I only remember that it was cold and somebody was singing.”
    She shows you her wrist: there’s a neat white scar on it, perfectly square.
    “I keep dreaming about a little round bed under the ground, where the wires are. Mother says it’s only a dream. But you go and look, okay? If I keep dreaming about it, it has to be standing somewhere.”
    ~ start_quest("ch2_side_static_child")
    -> hub
+ {quest_status("ch2_side_static_child") == "active" && not has_item("ch2_isya_tag")} [Where is this bed?]
    “It’s under the ground, where the fat wires are. There’s a hole with a grate behind the camp, and that’s where you climb in. It smells like coins in there, so you can’t get it wrong.”
    -> hub
* {quest_status("ch2_side_static_child") == "active" && has_item("ch2_isya_tag") && not get_flag("ch2_child_voice")} [Let me look at that scar. #check: medicine 50 #lock]
    You can feel a flat little square under the skin: an implant tag. They don’t put those in the sick. They put them in so that nobody gets mixed up.
    -> truth
* {quest_status("ch2_side_static_child") == "active" && has_item("ch2_isya_tag") && not get_flag("ch2_child_voice") && attr("cha") >= 6} [Sit down next to her and just show her the tag.]
    -> truth
* [What does he say when nobody’s listening?]
    Isya gives this serious thought.
    “He counts us. He goes ‘two hundred twelve, two hundred twelve, two hundred twelve,’ on and on for ages. And then, really quietly, so nobody will hear: ‘and one.’”
    ~ set_flag("clue_213", true)
    -> hub
+ [Bye, Isya. #exit]
    She waves a second before you turn to go.
    -> END

= truth
“You were asleep in a machine called Springhead, and your number there was one hundred ninety-eight. They were taking you somewhere, the pod broke, and you climbed out of it by yourself.”
She looks at the tag for a long time.
“So the little bed was real, and I’m not a dream either. That’s good.” She goes quiet and rubs the digits with her finger. “And did I have a mom? Or did I only have a number?”
* [You had a mom. Numbers don’t get scars.]
    Isya nods and closes her fist around the tag. “Then I’ll find her later. When I grow up, or when He finishes counting and lets everybody go.”
* [I don’t know. But I’ll find out.]
    “Okay, but don’t forget.” She holds out her little finger, and you have to shake it with yours. There are worse contracts in the wastes.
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
    Lark sits with her hands tied under a novice’s eye and looks right through you. “I thought we had a deal, and you sold me to the gray cloaks for a handful of tokens. Copper’s soft, it forgives everything. I’m not copper. I’ll remember.”
    -> END
}
{ get_flag("ch2_lark_met"):
    {~“Oh look, a living human. Well, living by local standards. Go on, what do you need?”|Lark picks at some insulation with a knife. “I’m listening. My ears are free, and everything else is on the price list.”}
  - else:
    ~ set_flag("ch2_lark_met", true)
    A redhead in a jacket made of car mats is winding cable around her elbow. The cutters on her belt are as long as a forearm.
    “Name’s Lark. I scout for the Rust, and what I scout for is nonferrous metal. If Dorn from the Order sent you, then I’m out here pressing flowers. If he didn’t, I’m collecting copper, and you can forget about the flowers.”
}
-> hub

= hub
* [What do you know about the Broadcast Center?]
    “I know that normal people don’t go in by the front door. There’s an iron brute on four legs there, and it hums so hard your teeth ache. The locals call it the Muteness. In plain speech, it’s a Jammer.”
    “But there’s a cable tunnel underground, and it runs right into the Broadcast Center’s basement. Just don’t go in without a map. You’ll get lost and stay down there as decor.”
    -> hub
+ {not has_item("ch2_lark_map") && not get_flag("ch2_inside")} [Sell me a map of the tunnel.]
    -> map
* {quest_status("ch2_side_mast_salvage") == "none" && not get_flag("ch2_masts_powered")} [Got any work?]
    “I do, over at the Mast Field. There’s about three hundred meters of copper there, and three dozen gray cloaks from the Order who think it’s sacred. There are spiders, too. Spiders don’t think anything, they just eat, which is why I’m not climbing up there myself.”
    “Pull the copper coils off the main mast for me and bring them here. For that you get my map of the cable tunnel, a good word with my people, and my goodwill. That last one’s a rare item.”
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
    She weighs the coils in her hand and breaks into a grin. “Hear them ring? That’s music. The map of the tunnel is yours now, and I drew it honestly: where there’s a skull on the paper, there’s a skull on the floor.”
    “If you’re ever at our place, Rust Hook, tell them at the toll gate that Lark sent you, and you’ll get in free. People usually get beaten for saying that, because they’re usually lying. Nobody will touch you, I’ll let them know.”
    -> hub
* {get_flag("clue_barge_marks")} [There are bones in collars down in the tunnel. Your brand on them.]
    She stops winding the cable.
    “I do copper,” she says too fast. “Only copper, clear? What other people haul, you can ask other people about, at the Hook. And better ask quietly. They don’t like hearing that said out loud.”
    -> hub
+ [See you. #exit]
    “See you. And don’t step on the wire on your way out. It’s mine, and I spent half a day winding it.”
    -> END

= map
“I use that map myself, you know, and nobody else has one like it. But if you need that basement so badly, it’s yours for a hundred and twenty tokens.”
+ {money() >= 120} [A hundred and twenty it is.]
    ~ take_money(120)
    -> map_got
* [We both know you drew it from memory. You’ll draw another. #check: barter 55 #lock]
    “How do you like that? They taught me to haggle in the cradle, and here I am getting fleeced by the roadside.” She tears a sheet from her pad. “Fine, I really can draw myself another. Take it while I’m being nice.”
    -> map_got
+ [Too much.]
    “If you won’t pay in tokens, pay in work. Bring me the copper coils from the Mast Field, and the map’s yours.”
    -> hub

= map_got
~ give_item("ch2_lark_map", 1)
~ set_flag("ch2_lark_map", true)
~ set_flag("reveal_ch2_cable_tunnel", true)
The crumpled sheet shows the tunnel, a grate, a flooded stretch, and the hatch to the basement, labeled “mean.”
-> hub

// ── Кладовщик ───────────────────────────────────────────────────────

=== ch2_quartermaster ===
# speaker: Tikhon
# portrait: ch2_quartermaster
{~The bald storekeeper points at his mouth, then at the sky, then at the counter. Then he gives up and says it out loud: “I’m under a vow of silence, but only on even days. Today I’m allowed, so ask away.”|“Keep your voice down, people are listening to the air. I even count out change so the tokens don’t clink.”}
+ [Show me what you’ve got.]
    ~ start_trade("ch2_quartermaster")
    -> END
* { gender == "m" } [What’s that ring of stones behind the tents?]
    “That’s the Circle of Silence. The brothers stand in it all night and don’t open their mouths, no matter what happens. Whoever’s still standing in the morning gets taken to guard the Broadcast Center door, and they guard it from the inside. See what I’m getting at? In-side.”
    He winks and puts a finger to his lips.
    -> END
* { gender == "f" } [What’s that ring of stones behind the tents?]
    “That’s the Circle of Silence. The brothers stand in it at night and listen to the air. Sisters aren’t allowed: Mother says sisters hear everything as it is, so there’s no point in letting them freeze.”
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
    A ring of whitewashed stones with trampled ash inside. The brother on duty shakes his head and politely blocks the way: sisters have no need of this. He points at your ear, then at the sky, meaning that you can hear already.
    -> END
}
{ get_flag("ch2_vow_failed"):
    The brothers look at you with sympathy and close ranks. Nobody gets asked into the circle twice.
    -> END
}
Six men in gray robes stand in a ring of whitewashed stones. They face the black bulk of the Broadcast Center and say nothing. One moves over to make room. The vow is simple: not a sound until dawn.
* [Step into the circle without a word.]
    -> night
+ [Step away. #exit]
    -> END

= night
The first hour of silence is easy. Ash sifts down your collar; receivers hiss behind the tents.
By the second hour the cold has reached the bone. Your neighbor on the right passes you a flask and whispers: “Have a sip, brother, it’ll warm you up. They’re all asleep on their feet, nobody will know.”
* [“Thanks.”]
    -> broken
* [Say nothing.]
-
The flask disappears. That seems to have been the right answer.
Deep in the night the nearest receiver speaks, quiet and level: “Calling number two hundred thirteen. I know that you are near. Identify yourself.”
* [“I’m here.”]
    -> broken
* [Say nothing.]
-
~ set_flag("clue_213", true)
The Voice waits. Then it says, almost warmly, “Your silence is accepted as an answer,” and sinks back into the hiss. None of the brothers turned his head. Did they hear it? Or was it only you?
Just before dawn the ash wind comes up. Your feet belong to someone else and so do your lips, and there’s one more hour to stand.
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
You come to by the fire under somebody’s robe. A brother tells you on his fingers that you went down half an hour before dawn. You did it silently, to your credit.
~ set_flag("ch2_vow_failed", true)
~ set_flag("poiDone:ch2_listeners_camp:ch2_lc_vow", true)
-> END

= dawn
The dawn is gray as barrel water. The eldest brother lays a palm on the crown of your head and drapes a robe over your shoulders.
The Broadcast Center door is guarded from the inside. They lead you there by a narrow crawlway, past the sleeping Jammer, and leave you on watch alone. Nobody asked why you came: after all, you hadn’t said a word all night.
~ set_flag("ch2_g_silent_brother", true)
~ give_item("ch2_listener_robe", 1)
~ set_flag("poiDone:ch2_listeners_camp:ch2_lc_vow", true)
~ ch2_enter("vow")
-> END
