// Gleb: farmer. Quest side_gleb_crops (the poisoned creek).

VAR gleb_met = false

=== farmer_gleb ===
# speaker: Gleb
# portrait: farmer_gleb
{ get_flag("ch7_done"):
    -> ch8_line_gleb ->
}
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
+ {quest_status("side_gleb_crops") == "active" && not get_flag("gleb_stream_done")} [How’s the creek?]
    “Water smells sour. The source is in a washout northwest, an hour’s walk. Beetles live there, but the poison’s not from beetles, I reckon.”
    -> hub
+ {quest_status("side_gleb_crops") == "completed"} [How are the beds?]
    -> aftermath
+ {has_item("ch6_agronomy_book") && get_flag("ch6_book_copied")} [A book for you. The Agronomist’s Manual.]
    ~ take_item("ch6_agronomy_book", 1)
    ~ set_flag("ch6_agronomy_book", true)
    Gleb wipes his hands on his trousers, then on his shirt, then on his trousers again, and only then takes the book.
    “‘Watering: once every nine days.’ Nine,” he reads, syllable by syllable. “And I’ve been hauling a bucket every day.” He turns the pages, and his lips tremble. “There are pictures. They drew a squash. Alive. Green.”
    “If the well ever goes quiet, we won’t die. Do you understand what you’ve brought?”
    -> hub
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
    “I will. When the last squash withers.”
    -> hub

= aftermath
{ get_flag("side_gleb_crops_outcome"):
  - "filter":
    “Charcoal and rags, who’d have thought. First cucumbers are already green. Tell Lena she’ll have less work now.”
  - "channel":
    “You turned the bad water aside, and the creek runs clean. Now I just have to keep an eye on it, or it’ll break through.”
  - "cleared":
    “No more beetles — that’s something. But the poison still comes. Maybe I’ll dig a ditch later.”
  - else:
    “The beds are holding.”
}
-> hub

= rumors
{ shuffle:
  - “Something knocks in the pipe under the spring. Steady. Once a minute. Old-timers say there’s a bunker down there, and a pump in the bunker pushing poison into the ground.”
  - “Tonya says the radio was whispering again today. Makes no difference to me. Squash don’t listen to the radio.”
  - “Zoya makes moonshine out of cactus. I offered her my squash. She said squash doesn’t burn.”
}
-> hub
