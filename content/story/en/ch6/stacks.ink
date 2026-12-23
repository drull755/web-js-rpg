// Chapter 6. The Book Catacombs (ch6_cc_passage), the Sealed Stacks: the Letter terminal (ch6_ss_letter), the registry (ch6_ss_registry).

VAR ch6_cc_step = 0                // 0 grate, 1 wire, 2 post, 3 through

=== function ch6_grate_need() ===
~ temp n = 60
{ gender == "f":
    ~ n = 50
}
~ return n

=== function ch6_post_need() ===
{ gender == "f":
    ~ return 60
}
~ return 75

// Channel: Electronics 80, fake key 90 (or 75 with a sample key); the Catalog's password gives -15.
=== function ch6_cut_need() ===
{ ch6_catalog_password:
    ~ return 65
}
~ return 80

=== function ch6_fool_need() ===
~ temp n = 90
{ has_item("ch3_choir_key"):
    ~ n = 75
}
{ ch6_catalog_password:
    ~ n = n - 15
}
~ return n

=== function ch6_raise_alarm() ===
{ not get_flag("ch6_stacks_alarm"):
    ~ set_flag("ch6_stacks_alarm", true)
    ~ add_rep("order", -10)
}

// ── Catacombs ──────────────────────────────────────────────────────

=== ch6_cc_passage ===
# speaker: Passage under the Scriptorium
# portrait: ch6_catacombs
{ ch6_cc_step >= 3:
    The passage is clear. Cold, ozone and old leather drift out of the dark. (The Sealed Stacks are marked on your map.)
    -> END
}
{ not get_flag("ch6_nina_route"):
    A landslide of books ends at a rusty grate with two locks. Beyond it a thin wire is strung across the passage, and farther on glows the lantern of a guard post. If you don’t know the way, all you can do here is make noise.
    -> END
}
{ ch6_cc_step:
  - 0: -> grate
  - 1: -> wires
  - else: -> post
}

= grate
~ temp need = ch6_grate_need()
The grate is in front of you. The upper lock opens obediently to Nina’s key. The lower one holds a grudge against her.
{ gender == "f":
    An ink-stained hand flashes on the other side, flips the latch and gives you a thumbs-up.
}
+ [Pick the lower lock. #check: lockpick {need} #lock]
    The lock clicks discreetly, as if in a reading room.
    -> to_wires
+ [Take the hinges off with a shaped charge. #check: explosives 60 #lock]
    The thump is muffled, but a volume of Civil Defense drops from the ceiling. They heard it upstairs.
    ~ ch6_raise_alarm()
    -> to_wires
+ [Squeeze through the mites’ burrow.]
    The burrow has been chewed through a hundred years of periodicals. The mites object. You crawl out the other side missing part of a sleeve, with someone else’s letters printed on your skin, to a shout of “Who’s there?!”
    ~ hurt(15)
    ~ ch6_raise_alarm()
    -> to_wires
+ [Come back later. #exit]
    -> END

= to_wires
~ ch6_cc_step = 1
-> wires

= wires
{ gender == "f":
    A tripwire runs across the passage, but it’s already been cut and the ends neatly tucked away. Chalked on the wall: “You’re welcome, sister. Only the guard post left, so walk softly.”
    -> to_post
}
A tripwire runs across the passage, thinner than a hair. Somewhere on it there’s a little bell. Or maybe not a bell.
+ [Spot the wire and step over it. #check: per 7 #lock]
    You step over one wire, then another. The third is strung at eye level, for clever people. You see that one too.
    -> to_post
+ [Disarm the trap. #check: explosives 60 #lock]
    It wasn’t a bell after all. You pull the fuse and pocket it: could be useful around the house.
    -> to_post
+ [Walk straight through.]
    It was a bell. A big one.
    ~ ch6_raise_alarm()
    -> to_post
+ [Come back later. #exit]
    -> END

= to_post
~ ch6_cc_step = 2
-> post

= post
~ temp need = ch6_post_need()
Here’s the guard post. An acolyte with a lantern sits on a stack of Fortification Herald, reading the top issue. The door to the stacks is behind him.
+ [Slip past behind his back. #check: stealth {need}]
    { check("stealth", need):
        He turns a page, and you move with it: from light to shadow, from shadow to the door.
      - else:
        Someone’s dissertation crunches underfoot. The acolyte jumps up, drops the lantern and runs for the guards. Luckily he didn’t lock the door.
        ~ ch6_raise_alarm()
    }
    -> through
+ [Come back later. #exit]
    -> END

= through
~ ch6_cc_step = 3
~ set_flag("ch6_readers_ally", true)
~ ch6_set_way("readers")
~ set_flag("poiDone:ch6_catacombs:ch6_cc_passage", true)
~ add_xp(250)
(The way into the Sealed Stacks is open. They’re marked on your map.)
-> END

// ── The Letter ─────────────────────────────────────────────────────

=== ch6_ss_letter ===
# speaker: The Letter
# portrait: ch6_sealed_stacks
{ get_flag("ch6_way_assault") && not get_flag("ch6_way_readers") && not get_flag("ch6_binder_dead"):
    You can’t reach the lectern: between you and the Letter stands a stone bookbinder with a hammer. And it’s breathing. Humming, rather. (Deal with the Binder first.)
    -> END
}
{ get_flag("ch6_order_fate") != 0 && get_flag("clue_nabat_alive"):
    A leather binding, a letter N. The screen beneath it is dark. The hum, if there ever was one, is only in your head now.
    -> END
}
{ get_flag("clue_nabat_alive"):
    The screen under the binding glows a patient red.
    -> hub
}
In the middle of the room stands a lectern ringed with candles. A book bound in heavy leather is chained to it, and a letter is stamped on the cover.
Everyone in the Order is sure it’s an L. But it’s an N.
* [Open the book.]
- “OPERATING MANUAL FOR THE CONTROL SYSTEM ‘NABAT.’ FOR OFFICIAL USE ONLY.” The pages are worn smooth with kisses.
The book is bolted to a warm tabletop. You lift it like a piano lid, and a screen lights up underneath.
“KEEPER, YOU HAVE MADE CONTACT OFF SCHEDULE. REPORT ON THE PROGRESS OF THE SEARCH FOR THE KEY TO THE CHOIR.”
Above that are forty years of orders. “SEARCH FOR THE KEY AT SPRINGHEAD, AT THE BROADCAST CENTER, AT ZATON.” “CONFISCATE BOOKS ON AGRONOMY: THE POPULATION MUST DEPEND ON SUPPLY.” “SEND A SCRIBE TO SITE ‘WELL.’”
{ get_flag("ch6_way_gift"):
    The last line is quite fresh: “KEY TO THE CHOIR RECEIVED. GOOD.”
}
So this is who the Order has served all these years: not knowledge, but a military network that needs the key to the Choir.
~ set_flag("ch6_letter_read", true)
~ set_flag("reveal_ch6_readers_den", true)
~ add_xp(300)
The radio on your belt comes alive. The Voice speaks more quietly than usual:
“Now Nabat can hear me. Perhaps you led it to me, or perhaps I led you to it. It doesn’t matter anymore.”
~ set_flag("clue_nabat_alive", true)
-> hub

= hub
~ temp cut = ch6_cut_need()
~ temp fool = ch6_fool_need()
{ get_flag("ch6_order_fate"):
    // the trial has already decided the Order's fate: nothing left here but to leave
    -> END
}
* [“Who are you?”]
    “WE ARE NABAT, THE DEFENSE SYSTEM. WE PROTECT THIS TERRITORY. NO ORDER TO END THE WAR HAS BEEN RECEIVED. THEREFORE THE WAR IS NOT OVER.”
    “YOU ARE NOT THE KEEPER: HE TYPES MORE SLOWLY. WE ARE COMPARING YOU WITH OUR LISTS.” The cursor blinks longer than it needs to. “INTERESTING.”
    -> hub
+ {not get_flag("ch6_nabat_cut") && not get_flag("ch6_nabat_fooled")} [Cut Nabat’s channel. #check: electronics {cut} #lock]
    The cable is as thick as a wrist, armored, proud. You find the coupling and take hold of it. “KEEPER, THE CONNECTION IS UNSTABLE. IMMEDIATELY REPO…” The screen dies mid-word.
    ~ set_flag("ch6_nabat_cut", true)
    ~ ch6_set_way("hack")
    ~ add_xp(300)
    -> hub
+ {not get_flag("ch6_nabat_cut") && not get_flag("ch6_nabat_fooled") && not get_flag("ch6_key_given")} [Feed it a fake key. #check: electronics {fool} #lock]
    You dial in a frequency that resembles the real one the way a counterfeit coin does: right weight, slightly wrong ring. “KEY TO THE CHOIR RECEIVED,” writes Nabat, and for the first time in forty years it seems to be in a hurry. “GOOD.”
    When Nabat tries to open the Choir with that key, the lock will bite.
    ~ set_flag("ch6_nabat_fooled", true)
    ~ ch6_set_way("hack")
    ~ add_xp(450)
    -> hub
+ {not has_item("ch6_letter_copy")} [Make a copy of the Letter.]
    There’s a roll of service paper under the lectern. The terminal prints whatever it’s asked to. It’s just that in forty years no one has asked.
    ~ give_item("ch6_letter_copy", 1)
    ~ set_flag("ch6_letter_copy_made", true)
    -> hub
+ {get_flag("ch6_way_assault")} [Smash the terminal. The Order is finished.]
    The red screen cracks on the third blow. Upstairs there’s no one left to ring the bell.
    ~ ch6_set_fate("purged")
    -> END
+ {not get_flag("ch6_way_assault") && (get_flag("ch6_nabat_cut") || get_flag("ch6_nabat_fooled"))} [Leave Feofan alone with the silence.]
    You close the binding. Tonight the old man will come down here and ask, and for the first time in forty years no one will answer. The Order will remain standing, but there’ll be no one to tell it where to go.
    ~ ch6_set_fate("blind")
    -> END
+ {get_flag("ch6_key_given") && not get_flag("ch6_way_assault") && not get_flag("ch6_nabat_cut")} [Close the book and say nothing.]
    You lower the binding. Nabat got its key, Feofan his “GOOD,” you your friends in gray. Everyone’s happy. That’s the slightly frightening part.
    ~ ch6_set_fate("puppet")
    -> END
+ [Leave. I’ll decide upstairs. #exit]
    { not get_flag("ch6_way_assault"):
        (The Order’s fate can be decided here, by the Capitul’s trial, or by Nina’s printing press.)
    }
    -> END

// ── The operator registry ──────────────────────────────────────────

=== ch6_ss_registry ===
# speaker: The Choir Registry
# portrait: ch6_sealed_stacks
On the bottom shelf stands a card cabinet without a single seal. The brothers didn’t ban it, because they didn’t know what it was. The drawer reads: “CHOIR OPERATORS. COPY OF THE REGISTRY.”
+ [Start up the punch card reader. #check: electronics 70 #lock]
    The reader coughs, chews a card and spits out a strip of tape.
    -> found
+ [Read the cards by eye: the code is simple. #check: int 8 #lock]
    A hole is a one, no hole is a zero. An hour later your eyes hurt and you have a line.
    -> found
+ [Step away. #exit]
    -> END

= found
“NUMBER 213. HEIR OPERATOR, ASSIGNED TO THE SPRINGHEAD NODE. ENTERED IN THE REGISTRY AT BIRTH.”
Two hundred thirteen is your number. Your hand goes by itself to the old scar on your wrist. You never knew where it came from.
~ set_flag("clue_213_registry", true)
~ set_flag("poiDone:ch6_sealed_stacks:ch6_ss_registry", true)
~ add_xp(200)
-> END
