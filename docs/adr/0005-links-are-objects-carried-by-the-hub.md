# Links are objects, and the hub carries the data across them

A link between two live objects is a live object itself, with the type `link@1`, a `from` and a `to`. The hub follows the links and passes the data directly from the output to the input. Links can therefore be found with a query, are visible in the Explorer like everything else, and can report a problem such as a missing receiver.

## Considered Options

- **The flow engine carries the data**, as an ordinary client that subscribes to the output and sets the input. The hub would be simpler, but all data would take a detour through one more process, and a link from a switch to a lamp would stop working with the flow engine.
- **The owner carries links between its own objects**, such as two script nodes in one flow. It would save a trip to the hub, but there would be two ways for a link to work. It can be added later if the trip turns out to matter.
- **Links as a part of the receiving object.** No extra objects, but a link could not have an owner, a lifetime or problems of its own, and call-outs, which choose their receiver, would not fit.

## Consequences

- The hub must know the rules for links, such as how many an input can have and how several values are combined.
- Links work without flows, so other plugins can create them too.
