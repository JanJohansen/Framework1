import { testHarness } from "@orchestrator/sdk/testing";
import { startSimpleHarness } from "../src/plugin-server/simple-harness.ts";

testHarness({
  name: "simple-harness",
  async serve(f1, { address }, hub) {
    await hub.configure("simple-harness/models", { address });
    return startSimpleHarness(f1);
  },
});
