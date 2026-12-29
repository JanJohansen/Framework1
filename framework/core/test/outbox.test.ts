import { expect, test } from "bun:test";
import type { HubMessage } from "@f1/protocol";
import { createOutbox } from "../src/outbox.ts";

// How a real slow client is treated is tested in framework/test-hub/test/slow-clients.test.ts.
test("a client that is behind gets only the latest configuration of each object, and the inputs that were asked for", () => {
  const sent: HubMessage[] = [];
  const outbox = createOutbox({
    // The first message is the one that the client is slow to read.
    send: (text) => (sent.push(JSON.parse(text)) === 1 ? -1 : text.length),
    terminate() {},
  });
  const tell = (address: string, data: object) => outbox.send({ op: "patch", address, data, from: "page" });
  tell("hue/lamp", { config: { fade: 0 } });
  tell("hue/lamp", { config: { fade: 1, room: "Hall" } });
  tell("hue/lamp", { inputs: { on: { value: true } } });
  tell("hue/plug", { config: { limit: 5 } });
  tell("hue/lamp", { config: { fade: 2 } });
  outbox.resume();
  expect(sent.slice(1)).toEqual([
    { op: "patch", address: "hue/lamp", data: { inputs: { on: { value: true } } }, from: "page" },
    { op: "patch", address: "hue/plug", data: { config: { limit: 5 } }, from: "page" },
    { op: "patch", address: "hue/lamp", data: { config: { fade: 2 } }, from: "page" },
  ]);
});
