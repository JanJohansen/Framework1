// Does a plugin that ignores the closed connection survive when the server is killed?
await Bun.write(import.meta.dir + "/ignoring.tmp.ts", `const s=new WebSocket(process.argv[2]!); s.onopen=()=>s.send("ready"); setInterval(()=>{},1000);`);
await Bun.write(import.meta.dir + "/server.tmp.ts", `
const server = Bun.serve({ port: 0, fetch: (r, s) => (s.upgrade(r) ? undefined : new Response("")), websocket: { message() { console.log(child.pid); } } });
const child = Bun.spawn(["bun", import.meta.dir + "/" + process.argv[2], "ws://127.0.0.1:" + server.port, "x"], { stdout: "ignore", stderr: "ignore" });`);
for (const file of ["plugin.ts", "ignoring.tmp.ts"]) {
  const child = Bun.spawn(["bun", import.meta.dir + "/server.tmp.ts", file], { stdout: "pipe", stderr: "inherit" });
  const id = parseInt(new TextDecoder().decode((await child.stdout.getReader().read()).value));
  const alive = () => { try { process.kill(id, 0); return true; } catch { return false; } };
  const before = alive();
  child.kill(9); await child.exited;
  await Bun.sleep(1000);
  console.log(file, "id", id, "alive before", before, "alive 1 s after server was killed", alive());
  if (alive()) process.kill(id);
}
process.exit(0);
