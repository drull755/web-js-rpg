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
        {~Kos spreads his arms. “My favorite customer! After all the others, of course.”|“For friends, a fair price. Well, almost fair.”}
      - rep("rust") <= -20:
        {~Kos keeps a hand under the counter. “Talk from right where you’re standing.”|“You owe me an apology. Tokens are fine.”}
      - else:
        {~“What’ll it be? Kos has everything but a conscience, and nobody buys those anyway.”|Kos counts the nuts on his counter and doesn’t lose track while he talks. “I’m listening.”}
    }
  - else:
    ~ kos_met = true
    Behind a counter made from a truck hood sits a dry, lean man in a leather jacket gone orange with rust. In front of him: neat little piles of nuts, cartridges and cans, sorted by price.
    “Kos. The Rust. And let’s get this straight: we’re not raiders, we’re logistics. Raiders take things. We sell what other people took. Feel the difference?”
}
-> hub

= hub
* [Where do the Rust do their trading?]
    ~ set_flag("reveal_rust_market", true)
    “Rust Market, east along the old highway. Everything that won’t fit on a counter here. And a few things that won’t fit inside the law.”
    “Say Kos sent you, and they’ll only cheat you a decent amount.”
    -> hub
* [Who buys batteries from you?]
    -> batteries
+ {quest_status("main_02_bunker") == "active" && not has_item("bunker_keycard") && not get_flag("act1_door_hacked")} [I need the keycard for the Springhead bunker.]
    -> card
* {quest_status("main_01_signal") != "none"} [What do the Rust think of the Voice?]
    “We think it’s a fine signal for business. People follow it down our highway, and they need water, ammo, boots.”
    “They don’t come back, true. But their things turn up sometimes. Don’t ask how. I don’t.”
    -> hub
+ [Show me what you’ve got.]
    ~ start_trade("broker_kos")
    -> END
+ [Take care. #exit]
    “Come back when you’re rich. Or when you’re broke. I’ve got something for that too.”
    -> END

= batteries
“Information is merchandise too. Twenty tokens.”
* {money() >= 20} [Pay the twenty.]
    ~ take_money(20)
    -> batteries_tell
* [Come on. You talk for free anyway. #check: speech 45 #lock]
    “Well, that’s true.” Kos sighs. “Fine. For your charm.”
    -> batteries_tell
* [Never mind.]
    -> hub

= batteries_tell
~ clue_kos_batteries = true
“Power cells are rare goods. Hardly anyone buys. Vik hauls in dead ones and rewinds them. Thrifty kid.”
“But fresh ones, heavy, fully charged: Marta. Two every season. Says they’re for the pump.”
Kos winks. “The pump in your Well is a hand pump. I took a look once. But the customer’s always right, especially when they pay up front.”
-> hub

= card
“A card?” Kos smiles with one corner of his mouth. “Got one. Took it off some poor soul who was walking toward your Voice. Didn’t help him much, as you can see.”
“{kos_price} tokens. That’s with a discount for the tragic backstory.”
* {money() >= kos_price} [I’ll take it for {kos_price}.]
    ~ take_money(kos_price)
    -> give_card
* [{kos_price} for a piece of plastic? Let’s be honest here. #check: barter 50 #lock]
    “Honest?” Kos laughs. “Fine, I like you. Ninety, and you never say the word 'honest' in my presence again.”
    ~ kos_price = 90
    -> card
* {not kos_threatened} [Hand over the card, or I smash your counter to bits. #check: str 7 #lock]
    ~ kos_threatened = true
    ~ add_rep("rust", -20)
    ~ set_flag("act1_kos_threatened", true)
    Kos sizes up your arms, then his counter. The counter loses.
    “Take it. But remember: the Rust keep their debts written on the inside of their skulls.”
    -> give_card
* {rep("rust") >= 20} [We’re friends, right? Put it on my tab.]
    “Friends.” Kos grimaces, but reaches into his pocket. “Fine. You’ll pay me back with a favor when I ask. Don’t ask what kind.”
    ~ set_flag("act1_kos_favor", true)
    -> give_card
+ [Too pricey. I’ll think about it.]
    “Think. The card won’t spoil. Unlike you.”
    -> hub

= give_card
~ give_item("bunker_keycard", 1)
~ set_flag("act1_card_rust", true)
Kos lays a plastic card on the counter with a brown stain in one corner. He didn’t bother wiping the stain off.
“The door’s northeast, they say. If anything useful for sale comes out of there, remember who opened it for you.”
-> hub
