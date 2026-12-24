# 15: What the review of the slice found

**What to build:** The faults that `standards-and-spec-review` found in the whole slice are gone, and the two questions it raised are decided.

**Blocked by:** None

**Design:** [protocol](../../../docs/design/protocol.md), [framework SDK](../../../docs/design/framework-sdk.md), [Home Assistant plugin](../../../docs/design/home-assistant.md)

The review compared `7201f9d...09d8a43` with the [spec](../spec.md). The first four were seen by running them, and the last one by reading the code.

- [x] **An old error does not stay on a lamp that works.** Home Assistant goes down, and every object gets "No connection to Home Assistant" with the time of F1. If the plugin then restarts before the objects are removed, it announces an empty error with the older time of Home Assistant, which the Core DB drops as outdated. The error stays, also after the lamp is switched, because the plugin believes that it has already removed it. See `latestError` in `entity-object.ts`, which only knows about errors from its own process
- [x] **A subscriber to an on-demand state sees what the hub has.** When the owner has been away and answers again, the hub replaces its copy, but subscribers get a patch that does not say what is gone. An attribute that was removed in the meantime stays with them. See `receiveReply` in `hub.ts`
- [x] **A client that reads nothing for 30 seconds is disconnected, also if it keeps sending.** Every message from it counts as a sign that it reads. A client that only sent `get` was still connected after 10 times the limit. See `message` in `hub.ts`
- [x] **Decided: an object removed while the connection is lost.** `remove()` is not sent later, so others see the object as offline for five minutes. The framework SDK design says that changes made with the handle are sent when the connection is back, but the protocol says that an object that is not announced again is marked offline
- [x] **Decided: how a page notices a connection that disappears without a word,** such as when a phone loses its Wi-Fi. It can show old values as current for a long time, against user story 11. [Ticket 08](08-lost-connections.md) mentions it, but the design has nothing for it

**Smaller things about the code,** which can be done when somebody works there anyway:

- `Sender` in the SDK and `WrongSettingsError` in the Home Assistant plugin lack a proper introduction.
- Words that the glossary avoids: `kinds` in the made-up home of the benchmark, `program` in `plugin-processes.ts`, and "time" for a timestamp in `withKnownTimes`, `withTime`, `withOwnTime` and `timeOf`.
- The rule that an older timestamp loses is written in four places, and the address of an output is put together in three. Both could be in the protocol package.
- `address`, `id` and `shared` are passed around together in `subscriptions.ts` of the SDK.
- `onLost` means a lost connection in one file of the SDK and lost events in another.

## Comments

Built 2026-12-23, each with a test that failed first. The smaller things are done too.

**Decided by the owner on 2026-12-23,** and recorded in the [protocol](../../../docs/design/protocol.md#when-a-client-fails) and the [framework SDK](../../../docs/design/framework-sdk.md#connecting):

- An object that is removed without a connection is removed when the connection is back. The SDK remembers it until F1 has answered.
- The SDK checks every 5 seconds that the hub is there. This is settled while building: it sends the new message `ping` when nothing has arrived since the check before, and gives the connection up after three silent checks, 15 to 20 seconds. The same applies to an attempt to connect that gets no answer, and to a client that waits for approval.

Also settled while building:

- **`error` on an entity has the time when F1 heard of it**, and no longer the time from Home Assistant. The plugin cannot know which error F1 has from before a restart, so the order of arrival must decide.
- **A message from a client is not a sign that it reads.** Only an answer to a ping is, or that it has read some of what was waiting.
- An owner that returns without a value for an on-demand state removes the old one from those who subscribe.

Not done: the review also suggested to split up `hub.ts`, which handles sockets, pings, the start of a connection and all operations. That fits `improve-codebase-architecture` better than this ticket.
