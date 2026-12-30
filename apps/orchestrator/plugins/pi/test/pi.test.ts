import type { Question } from "@orchestrator/sdk";
import { tryHarness, until, type TriedHarness } from "@orchestrator/sdk/testing";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findPi } from "../src/plugin-server/find-pi.ts";
import type { Setup } from "../src/plugin-server/messages.ts";
import { startPi } from "../src/plugin-server/pi-process.ts";
import { piToTest } from "./pi-to-test.ts";

const setup: Setup = { address: "http://127.0.0.1:9/v1", models: [{ id: "made-up/model", contextSize: 32_000 }], tools: [{ name: "read_file", description: "Reads", parameters: { type: "object", properties: {} } }] };

describe("Pi is not used", () => {
  let folder: string;
  beforeEach(async () => void (folder = await mkdtemp(join(tmpdir(), "f1-pi-test-"))));
  afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 }));

  /** Starts a program that stands in for Pi and does what the code says. */
  async function startInstead(code: string, more: Partial<Setup> = {}) {
    const program = join(folder, "instead-of-pi.ts");
    await Bun.write(program, code);
    return startPi({ program, folder, setup: { ...setup, ...more }, onAsk: async () => ({}), onEvent() {}, onLost() {} });
  }
  const tellsTools = (tools: string[]) => `console.log(JSON.stringify({ type: "extension_ui_request", id: "1", method: "setStatus", statusKey: "f1", statusText: ${JSON.stringify(JSON.stringify(tools))} })); await Bun.sleep(1e9);`;

  test("when it has a tool that is not from F1", async () => {
    await expect(startInstead(tellsTools(["read_file", "bash"]))).rejects.toThrow("Pi has other tools than those of F1, so it is not used: bash, read_file");
  });

  test("when a tool of F1 is missing", async () => {
    await expect(startInstead(tellsTools([]))).rejects.toThrow("other tools");
  });

  test("when it ends before the extension has told that it is there", async () => {
    await expect(startInstead(`console.error("Something is wrong"); process.exit(3);`)).rejects.toThrow("Pi has ended (exit code 3). Something is wrong");
  });

  test.skipIf(!findPi())("when the extension cannot be loaded", async () => {
    // The extension fails on a setup without tools.
    await expect(startPi({ program: findPi()!, folder, setup: { ...setup, tools: undefined as never }, onAsk: async () => ({}), onEvent() {}, onLost() {} })).rejects.toThrow("Failed to load extension");
  });
});

describe.skipIf(!findPi())("an agent in Pi, which must be installed", () => {
  let tried: TriedHarness;
  beforeEach(async () => void (tried = await tryHarness(piToTest)));
  afterEach(() => tried.stop());
  const write = { tool: "write_file", given: { path: "a.txt", content: "Hello" } };
  const written = () => existsSync(join(tried.folder, "a.txt"));
  const says = (wanted: string) => until(() => tried.told.some(({ text }) => text === wanted));

  test("the model gets the tools of F1 only, and cannot use one that Pi has of its own", async () => {
    tried.model.answerWith(({ messages }) => (messages.at(-1)!.role === "tool" ? { says: "Done" } : { uses: [{ tool: "bash", given: { command: "echo 1 > a.txt" } }, { tool: "write", given: { path: "a.txt", content: "Hello" } }] }));
    await tried.start("Try it", { mode: "Accept edits" });
    await says("Done");
    expect([...tried.model.asked[0]!.tools].sort()).toEqual(["find_in_files", "read_file", "run_command", "write_file"]);
    expect(written()).toBe(false);
    expect(tried.told.filter(({ type }) => type === "tool").map(({ tool }) => [tool!.name, tool!.failed])).toEqual([["bash", true], ["write", true]]);
  });

  test("the guard decides, and a person is asked in Manual", async () => {
    tried.model.answerWith(({ messages, last }) => (messages.at(-1)!.role !== "tool" ? { uses: [write] } : { says: last.includes("said no") ? "I will not" : "Written" }));
    await tried.start("Write it");
    const answer = async (choice: string) => {
      await tried.untilOutput("status", "waiting");
      expect(written()).toBe(false);
      await tried.call("answer", { question: ((await tried.output("question")) as Question & { id: string }).id, choice });
    };
    await answer("no");
    await says("I will not");
    await tried.untilOutput("status", "free");
    await tried.call("send", { text: "Do it anyway" });
    await answer("yes");
    await says("Written");
    expect(written()).toBe(true);
  });

  test("an open question is taken back when it is interrupted, and nothing is done", async () => {
    tried.model.answerWith(({ last }) => (last === "Hello" ? { says: "Hello to you" } : { uses: [write] }));
    await tried.start("Write it");
    await tried.untilOutput("status", "waiting");
    await tried.call("interrupt");
    await tried.untilOutput("status", "free");
    expect(await tried.output("question")).toBeUndefined();
    await tried.call("send", { text: "Hello" });
    await says("Hello to you");
    expect(written()).toBe(false);
  });

  test("each request has the instructions of the session and the mode as it is now, and nothing of what Pi says by itself", async () => {
    const hold = Promise.withResolvers<{ uses: (typeof write)[] }>();
    tried.model.answerWith(({ messages }) => (messages.at(-1)!.role === "tool" ? { says: "Written" } : hold.promise));
    await tried.start("Write it");
    await until(() => tried.model.asked.length === 1);
    await tried.call("setMode", { mode: "Accept edits" });
    await tried.untilOutput("mode", "Accept edits");
    hold.resolve({ uses: [write] });
    await says("Written");
    const instructions = tried.model.asked.map(({ messages }) => String(messages[0]!.content));
    expect(instructions[0]).toStartWith("You are Developer 1.\n\nThe permission mode is Manual.");
    expect(instructions[1]).toStartWith("You are Developer 1.\n\nThe permission mode is Accept edits.");
    expect(tried.told.find(({ type }) => type === "request")?.request?.instructions).toBe(instructions[0]!);
    expect(written()).toBe(true);
  });

  test("a message that comes while it works is read before the next request", async () => {
    const hold = Promise.withResolvers<{ uses: { tool: string; given: Record<string, unknown> }[] }>();
    tried.model.answerWith(({ messages }) => (messages.length > 2 ? { says: "Both read" } : hold.promise));
    await tried.start("one");
    await until(() => tried.model.asked.length === 1);
    await tried.call("send", { text: "two", from: "Tester 1" });
    hold.resolve({ uses: [{ tool: "find_in_files", given: { text: "x" } }] });
    await says("Both read");
    expect(tried.model.asked).toHaveLength(2);
    expect(tried.model.asked[1]!.last).toBe("Tester 1 says: two");
    expect(tried.told.filter(({ from }) => from === "person").map(({ text }) => text)).toEqual(["one", "Tester 1: two"]);
  });

  test("a message that is not read when it is interrupted is read next", async () => {
    const never = Promise.withResolvers<{ says: string }>();
    tried.model.answerWith(() => never.promise);
    await tried.start("one");
    await until(() => tried.model.asked.length === 1);
    await tried.call("send", { text: "two" });
    tried.model.answerWith(({ messages }) => ({ says: JSON.stringify(messages).includes("two") ? "Read two" : "Only one" }));
    await tried.call("interrupt");
    await says("Read two");
    await tried.untilOutput("status", "free");
    never.resolve({ says: "" });
  });

  test("the next model is used when the first one fails, and the last one says why", async () => {
    tried.model.answerWith(({ model }) => (model === "made-up/model" ? { says: "Not enough memory", refusal: 500 } : { says: `I am ${model}` }));
    await tried.call("setModels", { models: ["made-up/model", "made-up/second"] });
    await tried.start("Hello");
    await says("I am made-up/second");
    await tried.untilOutput("status", "free");
    expect(tried.told.some(({ from, text }) => from === "harness" && /made-up\/model could not be used: .*Not enough memory.*made-up\/second is used instead/.test(text!))).toBe(true);
    tried.model.answerWith(() => ({ says: "Not enough memory", refusal: 500 }));
    await tried.call("send", { text: "And now?" });
    await until(() => tried.told.some(({ text }) => text?.startsWith("It stopped, since something went wrong") ?? false));
    await tried.untilOutput("status", "free");
  });

  test("a use with wrong arguments, which Pi refuses by itself, is told about too", async () => {
    tried.model.answerWith(({ messages }) => (messages.at(-1)!.role === "tool" ? { says: "Sorry" } : { uses: [{ tool: "write_file", given: { content: "Hello" } }] }));
    await tried.start("Write it", { mode: "Accept edits" });
    await says("Sorry");
    expect(tried.told.filter(({ type, end }) => type === "tool" && end).map(({ tool }) => [tool!.name, tool!.failed])).toEqual([["write_file", true]]);
  });

  test("a program with models that wants no key is sent none", async () => {
    await tried.start("Hello");
    await says("Fine.");
    expect(new Set(tried.model.keys)).toEqual(new Set([null]));
  });

  test("a key is sent as it is", async () => {
    await tried.hub.configure("pi/models", { address: tried.model.address, key: "$very-!secret" });
    await until(() => tried.model.keys.includes("Bearer $very-!secret"));
    await tried.start("Hello");
    await says("Fine.");
    expect(tried.model.keys.at(-1)).toBe("Bearer $very-!secret");
  });
});
