# PROTOTYPE: plugin processes and messages

Throwaway code. It answers: what does a plugin process cost, how is a crashed one noticed and restarted, and how much do JSON messages over WebSocket cost?

```
bun processes.ts      # memory, start-up time, crash, hang, and a killed server
bun messages.ts       # message formats, batching, latency
bun slow-receiver.ts  # what Bun does when a client reads too slowly
bun orphan-check.ts   # does a plugin outlive a killed server?
bun ping.ts           # does a hanging plugin answer a WebSocket ping?
```

`processes.ts` reads memory through PowerShell and therefore runs only on Windows.
