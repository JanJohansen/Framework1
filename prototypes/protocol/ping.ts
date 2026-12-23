if (process.argv[2]) {
  const s = new WebSocket(process.argv[2]);
  s.onmessage = () => { while (true) {} };
} else {
  let pongs = 0, socket: any; const open = Promise.withResolvers<void>();
  const server = Bun.serve({ port: 0, fetch: (r, s) => (s.upgrade(r) ? undefined : new Response("")), websocket: { sendPings: false, open(s) { socket = s; open.resolve(); }, message() {}, pong() { pongs++; } } });
  const child = Bun.spawn(["bun", import.meta.path, `ws://127.0.0.1:${server.port}`]);
  await open.promise; await Bun.sleep(200);
  socket.ping(); await Bun.sleep(300); console.log("healthy plugin, pongs:", pongs);
  socket.send("hang"); await Bun.sleep(300); pongs = 0;
  socket.ping(); await Bun.sleep(2000); console.log("hanging plugin, pongs:", pongs);
  child.kill(9); process.exit(0);
}
