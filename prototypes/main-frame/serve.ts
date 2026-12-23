const server = Bun.serve({
  port: Number(process.env.PORT ?? 4180),
  hostname: "localhost",
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const file = Bun.file(`${import.meta.dir}/dist${pathname === "/" ? "/index.html" : pathname}`);
    return (await file.exists()) ? new Response(file, { headers: { "cache-control": "no-store" } }) : new Response("Not found", { status: 404 });
  },
});
console.log(`Open ${server.url}`);
