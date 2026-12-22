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
    {~Oh, it’s you.|Shh, I’m listening.|Hey. Want a listen?}
  - else:
    ~ sanya_met = true
    A skinny teenager sits on a crate, a little black box on a wire pressed to his ear. There’s more desert in his eyes than on the whole map.
    “I’m Sanya. Quiet, it’s coming…”
    He freezes. Then breathes out.
    “It’s not. I can’t do it like he does.”
}
-> hub

= hub
+ {quest_status("side_sanya_runaway") == "none"} [What are you listening to?]
    -> offer
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Don’t go. #check: speech 55]
    { check("speech", 55):
        You talk about Lena, about the Well, about how the Voice isn’t what it claims to be. Sanya is quiet for a long time.
        “…Fine. But if he calls again, I’m going.”
        ~ sanya_persuaded = true
        -> END
      - else:
        “You’re like everyone else. Talking me out of it, and you never even listened.”
        -> hub
    }
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Let me go up the hill. I’ll listen myself, then we decide.]
    “The hill with the mast? That’s where the signal comes in best. Just come back.”
    ~ sanya_escort = true
    -> END
+ {quest_status("side_sanya_runaway") == "active" && not sanya_persuaded && not sanya_escort && not sanya_released && not sanya_reported} [Here’s a radio and some food. Go, but be careful.]
    “Really? You’re not stopping me?”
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
    “Yeah. Go on.”
    -> END

= offer
“I listen to the Voice. Not the radio, not static — the Voice. He calls me by name. Said he knows where Mom is.”
“I’m leaving. Tonight. Nobody’s stopping me.”
+ [Think about the Well. #check: speech 55]
    { check("speech", 55):
        ~ start_quest("side_sanya_runaway")
        ~ sanya_persuaded = true
        “You’re not like the others… Fine. But if he calls again, I won’t hold out.”
        -> END
      - else:
        ~ start_quest("side_sanya_runaway")
        “Don’t tell me it’s dangerous. I’m not a little kid.”
        -> hub
    }
+ [What if I go up the hill and listen?]
    ~ start_quest("side_sanya_runaway")
    ~ sanya_escort = true
    “The hill with the mast. Signal’s strong there. Just come back.”
    -> END
+ [Not my business.]
    “That’s what I’m saying.”
    -> hub

= report
You tell him what you heard. Sanya leans forward.
+ [The truth: the voice repeats a recorded phrase.]
    ~ sanya_truth = true
    ~ sanya_reported = true
    “The same one? Every time?” He goes pale. “But he called me by name.”
    “…So he was saying a name from the recording. Everyone hears their own. Thanks for telling me.”
    -> END
+ [Lie: it’s just static.]
    ~ sanya_truth = false
    ~ sanya_reported = true
    “Just static?” Sanya rubs his nose, let down. “Fine. Maybe I made it up.”
    “But if he calls again, I’ll check.”
    -> END

= aftermath
{ get_flag("side_sanya_runaway_outcome"):
  - "stayed":
    “I stayed. Lena’s teaching me to clean wounds. Says I might turn out useful. Who knows?”
  - "told_truth":
    “I know it’s a recording now. But who switched it on — that’s what I need to find out. Without running off into the wastes.”
  - "told_lie":
    “You said static, but I still hear him. Maybe I’m just seeing things.”
  - else:
    “I’m still here.”
}
-> hub

= rumors
“The Voice talks at night. Nobody hears it but me and Rusty. Rusty keeps quiet.”
“Once he said: 'The bunker waits for those who remember.' What does that mean?”
-> hub
