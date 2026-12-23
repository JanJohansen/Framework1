const server = Bun.serve({ port: 4179, async fetch(request) {
  const path = new URL(request.url).pathname;
  if (path === "/results") { await Bun.write("results.json", await request.text()); return new Response("ok"); }
  const file = Bun.file(`dist${path === "/" ? "/index.html" : path}`);
  return (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
} });
console.log(`Open ${server.url}`);
