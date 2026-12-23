# States are always sent to the server, except those marked on demand

The owner of a live object always sends the value of its states, and the Core DB holds the latest one. If a state changes very often, the owner marks it `onDemand: true`, and its value is then sent only while someone subscribes to it. The owner decides, because it knows how often its values change. Browsers and other clients still receive only what they subscribe to.

Because the value is already on the server, a new subscriber gets it at once, an object that starts late can take over the value it is linked to, and the last known value can be shown while the owner is offline.

An earlier version of this decision had it the other way round: only states marked `searchable: true` were always sent. Most states change rarely, so nearly all of them would have needed the mark.

## Considered Options

- **No mark, where a missing value means that it must be subscribed to.** Simpler to write, but a value can also be missing because it is not known yet or has been removed, and the three could not be told apart.
- **Everything on demand.** The least traffic, but every first subscriber would have to wait for the owner, and nothing could be shown while the owner is offline.

## Consequences

- A producer that forgets the mark on a fast state causes unnecessary traffic to the server. The architecture view should point out such states.
- For an on-demand state, there is no value to show until the owner has answered the subscription.
