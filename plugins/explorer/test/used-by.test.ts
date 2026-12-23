import { expect, test } from "bun:test";
import { activityByClient, usersOf, type ClientActivity } from "../src/ui/used-by.ts";

const lamp = "hue/lamp-1";
const browser = "client/browser-1";
const nothing: ClientActivity = { subscriptions: [], requests: [] };

test("the clients that subscribe to the object are listed with the ports they subscribe to, and this browser is marked", () => {
  const activity = new Map<string, ClientActivity>([
    [browser, { ...nothing, subscriptions: [lamp, `${lamp}:outputs.on`, `${lamp}:outputs.power`] }],
    ["client/tablet", { ...nothing, subscriptions: [`${lamp}:inputs.brightness`] }],
    ["client/hub", { ...nothing, subscriptions: ["hue/lamp-10:outputs.on", "client/hub:outputs._subscriptions"] }],
  ]);
  expect(usersOf(lamp, activity, browser)).toEqual([
    { clientId: browser, isThisBrowser: true, ports: ["everything", "output on", "output power"], asks: [] },
    { clientId: "client/tablet", isThisBrowser: false, ports: ["input brightness"], asks: [] },
  ]);
});

test("the clients that have asked the object for something are listed with the input or call and the latest time", () => {
  const activity = new Map<string, ClientActivity>([
    [
      "client/device",
      {
        ...nothing,
        requests: [
          { address: `${lamp}:calls.blink`, ts: 30 },
          { address: `${lamp}:inputs.on`, ts: 20 },
          { address: `${lamp}:inputs.on`, ts: 10 },
          { address: "hue/lamp-10:inputs.on", ts: 40 },
        ],
      },
    ],
  ]);
  expect(usersOf(lamp, activity, browser)).toEqual([
    {
      clientId: "client/device",
      isThisBrowser: false,
      ports: [],
      asks: [
        { port: "call blink", ts: 30 },
        { port: "input on", ts: 20 },
      ],
    },
  ]);
});

test("a query does not count as use of the objects that it finds, and a client that uses nothing of the object is left out", () => {
  const activity = new Map<string, ClientActivity>([
    ["client/kitchen", { ...nothing, subscriptions: ["query/IDX-1", "hue/lamp-2:outputs.on"] }],
    ["client/hall", { ...nothing, subscriptions: ["hue/lamp-1-old"] }],
  ]);
  expect(usersOf(lamp, activity, browser)).toEqual([]);
});

test("all the outputs of an object are named, not only the first", () => {
  const activity = new Map<string, ClientActivity>([["client/tablet", { ...nothing, subscriptions: [`${lamp}:outputs`] }]]);
  expect(usersOf(lamp, activity, browser)).toEqual([{ clientId: "client/tablet", isThisBrowser: false, ports: ["all outputs"], asks: [] }]);
});

test("what each client says of itself is taken from its two outputs, and a client whose values have not arrived has nothing", () => {
  const matches = {
    "client/browser-1": {
      outputs: {
        _subscriptions: { value: [lamp, "query/IDX-1"] },
        _requests: { value: [{ address: `${lamp}:inputs.on`, ts: 5 }] },
      },
    },
    "client/tablet": { outputs: { _subscriptions: { value: undefined } } },
    "client/hub": {},
  };
  expect(activityByClient(matches)).toEqual(
    new Map<string, ClientActivity>([
      ["client/browser-1", { subscriptions: [lamp, "query/IDX-1"], requests: [{ address: `${lamp}:inputs.on`, ts: 5 }] }],
      ["client/tablet", nothing],
      ["client/hub", nothing],
    ]),
  );
});
