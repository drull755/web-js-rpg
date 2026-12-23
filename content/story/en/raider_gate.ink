// Cord, the raider at the north gate: Speech, Charisma and Sneak checks.
// Outcomes in gate_outcome: "passed" - let through, "bribe" - paid off, "fight" - came to blows.

VAR gate_outcome = ""

=== raider_gate ===
# speaker: Cord
# portrait: raider_gate
{ gate_outcome:
  - "passed": “I already let you through once, so keep moving and stay out of my sight while I’m feeling nice.” -> END
  - "bribe": “You’re paid up, I remember. Go on through, and don’t hang around in the gate.” -> END
  - "fight":
    The raider raises his sawed-off without a word.
    ~ start_combat()
    -> END
}
A big lug in a motorcycle helmet blocks the gap between two rusted buses.
“Hold it! The Rust run this gate, and it costs twenty tokens to pass. If you haven’t got the tokens, you can pay with your boots. I’m not proud.”
-> hub

= hub
* [They’re expecting me at the workshops, and you’re holding me up. #check: speech 50 #lock]
    “So they’re expecting you at the workshops… Fine, beat it, I don’t feel like fighting with the mechanics. But if it turns out you’re lying, I’m not letting you back out.”
    -> passed
* [Clap his shoulder: “Brother, come on, we’re on the same side.” #check: cha 7 #lock]
    He laughs and claps you back hard enough to make your ear ring.
    “Same side, sure, I’ve known you since you were in diapers! All right, go on through, {g("brother", "sister")}, that was a good one.”
    -> passed
* [Wait till he looks away and slip past. #check: stealth 45]
    { check("stealth", 45):
        He scratches under his helmet and stares down the road. You’re already on the other side.
        -> passed
      - else:
        Glass crunches under your boot. The raider spins around.
        “You little rat, you thought you’d crawl right past me?!”
        -> fight
    }
* {money() >= 20} [Pay twenty tokens.]
    -> bribe
* {money() < 20} [I don’t have that much.]
    “Then take off those boots, they’ve got some wear left in them. And if you can’t part with them, get lost, because nobody goes through here for free.”
    -> hub
* [Come and take it.]
    “Gladly. I’ve been bored out of my skull since morning.”
    -> fight
+ [Back off. #exit]
    “Now that’s smart. Walk away while you’ve still got something to walk on.”
    -> END

= passed
~ gate_outcome = "passed"
~ add_xp(20)
-> END

= bribe
{ take_money(20):
    ~ gate_outcome = "bribe"
    ~ add_rep("rust", 2)
    The tokens vanish into his glove. “It’s a pleasure doing business with you, not like with some people. Go on through, nobody’s going to touch you.”
  - else:
    “Count how many tokens you’ve got first, genius, and then stick them in my face.”
}
-> END

= fight
~ gate_outcome = "fight"
~ add_rep("rust", -10)
~ start_combat()
-> END
