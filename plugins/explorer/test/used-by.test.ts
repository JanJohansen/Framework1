import { expect, test } from "bun:test";
import { subscriptionsByClient, usersOf } from "../src/ui/used-by.ts";

const lamp = "hue/lamp-1";
const browser = "client/browser-1";

test("the clients that subscribe to the object are listed with the ports they subscribe to, and this browser is marked", () => {
  const subscriptions = new Map([
    [browser, [lamp, `${lamp}:outputs.on`, `${lamp}:outputs.power`]],
    ["client/tablet", [`${lamp}:inputs.brightness`]],
    ["client/hub", ["hue/lamp-10:outputs.on", "client/hub:outputs._subscriptions"]],
  ]);
  expect(usersOf(lamp, subscriptions, browser)).toEqual([
    { clientId: browser, isThisBrowser: true, ports: ["everything", "output on", "output power"] },
    { clientId: "client/tablet", isThisBrowser: false, ports: ["input brightness"] },
  ]);
});

test("a query does not count as use of the objects that it finds, and a client that uses nothing of the object is left out", () => {
  const subscriptions = new Map([
    ["client/kitchen", ["query/IDX-1", "hue/lamp-2:outputs.on"]],
    ["client/hall", [lamp.replace("lamp-1", "lamp-1-old")]],
  ]);
  expect(usersOf(lamp, subscriptions, browser)).toEqual([]);
});

test("all the outputs of an object are named, not only the first", () => {
  const subscriptions = new Map([["client/tablet", [`${lamp}:outputs`]]]);
  expect(usersOf(lamp, subscriptions, browser)).toEqual([{ clientId: "client/tablet", isThisBrowser: false, ports: ["all outputs"] }]);
});

test("the subscriptions of each client are what its value says, and a client whose value has not arrived has none", () => {
  const matches = {
    "client/browser-1": { outputs: { _subscriptions: { value: [lamp, "query/IDX-1"] } } },
    "client/tablet": { outputs: { _subscriptions: { value: undefined } } },
    "client/hub": {},
  };
  expect(subscriptionsByClient(matches)).toEqual(
    new Map([
      ["client/browser-1", [lamp, "query/IDX-1"]],
      ["client/tablet", []],
      ["client/hub", []],
    ]),
  );
});
