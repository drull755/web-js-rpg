// Gleb: farmer. Quest side_gleb_crops (the poisoned creek).

VAR gleb_met = false

=== farmer_gleb ===
# speaker: Gleb
# portrait: farmer_gleb
{ get_flag("ch7_done"):
    -> ch8_line_gleb ->
}
{ gleb_met:
    {~“Hey there. If you brought water for the beds, thank you kindly. And if you didn’t, thanks for stopping by anyway.”|“The beds have gone yellow again, so I’m sitting here wondering what I’m doing wrong. Well, tell me what brings you.”|“Tell me something new, will you? The only news I ever get is the drought.”}
  - else:
    ~ gleb_met = true
    A barefoot man in a straw hat kneels by a garden bed, stroking a limp squash like a sick cat.
    “Name’s Gleb, I’m the farmer here. I grow whatever’s still willing to grow. There used to be more of it that was willing.”
}
-> hub

= hub
+ {quest_status("side_gleb_crops") == "none"} [What’s wrong with the crops?]
    -> offer
+ {quest_status("side_gleb_crops") == "active" && not get_flag("gleb_stream_done")} [How’s the creek?]
    “The water still smells sour. The creek starts in a washout northwest of here, about an hour’s walk. There are beetles living in it, so go carefully, but I don’t reckon the poison’s coming from them.”
    -> hub
+ {quest_status("side_gleb_crops") == "completed"} [How are the beds?]
    -> aftermath
+ {has_item("ch6_agronomy_book") && get_flag("ch6_book_copied")} [A book for you. The Agronomist’s Manual.]
    ~ take_item("ch6_agronomy_book", 1)
    ~ set_flag("ch6_agronomy_book", true)
    Gleb wipes his hands on his trousers, then on his shirt, then on his trousers again, and only then takes the book.
    “‘Water the beds once every nine days.’ Nine!” he reads, syllable by syllable. “And here I was hauling buckets every single day and thinking it wasn’t enough.” He turns the pages, and his lips tremble. “There are pictures in it, too. Look, somebody drew a squash, alive and green. I haven’t seen one like that in ten years.”
    “With this book we can feed ourselves without the well, if it ever goes quiet on us. Do you even understand what you’ve brought us?”
    -> hub
+ [What’s the word?]
    -> rumors
+ [I’ll be going. #exit]
    “Go in peace. And don’t be scared of the cactus by the road. Cactus is touchy, but it isn’t mean. It never starts it.”
    -> END

= offer
“I water my beds from the creek. It runs down from a washout, and something’s moved in up there. Ever since then my squash has gone yellow, my carrots are soft, and the neighbor’s chickens dropped dead. Something’s poisoning our water, and I need to know what.”
“I’d go up there myself, but I’ve got the beds to see to, and my knee won’t bend, and anyway I’m a farmer, not a hero.”
+ [I’ll go take a look.]
    ~ start_quest("side_gleb_crops")
    “Well, thank you! Just don’t drink from that creek yourself, and if you ever get a dog, keep it away from there. Mine had a drink. She was a good dog.”
    -> hub
+ [Sort it out yourself.]
    “I’ll sort it out, what else can I do? Only by then the last of my squash will have withered.”
    -> hub

= aftermath
{ get_flag("side_gleb_crops_outcome"):
  - "filter":
    “You’d think it was just charcoal and rags, but that filter of yours cleans water better than any machine. I’ve got my first cucumbers coming in, and they’re green! Tell Lena there’ll be fewer bellyaches now and less work for her.”
  - "channel":
    “You turned the bad water aside, and the creek runs clean now. I do have to keep an eye on that ditch so it doesn’t break through, so I walk up there every morning to say hello to it.”
  - "cleared":
    “You killed off the beetles, and nobody’s chewing my roots anymore. But the water still comes down sour, because the poison was never theirs. When my knee lets me, maybe I’ll dig a ditch and send it off to the side.”
  - else:
    “The beds are holding for now, and I’m holding along with them.”
}
-> hub

= rumors
{ shuffle:
  - “Something’s knocking in the old pipe under the spring, steady, once a minute. The old-timers say the pipe goes to a bunker, and there’s a pump in there pushing poison into the ground. I put my ear to it once, and I won’t do it again.”
  - “Tonya says somebody was whispering on the radio again today. It scares people, but it’s all the same to me. Squash don’t listen to the radio, so I don’t either, just to keep them company.”
  - “Zoya wants to make moonshine out of cactus. I offered her my squash, since nobody would miss it, and she told me squash doesn’t burn.”
}
-> hub
