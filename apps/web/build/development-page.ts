import { createServer } from "vite";
import { viteConfig } from "./vite-config.ts";

/** The page as it is being edited. `address` is where to open it. */
export interface DevelopmentPage {
  readonly address: string;
  stop(): Promise<void>;
}

/**
 * Serves the page with Vite, which updates it while its source code is edited. The page finds F1 in the
 * same place as in daily use, because Vite passes that connection on to the hub.
 *
 * A test that runs at the same time as `bun run dev` needs both options:
 * - `preparedFolder` is where Vite keeps what it has prepared, such as Vue. Two programs that share it can throw away what the other one uses.
 * - `pagePort` is 0 for any free port. With the usual one, Vite does not notice on Windows that another program has it,
 *   and the browser opens the page of that program.
 */
export async function startDevelopmentPage(hubUrl: string, { preparedFolder, pagePort }: { preparedFolder?: string; pagePort?: number } = {}): Promise<DevelopmentPage> {
  const server = await createServer({ ...viteConfig, ...(preparedFolder !== undefined && { cacheDir: preparedFolder }), server: { host: "localhost", ...(pagePort !== undefined && { port: pagePort }), proxy: { "/f1": { target: hubUrl, ws: true } } } });
  await server.listen();
  return {
    address: server.resolvedUrls!.local[0]!,
    stop: () => server.close(),
  };
}

/** Where the page gets the UI of a plugin while it is served by Vite, which compiles each file when the browser asks for it. */
export function addressWhileEditing(uiFile: string): string {
  return `/@fs/${uiFile.replaceAll("\\", "/").replace(/^\//, "")}`;
}
