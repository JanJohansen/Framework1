import { randomBytes } from "node:crypto";

/** What F1 is made from, as it is in the folder now, also what is not committed. */
const files = ["package.json", "bun.lock", "bunfig.toml", "tsconfig.json", "apps", "packages", "plugins", "docker"];

/**
 * A Git server that gives the source of F1 only to whoever has the token, as GitHub does with a private repo. `serveSource` copies the source to a
 * repo of its own in `folder`, so the one of the project is not touched.
 */
export interface ServedSource {
  /** For a container, with the branch. */
  readonly address: string;
  readonly token: string;
  /** How many requests with the token there have been. */
  fetches(): number;
  stop(): void;
}

export async function serveSource(root: string, folder: string): Promise<ServedSource> {
  const repo = `${folder}/f1.git`;
  await git(["init", "--quiet", "--bare", "--initial-branch=main", repo]);
  const own = ["--git-dir", repo, "--work-tree", root, "-c", "core.bare=false", "-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "core.safecrlf=false"];
  await git([...own, "add", "--", ...files], root);
  await git([...own, "commit", "--quiet", "--message", "The source"], root);

  const token = randomBytes(16).toString("hex");
  let count = 0;
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(request) {
      const [, password] = atob(/^Basic (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "").split(":");
      if (password !== token) return new Response("Who are you?", { status: 401, headers: { "www-authenticate": 'Basic realm="F1"' } });
      count++;
      return answer(request, folder);
    },
  });
  return { address: `http://host.docker.internal:${server.port}/f1.git#main`, token, fetches: () => count, stop: () => void server.stop(true) };
}

/** Git has a program that answers one request, which it gets as a web server of the old sort gives it. */
async function answer(request: Request, folder: string): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const given = {
    GIT_PROJECT_ROOT: folder,
    GIT_HTTP_EXPORT_ALL: "1",
    PATH_INFO: pathname,
    QUERY_STRING: search.slice(1),
    REQUEST_METHOD: request.method,
    CONTENT_TYPE: request.headers.get("content-type") ?? "",
    HTTP_CONTENT_ENCODING: request.headers.get("content-encoding") ?? "",
    GIT_PROTOCOL: request.headers.get("git-protocol") ?? "",
  };
  const program = Bun.spawn(["git", "http-backend"], { env: { ...process.env, ...given }, stdin: await request.bytes(), stdout: "pipe", stderr: "inherit" });
  const output = Buffer.from(await program.stdout.bytes());
  const end = output.indexOf("\r\n\r\n");
  const headers = new Headers(output.subarray(0, end).toString().split("\r\n").map((line) => line.split(/: (.*)/s).slice(0, 2) as [string, string]));
  const status = Number.parseInt(headers.get("status") ?? "200");
  headers.delete("status");
  return new Response(output.subarray(end + 4), { status, headers });
}

async function git(command: string[], cwd?: string): Promise<void> {
  const running = Bun.spawn(["git", ...command], { cwd, stdout: "ignore", stderr: "pipe" });
  const [problem, exitCode] = await Promise.all([running.stderr.text(), running.exited]);
  if (exitCode !== 0) throw new Error(`git ${command.at(0)}: ${problem}`);
}
