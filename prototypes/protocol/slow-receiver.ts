// A client that is busy for 3 seconds while the hub sends. What does send() say, and is anything lost?
if (process.argv[2] === "client") {
  const socket = new WebSocket(process.argv[3]!);
  let count = 0, last = -1, gaps = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data as string);
    if (message.block) { const until = Date.now() + 3000; while (Date.now() < until); return; }
    if (message.end) { socket.send(JSON.stringify({ count, gaps })); count = 0; last = -1; gaps = 0; return; }
    if (message.i !== last + 1) gaps++;
    last = message.i; count++;
  };
} else {
  for (const limit of [2 ** 20, 2 ** 30]) {
    const connected = Promise.withResolvers<any>(), report = Promise.withResolvers<string>();
    let drains = 0;
    const server = Bun.serve({ port: 0, fetch: (r, s) => (s.upgrade(r) ? undefined : new Response("")),
      websocket: { backpressureLimit: limit, open: (s) => connected.resolve(s), message: (_, d) => report.resolve(String(d)), drain() { drains++; } } });
    const child = Bun.spawn(["bun", import.meta.path, "client", `ws://127.0.0.1:${server.port}`], { stderr: "inherit" });
    const socket = await connected.promise;
    socket.send('{"block":1}');
    await Bun.sleep(100);
    const results = { sent: 0, queued: 0, dropped: 0 };
    let firstQueued = -1, highest = 0;
    const text = "x".repeat(200);
    for (let i = 0; i < 50_000; i++) {
      const result = socket.send(JSON.stringify({ i, text }));
      if (result === 0) results.dropped++; else if (result === -1) { results.queued++; if (firstQueued < 0) firstQueued = i; } else results.sent++;
      highest = Math.max(highest, socket.getBufferedAmount());
      if (i % 100 === 0) await Bun.sleep(0);
    }
    while (socket.getBufferedAmount() > 0) await Bun.sleep(10);
    socket.send('{"end":1}');
    console.log(`limit ${limit / 2 ** 20} MB:`, results, `first queued after ${firstQueued} messages, highest buffer ${(highest / 2 ** 20).toFixed(1)} MB, drains ${drains}, client got`, await report.promise);
    child.kill(); server.stop(true);
  }
  process.exit(0);
}
