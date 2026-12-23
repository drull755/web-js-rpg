// Глава 3. Крюк: Мать Вера (торг, подлог, наследница), Гусь и книга поставок (поворот 3а), Кос,
// торговка Клёпка, ринг (путь pit, только герой), гонка кранов.

// Ключ-частота получена путём way. Судьба Веры и Гуся — здесь же, чтобы не расходилась.
=== function ch3_take_key(way) ===
{ not has_item("ch3_choir_key"):
    ~ give_item("ch3_choir_key", 1)
}
~ set_flag("ch3_way", way)
~ set_flag("ch3_vera_fate", "ruling")
{ way == "theft" || way == "frame":
    ~ set_flag("ch3_gus_fate", "exiled")
  - else:
    ~ set_flag("ch3_gus_fate", "home")
}
~ add_xp(500)
~ set_flag("ch3_way_" + way, true)

// Судьба загонов решена.
=== function ch3_pens(fate) ===
~ set_flag("ch3_pens_fate", fate)
{ fate != "remain":
    ~ add_rep("settlers", 10)
    ~ set_flag("ch3_pens_open", true)
}
~ set_flag("ch3_pens_decided", true)

=== function ch3_deal_thr() ===
~ temp cut = 0
{ get_flag("act1_kos_favor"):
    ~ cut = cut + 15
}
{ get_flag("act1_kos_threatened"):
    ~ cut = cut - 15
}
~ return 70 - cut

=== function ch3_deal_price() ===
{ get_flag("act1_choice") == "blackmail":
    ~ return 150
}
~ return 300

// Запись с книгой прочитана: улики поворота 3а.
=== function ch3_read_ledger() ===
~ set_flag("clue_rusty_ledger", true)
~ set_flag("clue_zaton_barges", true)
~ set_flag("reveal_ch3_pens", true)
~ set_flag("reveal_ch3_dam_hall", true)
{ not has_item("ch3_ledger"):
    ~ give_item("ch3_ledger", 1)
}
~ set_flag("ch3_ledger_read", true)

=== ch3_mother_vera ===
# speaker: Mother Vera
# portrait: ch3_mother_vera
{ not get_flag("ch3_gate_passed") && not get_flag("ch3_toll_cleared"):
    A bouncer stops you at Mother Vera’s platform. “Where’s your tag? Nobody talks to Mother without one. They hand them out at the Toll Gate, on the way into the Hook: pay the toll there and come back.”
    { get_flag("ch3_toll_fight"):
        -> toll_fine
    }
    -> END
}
{ get_flag("ch3_vera_fate") == "exiled":
    The platform is empty except for the chair, and the cup on its arm is still warm. Mother Vera is sitting on her bundles by the exit, waiting for a cart. “I lost, so I’m leaving. It’s business, dear, and in my place you’d do the same. Don’t look at me like that.”
    -> END
}
{ get_flag("ch3_dam_storm") && get_flag("ch3_way") == 0:
    Mother Vera is winding up her knitting. The Dam’s siren howls over the market. “It’s too late to haggle, dear. The plate’s around my Craneman’s neck now, and only one of you is walking out of that machine hall, him or you. I won’t wish you luck: it would be insincere.”
    -> END
}
{ get_flag("ch3_vera_met"):
    {~Mother Vera smiles at you the way people smile at good merchandise. “Have a seat and tell me what brings you here. I don’t charge for conversation.”|“Would you like some tea? It’s the real thing, not swept up off the floor. Almost everything here is real, if you don’t ask where it came from.”}
  - else:
    ~ set_flag("ch3_vera_met", true)
    ~ set_flag("reveal_ch3_pens", true)
    ~ set_flag("reveal_ch3_dam_hall", true)
    A stout woman sits knitting on a platform made of car doors. All around her people yell, haggle and fix things with sledgehammers, and next to her it’s quiet. She’s never raised her voice, because she’s never had to.
    “I’m Mother Vera, and everything you see here is mine to run, the Dam included. And you’re the one who went into the Broadcast Center. The whole Belt is buzzing about you. So tell me, what are you trading, dear?”
}
{ get_flag("ch3_way") != 0 && not get_flag("ch3_pens_decided"):
    -> pens
}
{ get_flag("ch3_done"):
    -> after
}
-> hub

= hub
* [I need the plate from the machine hall. The Choir Key.]
    “The plate from the machine hall?” The needles don’t miss a stitch. “It’s a pretty thing, only nobody at the Hook knows what it’s for. But somebody comes asking for it every year, and now that you’ve come too, I see I was valuing it too low yesterday.”
    “Things like that go through the Auction. Whoever convinces me they’ll make more on the plate than I would takes it home. Buy an entry token from me for fifty, tell me when you’re ready, and we’ll start right here. {g("Men also fight for it in the ring, it’s here at the market", "The women here tend to do better at haggling than the men")}.”
    ~ set_flag("ch3_vera_asked", true)
    -> hub
+ {get_flag("ch3_vera_asked") && not has_item("ch3_auction_token") && get_flag("ch3_way") == 0 && money() >= 50} [Buy an Auction token for fifty.]
    ~ take_money(50)
    ~ give_item("ch3_auction_token", 1)
    “There, now you’ve invested in the business. I like it when people invest, because then they try harder. Tell me when you’re ready for the Auction.”
    -> hub
+ {has_item("ch3_auction_token") && get_flag("ch3_way") == 0} [I’m ready for the Auction.]
    -> auction
* {get_flag("ch3_letter_forged") && get_flag("ch3_way") == 0} [Look who your Gus has been writing to. #check: speech 65]
    -> frame
* {get_flag("clue_barge_marks")} [There are people in your collars lying under the Broadcast Center.]
    “There were four of them,” Vera says at once. “The tunnel came down on their heads, and we couldn’t dig them out in time. I remember every one, dear, because remembering what we lose is my job.” The needles click. “It was a serious loss.”
    -> hub
* {get_flag("ch2_record") == "broadcast"} [Did you hear the recording?]
    “The whole market heard it. For half an hour nobody bought or sold a thing, can you imagine? That doesn’t happen here even in a dust storm.” She shakes her head. “And then someone asked how much receivers were going for now, and everything went back to normal.”
    -> hub
+ {get_flag("ch3_ledger_read") || get_flag("ch3_tamara_met")} [Let’s talk about the pens.]
    -> pens
+ [I’ll be going. #exit]
    “Just don’t get lost on the way. Lost things get found quickly here, but they don’t go back to their owners.”
    -> END

// Поссорились со Шлагбаумом, а драться не хочется: штраф вместо пошлины.
= toll_fine
He takes a closer look. “Oh, so you’re the one who sent Splinter under his table! Pay a fine of three hundred tokens, and the boys at the Toll Gate will leave you alone. If you haven’t got three hundred, there’s a drain under our fence, out in the Scrap Sea. It’ll get you into the Hook for free, it just takes some skin off your ribs.”
+ {money() >= 300} [Three hundred. No hard feelings.]
    ~ take_money(300)
    ~ set_flag("ch3_toll_fight", false)
    ~ set_flag("ch3_rust_hostile", false)
    ~ set_flag("ch3_toll_paid", true)
    ~ ch3_pass()
    The bouncer hangs a tin tag around your neck and whistles toward the Toll Gate to call the boys off. “Hard feelings are priced separately, and this matter’s closed. Go on, Mother Vera doesn’t like waiting.”
    -> END
+ [Later. #exit]
    -> END

= auction
Half the market comes running for the Auction. There’s one rule: talk while Mother Vera knits. When she stops, either you’ve won or you’ve bored her.
{ get_flag("act1_kos_favor") && not get_flag("act1_kos_threatened"):
    From the crowd Kos loudly tells his neighbor: “With a partner like that, I’d put my own money in without thinking twice!” The neighbor nods, because Kos is paying him to.
}
{ get_flag("act1_kos_threatened"):
    From the crowd Kos lazily raises the price every time you open your mouth. He hasn’t forgotten your threats, and Mother Vera will be harder to convince.
}
* [The key opens nodes. Nodes are water. I’ll open them, you’ll sell it. #check: speech {ch3_deal_thr()} #lock]
    The needles stop, and the market freezes along with them.
    “So, water,” Vera repeats. “I’ve been selling iron all my life, and you’re offering me the one thing nobody can go three days without.” She looks at you without a smile, and that seems to be the highest praise there is.
    -> won
* {money() >= ch3_deal_price()} [Put down {ch3_deal_price()} tokens and show your figures. #check: barter {ch3_deal_thr()} #lock]
    ~ take_money(ch3_deal_price())
    { get_flag("act1_choice") == "blackmail":
        Marta’s money covers half the bid. Hush money has a lovely ring when you spend it.
    }
    You do the sums out loud: what the plate is worth, what you’re risking, and what share goes to the Hook. The market falls respectfully silent. This is how they pray here.
    -> won
+ [Back out.]
    “Quite right. A bad deal is worse than none, and you’re not ready for this one yet. Keep the token, and come back when you’ve worked out how to convince me.”
    -> hub

= won
~ take_item("ch3_auction_token", 1)
~ set_flag("ch3_rust_ally", true)
~ set_flag("ch3_rust_hostile", false)
~ add_rep("rust", 20)
~ ch3_take_key("deal")
The plate lands on the table: clean metal, even teeth and not a speck of rust. At the Hook that’s almost indecent.
{ gender == "f":
    -> heiress
}
-> pens

= heiress
Vera doesn’t take her hand off the plate right away.
“The Hook doesn’t go to sons: a Mother picks her own daughter. I never had one, and all I’ve got around me is clerks I wouldn’t trust with more than a warehouse.” She looks at you over the knitting. “I want to name you my daughter. Think about it: having the whole Hook at your back is no trinket.”
* [I will.]
    ~ set_flag("ch3_g_vera_daughter", true)
    ~ add_rep("rust", 30)
    The market is silent, then someone bangs a sledge on a rail, and everyone else takes it up. That’s how they applaud here.
    “Then here’s the heiress’s first order of business. A barge is leaving for Zaton with thirty head from the pens on board. It doesn’t cast off without a word from the boss, and today that word is yours.”
    -> barge
* [One old woman has already made me an offer like that. No.]
    “So you’re in demand with old women. Enjoy it while they’re still asking.” Vera isn’t offended: she’s already redone the math without you in it.
    -> pens

= barge
* [The barge stays. A living worker brings in more than forty cells a year. #check: speech 70 #lock]
    ~ set_flag("ch3_barge_stopped", true)
    ~ add_xp(200)
    Vera’s lips move as she adds it up, and it comes out right. “Hm, it really does pay better. My daughter has a head on her shoulders. Hey, down there! The barge isn’t going anywhere, the people stay.”
    -> pens
+ [Let it go.]
    ~ set_flag("ch3_barge_sent", true)
    A chain clanks below, and the barge pulls away. Thirty people are quieter than you’d think. Vera strokes your hand. “The first time is always this hard. Then you get used to it, and after that it’s just numbers.”
    -> pens

= frame
{ check("speech", 65):
    Vera reads the letter twice and puts her knitting aside, the first time you’ve seen her do it.
    “‘To Keeper Dorn. Barges counted. Awaiting payment.’ So my own dockmaster is selling my secrets to the Order.” She calls for Gus. He comes, sees the Order’s seal and sits down next to the chair instead of on it. He isn’t guilty, but he looks it: he’s been practicing all his life.
    “You’ll have time to pack, but I want you out of the Hook by evening,” Vera tells him gently. Then she sets the plate in front of you. “And loyalty gets paid here. This is what you came for, so take it.”
    ~ set_flag("ch3_gus_framed", true)
    ~ add_rep("rust", 5)
    ~ add_rep("order", -15)
    ~ ch3_take_key("frame")
    -> pens
  - else:
    “He didn’t write this,” sighs Vera. “Gus misspells ‘payment’ every single time, it’s how I know a waybill is his. And here it’s spelled right.” The letter burns up in her ashtray. “Don’t embarrass yourself like that again. I won’t forgive it twice.”
    ~ add_rep("rust", -10)
    -> hub
}

= pens
{ get_flag("ch3_pens_decided"):
    { get_flag("ch3_pens_fate"):
      - "remain": “You and I have already settled the pens: the people stay where they’ve been counted. I don’t like counting twice.”
      - else: “The pens are empty now, and there won’t be any more people in them. Well, a warehouse shouldn’t stand idle. I’ll find something to fill it with. Something quieter.”
    }
    -> END
}
“The pens, then.” Vera counts stitches. “There are thirty head in there right now, all of them on my books. The Dispenser at the Dam gives forty power cells for each one, and the whole Hook lives off those. It isn’t malice, dear, it’s an exchange rate. Give me six hundred tokens and you can take them all.”
+ {money() >= 600} [I’m buying them all out. Six hundred.]
    ~ take_money(600)
    -> bought
* {money() >= 300} [Three hundred. You’d still have to feed them until the barge, and half won’t make it. #check: barter 75 #lock]
    ~ take_money(300)
    -> bought
* {get_flag("ch3_way") != 0} [It’s not my business. Leave them there.]
    ~ ch3_pens("remain")
    “Now that’s a grown-up conversation,” says Vera approvingly. “Everybody minds their own business, and nobody loses any sleep.” Her approval makes you want to wash your hands.
    -> END
+ {get_flag("ch3_way") != 0} [I need to think about it.]
    “Think it over, I won’t rush you. But the barge to Zaton runs on schedule, and it won’t wait for you.”
    -> END
+ {get_flag("ch3_way") == 0} [Later.]
    -> hub

= bought
~ ch3_pens("bought")
Vera writes out a receipt, a perfectly real one, with a number: “People, 30 pcs., paid.”
“They’ll open the pens now, and the people are yours. So what will you do with them?” “Let them go.” She looks at you with genuine pity: what a way to treat an asset! “Then go to the pens and tell Tamara, the one in charge of them. They won’t believe it from me, but she’ll talk to you. She’s a sharp woman, and she knows more about the Dam than I’d like.”
-> END

= after
{ get_flag("ch3_rust_ally"):
    “Good to see you, partner. My pump barges are moored at the water, waiting for work. When you need them, tell the crew Mother sent you, and nobody will ask questions.”
  - else:
    “The plate’s left my hands, and yet here you are again. So you must like it here, and I’ll sell you something else.”
}
-> END

// ── Гусь ────────────────────────────────────────────────────────────

=== ch3_dockmaster_gus ===
# speaker: Gus
# portrait: ch3_dockmaster_gus
{ get_flag("ch3_gus_fate") == "exiled":
    Gus is tying his suitcase with a rope, and the rope snaps. “They’ve thrown me out, so I’m going to Zaton, to Yakov. It may be a swamp, but nobody counts anything in a swamp, and nobody goes looking for someone to blame.”
    -> END
}
{ get_flag("ch3_gus_met"):
    {~Gus flinches, recognizes you, and flinches again. “Please don’t sneak up on me like that. This job’s going to give me a stutter even without your help.”|“I didn’t say anything to anybody! Oh, it’s you. Then I didn’t say anything to you, either.”}
  - else:
    ~ set_flag("ch3_gus_met", true)
    A lanky, stooped man with a ledger under his arm backs away until he runs into some crates.
    “I’m Gus, the dockmaster. I keep the shipping ledger: what came in, what went out, nothing personal. If this is about the shortfall, there isn’t any shortfall. And if there is, it was here before my time.”
}
-> hub

= hub
* {not get_flag("ch3_ledger_read")} [What does the Dam deal in? Show me the ledger. #check: speech 55 #lock]
    “You’re not from Mother Vera, are you? You’re just… having a look, and you won’t tell anyone.” He shoves the ledger at you like a hot frying pan. “Just don’t fold the pages.”
    -> ledger
+ {not get_flag("ch3_ledger_read") && money() >= 80} [Eighty tokens toward your escape.]
    ~ take_money(80)
    “How do you know about my escape?” He hides the money in his boot, where something already jingles. “All right, here’s the ledger, it has every shipment the Dam ever made. Read it, but read fast, while nobody’s looking.”
    -> ledger
* {get_flag("ch3_ledger_read")} [Why did you write all this down?]
    “How could I not? If you don’t write them down, it’s as if those people never existed at all.” Gus blinks. “And they did. I never asked their names, I won’t lie to you, I was scared to. But I made a tick in the book for every one of them.”
    -> hub
* {quest_status("ch3_side_ghost_barge") == "none"} [What’s that barge sticking out of the sand?]
    “That’s the Hope, the very first barge that ever went to Zaton. Her crew refused to haul people. They say the captain kept an honest log, and it’s still lying in the wheelhouse. But nobody goes there now, because crabs have moved into the hull.”
    “If you find the log, don’t show it to me. Or no, maybe you’d better. I don’t know which scares me more.”
    ~ start_quest("ch3_side_ghost_barge")
    -> hub
* {get_flag("ch3_barge_log")} [I found the Hope’s log.]
    Gus claps his hands over his ears. Then, after all, he uncovers one.
    ** [Read it to him.]
        “A woman asked me if there’d be a school there, and I said there would.” Gus listens standing up, as if to an anthem.
        “‘I refused to take them, and my crew stands with me,’” he repeats, just his lips moving. “So you could refuse. All these years I thought that never happened, and that nobody had any choice.”
        He opens his own book at the first page and writes the word “Hope” next to the ticks.
    ** [It says the captain refused.]
        “And what happened to him after that?” You don’t answer, and Gus nods. “Right, they replaced him. That’s what our ledger says: ‘captain replaced,’ and not a word more.”
        “But that he refused, nobody ever wrote down.” He takes out a pencil and opens the ledger. “So I’m going to.”
    ** [You didn’t want to know. I’ll keep quiet.]
        “Thank you, I’ll sleep better that way,” says Gus, relieved. And a minute later, to your back: “It ended badly, didn’t it? Well. I thought so.”
    --
    -> hub
+ {gender == "f" && not get_flag("ch3_g_captive_disguise") && get_flag("ch3_way") == 0 && get_flag("ch3_tamara_met") && money() >= 60} [Put me down for the next shipment. Sixty.]
    ~ take_money(60)
    ~ set_flag("ch3_g_captive_disguise", true)
    Gus looks at you, at the tokens, at you again. “You want me to put you in the pens? Of your own free will? They ship people to Zaton from there!” He makes the tick anyway, but his hand shakes and it comes out crooked.
    “You’ll go to the women’s pen with the evening lot. Tamara’s the one in charge there. They hardly guard the women, because everybody says women don’t riot.” For the first time there’s something like hope in his voice.
    -> END
+ [I’ll be going. #exit]
    “If anybody asks, I wasn’t here and we’ve never met,” he says, at his own desk.
    -> END

= ledger
-> ledger_text ->
-> hub

= ledger_alone
-> ledger_text ->
-> END

= ledger_text
~ ch3_read_ledger()
The lines are even, forty years on end; only the handwriting changes. “Barge to Zaton: 30 head. Received from the Dam: power cells 1200, filters 40.” “Barge to Zaton: 28 head.” “Barge to Zaton: 31 head.” The heads are people.
And the power cells are those same gray, engraved batteries that Marta buys from Kos, two a season, “for the pump.”
Below, in old ink: “Catcher R.: 31 head. Special delivery: cargo ‘213’, NOT A HEAD, RETURN TRIP, THE WELL.”
Return trip. Everyone else was being taken there, to Zaton, and only one piece of cargo ever came back.
{ get_flag("clue_rusty_radio"):
    “Catcher R.” You think at once of the man who found you by the old tower and smashed your receiver. The old man who brews tea and looks past you.
}
->->

=== ch3_hm_ledger_box ===
# speaker: Dockmaster’s desk
# portrait: ch3_hook_market
{ get_flag("ch3_way") != 0 || get_flag("ch3_letter_forged"):
    This is the dockmaster’s desk: ink, pens and a dried-out sandwich. There’s nothing else of use here.
    ~ set_flag("poiDone:ch3_hook_market:ch3_hm_ledger_box", true)
    -> END
}
The dockmaster’s desk is made from a harbor safe, and it’s locked. Chalked on the lid: “DO NOT TOUCH! (please).” There’s ink beside it, and the whole wall is papered with waybills, so Gus’s handwriting would be easy to copy.
* {not get_flag("ch3_ledger_read")} [Pick the lock. #check: lockpick 55 #lock]
    The lock gives way as politely as the sign asks. Inside is the shipping ledger, wrapped in oilcloth.
    -> ch3_dockmaster_gus.ledger_alone
* {get_flag("ch2_seal_stolen") || has_item("ch2_order_blank")} [Write a letter to the Order in Gus’s name. #check: speech 60 #lock]
    ~ set_flag("ch3_letter_forged", true)
    ~ set_flag("poiDone:ch3_hook_market:ch3_hm_ledger_box", true)
    “To Keeper Dorn. Barges counted. Awaiting payment.” A genuine Order seal turns a dirty trick into a document. All that’s left is to show it to Mother Vera.
    -> END
+ [Step away. #exit]
    -> END

// ── Кос в Крюке ─────────────────────────────────────────────────────

=== ch3_kos ===
# speaker: Kos
# portrait: broker_kos
{ get_flag("ch3_kos_met"):
    {~“The Hook is the Well, only honest: here they tell you up front you’re going to be cheated,” says Kos, counting somebody else’s hex nuts.|“You can talk freely, nobody’s listening. The walls here used to have ears, but somebody sold them ages ago.”}
  - else:
    ~ set_flag("ch3_kos_met", true)
    { get_flag("act1_kos_threatened"):
        Kos stands between two wide men and smiles for all three. “Remember threatening me at my counter, back at the Well? The counter remembers you, too. We keep our debts on the inside of our skulls, I did warn you.”
      - else:
        Kos stands behind someone else’s counter as if it were his own. “Look who’s turned up in our little backwater! I’m here on business, strictly business. I buy at the Hook, I sell at the Well, and I live on the difference. You see how the chain works?”
    }
}
-> hub

= hub
* {get_flag("act1_kos_threatened") && quest_status("ch3_side_kos_due") == "none"} [What do you want?]
    “Me, personally? I want justice. My boys, though, want some exercise, and they’re waiting for you in the Scrap Sea, the dump on the other side of the fence. You don’t have to go, of course, but then they’ll come to you. Or you could convince me that peace pays better.”
    ~ set_flag("reveal_ch3_scrap_sea", true)
    ~ start_quest("ch3_side_kos_due")
    ~ set_flag("ch3_kos_ambush", true)
    -> hub
* {quest_status("ch3_side_kos_due") == "active" && get_flag("act1_kos_threatened")} [You’re in one piece, and Vera knows my name now. Peace is cheaper. #check: speech 65 #lock]
    Kos looks at you for a while, then nods to the wide men to stand down. They’re disappointed.
    “Logistics,” he sighs. “Sending men out to the dump is expensive, patching them up afterwards costs even more, and peace comes free. Let’s say we’re even, and nobody’s looking for you anymore.”
    ~ set_flag("ch3_kos_ambush", false)
    ~ set_flag("ch3_kos_settled", true)
    -> hub
* {get_flag("ch3_kos_ambush_down")} [Your boys in the Scrap Sea got what they were waiting for.]
    Kos looks around. The wide men aren’t there, and he seems to notice it for the first time.
    “So they got it, did they.” He moves a hex nut from one pile to the other. “I told them to get some exercise, not to lie down for good. See the difference? They didn’t.”
    “You wronged my counter, and I’m the one who paid for it, and I paid in men. By my books you don’t owe me anything now.” He isn’t smiling. “But don’t drop by for a while. I still have to explain to a family why their man isn’t coming home.”
    -> hub
* {get_flag("act1_kos_favor") && not get_flag("act1_kos_threatened") && quest_status("ch3_side_kos_due") == "none"} [You mentioned a favor.]
    Kos stops smiling, and without the smile his face is ordinary and tired.
    “My sister’s in the pens. Her name’s Rita. They grabbed her on the road with everyone else, and the Rust have a rule: nobody gets handed back. Not even to me, and especially not to me, or others would start asking.” He nudges a nut with his fingernail. “Get her out of there. She sticks close to Tamara, the one in charge. Do that and we’re square, and I’ll owe you on top.”
    ~ set_flag("reveal_ch3_pens", true)
    ~ start_quest("ch3_side_kos_due")
    -> hub
* {get_flag("ch3_ledger_read")} [Marta’s batteries are payment for people.]
    “I buy them at the warehouse here,” says Kos. “The warehouse gets them from somewhere, and where exactly, I never asked. I told you that back at the Well: in my trade, one question too many costs more than the goods.”
    { quest_status("ch3_side_kos_due") != "none" && get_flag("act1_kos_favor"):
        He goes quiet, then adds: “And now I’ve had to ask, because Rita’s in there.”
    }
    -> hub
+ [See you. #exit]
    -> END

// ── Клёпка, оружейная лавка ─────────────────────────────────────────

=== ch3_hook_trader ===
# speaker: Rivet
# portrait: ch3_hook_trader
{~A broad-shouldered trader wipes down a barrel with somebody’s shirt. “Everything I sell shoots, I’ve tested it. And whatever doesn’t shoot is heavy, so you can give someone a good whack with it.”|“If you’ve got filters, bring them to me, I pay well. At the Hook a filter is real money, and tokens are just small change for tea.”}
+ [Show me what you’ve got.]
    ~ start_trade("ch3_hook_trader")
    -> END
+ [I’ll be going. #exit]
    -> END

// ── Кулачный торг (только герой) ────────────────────────────────────

=== ch3_hm_pit ===
# speaker: The Ring
# portrait: ch3_hook_market
{ get_flag("ch3_g_pit_champion"):
    A board with your name on it hangs over the ring, and there are no spelling mistakes in it. At the Hook that’s a great honor.
    ~ set_flag("poiDone:ch3_hook_market:ch3_hm_pit", true)
    -> END
}
{ gender == "f":
    In a ring of tires, two men are stomping on each other to a count. The ringmaster spreads his hands: “I can’t let you in, it’s the custom. Men settle their arguments here, with fists, and women do their business over there.” He nods at Mother Vera’s platform.
    -> END
}
{ get_flag("ch3_way") != 0:
    The ring is empty. You already have the key, and there’s nothing left to fight for.
    -> END
}
The ring is made of tires. A one-eared ringmaster jabs a finger at the board: “Fist auction! You fight three bouts in a row, no weapons and no armor. Last all three and you can ask Mother Vera for anything you want. The key from the Dam, or the moon, if you like!”
+ [Step into the ring.]
    { get_flag("ch3_pit_lost"):
        “A second go costs fifty tokens. That’s for the cleaning: we had to change the sand after last time.”
        -> again
    }
    -> round1
* {money() >= 200} [Bet two hundred on yourself and cut a deal with the bookie. #check: speech 60 #lock]
    ~ take_money(200)
    The bookie scowls as he listens, then brightens. You take the first fight, go down beautifully in the second, and the odds on you collapse. The third man has been forewarned, and a draft is enough to knock him over.
    With the winnings you buy the plate from Vera, and the market spends a week arguing whether that was sport.
    ~ give_money(100)
    -> champion
+ [Leave. #exit]
    -> END

= again
+ {money() >= 50} [Here.]
    ~ take_money(50)
    -> round1
+ [Catch your breath and go in free, with no warm-up.]
    “It’ll hurt more without a warm-up, I’m telling you honestly,” says the ringmaster. And he’s right.
    ~ hurt(10)
    -> round1
+ [Another time. #exit]
    -> END

= round1
First up is a docker they call Bale, big, slow and polite. “No hard feelings, all right? It’s just my job,” he says, and swings.
+ [Take the punches and hit back. #check: end 6]
    { check("end", 6):
        Bale tires before you do. He sits down on a tire and gives you a thumbs-up.
        -> round2
    }
    ~ hurt(8)
    You take one punch, then another, and then the ground comes up on its own. But Bale is spent and drops beside you, one count later. The judge gives you the win.
    -> round2
+ [Work with your fists. #check: melee 45]
    { check("melee", 45):
        Three short punches are enough, and Bale lies down respectfully.
        -> round2
    }
    ~ hurt(8)
    He’s better with his fists than you are. But he’s also drunk, so he trips over a tire, goes down and decides to stay there.
    -> round2

= round2
Second comes Awl, thin and quick, with a broken nose. He smiles, and there aren’t many teeth in it.
+ [Don’t stand still. #check: agi 6]
    { check("agi", 6):
        Awl keeps hitting where you just were. The fourth time, there’s a post there.
        -> round3
    }
    -> lost
+ [Catch him coming in. #check: melee 55]
    { check("melee", 55):
        He runs onto your fist himself, with the surprise of a man who’s missed his train.
        -> round3
    }
    -> lost
+ [Grab him and throw him. #check: str 6]
    { check("str", 6):
        Awl is light, and he flies a long way. The crowd is pleased.
        -> round3
    }
    -> lost

= round3
The third comes out to a roar from the crowd. It’s Sledge, Vera’s champion. He’s left his sledgehammer by the ropes, but with arms like his it makes little difference.
+ [Hit first and don’t stop. #check: melee 65]
    { check("melee", 65):
        -> knockout
    }
    -> lost
+ [Wear him down: he’s heavy and the night is long. #check: end 7]
    { check("end", 7):
        In the twelfth minute Sledge drops his hands to take a breath, and that one breath is all you need.
        -> knockout
    }
    -> lost
+ [Read him: he’s favoring his left knee. #check: per 7]
    { check("per", 7):
        The left knee buckles at a light shove: it’s an old injury, from when he fell off a crane.
        -> knockout
    }
    -> lost

= lost
~ hurt(20)
~ set_flag("ch3_pit_lost", true)
Above you there’s sky and boards, and the one-eared ringmaster counting to ten without losing his place. “You’re alive, good man. Have a lie-down, get patched up and come again. The crowd liked you.”
-> END

= knockout
~ hurt(10)
Sledge goes down neatly, like a wardrobe. The market is silent for a breath and then explodes. The champion gets up, wipes off the blood and hands you his own sledgehammer. Somebody is already scratching your name into the handle.
~ give_item("ch3_sledge", 1)
-> champion

= champion
~ set_flag("ch3_g_pit_champion", true)
~ set_flag("ch3_pit_done", true)
~ set_flag("poiDone:ch3_hook_market:ch3_hm_pit", true)
~ add_rep("rust", 15)
~ ch3_take_key("pit")
Mother Vera comes down from the platform herself, for the third time in ten years, they say, and lays the plate in your battered palm. “You won it fair and square, in front of the whole market, so there’s nothing to argue about. Honest customers are a rarity these days.”
The bouncers in the aisle step aside and nod with respect.
-> END

// ── Гонка кранов ────────────────────────────────────────────────────

=== ch3_hm_race ===
# speaker: Crane Race
# portrait: ch3_hook_market
{ get_flag("ch3_race_over"):
    The race is over, and the loaders are cooling off. Someone is already painting them for next season.
    ~ set_flag("poiDone:ch3_hook_market:ch3_hm_race", true)
    -> END
}
{ quest_status("ch3_side_crane_race") == "none":
    ~ start_quest("ch3_side_crane_race")
}
Two harbor loaders roar at the line. The Beauty is rusty but mean, and the Widow is painted and holds the record. They’re taking bets of up to two hundred tokens, on the Beauty only, and a win pays double.
-> prep

= prep
* {not get_flag("ch3_race_rigged")} [Tune up the Beauty while her mechanic is drinking. #check: repair 55 #lock]
    ~ set_flag("ch3_race_rigged", true)
    Two turns of the wrench are enough, and the Beauty starts to purr. From a loader, that’s a frightening sound.
    -> prep
* {not get_flag("ch3_race_rigged")} [Slip some sand into the Widow’s tank. #check: stealth 50]
    { check("stealth", 50):
        ~ set_flag("ch3_race_rigged", true)
        A handful of sand goes into the tank. Out in the Belt nobody would call sand evidence.
      - else:
        “Hey! What are you up to by that tank?” You have to feign a love of machinery, and it costs you a bruise.
        ~ hurt(5)
        ~ add_rep("rust", -5)
    }
    -> prep
+ {money() >= 200} [Two hundred on the Beauty.]
    ~ take_money(200)
    -> race(400)
+ {money() >= 50} [Fifty on the Beauty.]
    ~ take_money(50)
    -> race(100)
+ [Just watch.]
    -> race(0)
+ [Leave. #exit]
    -> END

= race(prize)
~ set_flag("poiDone:ch3_hook_market:ch3_hm_race", true)
{ get_flag("ch3_race_rigged"):
    The Beauty wins by two lengths and doesn’t stop for another forty meters. The fence was old.
    { prize > 0:
        ~ give_money(prize)
        ~ set_flag("ch3_race_won", true)
    }
  - else:
    The Widow comes in first. She always comes in first. Everybody, it turns out, knew that but you.
    { prize > 0:
        ~ set_flag("ch3_race_lost", true)
    }
}
~ set_flag("ch3_race_over", true)
-> END
