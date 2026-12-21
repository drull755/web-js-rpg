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
+ [See you. #exit]
    “See you.”
    -> END
