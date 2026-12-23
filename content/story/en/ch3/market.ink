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
    A bouncer stops you at Mother Vera’s platform. “Where’s your tag? No tag, no talk. Toll gate’s that way.”
    { get_flag("ch3_toll_fight"):
        -> toll_fine
    }
    -> END
}
{ get_flag("ch3_vera_fate") == "exiled":
    The platform is empty. The chair is there; the cup on its arm is still warm. Mother Vera is sitting on her bundles by the exit, waiting for a cart. “I lost, so I’m leaving. It’s business, dear. Don’t look at me like that.”
    -> END
}
{ get_flag("ch3_dam_storm") && get_flag("ch3_way") == 0:
    Mother Vera is winding up her knitting. The Dam’s siren howls over the market. “Too late to haggle, dear. Now it’s my Craneman or you. I won’t wish you luck: it would be insincere.”
    -> END
}
{ get_flag("ch3_vera_met"):
    {~Mother Vera smiles at you the way people smile at good merchandise. “Have a seat.”|“Tea? It’s real. Almost everything here is real, if you don’t ask where it’s from.”}
  - else:
    ~ set_flag("ch3_vera_met", true)
    ~ set_flag("reveal_ch3_pens", true)
    ~ set_flag("reveal_ch3_dam_hall", true)
    A stout woman sits knitting on a platform made of car doors. All around her people yell, haggle and fix things with sledgehammers, and next to her it’s quiet. She’s never raised her voice, because she’s never had to.
    “Mother Vera. And you’re the one who went into the Broadcast Center. The whole Belt is buzzing. What are you trading, dear?”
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
    “The souvenir from the Dam?” The needles don’t miss a stitch. “Pretty thing. Somebody asks for it every year. So it’s worth more than I thought yesterday.”
    “There’s the Auction. Whoever convinces me they’ll make more on it than I would takes it home. The entry token is fifty. {g("Men are fond of the ring, too", "The women here tend to do better at haggling")}.”
    ~ set_flag("ch3_vera_asked", true)
    -> hub
+ {get_flag("ch3_vera_asked") && not has_item("ch3_auction_token") && get_flag("ch3_way") == 0 && money() >= 50} [Buy an Auction token for fifty.]
    ~ take_money(50)
    ~ give_item("ch3_auction_token", 1)
    “There, you’ve invested already. I like people who invest.”
    -> hub
+ {has_item("ch3_auction_token") && get_flag("ch3_way") == 0} [I’m ready for the Auction.]
    -> auction
* {get_flag("ch3_letter_forged") && get_flag("ch3_way") == 0} [Look who your Gus has been writing to. #check: speech 65]
    -> frame
* {get_flag("clue_barge_marks")} [There are people in your collars lying under the Broadcast Center.]
    “Four,” Vera says at once. “The tunnel caved in that time. I remember. I remember all of them, dear, that’s what my job is.” The needles click. “A loss.”
    -> hub
* {get_flag("ch2_record") == "broadcast"} [Did you hear the recording?]
    “The whole market did. Nobody traded for half an hour, can you imagine? Half an hour.” She shakes her head. “And then someone asked how much receivers were going for.”
    -> hub
+ {get_flag("ch3_ledger_read") || get_flag("ch3_tamara_met")} [Let’s talk about the pens.]
    -> pens
+ [I’ll be going. #exit]
    “Don’t get lost. Lost things get found quickly here.”
    -> END

// Поссорились со Шлагбаумом, а драться не хочется: штраф вместо пошлины.
= toll_fine
He takes a closer look. “Oh, you’re the one who sent Splinter under his table. Three hundred, call it a fine, and the boys go home. Haven’t got it? There’s a drain under the fence, out in the Scrap Sea. Scraping your ribs on it is free.”
+ {money() >= 300} [Three hundred. No hard feelings.]
    ~ take_money(300)
    ~ set_flag("ch3_toll_fight", false)
    ~ set_flag("ch3_rust_hostile", false)
    ~ set_flag("ch3_toll_paid", true)
    ~ ch3_pass()
    The bouncer hangs a tin tag round your neck and whistles towards the toll gate. “Hard feelings are priced separately. Go on. Mother Vera doesn’t like waiting.”
    -> END
+ [Later. #exit]
    -> END

= auction
The Auction draws half the market. There’s one rule: talk while Mother Vera knits. When she stops, either you’ve won or you’ve bored her.
{ get_flag("act1_kos_favor") && not get_flag("act1_kos_threatened"):
    From the crowd Kos loudly tells his neighbor that “with a partner like that he’d put money in himself.” The neighbor nods. The neighbor is on the payroll.
}
{ get_flag("act1_kos_threatened"):
    From the crowd Kos lazily raises the price every time you open your mouth.
}
* [The key opens nodes. Nodes are water. I’ll open them, you’ll sell it. #check: speech {ch3_deal_thr()} #lock]
    The needles stop.
    “Water,” Vera repeats. “Not parts. Water.” She looks at you without a smile, and that seems to be the highest praise there is.
    -> won
* {money() >= ch3_deal_price()} [Put down {ch3_deal_price()} tokens and show your figures. #check: barter {ch3_deal_thr()} #lock]
    ~ take_money(ch3_deal_price())
    { get_flag("act1_choice") == "blackmail":
        Marta’s money covers half the bid. Hush money has a lovely ring when you spend it.
    }
    You do the sums out loud: depreciation, risk, share. The market goes quiet. This is how they pray here.
    -> won
+ [Back out.]
    “Quite right. A bad deal is worse than none.” You keep the token.
    -> hub

= won
~ take_item("ch3_auction_token", 1)
~ set_flag("ch3_rust_ally", true)
~ set_flag("ch3_rust_hostile", false)
~ add_rep("rust", 20)
~ ch3_take_key("deal")
The plate lands on the table: metal, teeth, not a speck of rust. At the Hook that’s almost indecent.
{ gender == "f":
    -> heiress
}
-> pens

= heiress
Vera doesn’t take her hand off the plate right away.
“The Hook doesn’t go to sons. A Mother picks a daughter. I never had one of my own, and all I’ve got around me is clerks.” She looks at you over the knitting. “Let me name you my daughter. The Hook at your back is no trinket.”
* [I will.]
    ~ set_flag("ch3_g_vera_daughter", true)
    ~ add_rep("rust", 30)
    The market is silent, then someone bangs a sledge on a rail. Everyone takes it up. That’s what they have for applause.
    “The heiress’s first order of business. A barge is leaving for Zaton, thirty head. Your word and it casts off.”
    -> barge
* [One old woman has already made me an offer like that. No.]
    “So you’re in demand. Enjoy it.” Vera isn’t offended. She’s already redone the math.
    -> pens

= barge
* [The barge stays. A living worker brings in more than thirty cells a year. #check: speech 70 #lock]
    ~ set_flag("ch3_barge_stopped", true)
    ~ add_xp(200)
    Vera’s lips move as she adds it up. It adds up. “Hm. My daughter has a head on her shoulders. Stop the barge.”
    -> pens
+ [Let it go.]
    ~ set_flag("ch3_barge_sent", true)
    A chain clanks below. Thirty people are quieter than you’d think. Vera strokes your hand. “The first time is always like that. After that it’s just numbers.”
    -> pens

= frame
{ check("speech", 65):
    Vera reads the letter twice. She puts her knitting aside, the first time you’ve seen her do it.
    “‘To Keeper Dorn. Barges counted. Awaiting payment.’” She calls for Gus. Gus comes, sees the seal and sits down next to the chair instead of on it. He isn’t guilty, but he looks it: he’s been practicing all his life.
    “You’ll have time to pack,” Vera tells him gently. Then she sets the plate in front of you. “Loyalty gets paid. Here.”
    ~ set_flag("ch3_gus_framed", true)
    ~ add_rep("rust", 5)
    ~ add_rep("order", -15)
    ~ ch3_take_key("frame")
    -> pens
  - else:
    “That’s not his handwriting,” sighs Vera. “Gus misspells ‘payment.’ Every time. It’s how I know a waybill is his.” The letter burns in her ashtray. “Don’t embarrass yourself again.”
    ~ add_rep("rust", -10)
    -> hub
}

= pens
{ get_flag("ch3_pens_decided"):
    { get_flag("ch3_pens_fate"):
      - "remain": “We’ve settled that. What’s been counted stays put.”
      - else: “The pens are empty. Well. I’ll find something to fill the warehouse with. Something quieter.”
    }
    -> END
}
“The pens.” Vera counts stitches. “Thirty head on the books. The Dispenser gives forty power cells a head. It isn’t malice, it’s an exchange rate.”
+ {money() >= 600} [I’m buying them all out. Six hundred.]
    ~ take_money(600)
    -> bought
* {money() >= 300} [Three hundred. You’d still have to feed them until the barge, and half won’t make it. #check: barter 75 #lock]
    ~ take_money(300)
    -> bought
* {get_flag("ch3_way") != 0} [It’s not my business. Leave them there.]
    ~ ch3_pens("remain")
    “Now that’s a grown-up conversation,” says Vera approvingly. Her approval makes you want to wash your hands.
    -> END
+ {get_flag("ch3_way") != 0} [I need to think about it.]
    “Think. The barge runs on schedule.”
    -> END
+ {get_flag("ch3_way") == 0} [Later.]
    -> hub

= bought
~ ch3_pens("bought")
Vera writes out a receipt. A real one, with a number: “People, 30 pcs., paid.”
“They’re yours now. What will you do with them?” “Let them go.” She looks at you with genuine pity: what a way to treat an asset.
-> END

= after
{ get_flag("ch3_rust_ally"):
    “Partner. The pump barges are moored and waiting. If you need them, say Mother sent you.”
  - else:
    “The plate’s gone, and here you are. So I’ll sell you something else.”
}
-> END

// ── Гусь ────────────────────────────────────────────────────────────

=== ch3_dockmaster_gus ===
# speaker: Gus
# portrait: ch3_dockmaster_gus
{ get_flag("ch3_gus_fate") == "exiled":
    Gus is tying his suitcase with a rope. The rope snaps. “To Zaton, to Yakov. At least it’s a swamp. Nobody counts anything in a swamp.”
    -> END
}
{ get_flag("ch3_gus_met"):
    {~Gus flinches, recognizes you, and flinches again.|“I didn’t say anything! Oh, it’s you. Then I still didn’t.”}
  - else:
    ~ set_flag("ch3_gus_met", true)
    A lanky, stooped man with a ledger under his arm backs away until he runs into some crates.
    “Gus. Dockmaster. Records, shipping, nothing personal. If this is about the shortfall, there isn’t one. And if there is, it was before my time.”
}
-> hub

= hub
* {not get_flag("ch3_ledger_read")} [What does the Dam deal in? Show me the ledger. #check: speech 55 #lock]
    “You’re not from Mother, are you? You’re just… having a look.” He shoves the ledger at you like a hot frying pan.
    -> ledger
+ {not get_flag("ch3_ledger_read") && money() >= 80} [Eighty tokens toward your escape.]
    ~ take_money(80)
    “How do you know about…” He hides the money in his boot. It already jingles in there. “Read. Read fast.”
    -> ledger
* {get_flag("ch3_ledger_read")} [Why did you write all this down?]
    “How could I not? If you don’t write them down, it’s as if they never existed.” Gus blinks. “And they did. I wrote down every one. Didn’t ask names, no. But I made a tick.”
    -> hub
* {quest_status("ch3_side_ghost_barge") == "none"} [What’s that barge sticking out of the sand?]
    “The Hope. The very first one. The crew refused to haul. They say the captain kept an honest log. Nobody goes there now: crabs.”
    “If you find the log, don’t show it to me. Or do. I don’t know.”
    ~ start_quest("ch3_side_ghost_barge")
    -> hub
* {get_flag("ch3_barge_log")} [I found the Hope’s log.]
    Gus covers his ears. Then he uncovers one.
    ** [Read it to him.]
        “A woman asked if there’d be a school there. I said there would.” Gus listens standing up, as if to an anthem.
        “Run two: refused. Crew stands with me,” he repeats, just his lips moving. “So you could. Refuse. I didn’t think that ever happened.”
        He opens his own book at the first page and writes the word “Hope” next to the ticks.
    ** [It says the captain refused.]
        “And what happened to him?” You don’t answer. Gus nods. “Right. Replaced. That’s what our books say.”
        “That he refused, our books don’t say. Nobody wrote that down.” He takes out a pencil. “I will.”
    ** [You didn’t want to know. I’ll keep quiet.]
        “Thank you,” says Gus, relieved. And a minute later, to your back: “It’s bad, isn’t it? Well. I thought so.”
    --
    -> hub
+ {gender == "f" && not get_flag("ch3_g_captive_disguise") && get_flag("ch3_way") == 0 && get_flag("ch3_tamara_met") && money() >= 60} [Put me down for the next shipment. Sixty.]
    ~ take_money(60)
    ~ set_flag("ch3_g_captive_disguise", true)
    Gus looks at you, at the tokens, at you again. “You? In there? Of your own free will?” He makes a tick. His hand shakes and the tick comes out crooked.
    “Women’s pen, evening lot. They hardly guard the women. They say women don’t riot.” For the first time there’s something like hope in his voice.
    -> END
+ [I’ll be going. #exit]
    “I was never here,” he says, at his own desk.
    -> END

= ledger
-> ledger_text ->
-> hub

= ledger_alone
-> ledger_text ->
-> END

= ledger_text
~ ch3_read_ledger()
The lines are even, forty years on end; only the handwriting changes. “Barge to Zaton: 30 head. Received: power cells 1200, filters 40.” “Barge to Zaton: 28 head.” “31 head.”
Power cells. Gray ones, engraved. Marta buys them from Kos, two a season, “for the pump.”
Below, in old ink: “Catcher R.: 31 head. Special delivery: cargo ‘213’, NOT A HEAD, RETURN TRIP, THE WELL.”
Return trip. Everyone was going there. One piece of cargo was coming back.
{ get_flag("clue_rusty_radio"):
    Catcher R. The man who found you by the old tower and smashed your receiver. The old man who brews tea and looks past you.
}
->->

=== ch3_hm_ledger_box ===
# speaker: Dockmaster’s desk
# portrait: ch3_hook_market
{ get_flag("ch3_way") != 0 || get_flag("ch3_letter_forged"):
    The dockmaster’s desk. Ink, pens, a dried-out sandwich. Nothing else of use.
    ~ set_flag("poiDone:ch3_hook_market:ch3_hm_ledger_box", true)
    -> END
}
A locked desk made from a harbor safe. Chalked on the lid: “DO NOT TOUCH! (please).” Nearby are ink and samples of Gus’s handwriting: the whole wall is papered with waybills.
* {not get_flag("ch3_ledger_read")} [Pick the lock. #check: lockpick 55 #lock]
    The lock yields to “please.” Inside is a ledger wrapped in oilcloth.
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
    {~“The Hook is the Well, only honest,” says Kos, counting somebody else’s hex nuts.|“Talk. The walls here don’t have ears. Somebody sold them.”}
  - else:
    ~ set_flag("ch3_kos_met", true)
    { get_flag("act1_kos_threatened"):
        Kos stands between two wide men and smiles for all three. “Remember my counter? It remembers you. We keep our debts on the inside of our skulls, I did warn you.”
      - else:
        Kos stands behind someone else’s counter as if it were his own. “Look who it is. I’m here on business, just business. I sell at the Well, I buy at the Hook. You see how the chain works?”
    }
}
-> hub

= hub
* {get_flag("act1_kos_threatened") && quest_status("ch3_side_kos_due") == "none"} [What do you want?]
    “Me? Justice. The boys want some exercise, though. They’re waiting for you in the Scrap Sea. You don’t have to go, of course. Then they’ll come to you.”
    ~ set_flag("reveal_ch3_scrap_sea", true)
    ~ start_quest("ch3_side_kos_due")
    ~ set_flag("ch3_kos_ambush", true)
    -> hub
* {quest_status("ch3_side_kos_due") == "active" && get_flag("act1_kos_threatened")} [You’re in one piece, and Vera knows my name now. Peace is cheaper. #check: speech 65 #lock]
    Kos looks at you for a while, then nods to the wide men. They’re disappointed.
    “Logistics,” he sighs. “Cheaper is cheaper. We’re even.”
    ~ set_flag("ch3_kos_ambush", false)
    ~ set_flag("ch3_kos_settled", true)
    -> hub
* {get_flag("ch3_kos_ambush_down")} [Your boys in the Scrap Sea got what they were waiting for.]
    Kos looks around. The wide men aren’t there, and he seems to notice it for the first time.
    “Got it, did they.” He moves a hex nut from one pile to the other. “I told them exercise, not a lie-down. See the difference? They didn’t.”
    “There was one counter. There were more of them. By my books you don’t owe me anything now.” He isn’t smiling. “And don’t drop by for a while. I’ve got to explain to someone why he’s not coming back.”
    -> hub
* {get_flag("act1_kos_favor") && not get_flag("act1_kos_threatened") && quest_status("ch3_side_kos_due") == "none"} [You mentioned a favor.]
    Kos stops smiling, and without the smile his face is ordinary and tired.
    “My sister. In the pens. Rita. They grabbed her on the road with everyone else, and they’ve got a rule: no returns. Not even for me. Especially not for me.” He nudges a nut with his fingernail. “Get her out. And we’re square. And I’ll owe you on top.”
    ~ set_flag("reveal_ch3_pens", true)
    ~ start_quest("ch3_side_kos_due")
    -> hub
* {get_flag("ch3_ledger_read")} [Marta’s batteries are payment for people.]
    “I buy them at the warehouse,” says Kos. “The warehouse gets them somewhere. Where, I didn’t ask. I told you that back at the Well: I don’t ask.”
    { quest_status("ch3_side_kos_due") != "none" && get_flag("act1_kos_favor"):
        He goes quiet, then adds: “And now I’ve had to ask.”
    }
    -> hub
+ [See you. #exit]
    -> END

// ── Клёпка, оружейная лавка ─────────────────────────────────────────

=== ch3_hook_trader ===
# speaker: Rivet
# portrait: ch3_hook_trader
{~A broad-shouldered trader wipes down a barrel with somebody’s shirt. “It all shoots. What doesn’t shoot is heavy, so you can hit people with it.”|“I pay well for filters. At the Hook a filter is money, and tokens are just small change.”}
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
    A board with your name on it hangs over the ring. No spelling mistakes. At the Hook that’s an honor.
    ~ set_flag("poiDone:ch3_hook_market:ch3_hm_pit", true)
    -> END
}
{ gender == "f":
    A ring of tires; inside, two men are stomping on each other to a count. The ringmaster spreads his hands: “It’s the custom. Men argue here, women decide over there.” He nods at Mother Vera’s platform.
    -> END
}
{ get_flag("ch3_way") != 0:
    The ring is empty. You already have the key, and there’s nothing left to fight for.
    -> END
}
A ring of tires. A one-eared ringmaster jabs a finger at the board: “Fist auction! Three fights in a row, no iron, no armor. Last all three and ask Mother for anything. The key from the Dam? The moon, if you like.”
+ [Step into the ring.]
    { get_flag("ch3_pit_lost"):
        “Second go is fifty tokens. For the cleaning.”
        -> again
    }
    -> round1
* {money() >= 200} [Bet two hundred on yourself and cut a deal with the bookie. #check: speech 60 #lock]
    ~ take_money(200)
    The bookie scowls as he listens, then brightens. You take the first fight, go down beautifully in the second, and the odds collapse. The third man, forewarned, is knocked over by a draft.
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
    “Hurts more without a warm-up,” the ringmaster warns. He’s right.
    ~ hurt(10)
    -> round1
+ [Another time. #exit]
    -> END

= round1
First up is a docker they call Bale. Big, slow, polite. “No hard feelings,” he says, and swings.
+ [Take the punches and hit back. #check: end 6]
    { check("end", 6):
        Bale tires first. He sits down on a tire and gives you a thumbs-up.
        -> round2
    }
    ~ hurt(8)
    You take a punch. Then another. The ground comes up on its own. But Bale is spent and drops beside you, one count later. The judge allows it.
    -> round2
+ [Work with your fists. #check: melee 45]
    { check("melee", 45):
        Three short ones, and Bale lies down respectfully.
        -> round2
    }
    ~ hurt(8)
    He’s better with his fists. But he’s also drunk: he trips over a tire, goes down and decides to stay there.
    -> round2

= round2
Second is Awl: thin, quick, broken nose. He smiles, and there aren’t many teeth in it.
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
        Awl is light. He flies a long way. The crowd is pleased.
        -> round3
    }
    -> lost

= round3
The third comes out to a roar. Vera’s champion, Sledge. He’s left the sledge by the ropes. With arms like his, it makes little difference.
+ [Hit first and don’t stop. #check: melee 65]
    { check("melee", 65):
        -> knockout
    }
    -> lost
+ [Wear him down: he’s heavy and the night is long. #check: end 7]
    { check("end", 7):
        In the twelfth minute Sledge drops his hands to take a breath. One breath is enough.
        -> knockout
    }
    -> lost
+ [Read him: he’s favoring his left knee. #check: per 7]
    { check("per", 7):
        The left knee buckles at a light shove. An old injury; he fell off a crane.
        -> knockout
    }
    -> lost

= lost
~ hurt(20)
~ set_flag("ch3_pit_lost", true)
Sky, boards, the one-eared ringmaster counting to ten without losing his place. “Alive. Good man. Come again.”
-> END

= knockout
~ hurt(10)
Sledge goes down neatly, like a wardrobe. The market is silent for a breath and then explodes. He gets up, wipes off the blood and hands you his own sledgehammer. Somebody is already scratching your name into the handle.
~ give_item("ch3_sledge", 1)
-> champion

= champion
~ set_flag("ch3_g_pit_champion", true)
~ set_flag("ch3_pit_done", true)
~ set_flag("poiDone:ch3_hook_market:ch3_hm_pit", true)
~ add_rep("rust", 15)
~ ch3_take_key("pit")
Mother Vera comes down from the platform herself, for the third time in ten years, they say, and lays the plate in your battered palm. “Won fair and square. That’s a rarity these days.”
The bouncers in the aisle step aside. And nod.
-> END

// ── Гонка кранов ────────────────────────────────────────────────────

=== ch3_hm_race ===
# speaker: Crane Race
# portrait: ch3_hook_market
{ get_flag("ch3_race_over"):
    The loaders are cooling off. Someone is already painting them for next season.
    ~ set_flag("poiDone:ch3_hook_market:ch3_hm_race", true)
    -> END
}
{ quest_status("ch3_side_crane_race") == "none":
    ~ start_quest("ch3_side_crane_race")
}
Two harbor loaders roar at the line. The Beauty is rusty, but mean. The Widow is painted and holds the record. Bets up to two hundred, pays double.
-> prep

= prep
* {not get_flag("ch3_race_rigged")} [Tune up the Beauty while her mechanic is drinking. #check: repair 55 #lock]
    ~ set_flag("ch3_race_rigged", true)
    Two turns of the wrench and the Beauty starts to purr. From a loader, that’s a frightening sound.
    -> prep
* {not get_flag("ch3_race_rigged")} [Slip some sand into the Widow’s tank. #check: stealth 50]
    { check("stealth", 50):
        ~ set_flag("ch3_race_rigged", true)
        A handful of sand. Out in the Belt nobody would call that evidence.
      - else:
        “Hey! What’re you doing by the tank?” You have to feign a love of machinery. It costs you a bruise.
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
