import { expect, test } from "bun:test";
import type { Described, LiveObject } from "@f1/sdk";
import { cardRows, portsOf, shownPorts } from "../src/types/ports.ts";

// Which ports of an object a card shows.
const percent = { type: "number@1", min: 0, max: 100, unit: "%" };
const described = {
  inputs: { brightness: { valueType: percent }, on: { valueType: "boolean@1", name: "On" }, start_level: { valueType: percent, group: "setting" }, scene: { valueType: "string@1" } },
  outputs: {
    on: { portType: "state", valueType: "boolean@1", name: "On" },
    brightness: { portType: "state", valueType: percent },
    start_level: { portType: "state", valueType: percent, group: "setting" },
    power: { portType: "state", valueType: { type: "number@1", unit: "W" } },
    pressed: { portType: "event", valueType: "boolean@1" },
    error: { portType: "state", valueType: "string[]@1" },
    _signal: { portType: "state", valueType: "number@1" },
  },
  calls: { blink: { name: "Blink" }, play: { arguments: { sound: { valueType: "string@1" } } }, stop: { arguments: { after: { valueType: "number@1", optional: true } } } },
  config: {},
} as unknown as Described;
const lamp = (more: Partial<LiveObject> = {}) => ({ id: "hue/lamp", type: [], owner: "hue", online: true, inputs: { on: {}, brightness: {}, start_level: {} }, outputs: { on: { value: true }, power: { value: 4 } }, calls: { blink: {} }, ...more }) as LiveObject;
const names = (ports: readonly { name: string }[]) => ports.map(({ name }) => name);

test("an input and an output with the same name are one port, in the order of the object", () => {
  const ports = portsOf(described);
  expect(names(ports)).toEqual(["on", "brightness", "start_level", "power", "pressed", "scene", "blink", "stop"]);
  expect(ports[0]).toMatchObject({ label: "On", input: { valueType: "boolean@1" }, output: { isEvent: false } });
  expect(ports[1]!.label).toBe("Brightness");
});

test("without a choice, there are the first three values that the object has, and no settings", () => {
  expect(names(shownPorts(portsOf(described), undefined, lamp()))).toEqual(["on", "brightness", "power"]);
  // That it can be reached is as expected.
  const reachable = { ...described, outputs: { available: { portType: "state", valueType: "boolean@1" }, ...described.outputs } } as Described;
  expect(names(shownPorts(portsOf(reachable), undefined, lamp({ outputs: { on: { value: true }, available: { value: true } } })))).toEqual(["on", "brightness", "pressed"]);
  // Something that can only be asked to do something shows that.
  expect(names(shownPorts(portsOf(described), undefined, lamp({ inputs: {}, outputs: {} })))).toEqual(["pressed", "blink"]);
});

test("what is chosen is shown in that order, also when the object does not have it right now, and what does not exist is left out", () => {
  expect(names(shownPorts(portsOf(described), ["scene", "gone", "on"], lamp()))).toEqual(["scene", "on"]);
  expect(shownPorts(portsOf(described), [], lamp())).toEqual([]);
});

test("a look decides which ports there are from the start, and the user can choose among all that it has not removed", () => {
  const ports = portsOf(described);
  // `made` has a slot with something in it, and `removed` one with nothing.
  const rows = (look: { made?: string[]; removed?: string[]; hasBody?: boolean }, chosen?: string[]) => {
    const { available, shown } = cardRows(ports, { isMade: ({ name }) => look.made?.includes(name) === true, isRemoved: ({ name }) => look.removed?.includes(name) === true, hasBody: look.hasBody === true }, chosen, lamp());
    return [names(available).length, names(shown)];
  };
  expect(rows({})).toEqual([8, ["on", "brightness", "power"]]);
  expect(rows({ removed: ["on"] })).toEqual([7, ["brightness", "power", "pressed"]]);
  // With a body, there are only those that the look has made something for.
  expect(rows({ hasBody: true })).toEqual([8, []]);
  expect(rows({ hasBody: true, made: ["power"] })).toEqual([8, ["power"]]);
  expect(rows({ hasBody: true, made: ["power"], removed: ["on"] }, ["on", "scene"])).toEqual([7, ["scene"]]);
  expect(rows({ hasBody: true, made: ["power"] }, [])).toEqual([8, []]);
});

test("a card has no streams, since they have no value to show", () => {
  const stream = { portType: "stream", valueType: "audio@1" } as const;
  expect(portsOf({ outputs: { sound: stream }, inputs: { speaker: stream, on: { portType: "state", valueType: "boolean@1" } }, calls: {} } as never).map(({ name }) => name)).toEqual(["on"]);
});
