// Jay: the Rust's trader at the Well. Greeting -> trade; the pump deal (q_water_pump).

VAR jay_met = false
VAR jay_discount = false
VAR pump_rust_deal = false

=== trader_jay ===
# speaker: Jay
# portrait: trader_jay
{ jay_met:
    “You again. Brought money, or just here to gawk?”
  - else:
    ~ jay_met = true
    A wiry woman in welding goggles lays out nuts, cartridges and dried lizards on a tarp.
    “I’m Jay. The Rust hold the road, I hold the counter. Hands off unless you’re buying. Buying — still hands off, I’ll pass it to you.”
}
-> hub

= hub
+ [Show me what you’ve got.]
    “Look. Prices are fair. Almost.”
    ~ start_trade("trader_jay")
    -> END
* [What’s the word around here?]
    “Our people shut the north gate. Everybody pays to pass, except the ones who pay me.”
    “And at night something beeps up on the old tower. Nobody goes there. Well, except the ones who don’t come back.”
    -> hub
* {quest_status("q_water_pump") == "active" && not pump_rust_deal} [I need parts for the pump.]
    -> pump_deal
* {not jay_discount} [Any discount for regulars? #check: barter 50 #lock]
    ~ jay_discount = true
    Jay looks at you over her goggles for a long moment.
    “There is. Just don’t tell anyone, or everybody’ll want to be a regular.”
    -> hub
+ [Some other time. #exit]
    “Uh-huh. That’s what they all say.”
    -> END

= pump_deal
“Gears and a belt? Got them. Free, for the Well.” She smiles with just her lips.
“Free means every tenth barrel of water goes to the Rust. Forever.”
* [Deal.]
    ~ pump_rust_deal = true
    ~ give_item("pump_parts", 1)
    Jay sets a bundle wrapped in an oily rag on the tarp.
    “Nice doing business with a reasonable person.”
    -> hub
* [I’ll find them myself.]
    “Go look. The garage past the gully isn’t going anywhere. You might, though.”
    -> hub
