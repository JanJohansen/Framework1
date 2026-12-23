// Starts one plugin and prints its process ID, so that processes.ts can kill this server and see what happens to the plugin.
const server = Bun.serve({
  port: 0,
  fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("no")),
  websocket: { message(_, data) { if (String(data).includes("ready")) console.log(child.pid); } },
});
const child = Bun.spawn(["bun", import.meta.dir + "/plugin.ts", `ws://127.0.0.1:${server.port}`, "orphan"], { stdout: "ignore", stderr: "ignore" });
