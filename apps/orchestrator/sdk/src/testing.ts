/** What tests of harnesses need: a made-up model with the interface of OpenAI, and the tests that every harness must pass. Only for tests. */
export { startMadeUpModel, type Asked, type MadeUpAnswer, type MadeUpModel } from "@f1/model-providers-sdk/testing";
export { testHarness, tryHarness, until, type HarnessToTest, type TriedHarness } from "./common-tests.ts";
