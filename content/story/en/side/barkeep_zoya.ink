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
    {~“Sit down and tell me what you’re drinking. Just don’t ask for water. For water you go to Marta.”|“Either sit down or move along, but don’t stand there breathing down my neck. I’ve hated that since I was a kid.”|“Ah, one of my regulars. So where’s my money for last time?”}
  - else:
    ~ zoya_met = true
    Behind a counter of rusty barrels stands a huge woman with a tattoo on her forearm. Bottles with no labels line the shelf.
    “I’m Zoya, and this dump is mine, all of it, roaches included. Are you drinking? If you’re not, don’t take up a seat, because somebody else will want it.”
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
    “It isn’t, not until you bring me the pulp. I need three slabs of cactus, and it grows out on the flats, an hour’s walk from here. Or if you know how to run a still, go ahead and distill it right there. I won’t be offended.”
    -> hub
* {get_flag("side_zoya_still_outcome") == "brewed"} [The moonshine’s done. I distilled the pulp right on the flats.]
    Zoya tips a drop from your bottle onto the counter and holds a match to it. It burns blue and steady. She looks at the flame, then at you.
    “So you managed it without me, in the middle of the wastes, and I bet all you had was a rusty bucket.” She blows the counter out. “Will you sell me the recipe? No? Then at least don’t show it to anybody else, or I’ll be out begging.”
    -> hub
+ {quest_status("side_zoya_debt") == "completed" && get_flag("side_zoya_debt_outcome") != "failed"} [How’s the diner?]
    -> aftermath
+ {not zoya_board_asked} [What’s that job board by the gate?]
    ~ zoya_board_asked = true
    “That’s my board. People tell me what work there is, I write it down, you read it, and it gets done by whoever can be bothered.”
    “Trouble is, not everybody around here can read. Yesterday a man brought me a crate with ‘Do not open’ on it in big letters, and he’d already opened it.”
    -> hub
+ {zoya_board_asked} [Why have a board at all?]
    “I get a cut of every job that comes off that board, and that’s what keeps this place afloat. If you don’t want the work, don’t take it. I’m not going to beg anybody.”
    -> hub
+ [What’s the word?]
    -> rumors
+ [See you. #exit]
    “See you. Come back with money or come back with news, just don’t come back with debts.”
    -> END

= debt_offer
“What have I got to be sweet about? I owe the Rust a hundred and fifty tokens, and now their collector’s been sitting in here for two hours, not saying a word, just staring. Even the beer’s going sour from him.”
“If you help me with the debt, I’ll thank you. If you don’t, I’ll still thank you for hearing me out. Just don’t go feeling sorry for me, because that makes me bite.”
+ [I’ll help.]
    ~ start_quest("side_zoya_debt")
    “Are you serious? Then here’s what you can do. The fastest way is to pay him the whole hundred and fifty for me. Or you could haggle him down to less, or scare him so he leaves with nothing.”
    -> hub
+ [Sort it out yourself.]
    “I always sort it out myself, I’m used to it. It’s just that some days, you know, it gets old.”
    -> hub

= debt_status
“There he is by the window, chewing on his rusk, and don’t think he’s planning to pay for that table. So what are you going to do with him?”
+ {money() >= 150 && not zoya_debt_paid} [Pay the 150 tokens for her.]
    ~ take_money(150)
    ~ zoya_debt_paid = true
    Zoya stares at the tokens a long time, then nods.
    “Nobody in my life ever gave me that kind of money just like that. I’ll pay you back, all of it. I don’t know when, but I will, and my word’s good.”
    -> END
+ {money() >= 60 && not zoya_debt_haggled} [Haggle with the collector. #check: speech 55]
    { check("speech", 55):
        ~ take_money(60)
        ~ zoya_debt_haggled = true
        The collector unexpectedly agrees. Takes sixty tokens and scratches the mark out of his notebook.
        “You know how to talk to his kind,” says Zoya. “I should have called you in sooner, before he started counting interest on me.”
        -> END
      - else:
        The collector looks at you like you’re a door. “She owes a hundred and fifty, and a hundred and fifty is what I’m leaving with. They didn’t send me here to haggle.”
        -> debt_status
    }
+ {not zoya_debt_scared} [Lean on the collector. #check: melee 50]
    { check("melee", 50):
        ~ zoya_debt_scared = true
        You rest your palm on the grip. The collector looks at the palm, then at you. He finishes his rusk, gets up and leaves without looking back.
        “The Rust don’t like people scaring their collectors, and they’ll make us pay for it one day,” says Zoya. “But oh, that was good to watch.”
        -> END
      - else:
        The collector laughs in your face. “Take your hand off that, kid. They try to scare me in every other settlement, and here I am, still walking around and still collecting.”
        -> debt_status
    }
+ [I’ll deal with his crew on the road.]
    “There are two of them guarding the road to their camp, and they’re what makes him so brave. If those two are gone, the collector will clear out on his own. But mind you, the Rust will remember who did it.”
    -> hub
+ [I’ll think about it. #exit]
    “Think all you want, just do it fast. He’s starting to fidget in that chair, and when his kind fidgets, I end up fixing furniture.”
    -> END

= still_offer
“Well, since you’re asking, there is one thing. I want to make real hard stuff out of cactus, the way they used to, and I’ve got no pulp. Bring me three slabs from the flats out in the wastes, and the first mug is yours.”
+ [I’ll bring it.]
    ~ start_quest("side_zoya_still")
    “It’s a deal, then. Just don’t you dare chew that pulp on the way. It’s so bitter and it burns so bad your tongue won’t listen to you for a day.”
    -> hub
+ [Later.]
    “Later it is, then. The cactus won’t run off. It hasn’t got any legs.”
    -> hub

= aftermath
{ get_flag("side_zoya_debt_outcome"):
  - "paid":
    “My debt’s paid off, and that collector vanished like the wind took him. From now on your first mug in here is always on the house, and I won’t hear any arguments.”
  - "haggled":
    “You cut my debt by more than half, and the man practically thanked you for it. If you ever think of settling down, I’ll hire you to do my talking.”
  - "scared":
    “The collector hasn’t shown his face since that talk of yours, and it’s a happier room without him. But the Rust will be back for what’s theirs. They always come back.”
  - "beaten":
    “Those two on the road are gone, and the collector ran off as soon as he heard. I sleep better for it, but I doubt you will, because now their friends are sharpening their knives for you.”
  - else:
    “Business goes on. I pour, I wipe, and I listen to other people whine.”
}
-> hub

= rumors
{ shuffle:
  - “Strangers have been coming in here lately, and they all ask about that bunker past the north ridge. One of them even swore there’s a pipe running there from our creek.”
  - “Rusty’s radio whispers at night, and people say it’s that Voice. And the other day I heard Sanya talking to it, all alone in the dark. It gave me the creeps. But the kid always pays for his stew, so I keep my mouth shut.”
  - “Remember one thing about the Rust. Either you pay them on time, or you never pay anybody anything ever again. They haven’t come up with a third way.”
}
-> hub
