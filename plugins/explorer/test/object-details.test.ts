import { expect, test } from "bun:test";
import type { Described, LiveObject } from "@f1/sdk";
import { errorsAbout, errorsOf, isDebugName, outputsByPortType, portsOf, shortened, textOf } from "../src/ui/object-details.ts";

const described: Described = {
  outputs: {
    on: { portType: "state", valueType: "boolean@1", description: "Whether it is on" },
    brightness: { portType: "state", valueType: { type: "number@1", min: 0, max: 100, unit: "%" }, description: "How bright it is" },
    colorTemperature: { portType: "state", valueType: { type: "number@1", unit: "K" } },
  },
  inputs: { on: { portType: "state", valueType: "boolean@1", description: "Turns it on or off" } },
  calls: { blink: { description: "Blinks once" } },
  config: {},
};

/** An object that has the outputs `on` and `error`, which the type does not describe, and no `brightness`. */
const object = {
  id: "hue/reading",
  type: ["switchable@1"],
  owner: "hue",
  online: true,
  outputs: { on: { value: true, ts: 1700000000000 }, error: { value: ["Lost the bulb"] }, colorTemperature: { value: 2700 } },
  inputs: { on: { value: false, ts: 1700000001000 } },
  calls: {},
} as unknown as LiveObject;

test("the outputs are listed with what the object says of them, and what is described but missing is listed too", () => {
  const { outputs } = portsOf(described, object);
  expect(outputs.map(({ name, isPresent }) => [name, isPresent])).toEqual([
    ["on", true],
    ["brightness", false],
    ["colorTemperature", true],
    ["error", true],
  ]);
  expect(outputs.find(({ name }) => name === "on")).toMatchObject({ description: "Whether it is on", value: "true", time: 1700000000000 });
  expect(outputs.find(({ name }) => name === "brightness")).toEqual({
    name: "brightness",
    label: "Brightness",
    role: "output",
    description: "How bright it is",
    isPresent: false,
    unit: "%",
    valueType: { type: "number@1", min: 0, max: 100, unit: "%" },
    isFollowable: false,
    isEvent: false,
  });
});

test("a unit comes from the value type, and a value without one has none", () => {
  const { outputs } = portsOf(described, object);
  expect(outputs.find(({ name }) => name === "colorTemperature")).toMatchObject({ value: "2700", unit: "K" });
  expect(outputs.find(({ name }) => name === "on")?.unit).toBeUndefined();
});

test("inputs show what was last asked for, and calls are only listed, since nothing can be changed", () => {
  const { inputs, calls } = portsOf(described, object);
  expect(inputs).toEqual([
    { name: "on", label: "On", role: "input", description: "Turns it on or off", valueType: "boolean@1", isPresent: true, value: "false", time: 1700000001000, isFollowable: false, isEvent: false },
  ]);
  expect(calls).toEqual([{ name: "blink", label: "Blink", role: "call", description: "Blinks once", isPresent: false, isFollowable: false, isEvent: false }]);
});

test("with no type and nothing described, the object still shows what it has", () => {
  const { outputs } = portsOf(undefined, { outputs: { reading: { value: 3 } }, inputs: undefined, calls: undefined } as unknown as LiveObject);
  expect(outputs).toEqual([{ name: "reading", label: "Reading", role: "output", isPresent: true, value: "3", isFollowable: false, isEvent: false }]);
});

test("an event is there when it is described, has no value, and can be followed", () => {
  const withEvent = {
    outputs: { pressed: { portType: "event", valueType: "string@1", description: "A press" } },
  } as unknown as Described;
  const { outputs } = portsOf(withEvent, { outputs: {} } as unknown as LiveObject);
  expect(outputs).toEqual([
    { name: "pressed", label: "Pressed", role: "output", description: "A press", valueType: "string@1", isPresent: true, isFollowable: true, isEvent: true },
  ]);
});

test("an on-demand value is followable only when the object has it, and an input or call never is", () => {
  const live = { outputs: { traffic: { onDemand: true }, idle: { value: 1, ts: 5 } } } as unknown as LiveObject;
  const { outputs } = portsOf({ outputs: { traffic: { portType: "state", valueType: "number@1" }, idle: { portType: "state", valueType: "number@1" } } } as unknown as Described, live);
  expect(outputs.map(({ name, isFollowable }) => [name, isFollowable])).toEqual([
    ["traffic", true],
    ["idle", false],
  ]);
});

test("a debug port begins with an underscore, and is kept apart from the other ports of any type", () => {
  expect(isDebugName("_traffic")).toBe(true);
  expect(isDebugName("traffic")).toBe(false);
  const live = { outputs: { _traffic: { value: 2, ts: 1 } }, inputs: { _step: { value: 3 } }, calls: { _reset: {} } } as unknown as LiveObject;
  const ports = portsOf(undefined, live);
  expect(ports.outputs).toEqual([]);
  expect(ports.inputs).toEqual([]);
  expect(ports.calls).toEqual([]);
  expect(ports.debug.map(({ name, role }) => [name, role])).toEqual([
    ["_traffic", "output"],
    ["_step", "input"],
    ["_reset", "call"],
  ]);
});

test("the value is text, with lists one line each, and records are written out", () => {
  expect(textOf("Hall")).toBe("Hall");
  expect(textOf(21.5)).toBe("21.5");
  expect(textOf(false)).toBe("false");
  expect(textOf(["a", "b"])).toBe("a\nb");
  expect(textOf({ red: 255, isWarm: true })).toBe("Red: 255\nIs warm: true");
  expect(textOf({ place: { room: "Hall" } })).toBe('{"place":{"room":"Hall"}}');
  expect(textOf({})).toBe("");
  expect(textOf(undefined)).toBe("");
});

test("a long value is shortened, and a short one is not", () => {
  const long = "x".repeat(300);
  expect(shortened(long)).toEqual({ short: `${"x".repeat(120)}…`, isLong: true });
  expect(shortened("short")).toEqual({ short: "short", isLong: false });
  const list = (count: number) => Array.from({ length: count }, (_, place) => `${place} ${"x".repeat(50)}`).join("\n");
  expect(shortened(list(8))).toEqual({ short: list(8), isLong: false });
  expect(shortened(list(9))).toEqual({ short: `${list(8)}\n…`, isLong: true });
});

test("the errors of the object are its error output, as text", () => {
  expect(errorsOf(object)).toEqual(["Lost the bulb"]);
  expect(errorsOf({ outputs: {} } as unknown as LiveObject)).toEqual([]);
});

test("the outputs are divided into values and events, in the order of the object, with what is not there last, and the errors after that", () => {
  const line = (name: string, extra: Record<string, unknown> = {}) => ({ name, label: name, role: "output" as const, isPresent: true, isFollowable: false, isEvent: false, ...extra });
  const { values, events } = outputsByPortType([
    line("on"),
    line("gone", { isPresent: false }),
    line("pressed", { isEvent: true, isFollowable: true }),
    line("error"),
    line("traffic", { isFollowable: true }),
    line("available"),
  ]);
  expect(values.map(({ name }) => name)).toEqual(["on", "traffic", "available", "gone", "error"]);
  expect(events.map(({ name }) => name)).toEqual(["pressed"]);
});

test("a port that the object does not declare comes after the declared ones, sorted by name", () => {
  const described = { outputs: { on: { portType: "state", valueType: "boolean@1" }, available: { portType: "state", valueType: "boolean@1" } } };
  const lines = portsOf(described as never, { outputs: { zeta: { value: 1, ts: 1 }, error: { value: [] }, on: { value: true, ts: 1 }, alpha: { value: 2, ts: 1 } } } as never);
  expect(lines.outputs.map(({ name }) => name)).toEqual(["on", "available", "alpha", "error", "zeta"]);
});

test("a port is shown with the name that its description gives it, and otherwise with one made from its ID", () => {
  const port = { portType: "state", valueType: "number@1" };
  const lines = portsOf({ outputs: { "number-a_b": { ...port, name: "Power-on level" }, "number-on_level": port } } as never, {});
  expect(lines.outputs.map(({ label }) => label)).toEqual(["Power-on level", "On level"]);
});

test("a colour is shown as a colour, and not as its parts", () => {
  const described = { outputs: { glow: { portType: "state", valueType: "rgb-color@1" } } };
  const lines = portsOf(described as never, { outputs: { glow: { value: { red: 255, green: 0, blue: 10 } } } } as never);
  expect(lines.outputs[0]).toMatchObject({ value: "#ff000a", color: "#ff000a" });
});

test("a yes or no value is shown as true or false, like every other value", () => {
  expect(textOf(true)).toBe("true");
  expect(textOf(false)).toBe("false");
});

test("inputs come in the order of the outputs with the same names, and the others keep their places", () => {
  const port = { portType: "state", valueType: "boolean@1" };
  const { inputs } = portsOf({ outputs: { on: port, warmth: port, color: port }, inputs: { on: port, only: port, color: port, warmth: port } } as unknown as Described, undefined);
  expect(inputs.map(({ name }) => name)).toEqual(["on", "only", "warmth", "color"]);
});

test("an error that begins with the name of a part is about that part", () => {
  const errors = ["No contact", "on: The fuse is gone", "online: Something else", "Configuration: Too slow"];
  expect(errorsAbout(errors, "on")).toEqual(["The fuse is gone"]);
  expect(errorsAbout(errors, "Configuration")).toEqual(["Too slow"]);
  expect(errorsAbout(errors, "off")).toEqual([]);
});

test("a stream says what is in it, is there when it is described, and has no value", () => {
  const stream = { portType: "stream", valueType: { type: "audio@1", formats: [{ audio: "pcm-s16", sampleRate: 16000, channels: 1 }] } } as const;
  const { inputs, outputs } = portsOf({ outputs: { heard: stream }, inputs: { speaker: stream }, calls: {}, config: {} } as unknown as Described, { outputs: {}, inputs: {}, calls: {} } as never);
  for (const line of [inputs[0], outputs[0]]) expect(line).toMatchObject({ isPresent: true, streamText: "audio as pcm-s16, 16 kHz, mono", isFollowable: false, isEvent: false });
  expect(outputs[0]!.value).toBeUndefined();
});
