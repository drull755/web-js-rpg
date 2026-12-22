// Cord, the raider at the north gate: Speech, Charisma and Sneak checks.
// Outcomes in gate_outcome: "passed" - let through, "bribe" - paid off, "fight" - came to blows.

VAR gate_outcome = ""

=== raider_gate ===
# speaker: Cord
# portrait: raider_gate
{ gate_outcome:
  - "passed": “Move along while I’m feeling nice.” -> END
  - "bribe": “Paid up. Don’t hang around.” -> END
  - "fight":
    The raider raises his sawed-off without a word.
    ~ start_combat()
    -> END
}
A big lug in a motorcycle helmet blocks the gap between two rusted buses.
“Hold it. This gate’s ours. Twenty tokens to pass. No tokens — you leave your boots.”
-> hub

= hub
* [They’re expecting me at the workshops, and you’re holding me up. #check: speech 50 #lock]
    “The workshops… Fine, beat it. But if you’re lying, you’re not getting back in.”
    -> passed
* [Clap his shoulder: “Brother, come on, we’re on the same side.” #check: cha 7 #lock]
    He laughs and claps you back hard enough to make your ear ring.
    “Same side, sure. Go on through, {g("brother", "sister")}.”
    -> passed
* [Wait till he looks away and slip past. #check: stealth 45]
    { check("stealth", 45):
        He scratches under his helmet and stares down the road. You’re already on the other side.
        -> passed
      - else:
        Glass crunches under your boot. The raider spins around.
        “You little rat!”
        -> fight
    }
* {money() >= 20} [Pay twenty tokens.]
    -> bribe
* {money() < 20} [I don’t have that much.]
    “Then the boots. Or get lost.”
    -> hub
* [Come and take it.]
    “Gladly.”
    -> fight
+ [Back off. #exit]
    “Smart. Walk away while you’ve still got legs.”
    -> END

= passed
~ gate_outcome = "passed"
~ add_xp(20)
-> END

= bribe
{ take_money(20):
    ~ gate_outcome = "bribe"
    ~ add_rep("rust", 2)
    The tokens vanish into his glove. “Pleasure. Go on through.”
  - else:
    “Count it first, genius.”
}
-> END

= fight
~ gate_outcome = "fight"
~ add_rep("rust", -10)
~ start_combat()
-> END
