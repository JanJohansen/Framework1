import { expect, test } from "bun:test";
import { createRuntime } from "../src/plugin-server/environments.ts";

// Only the real program shows how much memory it uses, and it needs the graphics card. This sees that it is started with the setting that was measured.
test("the program with VoxCPM2 gives memory back as soon as it is freed", () => {
  const runtime = createRuntime("nowhere");
  expect(runtime.serverOf(runtime.environmentOf("voxcpm")).environment).toMatchObject({ MIMALLOC_PURGE_DELAY: "0" });
});
