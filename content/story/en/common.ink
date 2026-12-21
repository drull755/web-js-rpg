// Shared variables and functions for all dialogues. Included first among the files with text.

// Hero gender: "m" or "f". The game sets it before every conversation (src/story/index.ts);
// never write to it from ink. For story branches: `{ gender == "f": … }`.
VAR gender = "m"

// Form of a word by hero gender: g("he", "she"), g("sir", "ma'am"). Works inline:
//   Good thing you came, {g("sir", "ma'am")}.
=== function g(m, f) ===
{ gender == "f":
    ~ return f
- else:
    ~ return m
}
