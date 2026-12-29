import { resolve } from "node:path";
import { createServer, normalizePath, type Plugin } from "vite";
import { packageFolderOf, type UiSource } from "./compile-ui.ts";
import { limitStyles } from "./limit-styles.ts";
import { viteConfig } from "./vite-config.ts";

/** The page as it is being edited. `address` is where to open it. */
export interface DevelopmentPage {
  readonly address: string;
  stop(): Promise<void>;
}

const web = `${import.meta.dir}/..`;

/** What the page has from the app, which the server puts in when the page is finished. */
export interface PageOfApp {
  /** By their addresses. */
  readonly files: ReadonlyMap<string, { readonly content: string | Uint8Array; readonly type: string }>;
  complete(page: string): string;
}

export interface DevelopmentPageOptions {
  app: PageOfApp;
  /** The plugins with UI. Their styles are limited to their own places, as in daily use. */
  plugins?: readonly UiSource[];
  preparedFolder?: string;
  pagePort?: number;
}

/**
 * Serves the page with Vite, which updates it while its source code is edited. The page finds F1 in the
 * same place as in daily use, because Vite passes that connection on to the hub, and also the requests for backups.
 *
 * A test that runs at the same time as `bun run dev` needs both options:
 * - `preparedFolder` is where Vite keeps what it has prepared, such as Vue. Two programs that share it can throw away what the other one uses.
 * - `pagePort` is 0 for any free port. With the usual one, Vite does not notice on Windows that another program has it,
 *   and the browser opens the page of that program.
 */
export async function startDevelopmentPage(hubUrl: string, { app, plugins = [], preparedFolder, pagePort }: DevelopmentPageOptions): Promise<DevelopmentPage> {
  const server = await createServer({
    ...viteConfig,
    plugins: [...viteConfig.plugins!, limitStyles(await findOwners(plugins)), servePageOf(app)],
    ...(preparedFolder !== undefined && { cacheDir: preparedFolder }),
    server: { host: "localhost", ...(pagePort !== undefined && { port: pagePort }), proxy: { "/f1": { target: hubUrl, ws: true }, "/backups": { target: hubUrl.replace(/^ws/, "http") } } },
  });
  await server.listen();
  return {
    address: server.resolvedUrls!.local[0]!,
    stop: () => server.close(),
  };
}

/** Does what the server does with the finished page. */
function servePageOf({ files, complete }: PageOfApp): Plugin {
  return {
    name: "f1-page-of-app",
    transformIndexHtml: { order: "pre", handler: complete },
    configureServer({ middlewares }) {
      middlewares.use((request, response, next) => {
        const file = files.get(request.url ?? "");
        if (!file) return next();
        response.setHeader("Content-Type", file.type);
        response.end(file.content);
      });
    },
  };
}

/** Finds out which plugin a file with styles belongs to, by its folder. What is in no such folder can be used by several. */
async function findOwners(plugins: readonly UiSource[]): Promise<(path: string) => string | undefined> {
  // Windows does not tell large letters from small ones.
  const comparable = (path: string) => normalizePath(resolve(path)).toLowerCase();
  const page = `${comparable(web)}/`;
  const folders = await Promise.all(plugins.map(async ({ name, uiFile }) => ({ name, folder: `${comparable(await packageFolderOf(uiFile))}/` })));
  return (path) => {
    const wanted = comparable(path);
    const owner = folders.find(({ folder }) => wanted.startsWith(folder));
    if (owner) return owner.name;
    return wanted.startsWith(page) ? undefined : "any";
  };
}

/** Where the page gets the UI of a plugin while it is served by Vite, which compiles each file when the browser asks for it. */
export function addressWhileEditing(uiFile: string): string {
  return `/@fs/${uiFile.replaceAll("\\", "/").replace(/^\//, "")}`;
}
