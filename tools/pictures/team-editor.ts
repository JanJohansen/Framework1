import { startTestAgents, type TestAgents } from "../../apps/orchestrator/browser-test/agents.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = startTestAgents;

/** The editor of a team definition in Agents 1: nothing selected, an agent, a line that is refused, a new team, and on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const { address } = home as TestAgents;
  await owner.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] });
  await page.resize(1500, 950);
  await page.goTo(`${address}/#/orchestrator/configuration/team-definition-1`);
  await page.waitFor("main [data-node=tester]");
  await takePicture("team-editor");
  await page.choose("main select[aria-label='Add an agent']", "Tester");
  await page.waitFor("main .editor aside", "It has no column");
  await takePicture("team-editor-new-agent");
  await page.click("main button[aria-label=Undo]");
  await page.holdMouse("main [data-node=project-manager] .out");
  await page.moveMouse("main [data-node=developer] .in");
  await page.waitFor("main .reason");
  await takePicture("team-editor-refused");
  await page.letGoOfMouse();
  await page.click("main .lists button", "New team");
  await page.waitFor("main .problems");
  await takePicture("team-editor-empty");
  await page.goTo(`${address}/#/orchestrator/configuration/team-definition-1/developer`);
  await page.click(".themes button");
  await page.click("label", "Violet");
  await page.press("Escape");
  await takePicture("team-editor-violet");
  await page.resize(390, 844);
  await takePicture("team-editor-phone");
}
