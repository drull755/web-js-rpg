// The character’s answer to the “Hand over” and quest report rows: the dialogue window adds them, not ink. Called by src/story → deliveryReply().
// The quest has already moved on by now; its outcome is in get_flag("<quest>_outcome").
// No branch means the game shows a generic line (dlg.giveReply).

=== function turnin(quest) ===
{ quest:
  - "q_missing_scav":
    { get_flag("q_missing_scav_outcome") == "alive":
        The rag slaps back into the bucket. “He’s alive?” Mila sits down right on the rim of the well. “Alive, the fool… And I’ve been mourning him three nights already.”
        “And all he did was twist his ankle? Just let him limp home, and I’ll twist the other one for him myself. Here, take this money. I was saving it for his wake, and thank God I won’t need it now.”
      - else:
        Mila wipes her hands on her apron before she takes the locket. She holds it a long while and doesn’t open it.
        “He never took it off, not even to wash. So that means he’s gone.” She slips the cord over her head. “Thank you for bringing it to me, and for not lying that he might still turn up.”
    }
  - "q_water_pump":
    Bors weighs a gear in his palm and smiles for the first time today. “Now that’s iron. They knew how to make it before the war. With gears like these, that pump will outlive the both of us.”
    { get_flag("q_water_pump_outcome") == "rust_deal": “The Rust will want paying for these, though, and they’ll want it in water, every tenth barrel. Fine, first let’s get that water running.” | “I’ll fit them right now, and it’ll be pumping by evening. Tell Rusty to wash his mug.” }
  - "q_rat_nest":
    Bors puts his ear to the floor and listens for a long time. “It’s quiet, nothing’s scratching,” he says. “I’d forgotten what that’s like.”
    “Here’s your pay, just like we agreed. And take this stim on top of it. I’ve seen the teeth on those rats.”
  - "side_gleb_crops":
    { get_flag("side_gleb_crops_outcome"):
      - "filter":
        Gleb draws your filter in the dirt with a finger: charcoal, rag, sand. He rubs it out and draws it again, no prompting this time.
        “Charcoal, of all things! All my life I’ve been raking it out of the stove and throwing it away.” He gets up, though his knee objects. “I’ll go burn a good heap of it before I forget how you showed me.”
      - "channel":
        Gleb dips his palm in the ditch and sniffs his fingers. “It doesn’t smell sour.” He sniffs again, smiling now. “Listen, it’s not sour at all!”
        “You went and moved a whole river. All right, it’s a creek, but to my squash it might as well be a river.”
      - else:
        “They’re dead? Every last one of them?” Gleb looks at the beds like patients past the worst of it. “Well, at least there’s nobody left to chew the roots.”
        “The water in the creek’s still sour, though, so it wasn’t the beetles poisoning it. But thank you all the same. That’s one less trouble on my hands.”
    }
  - "side_lena_meds":
    Lena opens the crate, counts the ampoules, and stops frowning somewhere in the second dozen. “They’re intact. Every single one of them, and I didn’t even dare hope.”
    “From now on, if anything happens to you, you come straight to me. You won’t wait in line, and don’t you dare argue about it.”
  - "side_zoya_still":
    Zoya sniffs the pulp, coughs, and nods, pleased. “It’s so bitter my eyes are watering. That means it’s right, that’s the kind you want for a still.”
    “The first mug’s yours, like I promised. If you can still see by morning, I’ll put the stuff on the menu and name it after you.”
  - "ch2_side_ash_hermit":
    The old man sorts the lichen into jars, lips moving. “Five, and all of them here. You’re an honest one. Mostly people bring me three and say that’s all that grew.”
    “With a supply like this I’ll live a while yet. And so will you: drop by when you’re feeling poorly, and I’ll sell you some healing brew.”
  - "ch4_side_ferry":
    Yakov shakes a canister by his ear. “Hear it slosh? That’s better than any music to me.” A minute later the diesel sneezes, spits black and catches.
    “That’s it, the pole goes for firewood, because this ferry runs on a motor now. Hop in whenever you need to cross, and I’ll take you over. And you’ve earned that story I promised, so ask away.”
}
