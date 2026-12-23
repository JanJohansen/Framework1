# The Core DB does not hold every value

The Core DB always knows which live objects exist, but not the current value of all their states. It holds the latest value only for states whose type marks them `searchable: true`, and for those it records. Holding everything would make every state queryable, but every change in the system would then travel to the server whether anyone needed it or not, which does not scale to the large systems we want to be able to grow into.

## Consequences

- A query can only filter on searchable states, such as "all lamps that are on".
- The author of a type has to consider which states are worth finding objects by, and avoid marking states that change often.
