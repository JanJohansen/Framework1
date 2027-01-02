import { testHarness } from "@f1/orchestrator-sdk/testing";
import { describe } from "bun:test";
import { findPi } from "../src/plugin-server/find-pi.ts";
import { piToTest } from "./pi-to-test.ts";

// Pi is a program that the owner installs, and no part of F1.
describe.skipIf(!findPi())("with Pi, which must be installed", () => testHarness(piToTest));
