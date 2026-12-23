/**
 * Answers requests with the files of the finished web page. The list of files is made once, so a request
 * can never lead to anything else on the computer.
 */
export function servePageFiles(folder: string): (request: Request) => Response {
  const paths = [...new Bun.Glob("**/*").scanSync({ cwd: folder })];
  const files = new Map(paths.map((path) => [`/${path.replaceAll("\\", "/")}`, Bun.file(`${folder}/${path}`)]));

  return (request) => {
    const { pathname } = new URL(request.url);
    const file = files.get(pathname === "/" ? "/index.html" : pathname);
    if (!file) return new Response("Not found", { status: 404 });
    // The other files have a name that changes with their content.
    const isPage = pathname === "/" || pathname === "/index.html";
    return new Response(file, { headers: { "Cache-Control": isPage ? "no-cache" : "max-age=31536000, immutable" } });
  };
}
