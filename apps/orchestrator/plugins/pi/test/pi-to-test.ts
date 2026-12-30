import type { HarnessToTest } from "@orchestrator/sdk/testing";
import { startPiHarness } from "../src/plugin-server/pi-harness.ts";

export const piToTest: HarnessToTest = {
  name: "pi",
  async serve(f1, { address }, hub) {
    await hub.configure("pi/models", { address });
    return startPiHarness(f1);
  },
};
