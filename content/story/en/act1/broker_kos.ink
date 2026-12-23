// Act 1. Kos: the Rust (rust), "logistics". The keycard route through the Rust: money, haggling, or threats.
// Clue: every season Marta buys power cells from him "for the pump".

VAR kos_met = false
VAR clue_kos_batteries = false  // Marta buys batteries "for the hand pump"
VAR kos_price = 150             // card price; goes up if you push and fail
VAR kos_threatened = false

=== broker_kos ===
# speaker: Kos
# portrait: broker_kos
{ get_flag("ch7_done"):
    -> ch8_line_kos ->
}
{ kos_met:
    {
      - rep("rust") >= 20:
        {~Kos spreads his arms. “There’s my favorite customer! After all the others, of course, but they don’t buy as much.”|“Friends get a fair price from me. Well, almost fair. The really fair one scares even me.”}
      - rep("rust") <= -20:
        {~Kos keeps a hand under the counter. “Talk from right where you’re standing and don’t come any closer. You and I have a history.”|“You did the Rust a bad turn, and we haven’t forgotten it. You owe us an apology, and we take those in tokens.”}
      - else:
        {~“What’ll it be? Kos has everything except a conscience, and in all these years nobody’s ever asked for one.”|Kos counts the nuts on his counter and doesn’t lose track while he talks. “Go on, tell me what you need. I can listen and count at the same time.”}
    }
  - else:
    ~ kos_met = true
    Behind a counter made from a truck hood sits a dry, lean man in a leather jacket gone orange with rust. In front of him: neat little piles of nuts, cartridges and cans, sorted by price.
    “Name’s Kos, and I trade here for the Rust. Let’s get one thing straight from the start: we’re not raiders, we’re logistics. Raiders take things away from people. We only sell what somebody else took. Feel the difference?”
}
-> hub

= hub
* [Where do the Rust do their trading?]
    ~ set_flag("reveal_rust_market", true)
    “At Rust Market, east of here along the old highway. That’s where we keep everything that won’t fit on my counter, plus a few things that would get you thrown out of any decent settlement.”
    “Tell them Kos sent you, and they’ll only cheat you a decent amount, not the way they cheat everybody else.”
    -> hub
* [Who buys batteries from you?]
    -> batteries
+ {quest_status("main_02_bunker") == "active" && not has_item("bunker_keycard") && not get_flag("act1_door_hacked")} [I need the keycard for the Springhead bunker.]
    -> card
* {quest_status("main_01_signal") != "none"} [What do the Rust think of the Voice?]
    “The Rust think that Voice is the best thing to happen to business in years. People follow its signal down our highway, and on the way they need water, ammo and a solid pair of boots, and we’re the ones selling them.”
    “None of them ever come back, that’s true. But their things do turn up at our market now and then. Don’t ask me how they get there. I make a point of not asking myself.”
    -> hub
+ [Show me what you’ve got.]
    ~ start_trade("broker_kos")
    -> END
+ [Take care. #exit]
    “Come back when you’re rich. And if you go broke, come back anyway, because I’ve got something to offer for that too.”
    -> END

= batteries
“My customers’ names are merchandise, same as the nuts and the cartridges. Twenty tokens, and I’ll tell you who’s buying and how many.”
* {money() >= 20} [Pay the twenty.]
    ~ take_money(20)
    -> batteries_tell
* [Come on. You talk for free anyway. #check: speech 45 #lock]
    “Well, I can’t argue with that. This mouth never did have a lock on it.” Kos sighs. “Fine, you get this one free, for your charm.”
    -> batteries_tell
* [Never mind.]
    -> hub

= batteries_tell
~ clue_kos_batteries = true
“Batteries and power cells are rare goods, and not many people buy them. Vik, your radio man, takes the dead ones off me for next to nothing and brings them back to life himself. Thrifty kid.”
“But the fresh ones, heavy and fully charged, go to just one person, and that’s your elder, Marta. She takes two every season and says they’re for the pump in the Well.”
Kos winks. “Thing is, I went and had a look at that pump once, and it’s a hand pump, with a lever. It needs a battery like a fish needs boots. But I don’t argue. The customer’s always right, especially when she pays up front.”
-> hub

= card
“A card for Springhead?” Kos smiles with one corner of his mouth. “I’ve got one. Took it off some poor soul who was following your Voice and didn’t quite make it. It didn’t help him much, as you can see, but the lock won’t care who’s holding it.”
“It’s yours for {kos_price} tokens, and that’s already with a discount for the tragic backstory.”
* {money() >= kos_price} [I’ll take it for {kos_price}.]
    ~ take_money(kos_price)
    -> give_card
* [{kos_price} for a piece of plastic? Let’s be honest here. #check: barter 50 #lock]
    “Honest?” Kos laughs. “Nobody’s ever said that word at this counter before. All right, I like you. You can have it for ninety, as long as you never say it in front of me again.”
    ~ kos_price = 90
    -> card
* {not kos_threatened} [Hand over the card, or I smash your counter to bits. #check: str 7 #lock]
    ~ kos_threatened = true
    ~ add_rep("rust", -20)
    ~ set_flag("act1_kos_threatened", true)
    Kos sizes up your arms, then his counter. The counter loses.
    “Take the card and leave the counter alone. But remember this: the Rust don’t forgive debts, and you’ve just run one up.”
    -> give_card
* {rep("rust") >= 20} [We’re friends, right? Put it on my tab.]
    “Friends, you say.” Kos grimaces, but reaches into his pocket. “Fine, take it for nothing. You’ll pay me back with a favor when I ask for one, and don’t ask me now what it’ll be. You won’t like it.”
    ~ set_flag("act1_kos_favor", true)
    -> give_card
+ [Too pricey. I’ll think about it.]
    “Think as long as you like. The card will keep just fine in my pocket. Out in the wastes, nobody promises you the same.”
    -> hub

= give_card
~ give_item("bunker_keycard", 1)
~ set_flag("act1_card_rust", true)
Kos lays a plastic card on the counter with a brown stain in one corner. He didn’t bother wiping the stain off.
“The door it opens is set into a hill northeast of here. If you carry anything out of that bunker worth selling, bring it to me first, and remember who opened it for you.”
-> hub
