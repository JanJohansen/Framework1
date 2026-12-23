# 15: What the review of the slice found

**What to build:** The faults that `standards-and-spec-review` found in the whole slice are gone, and the two questions it raised are decided.

**Blocked by:** None

**Status:** ready-for-agent. The last two points need a decision from the owner first

**Design:** [protocol](../../../docs/protocol.md), [framework SDK](../../../docs/framework-sdk.md), [Home Assistant plugin](../../../docs/home-assistant.md)

The review compared `7201f9d...09d8a43` with the [spec](../spec.md). The first four were seen by running them, and the last one by reading the code.

- [ ] **An old error does not stay on a lamp that works.** Home Assistant goes down, and every object gets "No connection to Home Assistant" with the time of F1. If the plugin then restarts before the objects are removed, it announces an empty error with the older time of Home Assistant, which the Core DB drops as outdated. The error stays, also after the lamp is switched, because the plugin believes that it has already removed it. See `latestError` in `entity-object.ts`, which only knows about errors from its own process
- [ ] **A subscriber to an on-demand state sees what the hub has.** When the owner has been away and answers again, the hub replaces its copy, but subscribers get a patch that does not say what is gone. An attribute that was removed in the meantime stays with them. See `receiveReply` in `hub.ts`
- [ ] **A client that reads nothing for 30 seconds is disconnected, also if it keeps sending.** Every message from it counts as a sign that it reads. A client that only sent `get` was still connected after 10 times the limit. See `message` in `hub.ts`
- [ ] **Decide: an object removed while the connection is lost.** `remove()` is not sent later, so others see the object as offline for five minutes. The framework SDK design says that changes made with the handle are sent when the connection is back, but the protocol says that an object that is not announced again is marked offline
- [ ] **Decide: how a page notices a connection that disappears without a word,** such as when a phone loses its Wi-Fi. It can show old values as current for a long time, against user story 11. [Ticket 08](08-lost-connections.md) mentions it, but the design has nothing for it

**Smaller things about the code,** which can be done when somebody works there anyway:

- `Sender` in the SDK and `WrongSettingsError` in the Home Assistant plugin lack a proper introduction.
- Words that the glossary avoids: `kinds` in the made-up home of the benchmark, `program` in `plugin-processes.ts`, and "time" for a timestamp in `withKnownTimes`, `withTime`, `withOwnTime` and `timeOf`.
- The rule that an older timestamp loses is written in four places, and the address of an output is put together in three. Both could be in the protocol package.
- `address`, `id` and `shared` are passed around together in `subscriptions.ts` of the SDK.
- `onLost` means a lost connection in one file of the SDK and lost events in another.
