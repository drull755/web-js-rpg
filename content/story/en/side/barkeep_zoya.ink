// Zoya: owner of the diner. Quests side_zoya_debt and side_zoya_still, the job board, rumors.

VAR zoya_met = false
VAR zoya_debt_paid = false
VAR zoya_debt_haggled = false
VAR zoya_debt_scared = false
VAR zoya_free_drinks = false
VAR zoya_board_asked = false

=== barkeep_zoya ===
# speaker: Zoya
# portrait: barkeep_zoya
{ get_flag("ch7_done"):
    -> ch8_line_zoya ->
}
{ zoya_met:
    {~What’ll it be? Just don’t say “water,” I’ve got enough of that leaking through the roof.|Sit down, don’t hover.|Ah, a regular. So, where’s my money?}
  - else:
    ~ zoya_met = true
    Behind a counter of rusty barrels stands a huge woman with a tattoo on her forearm. Bottles with no labels line the shelf.
    “Zoya. This dump is mine. Drinking? No? Then don’t clutter the place.”
}
-> hub

= hub
+ {quest_status("side_zoya_debt") == "none"} [What’s got you so sour?]
    -> debt_offer
+ {quest_status("side_zoya_debt") == "active"} [How’s the debt?]
    -> debt_status
+ {quest_status("side_zoya_debt") == "completed" && quest_status("side_zoya_still") == "none"} [Debt’s settled. Need anything else?]
    -> still_offer
+ {quest_status("side_zoya_debt") == "active" && quest_status("side_zoya_still") == "none"} [While I deal with the collector, need anything else?]
    -> still_offer
+ {quest_status("side_zoya_still") == "active"} [How’s the moonshine?]
    “Cactus pulp. Three slabs. The flats are an hour’s walk. Or distill it on the spot, if you know how.”
    -> hub
* {get_flag("side_zoya_still_outcome") == "brewed"} [The moonshine’s done. I distilled the pulp right on the flats.]
    Zoya tips a drop from your bottle onto the counter and holds a match to it. It burns blue and steady. She looks at the flame, then at you.
    “Without me. In a field. Out of a bucket, I bet.” She blows the counter out. “Sell me the recipe? No? Then at least don’t show anybody.”
    -> hub
+ {quest_status("side_zoya_debt") == "completed" && get_flag("side_zoya_debt_outcome") != "failed"} [How’s the diner?]
    -> aftermath
+ {not zoya_board_asked} [What’s that job board by the gate?]
    ~ zoya_board_asked = true
    “The board? That’s my board. I write, you read. I post the jobs, and anybody who can be bothered does them.”
    “Trouble is, not everybody can read. Yesterday some guy brought a crate back because it said "do not open" on it.”
    -> hub
+ {zoya_board_asked} [Why have a board at all?]
    “I get a cut of every finished job. Don’t want one — don’t take it, I’m not pushing.”
    -> hub
+ [What’s the word?]
    -> rumors
+ [See you. #exit]
    “Don’t come back with debts.”
    -> END

= debt_offer
“Sour? I owe the Rust a hundred fifty tokens. Their collector’s been sitting here two hours, silent, staring. Worse than a meter.”
“Pay it — thanks. Don’t — thanks anyway for listening. Just don’t try pity on me, I bite.”
+ [I’ll help.]
    ~ start_quest("side_zoya_debt")
    “Seriously? Then listen. Paying for me is the fastest way. But there are others: the collector doesn’t like being argued with.”
    -> hub
+ [Sort it out yourself.]
    “I always do. But sometimes I’d like not to do it alone.”
    -> hub

= debt_status
“The collector’s there. By the window, chewing a black rusk. What are you going to do?”
+ {money() >= 150 && not zoya_debt_paid} [Pay her 150 tokens.]
    ~ take_money(150)
    ~ zoya_debt_paid = true
    Zoya stares at the tokens a long time, then nods.
    “I’ll pay you back. Don’t know when, but I will.”
    -> END
+ {money() >= 60 && not zoya_debt_haggled} [Haggle with the collector. #check: speech 55]
    { check("speech", 55):
        ~ take_money(60)
        ~ zoya_debt_haggled = true
        The collector unexpectedly agrees. Takes sixty tokens and scratches the mark out of his notebook.
        “You’re good. Should’ve brought you along myself.”
        -> END
      - else:
        The collector looks at you like you’re a door. “Hundred fifty. I don’t haggle.”
        -> debt_status
    }
+ {not zoya_debt_scared} [Lean on the collector. #check: melee 50]
    { check("melee", 50):
        ~ zoya_debt_scared = true
        You rest your palm on the grip. The collector looks at the palm, then at you. He finishes his drink, sets down the mug and leaves without looking back.
        “The Rust don’t like that,” says Zoya. “But I do.”
        -> END
      - else:
        The collector laughs in your face. “Kid, I’ve seen your kind.”
        -> debt_status
    }
+ [I’ll deal with his crew on the road.]
    “Two of them guard the road to their camp. If they’re gone, the collector will leave on his own. But the Rust will remember.”
    -> hub
+ [I’ll think about it. #exit]
    “Think faster. He’s starting to fidget.”
    -> END

= still_offer
“Since you asked… I want to make real hard stuff out of cactus. I need pulp, three slabs, from the flats out in the wastes. Bring it — I’ll pour you one.”
+ [I’ll bring it.]
    ~ start_quest("side_zoya_still")
    “Don’t you dare chew it on the way. It’s bitter and it burns.”
    -> hub
+ [Later.]
    “Later it is.”
    -> hub

= aftermath
{ get_flag("side_zoya_debt_outcome"):
  - "paid":
    “Debt’s closed. Your first one’s on the house. Always.”
  - "haggled":
    “You cut the price in half. I’m hiring you as my negotiator.”
  - "scared":
    “The collector left. But the Rust will be back. They always come back.”
  - "beaten":
    “Two down on the road — and no collector at my table. Only now their friends are sharpening knives for you.”
  - else:
    “Business goes on.”
}
-> hub

= rumors
{ shuffle:
  - “Strangers have been coming into the bar lately. Asking about the bunker past the north ridge. One said a pipe from our creek runs there.”
  - “Rusty’s radio whispers at night. The Voice, they say. I heard Sanya talking to it. Creepy. But he pays on time.”
  - “You pay the Rust on time. Or you stop existing. Your pick.”
}
-> hub
