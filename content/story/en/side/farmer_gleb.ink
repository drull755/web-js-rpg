// Gleb: farmer. Quest side_gleb_crops (the poisoned creek).

VAR gleb_met = false

=== farmer_gleb ===
# speaker: Gleb
# portrait: farmer_gleb
{ gleb_met:
    {~Hey. If you brought water — thanks. If not — thanks anyway.|Beds have gone yellow again. Talk.|What’s new, besides the drought?}
  - else:
    ~ gleb_met = true
    A barefoot man in a straw hat kneels by a garden bed, stroking a limp squash like a sick cat.
    “Gleb. I grow what still grows. Used to be more.”
}
-> hub

= hub
+ {quest_status("side_gleb_crops") == "none"} [What’s wrong with the crops?]
    -> offer
+ {quest_status("side_gleb_crops") == "active"} [How’s the creek?]
    “Water smells sour. The source is in a washout northwest, an hour’s walk. Beetles live there, but the poison’s not from beetles, I reckon.”
    -> hub
+ {quest_status("side_gleb_crops") == "completed"} [How are the beds?]
    -> aftermath
+ [What’s the word?]
    -> rumors
+ [I’ll be going. #exit]
    “Go on. Cactus won’t hurt you. It’s touchy, not mean.”
    -> END

= offer
“The creek’s my water. It runs from the washout, and something’s moved in up there. Squash gone yellow, carrots soft, and the neighbor’s chickens dropped dead.”
“I’d go myself, but I’ve got beds. And a knee. And anyway I’m a farmer, not a hero.”
+ [I’ll go take a look.]
    ~ start_quest("side_gleb_crops")
    “Don’t drink from it. And don’t let a dog go up there. Good dog, that was.”
    -> hub
+ [Sort it out yourself.]
    “I will. When the last squash falls.”
    -> hub

= aftermath
{ get_flag("side_gleb_crops_outcome"):
  - "filter":
    “A filter of charcoal and rags — genius. First cucumbers are already green. Tell Lena she’s got less work now.”
  - "channel":
    “You diverted the seam, and the water runs clean. Now I just have to keep an eye on it, or it’ll break through.”
  - "cleared":
    “No more beetles — that’s something. But the poison still comes. Maybe I’ll dig a ditch later.”
  - else:
    “The beds are holding.”
}
-> hub

= rumors
{ shuffle:
  - “Something knocks in the pipe under the spring. Steady. Once a minute. Old-timers say there’s a bunker down there, and a pump in the bunker pushing poison into the ground.”
  - “Tonya says the radio was whispering again today. Radio or squash, same thing to me: they say one thing and do another.”
  - “Zoya makes moonshine out of cactus. I offered her my squash. She said squash doesn’t burn.”
}
-> hub
