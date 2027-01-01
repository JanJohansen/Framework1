import { makePracticeRepo } from "../../apps/orchestrator/plugins/orchestrator/test/practice-repo.ts";
import { startTestAgents, type TestAgents } from "../../apps/orchestrator/browser-test/agents.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = startTestAgents;

/** A team in Agents 1 with tasks in several columns, also in another theme and on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const { model, address } = home as TestAgents;
  const repo = await makePracticeRepo();
  await repo.commit("count.ts", 'export function countWords(text: string): number {\n  return text.split(" ").length;\n}\n');
  model.answerWith(({ messages, last }) => {
    if (messages.at(-1)!.role !== "tool") {
      if (last.includes("help text")) return { uses: [{ tool: "ask_person", given: { question: "Shall the help text also name the option --longest, which is not made yet?" } }] };
      return { says: "Several spaces are counted as words.", uses: [{ tool: "write_file", given: { path: "count.ts", content: "export function countWords(text: string): number {\n  return text.trim().split(/\\s+/).filter(Boolean).length;\n}\n" } }] };
    }
    return last.startsWith("Written") ? { uses: [{ tool: "report", given: { outcome: "done", result: "Words are now split at any white space, and an empty text has no words. All 6 tests pass, and I added two of them." } }] } : { says: "Finished." };
  });
  await page.resize(1400, 900);
  await page.goTo(`${address}/#/orchestrator/teams/new`);
  await page.waitFor("main form button", "Create the default definitions");
  await takePicture("team-usual");
  const project = await owner.call("orchestrator/projects:calls.create", { name: "Word counter", folder: repo.folder });
  const [, single] = (await owner.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] })) as string[];
  await page.waitFor("main form button", "Create team");
  await takePicture("team-new");
  const team = (await owner.call("orchestrator/teams:calls.create", { name: "Word counter team", definition: single, project })) as string;
  await page.goTo(`${address}/#/orchestrator/teams/team-1`);
  await page.waitFor("main .board");
  await takePicture("team-empty");
  await owner.call(`${team}:calls.request`, { text: "Fix how words are counted when there are several spaces between them" });
  await page.waitFor("main section[aria-label='For approval'] .task");
  await owner.call(`${team}:calls.addTask`, { title: "Write the help text", description: "The help text names all options.", ready: true });
  await owner.call(`${team}:calls.addTask`, { title: "Count characters too", description: "", ready: true });
  await owner.call(`${team}:calls.addTask`, { title: "Read several files", description: "", ready: false });
  await page.waitFor("main section[aria-label='In development'] .task", "Waits for you");
  await takePicture("team-board");
  // They would cover the panel at the right.
  for (let left = 2; left > 0; left--) await page.click("button", "Close");
  await page.click("main section[aria-label='For approval'] .task");
  await page.click("main .job button", "Show changes");
  await page.waitFor("main .job pre .added");
  await takePicture("team-task");
  await page.click("main section[aria-label='In development'] .task");
  await page.waitFor("main .question", "--longest");
  await takePicture("team-question");
  await page.click("header button", "Overview");
  await page.waitFor("main .question");
  await takePicture("team-overview");
  await page.click(".themes button");
  await page.click("label", "Violet");
  await page.press("Escape");
  await page.goTo(`${address}/#/orchestrator/teams/team-1/request-1`);
  await page.waitFor("main .job");
  await takePicture("team-violet");
  await page.resize(390, 844);
  await takePicture("team-phone-request");
  await page.goTo(`${address}/#/orchestrator/teams/team-1`);
  await page.waitFor("main .board");
  await takePicture("team-phone");
  await page.goTo(`${address}/#/orchestrator/teams`);
  await page.waitFor("main .entry");
  await takePicture("team-phone-list");
  await repo.remove();
}
