import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startModelProviders } from "@f1/model-providers/start";
import type { LiveObject } from "@f1/sdk";
import { startTestHub } from "@f1/test-hub";
import { startMadeUpModel, until, type Asked, type MadeUpAnswer } from "@f1/orchestrator-sdk/testing";
import { startOrchestrator } from "../../../plugins/orchestrator/src/plugin-server/orchestrator.ts";
import { startSimpleHarness } from "../../../plugins/simple-harness/src/plugin-server/simple-harness.ts";
import { practiceAccess } from "../practice/models.ts";
import { makeWordCounter } from "../practice/word-counter.ts";

/* The story of the first prototype, with the real harness, a real repo and a made-up model: a program that counts words is to take several files, and to count lines. */

const folder = realpathSync(mkdtempSync(join(tmpdir(), "f1-story-")));
const project = join(folder, "word-counter");
makeWordCounter(project);
const model = startMadeUpModel(decide);
const hub = await startTestHub({ plugins: ["simple-harness", "orchestrator", "model-providers"], access: practiceAccess });
const providers = await startModelProviders(await hub.connect("model-providers"), { lookEvery: 1e8, retryTimes: [1e8] });
await hub.configure("simple-harness/models", { address: model.address });
const harness = startSimpleHarness(await hub.connect("simple-harness"));
const orchestrator = await hub.connect("orchestrator");
const end = await startOrchestrator(orchestrator, { filesFolder: folder, url: hub.url });
const person = await hub.connectAdministrator();
afterAll(async () => {
  orchestrator.close();
  end();
  await harness.stop();
  await providers.stop();
  await hub.stop();
  await model.stop();
  rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});

/** Git on Windows can write other line ends. */
const read = (path: string) => readFileSync(join(project, path), "utf8").replaceAll("\r\n", "\n");
const use = (tool: string, given: Record<string, unknown> = {}): MadeUpAnswer => ({ uses: [{ tool, given }] });
const report = (result: string, outcome = "done") => use("report", { outcome, result });
const runTests = use("run_command", { command: "bun run test" });
const finished: MadeUpAnswer = { says: "Finished." };

/** What each agent does, from what it has been told and how many answers it has given since then. */
function decide({ messages, last }: Asked): MadeUpAnswer {
  const name = /^You are ([^,]+)/.exec(String(messages[0]!.content))![1]!;
  const told = messages.findLastIndex(({ role }) => role === "user");
  const text = String(messages[told]!.content);
  const step = messages.slice(told).filter(({ role }) => role === "assistant").length;
  const steps = ((): MadeUpAnswer[] => {
    if (name === "Project manager") {
      if (text.includes("Does an empty line")) return [use("ask_person", { question: "Does an empty line at the end of a file count as a line?" }), { says: `The person says: ${last}` }];
      return [
        use("read_file", { path: "src/main.ts" }),
        { uses: [
          { tool: "give_task", given: { title: "Take several files", description: "It writes the number for each file, and then the sum." } },
          { tool: "give_task", given: { title: "Count lines", description: "With --lines it counts lines instead of words." } },
          { tool: "give_task", given: { title: "Explain both", description: "The README has an example of each.", after: [1, 2] } },
        ] },
        report("Three tasks. The last one waits for the others."),
      ];
    }
    if (name === "Tester") {
      if (text.includes("Take several files") && !text.includes("sent it back")) return [runTests, report("A file that is missing stops the program", "back")];
      return [report("It does what the task says")];
    }
    if (text.includes("Take several files")) return text.includes("sent it back") ? [use("write_file", { path: "src/missing.ts", content: "// Says which file is missing.\n" }), runTests, report("A file that is missing is named")] : [use("write_file", { path: "src/files.ts", content: "// Several files.\n" }), runTests, report("It takes several files")];
    if (text.includes("Count lines")) return [use("ask", { colleague: "Project manager", question: "Does an empty line at the end of a file count?" }), use("write_file", { path: "src/lines.ts", content: `// ${last}\n` }), report("It counts lines")];
    return [use("write_file", { path: "README.md", content: "Several files, and lines.\n" }), report("The README has both")];
  })();
  return steps[step] ?? finished;
}

const outputs = async (id: string) => Object.fromEntries(Object.entries(((await person.get(id)) as LiveObject).outputs).map(([name, { value }]) => [name, value])) as Record<string, any>;
/** Answers the first question that is about something, once there is one, and returns its text. */
async function answer(isIt: (question: Record<string, any>) => boolean, choice: string, comment?: string) {
  let found: [string, Record<string, any>] | undefined;
  await until(async () => {
    for (const id of Object.keys(await person.get({ type: "orchestrator.question@1", online: true }))) {
      const question = await outputs(id).catch(() => ({}));
      if (isIt(question)) found = [id, question];
    }
    return found !== undefined;
  });
  await person.call(`${found![0]}:calls.answer`, { choice, ...(comment && { comment }) });
  return found![1].text as string;
}
const isAbout = (text: string) => (question: Record<string, any>) => String(question.text).includes(text);

test("a team refines a user request, asks, tests, sends back, and is finished when all is approved", async () => {
  await until(async () => (await outputs("simple-harness/type")).usable === true);
  const projectId = await person.call("orchestrator/projects:calls.create", { name: "Word counter", folder: project });
  const [definition] = (await person.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] })) as [string];
  const team = await person.call("orchestrator/teams:calls.create", { name: "Word counter team", definition, project: projectId });
  const request = (await person.call(`${team}:calls.request`, { text: "I want to give it several files, and to be able to count lines too." })) as string;

  // The command is asked about once, and then holds for the tester and for later tasks as well.
  await answer((question) => question.detail === "bun run test", "always");
  await answer(isAbout("Does an empty line"), "answer", "No, it does not");
  await answer(isAbout("“Count lines” is finished"), "approve");
  expect((await outputs("orchestrator/task-3")).column).toBe("ready");
  await answer(isAbout("“Take several files” is finished"), "approve");
  await answer(isAbout("“Explain both” is finished"), "approve");
  await until(async () => (await outputs(request)).state === "finished");

  expect(read("src/lines.ts")).toBe("// Project manager answers: The person says: No, it does not\n");
  for (const file of ["src/files.ts", "src/missing.ts"]) expect(existsSync(join(project, file))).toBe(true);
  expect(read("README.md")).toBe("Several files, and lines.\n");
  const first = await outputs("orchestrator/task-1");
  expect(first).toMatchObject({ column: "done", request, returns: 1 });
  expect(first.notes.map(({ from, isBack }: { from: string; isBack?: boolean }) => `${from}${isBack ? " back" : ""}`)).toEqual(["Developer 1", "Tester back", "Developer 1", "Tester"]);
  // The debugger can show all that was done for a task, in every session.
  const { entries } = (await person.call("orchestrator/log:calls.read", { task: "orchestrator/task-1", types: ["tool"] })) as { entries: { tool: { name: string } }[] };
  expect(entries.map(({ tool }) => tool.name)).toEqual(["write_file", "run_command", "report", "run_command", "report", "write_file", "run_command", "report", "report"]);
});
