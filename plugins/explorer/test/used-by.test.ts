import { expect, test } from "bun:test";
import { activityByClient, usersOf, type ClientActivity } from "../src/ui/used-by.ts";

const lamp = "hue/lamp-1";
const browser = "client/browser-1";

test("the clients that subscribe to the object are listed with the ports they subscribe to, and this browser is marked", () => {
  const activity = new Map<string, ClientActivity>([
    [browser, { subscriptions: [lamp, `${lamp}:outputs.on`, `${lamp}:outputs.power`] }],
    ["client/tablet", { subscriptions: [`${lamp}:inputs.brightness`] }],
    ["client/hub", { subscriptions: ["hue/lamp-10:outputs.on", "client/hub:outputs._subscriptions"] }],
  ]);
  expect(usersOf(lamp, activity, browser)).toEqual([
    { clientId: browser, isThisBrowser: true, ports: ["everything", "output on", "output power"] },
    { clientId: "client/tablet", isThisBrowser: false, ports: ["input brightness"] },
  ]);
});

test("a query does not count as use of the objects that it finds, and a client that uses nothing of the object is left out", () => {
  const activity = new Map<string, ClientActivity>([
    ["client/kitchen", { subscriptions: ["query/IDX-1", "hue/lamp-2:outputs.on"] }],
    ["client/hall", { subscriptions: ["hue/lamp-1-old"] }],
  ]);
  expect(usersOf(lamp, activity, browser)).toEqual([]);
});

test("all the outputs of an object are named, not only the first", () => {
  const activity = new Map<string, ClientActivity>([["client/tablet", { subscriptions: [`${lamp}:outputs`] }]]);
  expect(usersOf(lamp, activity, browser)).toEqual([{ clientId: "client/tablet", isThisBrowser: false, ports: ["all outputs"] }]);
});

test("what each client says of itself is taken from its subscriptions, and a client whose values have not arrived has nothing", () => {
  const matches = {
    "client/browser-1": { outputs: { _subscriptions: { value: [lamp, "query/IDX-1"] } } },
    "client/tablet": { outputs: { _subscriptions: { value: undefined } } },
    "client/hub": {},
  };
  expect(activityByClient(matches)).toEqual(
    new Map<string, ClientActivity>([
      ["client/browser-1", { subscriptions: [lamp, "query/IDX-1"] }],
      ["client/tablet", { subscriptions: [] }],
      ["client/hub", { subscriptions: [] }],
    ]),
  );
});
