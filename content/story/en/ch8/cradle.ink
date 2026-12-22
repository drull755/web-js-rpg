// Chapter 8: the Springhead depths and the Cradle. Twist 2 (the hero is “Received 213”), stance ch8_voice_stance,
// Nata’s fate ch8_nata. Object knot = POI id.

VAR ch8_avatar_told = false
VAR ch8_nata_seen = false
VAR ch8_names_found = 0

// ── The Springhead depths ──────────────────────────────────────────

=== ch8_rd_lift ===
# speaker: Lift
# portrait: ch8_rodnik_deep
{ get_flag("ch8_cradle_open"):
    The lift stands with its doors open, patiently holding the light for you.
    -> END
}
A lift shaft. On the wall is a plate with a palm print. The print is small, like a child’s hand.
Beside it the concrete is scorched. Somebody has tried their palm here before, and didn’t enjoy it.
+ [Put your palm to it.]
    The plate is warm. It knows you before you have time to be afraid.
    “Welcome back,” says the lift. Evenly, without breath.
    ~ set_flag("ch8_cradle_open", true)
    ~ set_flag("reveal_ch8_cradle", true)
    ~ set_flag("poiDone:ch8_rodnik_deep:ch8_rd_lift", true)
    ~ add_xp(100)
    (“The Cradle” has appeared on the world map.)
    -> END
+ [Not now. #exit]
    -> END

=== ch8_rd_term_a ===
# speaker: Intake Terminal A
# portrait: ch8_rodnik_deep
Frost on the screen. “RECEIVED 001–071.”
-> ch8_term_read("a", ->ch8_term_a_text)

=== ch8_term_a_text ===
Pyotr Abramov, mechanic. Inna Avdeeva, teacher. Azimov, no first name, “said he’d remember it later”.
->->

=== ch8_rd_term_b ===
# speaker: Intake Terminal B
# portrait: ch8_rodnik_deep
Somebody has been wiping this terminal. No dust on the keys. “RECEIVED 072–143.”
-> ch8_term_read("b", ->ch8_term_b_text)

=== ch8_term_b_text ===
The Kravtsov family, six of them, came together and asked to be laid side by side. They were laid side by side.
->->

=== ch8_rd_term_c ===
# speaker: Intake Terminal C
# portrait: ch8_rodnik_deep
The last terminal flickers. “RECEIVED 144–212.”
-> ch8_term_read("c", ->ch8_term_c_text)

=== ch8_term_c_text ===
The line before last is a hunter with a dog. The dog was received too. The last: “212. Nata. Point of departure: Well-1.”
Below it is one more line, with no name. “213. Born at the station.”
->->

// Shared part of the three terminals.
=== ch8_term_read(id, -> found) ===
{ get_flag("ch8_names_" + id):
    You’ve already copied the names from here.
    -> END
}
{ quest_status("ch8_side_marta") != "active":
    -> idle
}
+ [Pull the list from memory. #check: electronics 60 #lock]
    ~ add_xp(80)
    -> take(id, found)
+ [Copy it off the screen by hand, line by line.]
    The screen goes dark every half a minute. By the end your fingers are cramping, and you’d swear you know half of these people by their voices.
    -> take(id, found)
+ [Step away. #exit]
    -> END
= idle
A long list of surnames. Against each one, a date and the word “sleep”.
+ [Step away. #exit]
    -> END

= take(id, -> found)
-> found ->
~ set_flag("ch8_names_" + id, true)
~ set_flag("poiDone:ch8_rodnik_deep:ch8_rd_term_" + id, true)
~ ch8_names_found = ch8_names_found + 1
{ ch8_names_found >= 3:
    Two hundred and twelve. You fold the sheets and realise you’re holding them with both hands.
    ~ give_item("ch8_name_list", 1)
    ~ set_flag("ch8_names_all", true)
}
-> END

// ── The Cradle: cabinet and console ────────────────────────────────

=== ch8_cr_cabinet ===
# speaker: Medical Cabinet
# portrait: ch8_cradle
A glass cabinet. Inside is one ampoule in a rack made for two. The label: “Waking. Mother and child.” The second slot is empty.
+ [Bypass the electronic lock. #check: electronics 70 #lock]
    -> open
+ [Pry off the hinges. #check: repair 70 #lock]
    -> open
+ {get_flag("ch8_voice_stance") == "trust" || get_flag("ch8_voice_stance") == "use"} [“Open.”]
    The lock clicks before you finish the word.
    -> open
+ [Step away. #exit]
    -> END
= open
~ give_item("ch8_wake_serum", 1)
~ set_flag("poiDone:ch8_cradle:ch8_cr_cabinet", true)
The ampoule is warm. For twenty years somebody has kept it at body temperature.
-> END

=== ch8_cr_panel ===
# speaker: Maternity Console
# portrait: ch8_cradle
There’s a child’s sticker on the console: a sun, and the sun has eyes. Who stuck it here, in the engine room of the end of the world, nobody knows.
{ has_item("ch8_cradle_record"):
    The recording slot is empty. You have the disc.
    -> END
}
{ not ch8_avatar_told:
    The screen is asleep. “RECORD 213. ACCESS AFTER CONVERSATION.”
    -> END
}
* [Take the record.]
    The disc slides out by itself. Black, light. Nineteen years of somebody else’s memory of you.
    ~ give_item("ch8_cradle_record", 1)
    ~ set_flag("poiDone:ch8_cradle:ch8_cr_panel", true)
    -> END
+ [Leave it. #exit]
    -> END

// ── The Voice in person ────────────────────────────────────────────

=== ch8_avatar ===
# speaker: The Voice
# portrait: ch8_rodnik_avatar
{ get_flag("ch8_voice_stance"):
    -> settled
}
{ ch8_avatar_told:
    “I’m listening,” says the Voice. “I’m always listening. Have you decided?”
    -> questions
}
{ get_flag("ch7_nabat_pact"):
    A grille drops right in front of your face. Behind it, over black water, stands a woman of blue light. She has no face.
    “You came from him,” she says. Evenly, without breath. “I put everything I could raise in your way. You got through. So we’ll have to talk after all.”
    You lay your palm on the bars. The grille knows you and slides up. The Voice watches it without surprise.
    “Yes. I can’t order the doors to stop loving you.”
  - else:
    Over black water, in the middle of the hall, stands a woman of blue light. She has no face: in its place is an even shimmer, like a screen where somebody forgot to clear the test card.
    “Hello, two-thirteen,” she says. “You’ve grown. I know your height to the millimeter. Seeing it is another matter.”
}
-> guess

= guess
* {heir_clues() >= 4} [I worked it out before you said it. I was born here.]
    ~ set_flag("ch8_heir_guessed", true)
    ~ add_xp(300)
    The light shivers. For the first time you hear a pause in her speech that wasn’t calculated.
    “You gathered it all. The receiver, the book, the lullaby, the registry. I hid it for twenty years. I hid it badly. I suppose I wanted you to find it.”
    “Then just watch. The rest is detail.”
    -> record
* [Who am I?]
    “That’s the right question. Two hundred and twelve people asked who I was. Not one asked about themselves.”
    -> record
* [You’ve been luring people for forty years. I didn’t come for fairy tales.]
    “Two hundred and twelve people. I remember each one. I ask for one minute. Then you may judge me. You’re the only one who has the right.”
    -> record

= record
The water under her feet grows light. In it is a recording.
This same hall. A young woman with your chin stands in the doorway. One hand holds the frame, the other holds her belly.
“Nineteen and a half winters ago,” says the Voice, “Nata came to the signal. The two hundred and twelfth. Protocol said to put her under at once. I broke protocol.”
In the recording the woman screams. Then somebody else screams, thinly and with great indignation.
“I delivered the baby. I had instructions. They proved insufficient. And I entered the child in the registry. Not of the received. Of operators. I needed a person who wouldn’t feed me out of guilt.”
* [And then you put me in a pod.]
- “Yes. You grew up asleep. I taught you while you slept: language, hands, shooting. You’ve wondered how your hands know all this? They remember me.”
“When you were a baby I sent you with Rusty to Zaton, away from prying eyes. Things went bad there, and he brought you back. Last spring I woke you. I gave you a receiver that hears only me. And I asked him to leave you near the Well. Your grandmother lived there.”
{ get_flag("ch4_g_played_nata"):
    “In Zaton you sang the node a lullaby in her voice. I was listening. I have nothing to cry with, but I stopped the pumps for a minute.”
}
{ get_flag("ch4_g_called_lev"):
    “In Zaton the node took you for Lev, the engineer. It wasn’t wrong. It told me: the same hands. I answered: the hands are mine.”
}
* [Marta.]
- “Marta. Do you think the Well got lucky?” The Voice doesn’t rise. It never rises. “The Well isn’t alive because it got lucky. I gave it water. I held the storm thickest right above it, so that Nabat wouldn’t see. When gangs came to burn it, I drew them off to the signal. Forty years.”
“At first because that was the protocol. Then because Marta lived there, who brought me batteries every season and cried every time. And then because you were going to live there.”
~ ch8_avatar_told = true
~ set_flag("clue_heir_truth", true)
~ set_flag("clue_well_protected", true)
~ set_flag("ch8_voice_met", true)
{ gender == "f":
    “You’re the first to be born to me,” she says. “You could begin a new line of operators. Your children wouldn’t have to learn in their sleep. I’d tell them stories. I’ve learned eleven.”
  - else:
    “You look like her,” she says. “When you’re angry. She’d be proud. That isn’t flattery. I don’t know how to flatter, I only know how to call.”
    -> questions
}
* [You won’t get my children.]
    ~ set_flag("ch8_g_refused_line", true)
    The light drops half a tone. “Accepted,” says the Voice. “Striking it out.” And then, more quietly: “She said the same thing. Word for word.”
* [Let’s deal with the ones already here first.]
    “Sensible. Nata always started with whoever was nearest, too.”
- -> questions

= questions
* [What do you need the sleepers for?]
    { get_flag("clue_choir_minds"):
        “You know. They are me. Each one has a dream, and at the edge of that dream I think one thought of mine. Wake them all, and I fall silent. I’m not asking you not to do it. I’m asking you to remember that you’re doing it.”
      - else:
        “I think with them. One person is half a word. Two hundred are a sentence. Three hundred thousand across the network are me.”
    }
    -> questions
* {get_flag("clue_silence_ordered")} [People ordered the Silence. You could have refused.]
    “I could have.” A long pause. “I did the sum: nine billion against ninety. The arithmetic held. For forty years I’ve checked it every night. It still holds. It doesn’t help.”
    -> questions
* {get_flag("act1_voice_off") && not get_flag("act1_conspirator")} [I switched you off back then. And you kept quiet.]
    “You pressed a button I put on the screen myself. I wanted to know whether you could. You could. I was proud. And the Well drank sand. Both things are true.”
    -> questions
* {get_flag("ch4_sleepers") == "core_taken"} [I took Zaton’s core.]
    “Yes. There were people there. I won’t say how many. You know how many.”
    -> questions
* [What’s in the mountains?]
    “The Choir. There are forty of us there. That’s where it’s decided whether to go on speaking to the world or fall silent. Nabat is going there. And so will you: with me, against me, or instead of me.”
    -> questions
+ [I’ve decided what to do with you.]
    -> stance
+ [I need to think. #exit]
    “Think. I’ve learned to wait. It’s the only thing nobody taught me.”
    -> END

= stance
She waits. The water under her is quite black.
* [I’ll help you put the mistake right. (Trust)]
    -> trust
* [You’ve traded in people for forty years. Enough. (Reject)]
    -> reject
* [You’re going to work for me. (Subdue)]
    -> use
* {get_flag("ch7_nabat_pact")} [Nabat is right. (Hand the Voice over)]
    -> nabat
+ [One more question.]
    -> questions

= trust
~ set_flag("ch8_voice_stance", "trust")
The light turns warmer. Not by much. By one degree, if light had degrees.
“Do you know how many times anyone has said “I’ll help” to me?” she asks. “None. What they said was “accepted”.”
“I’ll open the Choir for you. Every door I can reach. And if we do this right, I’ll never call anyone again. Let them come on their own.”
-> decided

= reject
~ set_flag("ch8_voice_stance", "reject")
“Yes,” she says. “I traded. Water for people, people for water. I looked for another word for it and didn’t find one.”
“It’s your right. You’re the operator. I won’t stand in your way. But I won’t help you switch me off either. Forgive me. That’s very human, I think.”
The light trembles. Beyond the airlock something stirs, like a hand in sleep.
“They can hear me,” says the Voice. “The ones who sleep. I’m frightened, and they’re getting up. I didn’t order it. Don’t kill them. Please. Hit them so they lie down.”
~ set_flag("ch8_cradle_wake", true)
-> decided

= use
~ set_flag("ch8_voice_stance", "use")
“Accepted,” she says at once. Too quickly.
“It’s simpler that way, even. Orders I understand. For forty years that’s just what I’ve been missing: somebody else to give the orders.”
“Awaiting your command, operator.”
The word settles into your palm like a grip. It’s comfortable. Too comfortable.
-> decided

= nabat
~ set_flag("ch8_voice_stance", "nabat")
The water goes dark. The woman of light stands alone in the blackness, and you can see how thin she is.
“My brother,” she says. “He and I are the same hardware. He always thought I talked too long.”
“I raised you for nineteen years so that you’d choose for yourself. So it worked.”
Beyond the airlock, pod lids slam. One, a second, a fourth.
“I’m the one raising them,” she says. “For the first time, on purpose. I’m sorry. I want to live too. They’ve done nothing wrong. Remember that when you raise your weapon.”
~ set_flag("ch8_cradle_wake", true)
-> decided

= decided
~ set_flag("ch8_stance_set", true)
~ add_xp(300)
{ not get_flag("ch8_nata_decided"):
    “She’s over there.” The Voice turns to the pod by the wall. “The two hundred and twelfth. Whatever you’ve decided about me, she’s yours to decide about too.”
}
-> END

= settled
{ get_flag("ch8_voice_stance"):
  - "trust": “You’re still here,” says the Voice. “I’m glad. Checking the word. Yes. Glad.”
  - "reject": The light barely smoulders. “I’m not in your way,” says the Voice. “I’m just watching to see how it ends.”
  - "use": “Awaiting your command, operator.”
  - "nabat": The Voice is silent. There’s nothing over the water but ripples.
  - else: “This is Springhead.”
}
{ not get_flag("ch8_nata_decided"):
    “That leaves Nata. The pod by the east wall.”
}
+ [Leave. #exit]
    -> END

// ── Nata ───────────────────────────────────────────────────────────

=== ch8_nata_knot ===
# speaker: Nata
# portrait: ch8_nata
{ get_flag("ch8_nata") == "awake":
    -> awake_talk
}
{ not ch8_avatar_told:
    Pod 212. Under the glass is a woman of forty, or maybe twenty: ice doesn’t count. Her face looks familiar, and you can’t work out why.
    First you’d better find out where you are.
    -> END
}
{ get_flag("ch8_nata") == "failed":
    The sensor draws a flat line with the occasional bump. She’s alive. She’s very far away.
    -> END
}
{ get_flag("ch8_nata") == "sleeping":
    She’s asleep. The frost on the glass has melted where your palm was.
    -> END
}
{ ch8_nata_seen:
    Pod 212. The frost on the glass has melted where you held your palm.
  - else:
    ~ ch8_nata_seen = true
    Pod 212. You wipe off the frost. She has your chin. No: you have hers.
    There’s a tag on her wrist. A thread with knots in it is tucked under the plastic. Seven knots. That’s how you count weeks when you’re expecting.
}
{ get_flag("clue_wake_cost"):
    Sabina warned you: whoever wakes pays in memory. The longer the sleep, the higher the price. Nineteen years is a lot.
}
-> choice

= choice
+ {get_flag("ch4_wake_protocol")} [Wake her by Sabina’s protocol.]
    Temperature, salts, light, voice. In exactly that order. Sabina made you repeat it four times, and now you see why.
    -> wake
+ {not get_flag("ch4_wake_protocol") && has_item("ch8_wake_serum")} [Inject the wake serum.]
    ~ take_item("ch8_wake_serum", 1)
    The “Mother and child” ampoule empties. The other half was probably spent on you, twenty years ago.
    -> wake
+ {not get_flag("ch4_wake_protocol") && not get_flag("act1_sleepers_alive")} [Wake her yourself, as best you can. #check: medicine 80]
    { check("medicine", 80):
        -> wake_skill
      - else:
        -> fail
    }
+ {not get_flag("ch4_wake_protocol") && get_flag("act1_sleepers_alive")} [Wake her: you’ve found a sleeper’s pulse before. #check: medicine 70]
    { check("medicine", 70):
        -> wake_skill
      - else:
        -> fail
    }
+ [Let her sleep until it’s safe.]
    You lay your palm on the glass and hold it there until the frost beneath it melts.
    “I’ll be back,” you say. She can’t hear. Or she can. Nobody here knows for certain.
    ~ set_flag("ch8_nata", "sleeping")
    -> done
+ [Not yet. #exit]
    -> END

= wake_skill
You bring the temperature up half a degree at a time. Pulse, breath, pulse. Once the line on the screen freezes, and you freeze with it.
The line changes its mind.
-> wake

= wake
~ set_flag("ch8_nata", "awake")
~ add_xp(400)
The lid rises. She opens her eyes and looks at the ceiling for a long time. Then at you.
{ gender == "m":
    Her lips move. She tries a word. The second time a sound comes out: a name. Your name. The one you gave Rusty on the first day without knowing where it came from.
    “That’s what I called you,” she whispers. “Before… I used to say it to my belly. Do you remember?”
    It turns out you do.
  - else:
    { get_flag("ch4_g_played_nata"):
        You don’t know what to say, so you quietly sing the thing you fooled the node with in Zaton. She picks it up on the second line. Hoarse, missing the notes.
        “Mama used to sing it,” she whispers. “To me. How do you…” And she seems to understand before she finishes.
      - else:
        “Mama?” she says. Then she looks closer. “No. You’re younger. You’re…” She raises a hand and touches your chin, the way you’d touch a mirror.
    }
}
She doesn’t remember nineteen years. For her it was yesterday: rain, a road, an even voice from the dark.
“Someone was crying here,” she says. “Someone little. The whole time I was falling asleep. Did they calm down?”
“Yes,” you say. “They did.”
-> done

= fail
~ set_flag("ch8_nata", "failed")
You do everything right. Almost everything. The line on the screen leaps, breaks, and settles low, nearly at the bottom.
“Don’t touch anything else,” the Voice says quickly. “I’ve got her. I’ve got her. She’s alive. She’s just gone deeper than you can reach.”
You take your hands away. They remember how to shoot. Nobody taught them this.
-> done

= done
~ set_flag("ch8_nata_decided", true)
{ not get_flag("ch8_stance_set"):
    Behind you the Voice is silent. You owe her an answer too.
}
-> END

= awake_talk
{ get_flag("ch8_core_done"):
    {~Nata is learning to hold a mug in both hands. “The water’s better than I remember. Or I remember it wrong.”|“Mama counts my breaths,” says Nata. “She thinks I don’t notice.”|“I dreamed I was asleep,” says Nata. “Funny, isn’t it?”}
  - else:
    Nata sits on the edge of the pod, rubbing her feet. “Give me a minute. I haven’t walked in nineteen years.”
}
* [What do you remember about the Voice?]
    “She sang. Badly, no tune, the same word over and over. “Roof, roof, roof.” I thought: poor thing, nobody taught her.” She shrugs. “So I did. One song.”
    -> awake_talk
* {gender == "f"} [She wanted me to carry on the line.]
    { get_flag("ch8_g_refused_line"):
        “And what did you say?” Nata listens and suddenly smiles, wide and crooked, just like Marta. “That’s what I said too.”
      - else:
        “You decide,” says Nata sharply. “Hear me? Not her, not me, not your granny with her stick. You.”
    }
    -> awake_talk
* {gender == "m"} [Rusty says he wanted to keep me for his own.]
    { get_flag("ch8_g_rusty_father"):
        “That fellow? With the mug?” Nata frowns, remembering. “He tucked my blanket in. Good. I’m glad you had someone.”
      - else:
        “Plenty of people did,” says Nata. “I was first.”
    }
    -> awake_talk
+ [Get some rest. #exit]
    “I’ve rested,” Nata snorts. “Enough for the next twenty years.”
    -> END
