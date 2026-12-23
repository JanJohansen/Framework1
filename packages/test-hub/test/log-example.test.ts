import { expect, test } from "bun:test";
import { startTestHub } from "@f1/test-hub";
import { connect, type Scope } from "@f1/sdk";
import { settle } from "./helpers.ts";
import { startRelay } from "./relay.ts";

const log = "flow/script-1:outputs.log";

test("the log example: three panels in two browsers cause one subscription at the owner", async () => {
  const hub = await startTestHub();
  const relay = await startRelay(hub.url);
  const flow = await connect({ url: relay.url, name: "flow" });
  const browser1 = await hub.connect("browser-1");
  const browser2 = await hub.connect("browser-2");
  const everyone = [browser1, browser2, flow, browser1, browser2];
  const told: string[] = [];
  const script = flow.announce("script-1", {
    type: ["script@1"],
    whileNeeded: {
      log: () => {
        told.push("start");
        return () => told.push("stop");
      },
    },
  });
  await settle(flow);
  relay.takeSent();

  function openPanel(browser: Scope) {
    const panel = browser.scope();
    const lines: unknown[] = [];
    panel.subscribe(log).onEvent((event) => lines.push(event.data));
    return { lines, close: () => panel.close() };
  }

  script.emit("log", "Nobody hears this");
  await settle(...everyone);
  expect(relay.takeSent()).toEqual([]);
  expect(hub.subscriptions(log)).toEqual({ clients: 0, ownerAsked: false });

  const first = openPanel(browser1);
  await settle(...everyone);
  expect(hub.subscriptions(log)).toEqual({ clients: 1, ownerAsked: true });

  const second = openPanel(browser1);
  await settle(...everyone);
  expect(hub.subscriptions(log)).toEqual({ clients: 1, ownerAsked: true });

  const third = openPanel(browser2);
  await settle(...everyone);
  expect(hub.subscriptions(log)).toEqual({ clients: 2, ownerAsked: true });

  script.emit("log", "Started");
  await settle(flow, browser1, browser2);
  expect([first.lines, second.lines, third.lines]).toEqual([["Started"], ["Started"], ["Started"]]);
  expect(hub.subscriptions(log)).toEqual({ clients: 2, ownerAsked: true });

  first.close();
  second.close();
  await settle(...everyone);
  expect(hub.subscriptions(log)).toEqual({ clients: 1, ownerAsked: true });
  expect(told).toEqual(["start"]);

  third.close();
  await settle(...everyone);
  expect(hub.subscriptions(log)).toEqual({ clients: 0, ownerAsked: false });
  expect(told).toEqual(["start", "stop"]);

  relay.takeSent();
  script.emit("log", "Nobody hears this either");
  await settle(...everyone);
  expect(relay.takeSent()).toEqual([]);

  flow.close();
  await relay.stop();
  await hub.stop();
});
