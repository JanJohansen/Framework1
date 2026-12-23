const directory = import.meta.dir;
type Plugin = { process: Bun.Subprocess; started: number; ready: PromiseWithResolvers<number>; socket?: any };
const plugins = new Map<string, Plugin>();
const closed = new Map<string, number>();
const pongs = new Map<any, number>();

const server = Bun.serve<{ name: string }>({
  port: 0,
  fetch: (request, server) => (server.upgrade(request, { data: { name: "" } }) ? undefined : new Response("no")),
  websocket: {
    message(socket, data) {
      const message = JSON.parse(String(data));
      if (message.hello) { socket.data.name = message.hello; plugins.get(message.hello)!.socket = socket; }
      if (message.ready) { const plugin = plugins.get(message.ready)!; plugin.ready.resolve(performance.now() - plugin.started); }
      if (message.pong) pongs.set(socket, performance.now());
    },
    close(socket) { closed.set(socket.data.name, performance.now()); },
  },
});

function start(name: string) {
  const plugin: Plugin = {
    started: performance.now(),
    ready: Promise.withResolvers<number>(),
    process: Bun.spawn(["bun", directory + "/plugin.ts", `ws://127.0.0.1:${server.port}`, name], { stdout: "ignore", stderr: "ignore" }),
  };
  plugins.set(name, plugin);
  return plugin;
}
function memory(ids: number[]) {
  const result = Bun.spawnSync(["powershell", "-NoProfile", "-Command", `Get-Process -Id ${ids.join(",")} | ForEach-Object { "$($_.WorkingSet64) $($_.PrivateMemorySize64)" }`]);
  const rows = result.stdout.toString().trim().split(/\r?\n/).map((line) => line.split(" ").map(Number));
  const average = (column: number) => rows.reduce((sum, row) => sum + row[column]!, 0) / rows.length / 2 ** 20;
  return `working set ${average(0).toFixed(0)} MB, private ${average(1).toFixed(0)} MB`;
}
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]!;
const ms = (value: number) => value.toFixed(1) + " ms";

console.log("== Start-up and memory");
for (const count of [1, 10, 30]) {
  const began = performance.now();
  const group = Array.from({ length: count }, (_, i) => start(`p${count}-${i}`));
  const times = await Promise.all(group.map((plugin) => plugin.ready.promise));
  const all = performance.now() - began;
  await Bun.sleep(1500);
  console.log(`${count} at once: median ${ms(median(times))}, all ready after ${ms(all)}; each: ${memory(group.map((p) => p.process.pid))}`);
  for (const plugin of group) plugin.process.kill();
  await Promise.all(group.map((plugin) => plugin.process.exited));
}
{
  const times: number[] = [];
  for (let i = 0; i < 15; i++) { const plugin = start(`single-${i}`); times.push(await plugin.ready.promise); plugin.process.kill(); await plugin.process.exited; }
  console.log(`one at a time, 15 times: median ${ms(median(times))}, slowest ${ms(Math.max(...times))}`);
}

console.log("== Threads in one process, for comparison");
{
  const before = process.memoryUsage().rss;
  const began = performance.now();
  const workers = Array.from({ length: 10 }, () => new Worker(directory + "/worker.ts"));
  await Promise.all(workers.map((worker) => new Promise((resolve) => (worker.onmessage = resolve))));
  console.log(`10 workers ready after ${ms(performance.now() - began)}, each ${((process.memoryUsage().rss - before) / 10 / 2 ** 20).toFixed(0)} MB`);
  workers.forEach((worker) => worker.terminate());
}

console.log("== Crash");
for (const how of ["throw", "kill"]) {
  const noticed: number[] = [], exited: number[] = [], back: number[] = [];
  for (let i = 0; i < 10; i++) {
    const name = `${how}-${i}`;
    const plugin = start(name);
    await plugin.ready.promise;
    closed.delete(name);
    const began = performance.now();
    if (how === "throw") plugin.socket.send(JSON.stringify({ do: "throw" })); else plugin.process.kill(9);
    await plugin.process.exited;
    exited.push(performance.now() - began);
    while (!closed.has(name)) await Bun.sleep(0);
    noticed.push(closed.get(name)! - began);
    const again = start(name);
    await again.ready.promise;
    back.push(performance.now() - began);
    again.process.kill();
  }
  console.log(`${how}: socket closed after ${ms(median(noticed))}, exit seen after ${ms(median(exited))}, announced again after ${ms(median(back))}; exit code ${plugins.get(how + "-0")!.process.exitCode}`);
}

console.log("== Hang (endless loop)");
{
  const plugin = start("hang");
  await plugin.ready.promise;
  plugin.socket.send(JSON.stringify({ do: "hang" }));
  await Bun.sleep(200);
  const sent = performance.now();
  plugin.socket.send(JSON.stringify({ ping: 1 }));
  await Bun.sleep(5000);
  console.log(`socket closed: ${closed.has("hang")}, answered a message sent during the loop: ${(pongs.get(plugin.socket) ?? 0) > sent}, exited: ${plugin.process.exitCode !== null}`);
  const began = performance.now();
  plugin.process.kill(9);
  await plugin.process.exited;
  console.log(`killed after ${ms(performance.now() - began)}`);
}

console.log("== Server killed");
{
  const child = Bun.spawn(["bun", directory + "/server-to-kill.ts"], { stdout: "pipe", stderr: "ignore" });
  const reader = child.stdout.getReader();
  const id = Number(new TextDecoder().decode((await reader.read()).value));
  child.kill(9);
  await child.exited;
  const alive = () => { try { process.kill(id, 0); return true; } catch { return false; } };
  const began = performance.now();
  while (alive() && performance.now() - began < 5000) await Bun.sleep(5);
  console.log(alive() ? "plugin is still running after 5 s" : `plugin, which exits when its connection closes, was gone after ${ms(performance.now() - began)}`);
  if (alive()) process.kill(id);
}
server.stop(true);
process.exit(0);
