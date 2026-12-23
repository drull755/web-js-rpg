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
    {~“Sit down on the crate and show me where it hurts. And be honest, because everybody’s a hero in here right up until they fall over.”|“If that blood on you is somebody else’s, wait a second. I’ll see to the ones who are losing their own first.”|“You again. So what is it this time, did you get shot, did you get bitten, or did you just miss me?”}
  - else:
    ~ lena_met = true
    A woman in a worn white coat over a jacket kneads the last of a bandage in her hands. On a crate beside her sits a jar of something you’d rather not look at.
    “I’m Lena, the medic here. I treat people, I stitch them up, and I write prescriptions. That last one’s a joke, because we’ve got no paper, and no pharmacy either.”
}
-> hub

= hub
+ [Show me what you’ve got.]
    “Have a look, this is everything there is. I don’t keep extras, because it’s been a long time since we had any.”
    ~ start_trade("medic_lena")
    -> END
+ {quest_status("side_lena_meds") == "none"} [You look worried.]
    -> offer
+ {quest_status("side_lena_meds") == "active"} [Where do I find the pharmacy?]
    “The pharmacy’s in the ruins across the road, and it’s been abandoned for years. There’s a safe under the counter with a red-cross crate inside, and that crate is what I need. Looters might have got there before us, but it’s a combination safe, and not many people can crack one of those.”
    “If you’d rather not crawl around in ruins, you could buy a shipment of medicine off the Rust. But you’ll have to haggle with them for it.”
    -> hub
+ {quest_status("side_lena_meds") == "active" && not lena_meds_bought} [Can the Rust bring in medicine?]
    -> rust_supply
+ {quest_status("side_lena_meds") == "completed"} [How are the supplies?]
    -> aftermath
+ [What’s the word?]
    -> rumors
+ [I’ll be going. #exit]
    “Take care of yourself, please. I’m running out of thread, and soon I’ll have nothing left to stitch you up with.”
    -> END

= offer
“I’ve got reason to be. The bandages are running out, and there are no antibiotics at all. The day before yesterday I stitched up a boy’s leg with kitchen thread. He’s alive, but he didn’t say thank you.”
“I need the crate of medicine from the old pharmacy. It’s in the ruins across the road, and the crate’s in a safe under the counter. I don’t know what lives in there now, so I’m scared to go myself. The Well hasn’t got a second medic.”
+ [I’ll bring it.]
    ~ start_quest("side_lena_meds")
    “Thank you. Just no heroics out there, please. I can put the wounded back on their feet, but I don’t treat the dead.”
    -> hub
+ [Can’t right now.]
    “I understand. Then at least don’t get sick, because right now I’ve got nothing to treat you with.”
    -> hub

= rust_supply
Lena kneads the bandage.
“The Rust do have medicine, but it’s risky to take it from them. First you pay in tokens, and then you go on owing them for years. One of their couriers comes through the Well on Tuesdays. If you’re a good talker, I’ll introduce you and you can work something out.”
+ {money() >= 80} [I’ll pay 80 tokens, and not one more. #check: barter 55]
    { check("barter", 55):
        ~ take_money(80)
        ~ lena_meds_bought = true
        “The courier took your eighty and left happy, and he promised to bring the shipment tomorrow. So tonight I’ll get a decent sleep for the first time in a week.”
        -> END
      - else:
        “The courier said he won’t haul anything for less than a hundred and twenty. Try haggling with him again, and do it better this time, or go and get the crate from the pharmacy.”
        -> hub
    }
+ [I’d rather go myself.]
    “That’s fair, and at least that way we won’t owe anybody. Just make sure you come back.”
    -> hub

= aftermath
{ get_flag("side_lena_meds_outcome"):
  - "found":
    “The crate from the pharmacy is in one piece, and so are the ampoules, and even the bandages in it are dry. I couldn’t believe it myself. From now on you don’t wait in line here, and I’d like to see somebody complain.”
  - "bought":
    “The courier brought everything we asked for, and now we’re stocked for a month. The Rust will remind us of this favor someday, but I’ll worry about that in a month.”
  - else:
    “We’ve got enough to last a week or two. Thanks for asking.”
}
-> hub

= rumors
{ shuffle:
  - “Sanya carries batteries around in his pockets and won’t part with that radio. While I was cleaning a cut of his, he told me about the Voice as if it were a real person and they were friends. I don’t like it.”
  - “The Rust come to me with torn-up wounds, because nobody gives them medicine of their own. Word is their boss is holed up in a bunker past the ridge, and he couldn’t care less.”
  - “If you hear shooting at the gate, call me right away. I’ll patch up everybody, ours and theirs, and then they can go right back to shooting if they’re not sick of it.”
}
-> hub
