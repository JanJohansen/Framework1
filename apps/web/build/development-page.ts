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
 */
export async function startDevelopmentPage(hubUrl: string): Promise<DevelopmentPage> {
  const server = await createServer({ ...viteConfig, server: { host: "localhost", proxy: { "/f1": { target: hubUrl, ws: true } } } });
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
