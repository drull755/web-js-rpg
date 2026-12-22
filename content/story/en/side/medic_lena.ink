// Lena: the Well's medic, sells medical supplies. Quest side_lena_meds.

VAR lena_met = false
VAR lena_meds_bought = false

=== medic_lena ===
# speaker: Lena
# portrait: medic_lena
{ get_flag("ch7_done"):
    -> ch8_line_lena ->
}
{ lena_met:
    {~Sit. Show me where it hurts.|If that blood isn’t yours, give me a second.|You again. What is it this time?}
  - else:
    ~ lena_met = true
    A woman in a worn white coat over a jacket kneads the last of a bandage in her hands. On a crate beside her sits a jar of something you’d rather not look at.
    “Lena. I treat, I stitch, I write prescriptions. That last one’s a joke, there’s no paper.”
}
-> hub

= hub
+ [Show me what you’ve got.]
    “Look. I don’t keep extras — there aren’t any.”
    ~ start_trade("medic_lena")
    -> END
+ {quest_status("side_lena_meds") == "none"} [You look worried.]
    -> offer
+ {quest_status("side_lena_meds") == "active"} [What about the pharmacy?]
    “Abandoned pharmacy across the road, in the ruins. There’s a safe under the counter, a crate with a red cross inside. Looters might’ve got there, but it’s a combination safe — not many crack those.”
    “You could also buy a shipment off the Rust, if you’ve got something to bargain with.”
    -> hub
+ {quest_status("side_lena_meds") == "active" && not lena_meds_bought} [Can the Rust bring in medicine?]
    -> rust_supply
+ {quest_status("side_lena_meds") == "completed"} [How are the supplies?]
    -> aftermath
+ [What’s the word?]
    -> rumors
+ [I’ll be going. #exit]
    “Take care. I’ve got nothing left to stitch you with, so be careful.”
    -> END

= offer
“Bandages are running out, and there are no antibiotics at all. Day before yesterday I stitched a leg with kitchen thread. The kid’s alive, but not happy.”
“I need the crate from the old pharmacy. It’s in the ruins across the road, safe under the counter. Out there now… anything goes.”
+ [I’ll bring it.]
    ~ start_quest("side_lena_meds")
    “Here. No heroics. The dead don’t heal, and the living pay for a long time.”
    -> hub
+ [Can’t right now.]
    “Then don’t get sick.”
    -> hub

= rust_supply
Lena kneads the bandage.
“The Rust have everything. Only their price isn’t tokens, it’s debts. One of their couriers comes through the Well on Tuesdays. I can ask, if you’ve got a good tongue.”
+ {money() >= 80} [I’ll pay 80 tokens, and that’s it. #check: barter 55]
    { check("barter", 55):
        ~ take_money(80)
        ~ lena_meds_bought = true
        “The courier left happy. The shipment comes tomorrow. I can feel myself breathing easier, and it’s not the cotton wool.”
        -> END
      - else:
        “The courier said a hundred twenty. Or nothing. Haggle better or go to the pharmacy.”
        -> hub
    }
+ [I’d rather go myself.]
    “Fair. Just come back.”
    -> hub

= aftermath
{ get_flag("side_lena_meds_outcome"):
  - "found":
    “Crate’s intact, ampoules intact, even a couple of bandages dry. You know you jump the line with me now?”
  - "bought":
    “The courier brought everything we asked. The Rust will remember us for it, but the supplies will last a month.”
  - else:
    “We’re stocked. Thanks.”
}
-> hub

= rumors
{ shuffle:
  - “Sanya carries batteries in his pockets and listens to that receiver all day. I treated a cut of his — he talked about the Voice like it’s a living person.”
  - “The Rust walk around with torn-up wounds and no medicine. Word is their boss sits in a bunker past the ridge while we drink water down here.”
  - “If you hear shooting at the gate — call me. I’m quick at patching up the ones who’ll get shot again anyway.”
}
-> hub
