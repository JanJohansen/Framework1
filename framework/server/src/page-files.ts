import { readFileSync } from "node:fs";
import type { AppFiles, PageFile } from "./app-files.ts";

export interface PageFilesOptions {
  /** What the page has from the app. */
  app: AppFiles;
  pageFolder?: string;
  uiFolder?: string;
}

/**
 * Answers requests with the files of the finished web page, and with those of the plugins under `/plugins/`. The list of files is made once, so a request
 * can never lead to anything else on the computer. The files are kept in memory, so that they stay together with the F1 that
 * runs while those of a new version are made in the same folders.
 */
export function servePageFiles({ app, pageFolder, uiFolder }: PageFilesOptions): (request: Request) => Response {
  const files = new Map([...filesIn(pageFolder, "/"), ...filesIn(uiFolder, "/plugins/"), ...app.files]);
  const page = files.get("/index.html");
  if (page) files.set("/index.html", { ...page, content: app.complete(new TextDecoder().decode(page.content as Uint8Array<ArrayBuffer>)) });

  return (request) => {
    const { pathname } = new URL(request.url);
    const file = files.get(pathname === "/" ? "/index.html" : pathname);
    if (!file) return new Response("Not found", { status: 404 });
    // Those in folders have an address that changes with their content. The page itself has not, and neither has what describes F1 as an app.
    const neverChanges = pathname.lastIndexOf("/") > 0;
    return new Response(file.content, { headers: { "Content-Type": file.type, "Cache-Control": neverChanges ? "max-age=31536000, immutable" : "no-cache" } });
  };
}

function filesIn(folder: string | undefined, address: string): [string, PageFile][] {
  if (folder === undefined) return [];
  const paths = [...new Bun.Glob("**/*").scanSync({ cwd: folder })];
  return paths.map((path) => [address + path.replaceAll("\\", "/"), { content: readFileSync(`${folder}/${path}`), type: Bun.file(path).type }]);
}
