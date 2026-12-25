# 0014: Each flow runs in a thread of its own

**Status:** accepted by the owner, 2026-12-25

## Context

A script in a flow can contain an endless loop. JavaScript cannot interrupt itself, so everything else in the same thread then stops for good.

## Decision

The flow engine runs each flow in a thread (`Worker`), and stops one that has not answered for 5 seconds. The connection to F1 stays in the main thread, which owns all the objects.

## Considered options

- **A thread for each script.** A faulty script would not even stop the rest of its own flow. The owner chose one for each flow, since a flow with a script that hangs is broken anyway.
- **A process for each flow.** Protects also against a script that uses all the memory, but starts slower and uses more of it.
- **A time limit in `node:vm`.** Stops a loop, but not one that comes after an `await`. Tried with Bun 1.4.2.

## Consequences

- A script that uses up the memory of the process still stops all flows. F1 then starts the plugin again.
- Everything between the nodes and F1 passes one more step.
- A thread is no protection against code that means harm, so only administrators edit flows.
