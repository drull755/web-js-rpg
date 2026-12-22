// Settlement villagers: one shared knot for all of them, lines picked by npc_id.
// The game sets npc_id before each talk (not a flag). Name in the frame comes from NpcDef; no speaker tag.

VAR npc_id = ""

=== generic_villager ===
{ npc_id:
  - "villager_mila": Mila rinses a rag in a bucket and winces. “Water’s cloudy today. Again.”
  - "villager_bors": Bors pokes at some little motor with a screwdriver, not looking up. “I fix anything here that still breathes.”
  - "villager_kesha": Kesha sits on a crate, binoculars across his knees. “Watching the horizon. Quiet, for now.”
  - "villager_tonya": Tonya sorts prickly stalks in a basket. “Cactus is food too, if you know which.”
  - else: The settler nods at you and goes back to work.
}
-> hub

= hub
* [What’s new?]
    { npc_id:
      - "villager_mila": “Raiders hang around the old gas station. Don’t go there alone, you hear?”
      - "villager_bors": “The pump at the water tower quit. Find gears and a belt, bring them, I’ll fit them. If not, I’ll rebuild it by hand, just give me time.”
      - "villager_kesha": “Something was howling past the hill again last night. Not an animal. Animals don’t howl that even.”
      - "villager_tonya": “They say something’s whispering on the radio again. Old Rusty gets angry when you ask about it.”
      - else: “Same as always. Dust, heat, and no news.”
    }
    -> hub
+ {npc_id == "villager_mila" && quest_status("q_missing_scav") == "none"} [Waiting for someone?]
    -> mila_offer
+ {npc_id == "villager_mila" && quest_status("q_missing_scav") == "active" && not get_flag("filin_found_alive")} [Any word on Filin?]
    “Nothing. The collapsed mall, the basement. He went in and never came out.”
    -> hub
* {npc_id == "villager_mila" && get_flag("q_missing_scav_outcome") == "dead"} [How are you?]
    Mila touches the cord at her neck. “Washing. It’s easier when my hands are busy.” She wrings the rag dry, then wrings it again. “Come by. No reason needed.”
    -> hub
* {npc_id == "villager_mila" && get_flag("q_missing_scav_outcome") == "alive"} [How’s Filin?]
    “Limps, and claims he meant to. Won’t talk about the basement, but he sleeps with a light on now.”
    -> hub
* {npc_id == "villager_bors" && get_flag("q_water_pump_outcome") == "repaired"} [The pump’s running. I rebuilt it on the spot.]
    Bors puts down the screwdriver and wipes his hands for a long time, though they get no cleaner. “No parts? By hand?”
    “I went and listened. Runs even. Fine. Tell anyone I’m jealous and I’ll deny it.”
    -> hub
+ {npc_id == "villager_bors" && quest_status("q_rat_nest") == "none"} [Need a hand?]
    -> bors_offer
+ {npc_id == "villager_bors" && quest_status("q_rat_nest") == "active" && not get_flag("rat_nest_clear")} [How are the rats?]
    “Breeding, while you stand here.”
    -> hub
+ [See you. #exit]
    “See you.”
    -> END

= mila_offer
“I am. Filin, our scavenger, went into the old mall three days ago. Said he’d be back by dark.”
“Talked about a basement nobody’s been down yet. Find him, will you? Alive, or… whatever you find.”
+ [I’ll find him.]
    ~ start_quest("q_missing_scav")
    “Thank you. I’ll be here. I’m always here.”
    -> hub
+ [Not now.]
    “Sure. Everyone’s busy.”
    -> hub

= bors_offer
“Rats in the pump house cellar. Big ones, dog-sized. Chewing the wiring, soon they’ll get to the pipes.”
“Kill four or so and the rest will scatter. I’ll pay, fair and square.”
+ [I’m on it.]
    ~ start_quest("q_rat_nest")
    “Don’t drag it out: in five days they’ll chew through everything I fixed.”
    -> hub
+ [Not now.]
    “Rats don’t care when it suits you.”
    -> hub
