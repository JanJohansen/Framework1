import { makePracticeRepo } from "../../apps/orchestrator/plugins/orchestrator/test/practice-repo.ts";
import { startTestAgents, type TestAgents } from "../../apps/orchestrator/browser-test/agents.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = startTestAgents;

/** The team for software in Agents 1 as a graph, with its time line, and the overview of all teams. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const { model, address } = home as TestAgents;
  const repo = await makePracticeRepo();
  const titles = ["Take several files", "Count lines with --lines", "Explain both in the README"];
  model.answerWith(async ({ messages, last }) => {
    const name = String(messages[0]!.content);
    const isFirst = messages.at(-1)!.role !== "tool";
    await Bun.sleep(300);
    if (name.startsWith("You are Project manager")) {
      if (isFirst) return { says: "These are two changes that do not touch each other.", uses: titles.map((title, index) => ({ tool: "give_task", given: { title, description: `${title}, with a test.`, ...(index === 2 && { after: [1, 2] }) } })) };
      return last.startsWith("Task") ? { uses: [{ tool: "report", given: { outcome: "done", result: "Three tasks" } }] } : { says: "Finished." };
    }
    if (name.startsWith("You are Developer 2") && isFirst) return { uses: [{ tool: "ask_person", given: { question: "Does an empty line at the end of a file count as a line?" } }] };
    if (isFirst) return { uses: [{ tool: "write_file", given: { path: "notes.txt", content: "Seen\n" } }] };
    return last.includes("handed over") ? { says: "Finished." } : { uses: [{ tool: "report", given: { outcome: "done", result: "It takes several files, and all tests pass." } }] };
  });
  await page.resize(1500, 950);
  const project = await owner.call("orchestrator/projects:calls.create", { name: "Word counter", folder: repo.folder });
  const [definition] = (await owner.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] })) as string[];
  const team = (await owner.call("orchestrator/teams:calls.create", { name: "Word counter team", definition, project })) as string;
  await page.goTo(`${address}/#/orchestrator/teams/team-1:graph`);
  await page.waitFor("main .node", "Free");
  await takePicture("graph-free");
  await owner.call(`${team}:calls.request`, { text: "I want to give it several files, and to be able to count lines too" });
  await page.waitFor("main .travel");
  await page.waitFor("main .node.working");
  await takePicture("graph-working");
  await page.waitFor("main .node", "2 things wait");
  await takePicture("graph-waiting");
  for (let left = 2; left > 0; left--) await page.click("button", "Close");
  await page.click("main .node", "Developer 2");
  await page.waitFor("main .agent .question");
  await takePicture("graph-agent");
  await page.click("main .node", "You");
  await takePicture("graph-person");
  await page.click("header button", "Overview");
  await page.waitFor("main .entry");
  await takePicture("graph-overview");
  await owner.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] });
  await page.goTo(`${address}/#/orchestrator/configuration/team-definition-1`);
  await page.waitFor("main form li");
  await takePicture("graph-definition");
  await page.click(".themes button");
  await page.click("label", "Violet");
  await page.press("Escape");
  await page.goTo(`${address}/#/orchestrator/teams/team-1/task-2:graph`);
  await page.waitFor("main .job");
  await takePicture("graph-violet");
  await page.resize(390, 844);
  await page.goTo(`${address}/#/orchestrator/teams/team-1:graph`);
  await page.waitFor("main .node");
  await takePicture("graph-phone");
  await page.click("header button", "Overview");
  await page.waitFor("main .entry");
  await takePicture("graph-phone-overview");
  await page.resize(1400, 900);
  await page.click("main .agents button", "Stop all teams");
  await page.waitFor("main .agents [role='status']", "stopped");
  await takePicture("graph-overview-stopped");
  await repo.remove();
}
