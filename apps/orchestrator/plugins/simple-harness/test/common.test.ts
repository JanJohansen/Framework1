import { testHarness } from "@orchestrator/sdk/testing";
import { startSimpleHarness } from "../src/plugin-server/simple-harness.ts";

testHarness({ name: "simple-harness", serve: startSimpleHarness });
