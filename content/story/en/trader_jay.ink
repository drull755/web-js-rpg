// Jay: the Rust's trader at the Well. Greeting -> trade; the pump deal (q_water_pump).

VAR jay_met = false
VAR jay_discount = false
VAR pump_rust_deal = false

=== trader_jay ===
# speaker: Jay
# portrait: trader_jay
{ jay_met:
    “You again, and I’ve only just laid everything out. Did you bring money this time, or are you here to gawk like before?”
  - else:
    ~ jay_met = true
    A wiry woman in welding goggles lays out nuts, cartridges and dried lizards on a tarp.
    “I’m Jay. The Rust hold the road, and I hold the counter beside it. Keep your hands off the goods unless you’re buying. And if you are buying, still keep them off, I’ll pass it to you myself.”
}
-> hub

= hub
+ [Show me what you’ve got.]
    “Look around and take your pick. My prices are fair. Well, almost fair, since I’ve got to live on something.”
    ~ start_trade("trader_jay")
    -> END
* [What’s the word around here?]
    “Our people, the Rust, have shut the north gate and they charge for going through. Everybody pays them, except the ones who’ve already paid me, so think about that.”
    “And there’s something up on the old tower that beeps at night. Nobody goes there. Well, a few people did, but they never came back, so there’s nobody to ask about it.”
    -> hub
* {quest_status("q_water_pump") == "active" && not pump_rust_deal} [I need parts for the pump.]
    -> pump_deal
* {not jay_discount} [Any discount for regulars? #check: barter 50 #lock]
    ~ jay_discount = true
    Jay looks at you over her goggles for a long moment.
    “All right, you’ll get your discount, you know how to ask for one. Just don’t tell anybody about it, or by tomorrow they’ll all be regulars.”
    -> hub
+ [Some other time. #exit]
    “Uh-huh, some other time. That’s what they all say, and then they turn up when the good stuff’s gone.”
    -> END

= pump_deal
“You need gears and a belt? I’ve got them both, and since it’s for the Well, you can have them for free.” She smiles with just her lips.
“Free means I won’t take any tokens for them. What the Rust will take is every tenth barrel of water from that pump, and not just once, but forever.”
* [Deal.]
    ~ pump_rust_deal = true
    ~ give_item("pump_parts", 1)
    Jay sets a bundle wrapped in an oily rag on the tarp.
    “It’s nice doing business with a reasonable person. Take these to Bors, and don’t worry about the water, we’ll come for it ourselves. We know the way.”
    -> hub
* [I’ll find them myself.]
    “Go ahead and look. The old garage past the gully isn’t going anywhere, and your parts are in it. You, on the other hand, might go missing on the way.”
    -> hub
