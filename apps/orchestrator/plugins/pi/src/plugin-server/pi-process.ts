import { linesIn } from "@orchestrator/sdk/program";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { channel, keyVariable, noKey, placeOfInstructions, setupFile, type Asked, type Setup } from "./messages.ts";

/** An answer of the model, as Pi tells about it. */
export interface PiAnswer {
  role: "assistant";
  content: ({ type: "text"; text: string } | { type: "thinking"; thinking: string } | { type: "toolCall" })[];
  usage: { input: number; output: number; cacheRead: number; cacheWrite: number };
  stopReason: "stop" | "length" | "toolUse" | "error" | "aborted";
  errorMessage?: string;
}
export type PiMessage = PiAnswer | { role: "user"; content: string | { type: string; text?: string }[] } | { role: "toolResult" };

/** The events of Pi that are used. It has more of them. */
export type PiEvent =
  | { type: "agent_start" | "agent_end" | "compaction_start" }
  | { type: "compaction_end"; errorMessage?: string }
  | { type: "message_start" | "message_update" | "message_end"; message: PiMessage }
  | { type: "tool_execution_start"; toolCallId: string; toolName: string; args: Record<string, unknown> }
  | { type: "tool_execution_end"; toolCallId: string; toolName: string; result?: { content?: { type: string; text?: string }[] }; isError: boolean }
  | { type: "extension_error"; event: string; error: string };

/** Pi, while it runs. Get it with `startPi`. */
export interface PiProcess {
  /** Sends a command of the RPC mode of Pi, and gives the data of its answer. Fails with what Pi says when it refuses. */
  request(command: { type: string } & Record<string, unknown>): Promise<unknown>;
  /** Ends Pi at once. It has nothing to save, since the log is in F1. */
  end(): Promise<void>;
}

export interface PiOptions {
  /** The path of the program of Pi. */
  readonly program: string;
  readonly key?: string;
  readonly setup: Setup;
  /** What the extension asks. When it fails, the extension is told that it was interrupted. */
  onAsk(asked: Asked): Promise<unknown>;
  onEvent(event: PiEvent): void;
  /** Pi has ended although nobody wanted it to. */
  onLost(reason: string): void;
}

type FromPi = PiEvent | { type: "response"; id?: string; success: boolean; data?: unknown; error?: string } | { type: "extension_ui_request"; id: string; method: string; title?: string; placeholder?: string; statusKey?: string; statusText?: string };

/**
 * Starts Pi, and is finished when it is ready. Pi gets an empty folder as its own, so that neither the settings, the logins nor the extensions of the user are used. It
 * fails if our extension does not say that it is there, or if Pi has any other tool than those in the setup, since Pi would otherwise do things without the guard.
 */
export async function startPi({ program, key, setup, onAsk, onEvent, onLost }: PiOptions): Promise<PiProcess> {
  const own = await mkdtemp(join(tmpdir(), "f1-pi-"));
  await writeFile(join(own, setupFile), JSON.stringify(setup));
  const process = Bun.spawn(
    [
      globalThis.process.execPath, program, "--mode", "rpc", "--no-session", "--offline", "--no-builtin-tools", "--no-extensions", "--extension", join(import.meta.dir, "extension.ts"),
      "--no-skills", "--no-prompt-templates", "--no-themes", "--no-context-files", "--no-approve", "--system-prompt", placeOfInstructions,
    ],
    {
      // Not the folder of the task, which Windows would then not let anybody remove. Pi does nothing there itself.
      cwd: own, stdin: "pipe", stdout: "pipe", stderr: "pipe", windowsHide: true,
      env: { ...globalThis.process.env, PI_CODING_AGENT_DIR: own, PI_OFFLINE: "1", PI_SKIP_VERSION_CHECK: "1", [keyVariable]: key ?? noKey },
    },
  );
  const errors = new Response(process.stderr).text();
  const ready = Promise.withResolvers<void>();
  const requests = new Map<string, { resolve(data: unknown): void; reject(error: Error): void }>();
  let isReady = false;
  let isEnding = false;

  function send(message: object) {
    process.stdin.write(`${JSON.stringify(message)}\n`);
    process.stdin.flush();
  }

  function receive(message: FromPi) {
    if (message.type === "response") {
      const request = requests.get(message.id ?? "");
      requests.delete(message.id ?? "");
      if (message.success) request?.resolve(message.data);
      else request?.reject(new Error(message.error ?? "Pi refused it"));
    } else if (message.type !== "extension_ui_request") onEvent(message);
    else if (message.method === "setStatus" && message.statusKey === channel) {
      const wanted = setup.tools.map(({ name }) => name).sort();
      const tools = (JSON.parse(message.statusText!) as string[]).sort();
      if (Bun.deepEquals(tools, wanted)) ready.resolve();
      else ready.reject(new Error(`Pi has other tools than those of F1, so it is not used: ${tools.join(", ")}`));
    } else if (message.method === "input" && message.title === channel) {
      onAsk(JSON.parse(message.placeholder!) as Asked).then(
        (answer) => !isEnding && send({ type: "extension_ui_response", id: message.id, value: JSON.stringify(answer) }),
        () => !isEnding && send({ type: "extension_ui_response", id: message.id, cancelled: true }),
      );
    }
  }

  async function follow() {
    for await (const line of linesIn(process.stdout as unknown as AsyncIterable<Uint8Array>)) {
      let message: FromPi;
      try {
        message = JSON.parse(line) as FromPi;
      } catch {
        console.error(`Pi: ${line.slice(0, 500)}`);
        continue;
      }
      if (!isEnding) receive(message);
    }
    const code = await process.exited;
    await rm(own, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
    const reason = `Pi has ended (exit code ${code}). ${(await errors).trim().slice(-500)}`.trim();
    ready.reject(new Error(reason));
    for (const { reject } of requests.values()) reject(new Error(reason));
    if (isReady && !isEnding) onLost(reason);
  }
  const followed = follow();

  const pi: PiProcess = {
    request(command) {
      const { promise, resolve, reject } = Promise.withResolvers<unknown>();
      const id = crypto.randomUUID();
      requests.set(id, { resolve, reject });
      send({ ...command, id });
      return promise;
    },
    async end() {
      isEnding = true;
      process.kill("SIGKILL");
      await followed;
    },
  };
  try {
    await ready.promise;
    isReady = true;
    return pi;
  } catch (error) {
    await pi.end();
    throw error;
  }
}
