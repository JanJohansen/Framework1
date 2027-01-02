import type { HarnessToTest } from "@orchestrator/sdk/testing";
import { startPiHarness } from "../src/plugin-server/pi-harness.ts";

export const piToTest: HarnessToTest = { name: "pi", serve: startPiHarness };
