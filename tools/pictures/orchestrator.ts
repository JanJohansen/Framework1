import { writeFile } from "node:fs/promises";
import { makePracticeRepo } from "../../apps/orchestrator/plugins/orchestrator/test/practice-repo.ts";
import { makeAgent, startTestAgents, type TestAgents } from "../../apps/orchestrator/browser-test/agents.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = startTestAgents;

/** Agents 1 with an agent that has done something and asks, also in another theme and on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const app = home as TestAgents;
  const { model, folder } = app;
  await writeFile(`${folder}/count.ts`, 'export function countWords(text: string): number {\n  return text.split(" ").length;\n}\n');
  let step = 0;
  const steps = [
    { says: "I will look at the code first.", uses: [{ tool: "read_file", given: { path: "count.ts" } }] },
    { says: "Several spaces are counted as words. I split at any white space instead.", uses: [{ tool: "write_file", given: { path: "count.ts", content: "export function countWords(text: string): number {\n  return text.trim().split(/\\s+/).length;\n}\n" } }] },
    { uses: [{ tool: "run_command", given: { command: "bun test" } }] },
  ];
  model.answerWith(() => steps[step++] ?? { says: "It is done." });
  const key = await makeAgent(owner as never, { mode: "Manual", folder });
  await makeAgent(owner as never, { name: "Tester 1", mode: "Manual", folder });
  await page.resize(1400, 900);
  await page.goTo(`${app.address}/#/orchestrator/agents/${key}`);
  await page.waitFor("main .agent .status", "Free");
  await page.type("main .agent form textarea", "One test fails. Fix the bug.");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .question");
  await takePicture("agents-change");
  await page.click("main .question button", "Yes");
  await page.waitFor("main .question pre", "bun test");
  await takePicture("agents-command");
  await page.click("main .settings summary");
  await takePicture("agents-settings");
  await page.click("main .settings summary");
  await page.click("header button", "Overview");
  await page.waitFor("main .question");
  await takePicture("agents-overview");
  await page.click("header button", "Debugger");
  await page.waitFor("main .entry.type-tool");
  await page.click('main button[aria-label="Show a shorter time"]');
  await page.click('main button[aria-label="Show a shorter time"]');
  await page.evaluate(`document.querySelector("main .entry.type-request").click()`);
  await page.waitFor("main .inspector td");
  await takePicture("agents-debugger");
  await page.click("header button", "Configuration");
  await page.click("main .entry", "Developer");
  await takePicture("agents-configuration");
  const repo = await makePracticeRepo();
  const project = (await owner.call("orchestrator/projects:calls.create", { name: "Word counter", folder: repo.folder })) as string;
  await owner.call(`${project}:calls.save`, { name: "Word counter", allowedCommands: ["bun test", "bun run test"], ownFolders: true, newFolderCommand: "bun install" });
  await page.click("main .entry", "Word counter");
  await page.waitFor("main form code");
  await takePicture("agents-project");
  await repo.remove();
  await page.click(".themes button");
  await page.click("label", "Violet");
  await page.press("Escape");
  await page.goTo(`${app.address}/#/orchestrator/agents/${key}`);
  await page.waitFor("main .question");
  await takePicture("agents-violet");
  await page.resize(390, 844);
  await takePicture("agents-phone");
  await page.goTo(`${app.address}/#/orchestrator/agents`);
  await page.waitFor("main .entry");
  await takePicture("agents-phone-list");
  await page.goTo(`${app.address}/#/orchestrator/debugger`);
  await page.waitFor("main .inspector");
  await takePicture("agents-phone-debugger");
}
