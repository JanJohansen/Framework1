import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Question } from "@orchestrator/sdk";
import { tryHarness, until, type TriedHarness } from "@orchestrator/sdk/testing";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { startSimpleHarness } from "../src/plugin-server/simple-harness.ts";

let tried: TriedHarness;
beforeEach(async () => {
  tried = await tryHarness({
    name: "simple-harness",
    async serve(f1, { address }, hub) {
      await hub.configure("simple-harness/models", { address });
      return startSimpleHarness(f1);
    },
  });
});
afterEach(() => tried.stop());

/** Waits until the agent asks something, and gives the question. */
async function question(): Promise<Question & { id: string }> {
  await tried.untilOutput("status", "waiting");
  return (await tried.output("question")) as Question & { id: string };
}
const write = { tool: "write_file", given: { path: "a.txt", content: "Hello" } };
const written = () => Bun.file(join(tried.folder, "a.txt")).exists();

test("in Manual, a change waits for a person, who sees all of it", async () => {
  tried.model.answerWith(({ messages }) => (messages.at(-1)!.role === "tool" ? { says: "Written" } : { uses: [write] }));
  await tried.start("Write it");
  const asked = await question();
  expect(asked.detail).toContain("+ Hello");
  expect(asked.choices).toEqual(["yes", "no"]);
  expect(await written()).toBe(false);
  await tried.call("answer", { question: asked.id, choice: "yes" });
  await until(() => tried.told.some(({ text }) => text === "Written"));
  expect(await written()).toBe(true);
  expect(await tried.output("question")).toBeUndefined();
  expect(tried.told.findLast(({ type }) => type === "question")?.question?.answer).toBe("yes");
});

test("a no tells the model what it can do instead, with what the person wrote", async () => {
  tried.model.answerWith(({ last }) => (last.includes("said no") ? { says: "I will not" } : { uses: [{ tool: "run_command", given: { command: "whoami" } }] }));
  await tried.start("Try it", { allowedCommands: ["bun test"] });
  await tried.call("answer", { question: (await question()).id, choice: "no", comment: "Not now" });
  await until(() => tried.told.some(({ text }) => text === "I will not"));
  const { last } = tried.model.asked.at(-1)!;
  expect(last).toContain("They wrote: Not now");
  expect(last).toContain("`bun test`");
});

test("always puts exactly that command on the list, and it is not asked about again", async () => {
  const command = "echo hello";
  tried.model.answerWith(({ messages }) => (messages.filter(({ role }) => role === "tool").length < 2 ? { uses: [{ tool: "run_command", given: { command } }] } : { says: "Both are done" }));
  await tried.start("Say hello twice");
  await tried.call("answer", { question: (await question()).id, choice: "always" });
  await until(() => tried.told.some(({ text }) => text === "Both are done"));
  expect(await tried.output("allowedCommands")).toEqual([command]);
  expect(new Set(tried.told.filter(({ type }) => type === "question").map(({ id }) => id)).size).toBe(1);
});

test("the mode can be changed while it works, and the next tool follows it", async () => {
  const hold = Promise.withResolvers<{ uses: (typeof write)[] }>();
  tried.model.answerWith(({ messages }) => (messages.at(-1)!.role === "tool" ? { says: "Written" } : hold.promise));
  await tried.start("Write it");
  await until(() => tried.model.asked.length === 1);
  await tried.call("setMode", { mode: "Accept edits" });
  await tried.untilOutput("mode", "Accept edits");
  hold.resolve({ uses: [write] });
  await until(() => tried.told.some(({ text }) => text === "Written"));
  expect(tried.told.some(({ type }) => type === "question")).toBe(false);
  expect(await written()).toBe(true);
});

test("an answer to something else, or one that is not a choice, does nothing", async () => {
  tried.model.answerWith(() => ({ uses: [write] }));
  await tried.start("Write it");
  const { id } = await question();
  await tried.call("answer", { question: "other", choice: "yes" });
  await tried.call("answer", { question: id, choice: "always" });
  expect((await question()).id).toBe(id);
  await tried.call("interrupt");
  await tried.untilOutput("status", "free");
  expect(await tried.output("question")).toBeUndefined();
  expect(await written()).toBe(false);
});

test("an interrupted command ends, and so does one that runs when the harness ends", async () => {
  // It writes a file when it begins, and would run for minutes.
  const command = process.platform === "win32" ? "Set-Content begun.txt 1; ping -n 300 127.0.0.1" : "echo 1 > begun.txt; sleep 300";
  const begun = join(tried.folder, "begun.txt");
  tried.model.answerWith(() => ({ uses: [{ tool: "run_command", given: { command } }] }));
  await tried.start("Wait", { allowedCommands: [command] });
  await until(() => existsSync(begun));
  await tried.call("interrupt");
  await tried.untilOutput("status", "free");
  await rm(begun);
  await tried.call("send", { text: "Again" });
  await until(() => existsSync(begun));
  // After the test, the folder could not be removed if the command was left behind.
});
