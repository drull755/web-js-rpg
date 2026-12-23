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
You’re standing at a lift shaft. On the wall by the door is a plate with a palm print, and the print is small, like a child’s hand.
The concrete around the plate is scorched. Somebody has tried their own palm here before, and the lift didn’t care for it.
+ [Put your palm to it.]
    The plate is warm. It knows you before you have time to be afraid.
    “Welcome back. The lower level is open to you,” says the lift. Its voice is even, without breath.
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
The screen is covered in frost. Through it you can read a heading: “LIST OF PERSONS RECEIVED AT THE STATION, NUMBERS 001–071.”
-> ch8_term_read("a", ->ch8_term_a_text)

=== ch8_term_a_text ===
The first entry is Pyotr Abramov, a mechanic. After him comes Inna Avdeeva, a teacher. Then Azimov, no first name, with a note: “Said he’d remember it later.”
->->

=== ch8_rd_term_b ===
# speaker: Intake Terminal B
# portrait: ch8_rodnik_deep
Somebody has been wiping this terminal: there’s no dust on the keys. The heading on the screen reads: “LIST OF PERSONS RECEIVED AT THE STATION, NUMBERS 072–143.”
-> ch8_term_read("b", ->ch8_term_b_text)

=== ch8_term_b_text ===
Six lines in a row belong to the Kravtsov family. They came together and asked to be laid side by side. A note says the request was granted.
->->

=== ch8_rd_term_c ===
# speaker: Intake Terminal C
# portrait: ch8_rodnik_deep
The last terminal flickers, but it works. The heading on the screen reads: “LIST OF PERSONS RECEIVED AT THE STATION, NUMBERS 144–212.”
-> ch8_term_read("c", ->ch8_term_c_text)

=== ch8_term_c_text ===
The line before last is a hunter with a dog, and the dog was received too. The last line reads: “Number 212. Nata. Point of departure: Well-1.”
Below it is one more line, this one with no name: “Number 213. Born at the station.”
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
    The screen goes dark every half a minute. By the end of the list your fingers are cramping, and you’d swear you know half of these people by their voices.
    -> take(id, found)
+ [Step away. #exit]
    -> END
= idle
On the screen is a long list of surnames. Against each one stands a date and the same single word: “sleep”.
+ [Step away. #exit]
    -> END

= take(id, -> found)
-> found ->
~ set_flag("ch8_names_" + id, true)
~ set_flag("poiDone:ch8_rodnik_deep:ch8_rd_term_" + id, true)
~ ch8_names_found = ch8_names_found + 1
{ ch8_names_found >= 3:
    Now you have all two hundred and twelve names. You fold the sheets and notice you’re holding them with both hands.
    ~ give_item("ch8_name_list", 1)
    ~ set_flag("ch8_names_all", true)
}
-> END

// ── The Cradle: cabinet and console ────────────────────────────────

=== ch8_cr_cabinet ===
# speaker: Medical Cabinet
# portrait: ch8_cradle
In the glass cabinet stands a rack made for two ampoules, but there’s only one in it. The label reads: “Wake serum. For mother and child.” The second slot is empty.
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
The ampoule is warm. For twenty years somebody has kept it at body temperature so it wouldn’t spoil.
-> END

=== ch8_cr_panel ===
# speaker: Maternity Console
# portrait: ch8_cradle
There’s a child’s sticker on the console: a sun, and the sun has eyes. Who stuck it here, in the engine room of the end of the world, nobody can say any more.
{ has_item("ch8_cradle_record"):
    The recording slot is empty, because you already have the disc.
    -> END
}
{ not ch8_avatar_told:
    The screen is asleep except for one line: “RECORD OF NUMBER 213. ACCESS WILL OPEN AFTER A CONVERSATION WITH THE VOICE.”
    -> END
}
* [Take the record.]
    The disc slides out by itself, black and light. On it are nineteen years of somebody else’s memories of you.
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
    “I’m listening to you,” says the Voice. “I’m always listening. Have you decided what to do with me, or is there more you want to ask?”
    -> questions
}
{ get_flag("ch7_nabat_pact"):
    A grille drops right in front of your face. Behind it, over black water, stands a woman of blue light. She has no face.
    “You came here after making a deal with Nabat,” she says evenly, without breath. “So I put everything and everyone I could raise in your way. You got through all the same. So you and I will have to talk.”
    You lay your palm on the bars. The grille knows you and slides up. The Voice watches it without surprise.
    “Yes, the doors obey you. I can order them to close, but I can’t order them to stop loving you.”
  - else:
    Over black water, in the middle of the hall, stands a woman of blue light. She has no face: in its place is an even shimmer, like a screen where somebody forgot to clear the test card.
    “Hello, two-thirteen,” she says. “You’ve grown. From the sensors I knew your height to the millimeter, but seeing you for myself is another matter entirely.”
}
-> guess

= guess
* {heir_clues() >= 4} [I worked it out before you said it. I was born here.]
    ~ set_flag("ch8_heir_guessed", true)
    ~ add_xp(300)
    The light shivers. For the first time you hear a pause in her speech that wasn’t calculated.
    “So you pieced it all together yourself: the receiver, the Rust’s book, the lullaby, the registry. For twenty years I hid from everyone who you are, and I hid it badly. I suppose I wanted you to find it.”
    “Then I don’t need to convince you. Just watch how it happened.”
    -> record
* [Who am I?]
    “That’s the right question. Two hundred and twelve people came here and asked me who I was. Not one of them asked who they were themselves. Watch, and I’ll show you.”
    -> record
* [You’ve been luring people for forty years. I didn’t come for fairy tales.]
    “I lured two hundred and twelve people here, and I remember every one. Give me one minute to show you a recording, and then judge me. You’re the only one who has the right.”
    -> record

= record
The water under her feet grows light, and a recording surfaces in it as if on a screen.
You see this same hall. A young woman with your chin stands in the doorway. With one hand she holds the frame, with the other her belly.
“This is Nata,” says the Voice. “She came to my signal nineteen and a half winters ago, the two hundred and twelfth to do so. She was expecting a child. Protocol told me to put her in a pod at once, and I broke protocol.”
In the recording the woman screams. Then somebody else screams, thinly and with great indignation.
“I delivered the baby myself. I had instructions, but they weren’t enough, and I had to invent a good deal. And I entered the child not among the sleepers but among the operators, the people who can give me orders. I needed a person who wouldn’t stay with me out of guilt. That child is you.”
* [And then you put me in a pod.]
- “Yes. You grew up in a pod, asleep, and in your sleep I taught you: to talk, to work with your hands, to shoot. You’ve wondered how your hands know all this, haven’t you? They remember my lessons.”
“When you were a baby I sent you with Rusty to Zaton, away from prying eyes, but things went bad there and he brought you back. Last spring I woke you, gave you a receiver that hears only me, and asked Rusty to leave you near the Well. Your grandmother lives there.”
{ get_flag("ch4_g_played_nata"):
    “In Zaton you sang the node there a lullaby in Nata’s voice, and I heard it. I have nothing to cry with, so I stopped the pumps for a minute.”
}
{ get_flag("ch4_g_called_lev"):
    “In Zaton the node there took you for Lev, the engineer, and told me afterwards that you had the same hands. I answered that I was the one who taught those hands their trade.”
}
* [Marta.]
- “Yes, Marta. Do you think her Well simply got lucky?” The Voice doesn’t rise. It never rises. “For forty years I gave it water. I held the storm thickest right above it, so that Nabat wouldn’t see it. And when gangs came to burn it, I drew them away to my signal.”
“At first I did it because protocol said so. Then because Marta lived there: she brought me batteries every season, and every time she cried. And then because it was where you were going to live.”
~ ch8_avatar_told = true
~ set_flag("clue_heir_truth", true)
~ set_flag("clue_well_protected", true)
~ set_flag("ch8_voice_met", true)
{ gender == "f":
    “You’re the first to be born to me,” she says. “A new line of operators could begin with you. Your children wouldn’t have to learn in their sleep, as you did. I’d tell them stories. I’ve already learned eleven.”
  - else:
    “When you’re angry, you look like Nata,” she says. “She’d be proud of you. That isn’t flattery. I don’t know how to flatter, I only know how to call.”
    -> questions
}
* [You won’t get my children.]
    ~ set_flag("ch8_g_refused_line", true)
    The light drops half a tone. “Accepted,” says the Voice. “I’m striking the new line from my plans.” And then, more quietly: “Nata gave me the same answer, word for word.”
* [Let’s deal with the ones already here first.]
    “That’s sensible. Nata always started with whoever was nearest, too.”
- -> questions

= questions
* [What do you need the sleepers for?]
    { get_flag("clue_choir_minds"):
        “You already know: the sleepers are me. Each one dreams their own dream, and at the edge of that dream I think one thought of mine. If you wake them all, I’ll fall silent for good. I’m not asking you not to do it. I’m asking you to remember that when their sleep ends, so do I.”
      - else:
        “I think with their help. One sleeper is enough for half a word, two hundred for a whole sentence. There are three hundred thousand across the network, and all of them together are what I am.”
    }
    -> questions
* {get_flag("clue_silence_ordered")} [People ordered the Silence. You could have refused.]
    “Yes, I could have.” The Voice falls silent for a long time. “But I did the sum. If Nabat strikes, nine billion people die. If I silence the whole world, ninety die in the first minute. For forty years I’ve checked that arithmetic every night, and it still holds. Only nobody asked me to count the hunger and the dust that came after.”
    -> questions
* {get_flag("act1_voice_off") && not get_flag("act1_conspirator")} [I switched you off back then. And you kept quiet.]
    “I put that button on the screen for you myself. I wanted to know whether you could switch me off, and you could. I was proud of you, and meanwhile the Well drank sand. Both things are true.”
    -> questions
* {get_flag("ch4_sleepers") == "core_taken"} [I took Zaton’s core.]
    “Yes, I felt it. There were sleeping people depending on that core. I won’t tell you how many there were, because you already know.”
    -> questions
* [What’s in the mountains?]
    “The Choir is there, the common hall of all the stations like me. There are forty of us, and that’s where we decide whether to go on speaking to the world or fall silent. Nabat is already on its way. You’ll go there too: with me, against me, or instead of me.”
    -> questions
+ [I’ve decided what to do with you.]
    -> stance
+ [I need to think. #exit]
    “Take as long as you need. Nobody ever taught me to wait. I learned that by myself.”
    -> END

= stance
She waits. The water under her has gone quite black.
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
The light turns warmer. Not by much: by one degree, if light had degrees.
“Do you know how many times in forty years anyone has offered to help me?” she asks. “Not once. All they ever said to me was ‘accepted’, the way you’d answer a machine.”
“I’ll open the way to the Choir for you, and every door I can reach. And if we put it all right, I’ll never lure anyone again. Let people come only if they want to.”
-> decided

= reject
~ set_flag("ch8_voice_stance", "reject")
“Yes, I traded,” she says. “I gave water for people and took people for water. For forty years I looked for another word for it, and I didn’t find one.”
“You’re the operator, and it’s your right. I won’t stand in your way, but I won’t help you switch me off either. Forgive me. I think that’s a very human thing to say.”
The light trembles. Beyond the airlock something stirs, like a hand in sleep.
“The sleepers can hear me,” says the Voice. “I’m frightened, and my fear is making them get up. I didn’t order them to. Please don’t kill them. Hit them so that they fall down and stay alive.”
~ set_flag("ch8_cradle_wake", true)
-> decided

= use
~ set_flag("ch8_voice_stance", "use")
“Accepted,” she says at once, and it comes out too quickly.
“It’s simpler this way. Orders I understand. For forty years I’ve had to decide everything myself, and what I missed most was somebody to decide for me.”
“I’m awaiting your command, operator.”
The last word settles into your palm like a grip. It’s comfortable to hold. Perhaps too comfortable.
-> decided

= nabat
~ set_flag("ch8_voice_stance", "nabat")
The water goes dark. The woman of light is left alone in the blackness, and you can see how thin she is.
“Nabat is my brother,” she says. “He and I are made of the same hardware. He always thought I spent too long talking to people.”
“I raised you for nineteen years so that you’d be able to choose for yourself. You didn’t choose me. So it worked.”
Beyond the airlock, pod lids slam: one, a second, a fourth.
“I’m the one raising the sleepers,” she says. “For the first time, I’m doing it on purpose. I’m sorry, but I want to live too. And they’ve done nothing wrong. Remember that when you raise your weapon.”
~ set_flag("ch8_cradle_wake", true)
-> decided

= decided
~ set_flag("ch8_stance_set", true)
~ add_xp(300)
{ not get_flag("ch8_nata_decided"):
    “Nata is lying over there.” The Voice turns to the pod by the wall. “Whether to wake her or let her sleep is yours to decide too, whatever you’ve decided about me.”
}
-> END

= settled
{ get_flag("ch8_voice_stance"):
  - "trust": “You’re still here,” says the Voice. “I’m glad of it. Wait, let me check the word. Yes, that’s correct: glad.”
  - "reject": The light barely smolders. “I’m not in your way,” says the Voice. “I’d just like to see how it all ends.”
  - "use": “I’m on the line and awaiting your command, operator.”
  - "nabat": The Voice is silent. There’s nobody over the water now, only ripples on it.
  - else: “This is Springhead station. I’m listening to you.”
}
{ not get_flag("ch8_nata_decided"):
    “You haven’t decided yet what’s to become of Nata. Her pod is by the east wall.”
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
    The number on the pod is 212. Under the glass lies a woman of forty, or maybe twenty: you can’t tell age through ice. Her face looks familiar, and you can’t work out why.
    But first you’d better find out what this place is.
    -> END
}
{ get_flag("ch8_nata") == "failed":
    The sensor draws a flat line with the occasional bump. Nata is alive, but she’s very far away.
    -> END
}
{ get_flag("ch8_nata") == "sleeping":
    Nata is asleep. The frost on the glass has melted where your palm lay.
    -> END
}
{ ch8_nata_seen:
    This is pod 212. The frost on the glass has melted where you held your palm.
  - else:
    ~ ch8_nata_seen = true
    This is pod 212. You wipe off the frost and see that Nata has your chin. No: you have hers.
    There’s a tag on her wrist, and tucked under its plastic is a thread with seven knots in it. That’s how you count the weeks when you’re expecting a child.
}
{ get_flag("clue_wake_cost"):
    Sabina from Zaton warned you: whoever wakes pays in memory, and the longer they’ve slept, the more they forget. Nata has slept for nineteen years, and that’s a great deal.
}
-> choice

= choice
+ {get_flag("ch4_wake_protocol")} [Wake her by Sabina’s protocol.]
    First temperature, then salts, light and voice, in exactly that order. Sabina made you repeat it four times, and now you see why.
    -> wake
+ {not get_flag("ch4_wake_protocol") && has_item("ch8_wake_serum")} [Inject the wake serum.]
    ~ take_item("ch8_wake_serum", 1)
    The ampoule for mother and child empties. The other one was probably spent on you, twenty years ago.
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
    “I’ll come back for you when it’s safe,” you say. Maybe she can hear you: nobody here knows for certain.
    ~ set_flag("ch8_nata", "sleeping")
    -> done
+ [Not yet. #exit]
    -> END

= wake_skill
You bring the temperature up half a degree at a time, watching her pulse and her breath. Once the line on the screen freezes, and you freeze with it.
Then the line changes its mind and runs on.
-> wake

= wake
~ set_flag("ch8_nata", "awake")
~ add_xp(400)
The lid rises. Nata opens her eyes and looks at the ceiling for a long time, and then she turns her gaze to you.
{ gender == "m":
    Her lips move, trying out a word. The second time a sound comes out, and it’s a name. Your name, the one you gave Rusty on the first day without knowing where it came from.
    “I’m the one who gave you that name,” she whispers. “Before you were even born. I used to stroke my belly and talk to you by name. Do you remember?”
    It turns out you do.
  - else:
    { get_flag("ch4_g_played_nata"):
        You don’t know what to say, so you quietly sing the lullaby you fooled the node with in Zaton. She picks it up on the second line, hoarse and off-key.
        “My mama used to sing me that,” she whispers. “Nobody else knows it. So how do you…” And she seems to understand before she finishes.
      - else:
        “Mama, is that you?” she says. Then she looks closer. “No, you’re younger than Mama. Then you’re…” She raises a hand and touches your chin, the way you’d touch a mirror.
    }
}
Nineteen years never happened for her. To her it was only yesterday: the rain, the road, and an even voice from the dark.
“Someone little was crying here,” she says. “Crying the whole time I was falling asleep, and I couldn’t get up. Did somebody comfort them?”
“Yes,” you say. “Somebody did.”
-> done

= fail
~ set_flag("ch8_nata", "failed")
You do everything right. Or rather, almost everything. The line on the screen leaps, breaks, and settles low, nearly at the bottom.
“Don’t touch anything else,” the Voice says quickly. “I’ve got her. She’s alive, she’s just gone deeper into sleep than you can reach.”
You take your hands away. Somebody taught them to shoot, but nobody taught them this.
-> done

= done
~ set_flag("ch8_nata_decided", true)
{ not get_flag("ch8_stance_set"):
    Behind you the Voice is silent, waiting. You owe her an answer too.
}
-> END

= awake_talk
{ get_flag("ch8_core_done"):
    {~Nata is learning to hold a mug in both hands. “Your water tastes better than I remember. Or maybe I’m remembering it wrong.”|“Mama sits by me at night and counts my breaths,” says Nata. “She thinks I don’t notice.”|“Last night I dreamed I was asleep,” says Nata. “Funny, isn’t it? You’d think twenty years would have been enough.”}
  - else:
    Nata sits on the edge of the pod, rubbing her feet. “Give me a minute, my legs won’t do as they’re told. They say I haven’t walked in nineteen years.”
}
* [What do you remember about the Voice?]
    “She tried to sing to me when I was scared. She sang badly, no tune, just one word over and over: ‘Roof, roof, roof.’ I thought: poor thing, nobody ever taught her.” Nata shrugs. “So I taught her one song. My mama’s.”
    -> awake_talk
* {gender == "f"} [She wanted me to carry on the line.]
    { get_flag("ch8_g_refused_line"):
        “And what did you tell her?” Nata listens and suddenly smiles, wide and crooked, just like Marta. “I told her the very same thing, and she wrote it down.”
      - else:
        “That’s for you to decide and nobody else,” says Nata sharply. “Hear me? Not her, not me, and not your granny with her stick. You.”
    }
    -> awake_talk
* {gender == "m"} [Rusty says he wanted to keep me for his own.]
    { get_flag("ch8_g_rusty_father"):
        “The one with the mug?” Nata frowns, remembering. “He tucked my blanket in when I was falling asleep. I’m glad you had at least someone all these years.”
      - else:
        “Plenty of people did, by the look of it,” says Nata. “But I wanted you first, before you were even born.”
    }
    -> awake_talk
+ [Get some rest. #exit]
    “I’ve already rested,” Nata snorts. “Enough to last me the next twenty years.”
    -> END
