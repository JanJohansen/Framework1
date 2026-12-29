/**
 * Examples for the type check, which `bun run check` reads and nobody runs. Everything after
 * `@ts-expect-error` must be refused in the editor, and the type check fails if it is accepted.
 */
import { defineType, defineValueType, type Client, type OwnedObject } from "@f1/sdk";
import { colorLight, dimmableLight, light, switchable } from "@f1/test-hub/types";

const percent = defineValueType({ name: "acme.percent@1", valueType: { type: "number@1", min: 0, max: 100, unit: "%" } });

const heatPump = defineType({
  name: "acme.heat-pump@1",
  inputs: {
    target: { portType: "state", valueType: { type: "number@1", unit: "°C" } },
    mode: { portType: "state", valueType: { type: "enum@1", choices: [{ value: "auto", name: "Automatic" }, { value: "manual" }] } },
  },
  outputs: {
    power: { portType: "state", valueType: { type: "number@1", unit: "W" } },
    load: { portType: "state", valueType: percent },
    mode: { portType: "state", valueType: { type: "enum@1", choices: [{ value: "auto", name: "Automatic" }, { value: "manual" }] } },
    history: { portType: "state", valueType: { type: "list@1", items: "number@1" } },
    settings: { portType: "state", valueType: { type: "record@1", fields: { quiet: "boolean@1", since: "date@1" } } },
    defrosted: { portType: "event", valueType: "duration@1" },
    started: { portType: "event" },
  },
  calls: {
    boost: { arguments: { minutes: { valueType: { type: "number@1", min: 1 } }, mode: { valueType: "string@1", optional: true } }, result: percent },
    reset: {},
  },
});

export function acceptedExamples(f1: Client): void {
  const pump = f1.announce("pump", {
    type: [heatPump, switchable],
    outputs: {
      on: { value: true },
      power: { value: 900, ts: 1, onDemand: true },
      load: { value: 30 },
      mode: { value: "auto" },
      history: { value: [1, 2] },
      settings: { value: { quiet: true, since: "2026-12-23" } },
      error: { value: ["No answer"] },
    },
    whileNeeded: { power: () => {} },
    onInput: {
      target: (value) => console.log(value.toFixed(1)),
      mode: (value: "auto" | "manual") => console.log(value),
    },
    inputs: { mode: null },
  });
  pump.patch({ inputs: { target: { value: 30 }, mode: {} } });
  pump.patch({ inputs: { target: null } });
  pump.patch({ name: null, outputs: { mode: { value: "manual" }, power: null, load: { value: null } } });
  pump.emit("defrosted", 5000);
  pump.emit("started");
  f1.announce("lamp", { type: [colorLight, dimmableLight, light], outputs: { color: { value: { red: 1, green: 2, blue: 3 } } } });

  const sensor = f1.announce("sensor", {
    type: [light],
    definition: { outputs: { state: { portType: "state", valueType: { type: "number@1", unit: "°C" } } } },
    outputs: { state: { value: 21.5 } },
  });
  sensor.patch({ outputs: { state: { value: 22 } } });
  const definition = { inputs: { level: { portType: "state", valueType: "number@1" } } } as const;
  f1.announce("dial", { type: [light], definition, onInput: { level: (value) => console.log(value.toFixed(1)) } });

  // Nobody knows what a type given only by its name has, so everything else is allowed.
  const plug: OwnedObject = f1.announce("plug", { type: ["plug@1"], outputs: { anything: { value: "at all" } } });
  plug.emit("pressed", { by: "somebody" });
  f1.announce("plug", { type: ["plug@1", switchable], outputs: { on: { value: true }, anything: { value: 1 } } });
  // An input that nobody knows needs to be told what to expect. The others are still known.
  f1.announce("plug", {
    type: ["plug@1", heatPump],
    onInput: { target: (value) => console.log(value.toFixed(1)), anything: (value: unknown) => console.log(value) },
  });
  void f1.patch("acme/pump", { inputs: { target: { value: 21 } } });
}

export function calls(f1: Client): void {
  const pump = f1.announce("pump", {
    type: [heatPump, switchable],
    onCall: {
      boost: async ({ minutes, mode, f1Timeout }) => {
        const text: string | undefined = mode;
        const limit: number | undefined = f1Timeout;
        console.log(minutes.toFixed(1), text, limit);
        return 50;
      },
      reset: () => {},
    },
    calls: { reset: null },
  });
  pump.patch({ calls: { reset: {} } });
  const definition = { calls: { turn: { arguments: { to: { valueType: "number@1" } } } } } as const;
  f1.announce("dial", { type: [light], definition, onCall: { turn: ({ to }) => console.log(to.toFixed(1)) } });
  // A call that nobody knows needs to be told what to expect. The others are still known.
  f1.announce("plug", { type: ["plug@1", heatPump], onCall: { boost: ({ minutes }) => minutes * 2, anything: (given: unknown) => given } });
  void f1.call("acme/pump:calls.boost", { minutes: 5, f1Timeout: 1000 });

  // @ts-expect-error: no type has this call
  f1.announce("pump", { type: [heatPump], onCall: { bosot: () => 5 } });
  // @ts-expect-error: the minutes are a number
  f1.announce("pump", { type: [heatPump], onCall: { boost: ({ minutes }: { minutes: string }) => minutes.length } });
  // @ts-expect-error: there is no such argument
  f1.announce("pump", { type: [heatPump], onCall: { boost: ({ hours }) => hours } });
  // @ts-expect-error: an optional argument can be missing
  f1.announce("pump", { type: [heatPump], onCall: { boost: ({ mode }) => mode.length } });
  // @ts-expect-error: the result is a number
  f1.announce("pump", { type: [heatPump], onCall: { boost: () => "50 %" } });
  // @ts-expect-error: the result is missing
  f1.announce("pump", { type: [heatPump], onCall: { boost: () => {} } });
  // @ts-expect-error: nobody knows the arguments, so the function must say what it expects
  f1.announce("plug", { type: ["plug@1"], onCall: { anything: ({ level }) => level.toFixed(1) } });
  // @ts-expect-error: no type has this call
  pump.patch({ calls: { bosot: null } });
  // @ts-expect-error: the time limit is a number
  void f1.call("acme/pump:calls.boost", { f1Timeout: "1000" });
  // @ts-expect-error: names that begin with f1 are reserved
  defineType({ name: "acme.lamp@1", calls: { blink: { arguments: { f1Times: { valueType: "number@1" } } } } });
  // @ts-expect-error: an argument needs a value type
  defineType({ name: "acme.lamp@1", calls: { blink: { arguments: { times: {} } } } });
  // @ts-expect-error: a misspelled value type
  defineType({ name: "acme.lamp@1", calls: { blink: { result: "sting@1" } } });
}

export function configuration(f1: Client): void {
  const boiler = defineType({
    name: "acme.boiler@1",
    config: {
      address: { valueType: "string@1", description: "Its address in the network" },
      interval: { valueType: { type: "number@1", min: 1 }, default: 10 },
      mode: { valueType: { type: "enum@1", choices: [{ value: "eco" }, { value: "comfort" }] }, default: "eco" },
      token: { valueType: "string@1", secret: true },
    },
  });
  const announced = f1.announce("boiler", {
    type: [boiler, light],
    definition: { config: { room: { valueType: "string@1" } } },
    onConfig({ address, interval, mode, room }) {
      const place: string | undefined = address ?? room;
      const chosen: "eco" | "comfort" = mode;
      console.log(interval.toFixed(1), place, chosen);
    },
  });
  console.log(announced.config.interval?.toFixed(1));
  f1.announce("plug", { type: ["plug@1"], onConfig: (config) => console.log(config.anything) });

  // @ts-expect-error: an address without a default can be missing
  f1.announce("boiler", { type: [boiler], onConfig: ({ address }) => address.length });
  // @ts-expect-error: no type has this field
  f1.announce("boiler", { type: [boiler], onConfig: ({ adress }) => adress });
  // @ts-expect-error: the default is a number
  defineType({ name: "acme.boiler@1", config: { interval: { valueType: "number@1", default: "10" } } });
  // @ts-expect-error: a misspelled choice
  defineType({ name: "acme.boiler@1", config: { mode: { valueType: { type: "enum@1", choices: [{ value: "eco" }] }, default: "ecco" } } });
  // @ts-expect-error: a secret has no default, since everybody can read a description
  defineType({ name: "acme.boiler@1", config: { password: { valueType: "string@1", secret: true, default: "admin" } } });
  // @ts-expect-error: a configuration field needs a value type
  defineType({ name: "acme.boiler@1", config: { interval: { default: 10 } } });
}

export function refusedInputs(f1: Client): void {
  // @ts-expect-error: no type has this input
  f1.announce("pump", { type: [heatPump], onInput: { tagret: () => {} } });
  // @ts-expect-error: an output is not an input
  f1.announce("pump", { type: [heatPump], onInput: { power: () => {} } });
  // @ts-expect-error: the target is a number
  f1.announce("pump", { type: [heatPump], onInput: { target: (value: string) => console.log(value) } });
  // @ts-expect-error: the target is a number, also when the object has a type that is only a name
  f1.announce("pump", { type: ["plug@1", heatPump], onInput: { target: (value: string) => console.log(value) } });
  // @ts-expect-error: nobody knows what the input accepts, so the function must say what it expects
  f1.announce("plug", { type: ["plug@1"], onInput: { level: (value) => console.log(value.toFixed(1)) } });
  const pump = f1.announce("pump", { type: [heatPump], onInput: { target: () => {} } });
  // @ts-expect-error: a number is not a text
  pump.patch({ inputs: { target: { value: "30" } } });
  // @ts-expect-error: no type has this input
  pump.patch({ inputs: { tagret: {} } });
  // @ts-expect-error: a misspelled choice
  f1.announce("pump", { type: [heatPump], onInput: { mode: () => {} }, inputs: { mode: { value: "automatic" } } });
}

export function refusedOutputs(f1: Client): void {
  // @ts-expect-error: no type has this output
  f1.announce("pump", { type: [heatPump], outputs: { pwoer: { value: 900 } } });
  // @ts-expect-error: no type has this output, also on an object with several types
  f1.announce("lamp", { type: [light, switchable, dimmableLight], outputs: { on: { value: true }, colour: { value: 1 } } });
  // @ts-expect-error: light@1 has no outputs
  f1.announce("lamp", { type: [light], outputs: { on: { value: true } } });
  // @ts-expect-error: an event has no value
  f1.announce("pump", { type: [heatPump], outputs: { defrosted: { value: 5000 } } });
  // @ts-expect-error: nothing to produce
  f1.announce("pump", { type: [heatPump], whileNeeded: { pwoer: () => {} } });
  const pump = f1.announce("pump", { type: [heatPump] });
  // @ts-expect-error: no type has this output
  pump.patch({ outputs: { pwoer: { value: 900 } } });
  // @ts-expect-error: no type has this event
  pump.emit("defrost", 5000);
  // @ts-expect-error: a state is not sent as an event
  pump.emit("power", 900);
}

export function refusedValues(f1: Client): void {
  // @ts-expect-error: a number is not a text
  f1.announce("pump", { type: [heatPump], outputs: { power: { value: "900" } } });
  // @ts-expect-error: the second type says that this is a boolean
  f1.announce("pump", { type: [heatPump, switchable], outputs: { power: { value: 900 }, on: { value: "on" } } });
  // @ts-expect-error: a value type of the plugin's own is a number underneath
  f1.announce("pump", { type: [heatPump], outputs: { load: { value: "30 %" } } });
  // @ts-expect-error: a misspelled choice
  f1.announce("pump", { type: [heatPump], outputs: { mode: { value: "automatic" } } });
  // @ts-expect-error: a list of numbers
  f1.announce("pump", { type: [heatPump], outputs: { history: { value: ["1"] } } });
  // @ts-expect-error: a field is missing
  f1.announce("lamp", { type: [colorLight], outputs: { color: { value: { red: 1, green: 2 } } } });
  // @ts-expect-error: the type of the name is not known, but switchable@1 is
  f1.announce("plug", { type: ["plug@1", switchable], outputs: { on: { value: "on" } } });
  // @ts-expect-error: the error output is a list
  f1.announce("lamp", { type: [light], outputs: { error: { value: "It fell" } } });

  const pump = f1.announce("pump", { type: [heatPump, switchable] });
  // @ts-expect-error: a misspelled choice
  pump.patch({ outputs: { mode: { value: "automatic" } } });
  // @ts-expect-error: the event carries a duration
  pump.emit("defrosted", "5 seconds");
  // @ts-expect-error: the event carries nothing
  pump.emit("started", 1);

  const definition = { outputs: { state: { portType: "state", valueType: "number@1" } } } as const;
  // @ts-expect-error: the object's own definition says that this is a number
  f1.announce("sensor", { type: [light], definition, outputs: { state: { value: "21.5" } } });
}

export function refusedDefinitions(): void {
  // @ts-expect-error: the name has no version
  defineType({ name: "acme.lamp" });
  // @ts-expect-error: every object already has the output error
  defineType({ name: "acme.lamp@1", outputs: { error: { portType: "state", valueType: "string@1" } } });
  // @ts-expect-error: an output cannot have a default value
  defineType({ name: "acme.lamp@1", outputs: { on: { portType: "state", valueType: { type: "boolean@1", default: true } } } });
  // @ts-expect-error: a default value for an input is not built yet
  defineType({ name: "acme.lamp@1", inputs: { on: { portType: "state", valueType: { type: "boolean@1", default: true } } } });
  // @ts-expect-error: an input cannot be an event
  defineType({ name: "acme.lamp@1", inputs: { pressed: { portType: "event" } } });
  // @ts-expect-error: a misspelled value type
  defineType({ name: "acme.lamp@1", outputs: { on: { portType: "state", valueType: "bolean@1" } } });
  // @ts-expect-error: a misspelled port type
  defineType({ name: "acme.lamp@1", outputs: { on: { portType: "sate", valueType: "boolean@1" } } });
  // @ts-expect-error: a state must have a value type
  defineType({ name: "acme.lamp@1", outputs: { on: { portType: "state" } } });
  // @ts-expect-error: a choice needs its choices
  defineType({ name: "acme.lamp@1", outputs: { mode: { portType: "state", valueType: "enum@1" } } });
  // @ts-expect-error: the unit is a text
  defineValueType({ name: "acme.percent@1", valueType: { type: "number@1", unit: 5 } });
}

export function queries(f1: Client): void {
  const pumps = f1.subscribe({ type: heatPump }, ["outputs.power", "outputs.mode.value", "outputs.error"]);
  const pump = pumps.data["acme/pump"];
  const power: number | undefined = pump?.outputs.power?.value;
  const mode: "auto" | "manual" | undefined = pump?.outputs.mode?.value;
  const error: string[] | undefined = pump?.outputs.error?.value;
  const either = f1.subscribe({ type: [heatPump, switchable], online: true }, ["outputs.on"]).data["acme/pump"]?.outputs.on?.value;
  const byName = f1.subscribe({ type: "acme.heat-pump" }, ["outputs.power"]).data["acme/pump"]?.outputs.power?.value;
  console.log(power, mode, error);
  const target: unknown = f1.subscribe({ type: heatPump }, ["inputs.target"]).data["acme/pump"]?.inputs.target?.value;
  console.log(target);

  // @ts-expect-error: the power is a number
  const text: string | undefined = pump?.outputs.power?.value;
  // @ts-expect-error: an object that is only a heat pump can have another output with this name
  const on: boolean | undefined = either;
  // @ts-expect-error: nothing is known about a type given by its name
  const unknownPower: number | undefined = byName;
  // @ts-expect-error: this part was not asked for
  console.log(text, on, unknownPower, pump?.outputs.load);
  // @ts-expect-error: the inputs were not asked for
  console.log(pump?.inputs);
  // @ts-expect-error: a misspelled condition
  f1.subscribe({ typo: heatPump });
  // @ts-expect-error: without parts there are no outputs
  console.log(f1.subscribe({ type: heatPump }).data["acme/pump"]?.outputs);
}
