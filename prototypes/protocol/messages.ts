// One producer process -> hub -> receiver process. Compares message formats and batching.
const role = process.argv[2];
const total = 200_000;
const formats: Record<string, (i: number) => any> = {
  "full patch, ID and path": (i) => ({ patch: `home-assistant/sensor.living_room_temperature_${i % 200}`, data: { outputs: { temperature: { value: 20 + (i % 50) / 10, ts: 1798034700000 + i } } } }),
  "number for the object": (i) => ({ patch: i % 200, data: { outputs: { temperature: { value: 20 + (i % 50) / 10, ts: 1798034700000 + i } } } }),
  "array: number, value, ts": (i) => [i % 200, 20 + (i % 50) / 10, 1798034700000 + i],
};
if (role === "client") {
  const socket = new WebSocket(process.argv[3]!);
  let seen = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data as string);
    if (message.echo) return socket.send(data as string);
    seen += message.batch ? message.batch.length : 1;
    if (seen >= total) { seen = 0; socket.send('{"done":true}'); }
  };
} else {
  let resolve: () => void, client: any;
  let connected = Promise.withResolvers<void>();
  const server = Bun.serve({ port: 0, fetch: (r, s) => (s.upgrade(r) ? undefined : new Response("")),
    websocket: { backpressureLimit: 2 ** 30, open(s) { client = s; connected.resolve(); }, message() { resolve(); } } });
  const child = Bun.spawn(["bun", import.meta.path, "client", `ws://127.0.0.1:${server.port}`], { stderr: "inherit" });
  await connected.promise;
  const reply = () => new Promise<void>((r) => (resolve = r));
  for (const [name, make] of Object.entries(formats)) {
    for (const size of [1, 20]) {
      const bytes = JSON.stringify(size === 1 ? make(7) : { batch: Array.from({ length: size }, (_, i) => make(i)) }).length / size;
      const wait = reply();
      const began = performance.now();
      for (let i = 0; i < total; i += size) {
        client.send(JSON.stringify(size === 1 ? make(i) : { batch: Array.from({ length: size }, (_, k) => make(i + k)) }));
        if (i % 2000 === 0) await Bun.sleep(0);
      }
      await wait;
      console.log(`${name}, ${size} per message: ${Math.round(total / (performance.now() - began) * 1000).toLocaleString()} changes/s, ${bytes.toFixed(0)} bytes each`);
    }
  }
  const times: number[] = [];
  for (let i = 0; i < 5000; i++) { const wait = reply(); const began = performance.now(); client.send('{"echo":1}'); await wait; times.push(performance.now() - began); }
  times.sort((a, b) => a - b);
  console.log(`round trip: median ${times[2500]!.toFixed(3)} ms, 99% ${times[4950]!.toFixed(3)} ms, slowest ${times[4999]!.toFixed(2)} ms`);
  child.kill(); process.exit(0);
}
