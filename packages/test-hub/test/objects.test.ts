import { afterEach, beforeEach, expect, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";

let hub: TestHub;

beforeEach(async () => {
  hub = await startTestHub();
});

afterEach(async () => {
  await hub.stop();
});

test("a client gets an object that another client has announced", async () => {
  const plugin = await hub.connect("hue");
  const browser = await hub.connect("browser-1");

  plugin.announce("lamp-3", {
    type: ["device@1", "lamp@1"],
    name: "Reading lamp",
    description: "Beside the armchair",
    tags: { room: ["living room"] },
    outputs: { on: { value: true } },
  });
  await plugin.get("hue/lamp-3");

  expect(await browser.get("hue/lamp-3")).toEqual({
    id: "hue/lamp-3",
    type: ["device@1", "lamp@1"],
    name: "Reading lamp",
    description: "Beside the armchair",
    tags: { room: ["living room"] },
    owner: "hue",
    online: true,
    outputs: {
      on: { value: true, ts: expect.any(Number) },
      error: { value: [], ts: expect.any(Number) },
    },
  });
});
