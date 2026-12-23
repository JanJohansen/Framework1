# PROTOTYPE: the architecture view

Throwaway code. Never merge this branch. It answers one question: **how should the architecture view of the Explorer look?**
There are four versions in the real main frame, with `?variant=A`, `B`, `C` or `D`: a star, from left to right, cards below a bar, and who uses what.
The owner liked C best of the first three. D came after that, since the owner wants to see how the programs use the objects of each other.
D also shows what a program asks for, and something inside a program, such as a lamp, can be selected.

```
bun install
bun apps/server/prototype.ts          # then open the address that it prints
bun apps/server/prototype-check.ts    # tries all versions in Edge, and saves pictures
```

The clients, the subscriptions and the traffic are made up. Nothing is saved, no real home is reached, and only this computer can connect.
The Explorer now has its three parts: Objects (`?variant=O`), Programs (`C`) and Architecture (`D`).
What was agreed before is in `docs/explorer.md`.
