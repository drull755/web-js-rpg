// Sanya: a teenager who listens to the Voice. Quest side_sanya_runaway.

VAR sanya_met = false
VAR sanya_persuaded = false
VAR sanya_escort = false
VAR sanya_released = false
VAR sanya_reported = false
VAR sanya_truth = false
VAR sanya_back = false

=== kid_sanya ===
# speaker: Sanya
# portrait: kid_sanya
{ get_flag("ch7_done"):
    -> ch8_line_sanya ->
}
{ sanya_met:
    {~Oh, it’s you. Sit down here, just don’t talk loud, in case he calls me right now.|Quiet, please, I’m listening. I think something’s about to come through.|Hey. Want to listen to my radio? It’s small, but it picks up better than the grown-ups’ ones do.}
  - else:
    ~ sanya_met = true
    A skinny teenager sits on a crate, a little black box on a wire pressed to his ear. There’s more desert in his eyes than on the whole map.
    “I’m Sanya. Wait, don’t say anything, he’s about to call me again…”
    He freezes. Then breathes out.
    “No, I just imagined it. It was only the wind in the wire.”
}
-> hub

= hub
+ {quest_status("side_sanya_runaway") == "none"} [What are you listening to?]
    -> offer
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Don’t go. #check: speech 55]
    { check("speech", 55):
        You talk about Lena, about the Well, about how the Voice isn’t what it claims to be. Sanya is quiet for a long time.
        “Fine, I’ll stay for now, since you’re asking like that. But if he calls me again, I’m going, and don’t you try to hold me.”
        ~ sanya_persuaded = true
        -> END
      - else:
        “You’re just like everyone else. You keep telling me not to believe him, and you’ve never even listened to him yourself.”
        -> hub
    }
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Let me go up the hill. I’ll listen myself, then we decide.]
    “You’d go up the hill with the mast, really? I’m scared to go there alone, and it’s where the signal comes in best. Have a listen and then come straight to me. Just make sure you come back.”
    ~ sanya_escort = true
    -> END
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Here’s a radio and some food. Go, but be careful.]
    “Really? You’re giving me all this and you won’t even try to stop me? Stopping me is all anybody ever does.”
    He clutches the box to his chest and looks at you like you just handed him the key to the world.
    ~ sanya_released = true
    -> END
+ {quest_status("side_sanya_runaway") == "active" && sanya_back && not sanya_reported} [I’m back from the hill.]
    -> report
+ {quest_status("side_sanya_runaway") == "completed"} [How are you doing?]
    -> aftermath
+ [Tell me about the Voice.]
    -> rumors
+ [See you. #exit]
    “Yeah, bye. I’m going to listen a little longer.”
    -> END

= offer
“I’m listening to the Voice. It’s not the radio and it’s not static, he’s real, and he calls me by my name. He said he knows where my mom is.”
“So I’m going to him tonight, when everybody’s asleep. And nobody’s going to stop me, not even Lena.”
+ [Think about the Well. #check: speech 55]
    { check("speech", 55):
        ~ start_quest("side_sanya_runaway")
        ~ sanya_persuaded = true
        “At least you explain things instead of yelling like the others. Fine, I won’t go tonight. But if he calls me again, I might not be able to help it.”
        -> END
      - else:
        ~ start_quest("side_sanya_runaway")
        “Don’t tell me it’s dangerous out there, I’m not a little kid. I’m going anyway, because that’s where my mom is.”
        -> hub
    }
+ [What if I go up the hill and listen?]
    ~ start_quest("side_sanya_runaway")
    ~ sanya_escort = true
    “Then go to the hill with the mast, the signal’s strongest up there. Listen to him yourself and you’ll see I’m not lying. Just come back, okay?”
    -> END
+ [Not my business.]
    “That’s what I keep telling everybody, that it’s not their business, and they still won’t leave me alone.”
    -> hub

= report
You tell him what you heard. Sanya leans forward.
+ [(Tell the truth) It’s a recording. The same phrase, on a loop.]
    ~ sanya_truth = true
    ~ sanya_reported = true
    “It just says the same thing over and over?” He goes pale. “But he called me by my name. I heard him.”
    “So everybody hears their own name in that noise, if they’re waiting for it hard enough. And I made up the part about Mom, too. Thanks for telling me the truth.”
    -> END
+ [(Lie) It’s just static out there.]
    ~ sanya_truth = false
    ~ sanya_reported = true
    “It was just static up there?” Sanya rubs his nose, let down. “Okay. Maybe I really did make it all up.”
    “But if he calls me one more time, I’ll go and check for myself.”
    -> END

= aftermath
{ get_flag("side_sanya_runaway_outcome"):
  - "stayed":
    “I stayed. Lena’s teaching me to clean wounds now, and she says I might turn out useful. What if she’s right?”
  - "told_truth":
    “I know the Voice is a recording now. But somebody must have switched it on, and I want to find out who. Don’t worry, I’m not running off into the wastes to do it.”
  - "told_lie":
    “You told me it was only static, but at night I still hear him calling me. Maybe something’s broken in my head.”
  - else:
    “I’m still here, I didn’t go anywhere. But I haven’t stopped thinking about him.”
}
-> hub

= rumors
“The Voice talks to me at night, when everybody’s asleep. Rusty and I are the only ones who hear it, but Rusty pretends he doesn’t, and then he gets mad.”
“Once he said, ‘The bunker waits for those who remember.’ I’ve been thinking about it for a week, what it means and what it is you’re supposed to remember. Do you know?”
-> hub
