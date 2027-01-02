import { expect, test } from "bun:test";
import { argumentsFrom, readLinkEnds, whyNotLinked, type LinkableTarget } from "../src/index.ts";

const state = (valueType: unknown) => ({ portType: "state", valueType }) as const;
const event = (valueType?: unknown) => ({ portType: "event", valueType }) as const;
const input = (valueType: unknown) => ({ portType: "state", valueType }) as LinkableTarget;
const choice = (...values: string[]) => ({ type: "enum@1", choices: values.map((value) => ({ value })) });
const call = (args: Record<string, { valueType: string; optional?: boolean }> = {}): LinkableTarget => ({ arguments: args });

test("states with the same value type can be linked, whatever their limits", () => {
  expect(whyNotLinked(state("boolean@1"), input("boolean@1"))).toBeUndefined();
  expect(whyNotLinked(state({ type: "number@1", min: 0 }), input({ type: "number@1", max: 100, unit: "%" }))).toBeUndefined();
  expect(whyNotLinked(state("boolean@1"), input("number@1"))).toBe("One is a boolean, and the other is a number");
  expect(whyNotLinked(state({ type: "number@1", unit: "°C" }), input({ type: "number@1", unit: "%" }))).toBe("One is in °C, and the other is in %");
});

test("a choice goes to a text, and to a choice that has all its values", () => {
  expect(whyNotLinked(state(choice("heat", "cool")), input("string@1"))).toBeUndefined();
  expect(whyNotLinked(state(choice("heat")), input(choice("cool", "heat")))).toBeUndefined();
  expect(whyNotLinked(state(choice("heat", "cool")), input(choice("heat")))).toBe('The choice "cool" does not exist there');
  expect(whyNotLinked(state("string@1"), input(choice("heat")))).toBeDefined();
});

test("lists and records match in what they contain", () => {
  const list = (items: string) => ({ type: "list@1", items });
  const record = (fields: object) => ({ type: "record@1", fields });
  expect(whyNotLinked(state(list("string@1")), input(list("string@1")))).toBeUndefined();
  expect(whyNotLinked(state(list("string@1")), input(list("number@1")))).toBeDefined();
  expect(whyNotLinked(state(record({ red: "number@1", green: "number@1" })), input(record({ red: "number@1" })))).toBeUndefined();
  expect(whyNotLinked(state(record({ red: "number@1" })), input(record({ red: "number@1", green: "number@1" })))).toBeDefined();
});

test("a value type of a plugin counts as what it is based on, also when the definition is in its place", () => {
  const find = (name: string) => ({ "climate.temperature@1": { type: "number@1", unit: "°C" } })[name];
  expect(whyNotLinked(state("climate.temperature@1"), input({ type: "number@1", unit: "°C" }), find)).toBeUndefined();
  expect(whyNotLinked(state("climate.temperature@1"), input("climate.temperature@1"))).toBeUndefined();
  expect(whyNotLinked(state("climate.temperature@1"), input("number@1"))).toBeDefined();
  expect(whyNotLinked(state({ name: "acme.level@1", valueType: "number@1" }), input("number@1"))).toBeUndefined();
});

test("an event sets an input when it carries a value, and a state never starts a call", () => {
  expect(whyNotLinked(event("boolean@1"), input("boolean@1"))).toBeUndefined();
  expect(whyNotLinked(event(), input("boolean@1"))).toBe("The event carries no value that the input could get");
  expect(whyNotLinked(state("boolean@1"), call())).toBe("A state cannot start a call. Only an event can");
  expect(whyNotLinked({ portType: "stream", valueType: "audio@1" }, call())).toBe("A stream can only go to an input that takes a stream");
});

test("an event makes a call that needs nothing, or what the event carries", () => {
  const times = { times: { valueType: "number@1" } };
  expect(whyNotLinked(event(choice("press")), call({ color: { valueType: "string@1", optional: true } }))).toBeUndefined();
  expect(whyNotLinked(event("number@1"), call(times))).toBeUndefined();
  expect(whyNotLinked(event("string@1"), call(times))).toBeDefined();
  expect(whyNotLinked(event(), call(times))).toBe('The call needs "times", and the event carries no value');
  const both = call({ ...times, color: { valueType: "string@1" } });
  expect(whyNotLinked(event({ type: "record@1", fields: { times: "number@1", color: "string@1" } }), both)).toBeUndefined();
  expect(whyNotLinked(event("number@1"), both)).toBe('The call needs "times" and "color", and the event does not carry all of them');
  expect(whyNotLinked(event(), { forAdministrators: true })).toBe("The call needs the access level Administer, and a link cannot make it");
  expect(whyNotLinked(event(), { accessLevel: "change" })).toBeUndefined();
});

test("the arguments of the call come from what the event carries", () => {
  const times = { times: { valueType: "number@1" } } as const;
  expect(argumentsFrom("press", { arguments: {} })).toEqual({});
  expect(argumentsFrom(3, { arguments: times })).toEqual({ times: 3 });
  expect(argumentsFrom({ times: 3, other: 1 }, { arguments: times })).toEqual({ times: 3 });
});

test("a link goes from an output to an input or a call", () => {
  expect(readLinkEnds("hue/a:outputs.on", "hue/b:inputs.on")).toEqual({ from: { id: "hue/a", output: "on" }, to: { id: "hue/b", part: "inputs", name: "on" } });
  expect(readLinkEnds("hue/a:outputs.pressed", "hue/b:calls.blink").to).toEqual({ id: "hue/b", part: "calls", name: "blink" });
  for (const [from, to] of [["hue/a:inputs.on", "hue/b:inputs.on"], ["hue/a", "hue/b:inputs.on"], ["hue/a:outputs.on", "hue/b:outputs.on"], ["hue/a:outputs.on.value", "hue/b:inputs.on"], [undefined, "hue/b:inputs.on"]]) {
    expect(() => readLinkEnds(from, to)).toThrow();
  }
});

test("an input for plain data takes any value, and an output with plain data fits nothing else", () => {
  const plain = { portType: "state", valueType: "json@1" } as const;
  expect(whyNotLinked({ portType: "state", valueType: "number@1" }, plain)).toBeUndefined();
  expect(whyNotLinked({ portType: "event", valueType: { type: "record@1", fields: { red: "number@1" } } }, plain)).toBeUndefined();
  expect(whyNotLinked(plain, { portType: "state", valueType: "number@1" })).toBeDefined();
  expect(whyNotLinked({ portType: "state", valueType: "bytes@1" }, plain)).toBeDefined();
});
