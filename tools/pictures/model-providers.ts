import { startMadeUpModel } from "../../plugins/model-providers/sdk/testing/index.ts";
import { startTestAgents, type TestAgents } from "../../apps/orchestrator/browser-test/agents.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = startTestAgents;

/** The model providers in Agents 1: one that works, one that does not answer, a new one, and the list on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const { address } = home as TestAgents;
  const cloud = startMadeUpModel(undefined, { models: ["cloud/large-model-with-a-long-name-70B", "cloud/small"] });
  const gone = startMadeUpModel();
  await gone.stop();
  try {
    await owner.call("model-providers/proxy:calls.create", { name: "Cloud service", address: cloud.address });
    await owner.call("model-providers/proxy:calls.create", { name: "Workshop PC", address: gone.address });
    await page.resize(1400, 900);
    await page.goTo(`${address}/#/orchestrator/configuration/model-provider-cloud-service`);
    await page.waitFor("main .details li", "cloud/large");
    await takePicture("model-provider");
    await page.goTo(`${address}/#/orchestrator/configuration/model-provider-workshop-pc`);
    await page.waitFor("main .details [role=alert]", "does not answer");
    await takePicture("model-provider-problem");
    await page.goTo(`${address}/#/orchestrator/configuration/model-provider-new`);
    await page.waitFor("main form button", "Create model provider");
    await takePicture("model-provider-new");
    await page.resize(400, 800);
    await takePicture("model-provider-new-phone");
    await page.goTo(`${address}/#/orchestrator/configuration`);
    await page.waitFor("main .entry", "Workshop PC");
    await takePicture("model-providers-phone");
  } finally {
    await cloud.stop();
  }
}
