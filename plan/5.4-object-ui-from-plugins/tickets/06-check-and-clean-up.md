# 06: Check and clean up

**Blocked by:** all others

- [x] The review that ends each part has been done, and what it found is corrected. Among it:
  - A text that was already set stayed readable when its field became secret, and a secret field could have a default, which everybody could read
  - The owner was not told when the last of its configuration was removed
  - A look that waits with `await` showed nothing, and said nothing when it failed
  - `HistoryGraph` went on with the old output when another was given
- [x] The home of the owner looks as before
- [x] The documents agree with what F1 does
