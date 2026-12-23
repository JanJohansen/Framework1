# Plugin processes and messages

Result of a prototype, 2026-12-23, for [investigation 6](../investigations.md). There were three questions: what does a process for each plugin cost, how is a failed one noticed and restarted, and what do JSON messages over WebSocket cost?

**A process for each plugin is affordable, and JSON over WebSocket is fast enough.** Two things do not work by themselves and must be designed: noticing a plugin that hangs, and handling a client that reads too slowly. The code is on the branch `prototype/protocol`, in `prototypes/protocol`.

Measured with Bun 1.4.2 on Windows 11, Intel Core i9-10900K and 96 GB of memory, with all programs on the same computer. A small home server will be slower.

## What a process costs

Each test plugin connected over WebSocket and announced ten objects. The time is from starting the process until the server had received them all.

| Started at once | Ready, median | All ready | Memory in use, each |
| --- | --- | --- | --- |
| 1 | 33 ms | 33 ms | 21 MB |
| 10 | 76 ms | 142 ms | 22 MB |
| 30 | 190 ms | 382 ms | 23 MB |

Each process also reserves about 72 MB of private memory, of which most is not in use. A real plugin needs more, because it loads libraries. For comparison, a thread in the same process took about 6 MB, but it does not give the same protection against crashes.

## When a plugin fails

| What happens | Noticed by the server | Running again, with its objects announced |
| --- | --- | --- |
| The plugin throws an error | Connection closed after 2 ms | After 34 ms, when restarted at once |
| The process is killed | Connection closed after 1 ms | After 34 ms, when restarted at once |
| The plugin is stuck in an endless loop | **Not noticed.** The connection stays open and no message is answered | Not until someone kills it, which takes 4 ms |
| The server itself is killed | | The plugin is gone too, even if it ignores the closed connection. Tested on Windows only |

The server must therefore ask regularly whether a client is still there.

## What messages cost

200,000 changes sent from the server to a client in another process, including making and reading the JSON:

| Form of a change | Size | Changes per second, one in each message | Changes per second, 20 in each message |
| --- | --- | --- | --- |
| A patch with the full ID and path | 128 bytes | 73,000 | 580,000 |
| A patch with a short number instead of the ID | 80 bytes | 73,000 | 628,000 |
| An array: number, value, timestamp | 22 bytes | 76,000 | 656,000 |

- **Short numbers save bytes but hardly any time.** At 1,000 changes per second, the full form is 128 KB per second.
- **Sending several changes in one message is about eight times as fast.**
- A message and its answer take 0.05 ms, and 0.09 ms at the 99th percentile.

## A client that reads too slowly

A client stopped reading for three seconds while the server sent 50,000 messages.

- The first 881 messages, about 200 KB, disappeared into buffers in the system. What is in there can no longer be changed or combined.
- After that, `send` in Bun returns `-1`, and the server is told when the client has caught up.
- **When Bun's own limit was reached, the rest was dropped, and the client was not told.** With a limit of 1 MB, 44,437 messages were lost. The only sign is that `send` returns `0`.

The hub must therefore stop sending at the first `-1`, and decide itself what to keep, combine or drop.

## What was not measured

- Linux, a slower computer, or a real network.
- Encrypted connections.
- Binary stream data.
