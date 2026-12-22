// The character’s answer to the “Hand over” and quest report rows: the dialogue window adds them, not ink. Called by src/story → deliveryReply().
// The quest has already moved on by now; its outcome is in get_flag("<quest>_outcome").
// No branch means the game shows a generic line (dlg.giveReply).

=== function turnin(quest) ===
{ quest:
  - "q_missing_scav":
    { get_flag("q_missing_scav_outcome") == "alive":
        The rag slaps back into the bucket. “Alive?” Mila sits down right on the rim of the well. “Alive, the fool…”
        “Twisted his ankle? Fine, I’ll twist the other one myself. Here, take this, I was saving it for the wake. Won’t need it now.”
      - else:
        Mila wipes her hands on her apron before she takes the locket. She holds it a long while and doesn’t open it.
        “He never took it off. So that’s that.” She slips the cord over her head. “Thank you for bringing it. And for not lying to me.”
    }
  - "q_water_pump":
    Bors weighs a gear in his palm and smiles for the first time today. “Now that’s iron. Not like the stuff they make now.”
    { get_flag("q_water_pump_outcome") == "rust_deal": “The Rust will want paying for these, though. In water. Fine, let’s have the water first.” | “It’ll be pumping by evening. Tell Rusty to wash his mug.” }
  - "q_rat_nest":
    Bors puts his ear to the floor and listens. For a long time. “Quiet,” he says. “I’d forgotten what that’s like.”
    “Here’s your pay. And take the stim: I’ve seen the teeth on them.”
  - "side_gleb_crops":
    { get_flag("side_gleb_crops_outcome"):
      - "filter":
        Gleb draws your filter in the dirt with a finger: charcoal, rag, sand. He rubs it out and draws it again, no prompting this time.
        “Charcoal. All my life I’ve been throwing it out.” He gets up, though his knee objects. “I’ll go burn some.”
      - "channel":
        Gleb dips his palm in the ditch and sniffs his fingers. “Not sour.” He sniffs again. “Not sour!”
        “You moved a river. Well, a creek. But to a squash it’s a river.”
      - else:
        “Dead? All of them?” Gleb looks at the beds like patients past the worst of it. “Well, nobody left to chew the roots.”
        “Water’s still sour, though. It wasn’t the beetles. But thank you: that’s one trouble less.”
    }
  - "side_lena_meds":
    Lena opens the crate, counts the ampoules, and stops frowning somewhere in the second dozen. “Intact. All of them.”
    “From now on you come to me for patching up. No queue, no arguing.”
  - "side_zoya_still":
    Zoya sniffs the pulp, coughs, and nods, pleased. “Bitter. That means it’s right.”
    “First mug’s yours. If you can still see by morning, it goes on the menu.”
  - "ch2_side_ash_hermit":
    The old man sorts the lichen into jars, lips moving. “Five. An honest one. Mostly they bring three and say that’s how it grew.”
    “So I’ll live a while. You too: drop by, I’ll sell you some brew.”
  - "ch4_side_ferry":
    Yakov shakes a canister by his ear. “Sloshing. Music.” A minute later the diesel sneezes, spits black and catches.
    “That’s it, the pole’s firewood. Hop in whenever you need a ride. And you’ve earned that story, so ask.”
}
