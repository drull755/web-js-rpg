// Settlement villagers: one shared knot for all of them, lines picked by npc_id.
// The game sets npc_id before each talk (not a flag). Name in the frame comes from NpcDef; no speaker tag.

VAR npc_id = ""

=== generic_villager ===
{ npc_id:
  - "villager_mila": Mila rinses a rag in a bucket and winces. “The water’s cloudy again today. I’m on my second rinse, and it isn’t getting any cleaner.”
  - "villager_bors": Bors pokes at some little motor with a screwdriver, not looking up. “I fix anything here that still breathes, and what doesn’t breathe I take apart for parts. So go ahead and talk, I’m listening, it’s just my hands that are busy.”
  - "villager_kesha": Kesha sits on a crate, binoculars across his knees. “I’m the lookout here, so I watch the horizon. It’s quiet out there for now, so we can talk.”
  - "villager_tonya": Tonya sorts prickly stalks in a basket. “Cactus is food too, if you know which ones to pick. And if you don’t know, you won’t live till evening.”
  - else: The settler nods at you and goes back to work.
}
-> hub

= hub
* [What’s new?]
    { npc_id:
      - "villager_mila": “There are raiders hanging around the old gas station again. Two of our people saw them yesterday. Don’t go there alone, you hear?”
      - "villager_bors": “The pump at the water tower quit, and of course I’m the one who has to fix it. If you find gears and a belt, bring them here and I’ll fit them. If you don’t, I’ll rebuild it by hand, just give me time.”
      - "villager_kesha": “Something was howling past the hill again last night, and it was no animal. Animals howl up and down, and this thing held one note, as straight as a ruler.”
      - "villager_tonya": “They say somebody’s whispering on the radio again. I asked Old Rusty about it, and he got so angry you’d think I’d stolen his water.”
      - else: “It’s the same as always here, dust and heat and no news. And I’m glad there’s none, because it’s never good.”
    }
    -> hub
+ {npc_id == "villager_mila" && quest_status("q_missing_scav") == "none"} [Waiting for someone?]
    -> mila_offer
+ {npc_id == "villager_mila" && quest_status("q_missing_scav") == "active" && not get_flag("filin_found_alive")} [Any word on Owl?]
    “Not a word. He went to the collapsed mall because he wanted to get into the basement there, and nobody’s seen him since. That’s where you should look.”
    -> hub
* {npc_id == "villager_mila" && get_flag("q_missing_scav_outcome") == "dead"} [How are you?]
    Mila touches the cord at her neck. “I’m doing the washing. It’s easier to think about him when my hands are busy.” She wrings the rag dry, then wrings it again. “Come by sometimes. You don’t need a reason.”
    -> hub
* {npc_id == "villager_mila" && get_flag("q_missing_scav_outcome") == "alive"} [How’s Owl?]
    “He limps, and he tells everybody he meant to. But he won’t say what he saw in that basement, and now he only sleeps with a light on.”
    -> hub
* {npc_id == "villager_bors" && get_flag("q_water_pump_outcome") == "repaired"} [The pump’s running. I rebuilt it on the spot.]
    Bors puts down the screwdriver and wipes his hands for a long time, though they get no cleaner. “Without a single new part? Just by hand?”
    “I’ve already been over there to listen. It runs smooth, smoother than it ever did after me. All right, I admit it, that’s good work. But if you tell anybody I’m jealous, I’ll deny the whole thing.”
    -> hub
+ {npc_id == "villager_bors" && quest_status("q_rat_nest") == "none"} [Need a hand?]
    -> bors_offer
+ {npc_id == "villager_bors" && quest_status("q_rat_nest") == "active" && not get_flag("rat_nest_clear")} [How are the rats?]
    “They’re living it up. The longer you stand here talking to me, the more of them there are in that cellar.”
    -> hub
+ [See you. #exit]
    “See you, and may the dust be kind to you.”
    -> END

= mila_offer
“I am, and I have been for three days. Owl, our scavenger, went off to the old mall and promised he’d be back by dark. And he still isn’t here.”
“He said he’d found a basement there that nobody’s been down yet. Please find him. I want him alive. But if he isn’t, then bring me something, anything, so I can stop waiting.”
+ [I’ll find him.]
    ~ start_quest("q_missing_scav")
    “Thank you. When you get back, look for me here, by the water. I don’t go anywhere these days.”
    -> hub
+ [Not now.]
    “Sure, I understand, everyone’s got their own business. I’ll ask somebody else.”
    -> hub

= bors_offer
“I do, and I need it fast. There are rats in the pump house cellar, big ones, the size of a dog. They’re already chewing the wiring, and soon they’ll get to the pipes, and then we’ll all be left without water.”
“You don’t have to catch them all. Kill four or so and the rest will scatter. I’ll pay you, and I’ll pay you fair.”
+ [I’m on it.]
    ~ start_quest("q_rat_nest")
    “Good. Just don’t drag it out, because in five days they’ll have chewed through everything I’ve fixed here in a year.”
    -> hub
+ [Not now.]
    “That’s up to you. Only the rats won’t wait until it suits you.”
    -> hub
