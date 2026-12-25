import { problemWithValue, type Choice, type ConfigFieldDefinition, type ObjectDefinition, type ValueTypeReference } from "@f1/sdk";

export type Settings = Readonly<Record<string, unknown>>;
/** What can be set, described like the configuration of an object. */
export type SettingFields = Readonly<Record<string, ConfigFieldDefinition>>;

/**
 * A type of node that comes with F1, such as a toggle. It says what can be set and which ports that gives, so that the editor can draw the node before
 * it is deployed. What the node does is in `behaviours.ts`, which only the engine uses. Find one with `nodeTypeOf`.
 */
export interface NodeType {
  /** Such as `flow.toggle@1`. */
  readonly name: `${string}@${number}`;
  readonly title: string;
  readonly description: string;
  /** The fields can depend on what has been set, since what a value is compared with has the type of that value. */
  settings(given: Settings): SettingFields;
  /** Gets settings that are complete. */
  ports(settings: Settings): ObjectDefinition;
  /** What is wrong with the settings, besides values that do not fit their field. */
  problem?(settings: Settings): string | undefined;
}

const choicesOf = (names: Readonly<Record<string, string>>): Choice[] => Object.entries(names).map(([value, name]) => ({ value, name }));
const choice = (names: Readonly<Record<string, string>>) => ({ type: "enum@1", choices: choicesOf(names) }) as const;

/** The types of value that a user can choose for a port. */
export const simpleValueTypes = { "boolean@1": "On or off", "number@1": "Number", "string@1": "Text" } as const;
export type SimpleValueType = keyof typeof simpleValueTypes;
const valueTypeField = { name: "Type of value", valueType: choice(simpleValueTypes), default: "number@1" } as const;
const firstValues: Readonly<Record<string, unknown>> = { "boolean@1": true, "number@1": 0, "string@1": "" };

const on = { portType: "state", valueType: "boolean@1", name: "On" } as const;
/** The outputs of a node that finds out whether something is true. A state cannot start a call, so there is an event for each change. */
const resultOutputs = {
  result: { portType: "state", valueType: "boolean@1", name: "Result" },
  becameTrue: { portType: "event", name: "Became true" },
  becameFalse: { portType: "event", name: "Became false" },
} as const;

const toggle: NodeType = {
  name: "flow.toggle@1",
  title: "Toggle",
  description: "Switches between on and off each time something happens",
  settings: () => ({}),
  ports: () => ({
    inputs: { on: { ...on, name: "Is on", description: "Tells the toggle how it really is, such as when a lamp has been switched by hand" } },
    outputs: { on },
    calls: { toggle: { name: "Toggle" }, turnOn: { name: "Turn on" }, turnOff: { name: "Turn off" } },
  }),
};

const setValue: NodeType = {
  name: "flow.set-value@1",
  title: "Set value",
  description: "Sends a value that you choose, each time something happens",
  settings: ({ valueType }) => ({
    valueType: valueTypeField,
    value: { name: "Value", valueType: typeName(valueType), default: firstValues[typeName(valueType)] },
  }),
  ports: ({ valueType, value }) => ({
    calls: { send: { name: "Send" } },
    outputs: {
      sent: {
        portType: "event",
        name: "Value",
        // The text is known, so it can also go to an input that takes a choice, when it is one of those.
        valueType: valueType === "string@1" ? { type: "enum@1", choices: [{ value: value as string }] } : typeName(valueType),
      },
    },
  }),
};

const equality = { equal: "is equal to", different: "is different from" };
const comparisons = { above: "is above", below: "is below", atLeast: "is at least", atMost: "is at most", ...equality };

const compare: NodeType = {
  name: "flow.compare@1",
  title: "Compare",
  description: "Finds out whether a value is what you say, such as whether it is above 25",
  settings: ({ valueType }) => ({
    valueType: valueTypeField,
    how: { name: "The value", valueType: choice(typeName(valueType) === "number@1" ? comparisons : equality), default: typeName(valueType) === "number@1" ? "above" : "equal" },
    with: { name: "This", valueType: typeName(valueType), default: firstValues[typeName(valueType)] },
  }),
  ports: ({ valueType }) => ({
    inputs: { value: { portType: "state", valueType: typeName(valueType), name: "Value" } },
    calls: { check: { name: "Check", description: "Checks a value that comes with an event, such as which button was pressed", arguments: { value: { valueType: typeName(valueType) } } } },
    outputs: { ...resultOutputs, matched: { portType: "event", name: "Matched", description: "What was checked is as you say" }, notMatched: { portType: "event", name: "Not matched" } },
  }),
};

const combine: NodeType = {
  name: "flow.combine@1",
  title: "All or any",
  description: "Finds out whether all of several things are on, or any of them",
  settings: () => ({
    how: { name: "On when", valueType: choice({ all: "all are on", any: "any is on", none: "none is on" }), default: "all" },
    count: { name: "Number of inputs", valueType: { type: "number@1", min: 2, max: 8, step: 1 }, default: 2 },
  }),
  ports: ({ count }) => ({ inputs: Object.fromEntries(combinedInputs(count as number).map((name) => [name, { ...on, name: name.toUpperCase() }])), outputs: resultOutputs }),
  problem: ({ count }) => (Number.isInteger(count) ? undefined : "Number of inputs: it must be a whole number"),
};

/** The inputs of "all or any": `a`, `b` and so on. */
export const combinedInputs = (count: number): string[] => [..."abcdefgh"].slice(0, count);

const delay: NodeType = {
  name: "flow.delay@1",
  title: "Delay",
  description: "Goes on or off a while later, such as a lamp that stays on for five minutes after somebody has moved",
  settings: () => ({
    onAfter: { name: "Wait before it goes on", valueType: { type: "duration@1", min: 0, max: longestDelay }, default: 0 },
    offAfter: { name: "Wait before it goes off", valueType: { type: "duration@1", min: 0, max: longestDelay }, default: 300_000 },
  }),
  ports: () => ({
    inputs: { on },
    calls: { pulse: { name: "Pulse", description: "Goes on at once, and off again after the wait. Another pulse meanwhile begins the wait again" } },
    outputs: { on },
  }),
};

/** In milliseconds: a week. A timer cannot wait for longer than 24 days. */
const longestDelay = 7 * 24 * 60 * 60 * 1000;

const days = { monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday", thursday: "Thursday", friday: "Friday", saturday: "Saturday", sunday: "Sunday" };

const schedule: NodeType = {
  name: "flow.schedule@1",
  title: "Schedule",
  description: "Is on between two times of day, on the days that you choose. The time is that of the computer that runs F1",
  settings: () => ({
    from: { name: "From", valueType: "time@1", default: "08:00" },
    to: { name: "To", description: "When it is earlier than the start, it is the day after", valueType: "time@1", default: "22:00" },
    days: { name: "Days on which it begins", valueType: { type: "list@1", items: choice(days) }, default: Object.keys(days) },
  }),
  ports: () => ({ outputs: { on, started: { portType: "event", name: "Started" }, ended: { portType: "event", name: "Ended" } } }),
};

/** The ports of a script, as the user makes them. */
export interface ScriptPort {
  readonly name: string;
  readonly valueType: string;
}

const portList = (name: string, description: string, withoutValue?: string): ConfigFieldDefinition => ({
  name,
  description,
  valueType: { type: "list@1", maxItems: 30, items: { type: "record@1", fields: { name: "string@1", valueType: choice({ ...simpleValueTypes, "json@1": "Anything", ...(withoutValue !== undefined && { [noValue]: withoutValue }) }) } } },
  default: [],
});
/** The type of an event or a call that carries nothing. */
const noValue = "none";

const script: NodeType = {
  name: "flow.script@1",
  title: "Script",
  description: "Does what you write in TypeScript",
  settings: () => ({
    inputs: portList("Inputs", "Read one as inputs.name, and use on(\"name\", …) to do something when it changes"),
    calls: portList("Calls", "Something that an event can start. Use on(\"name\", …)", "Nothing"),
    outputs: portList("Outputs", "Set one with outputs.name = …"),
    events: portList("Events", "Send one with emit(\"name\", …)", "Nothing"),
    code: { name: "Code", valueType: { type: "string@1", multiline: true }, default: "" },
  }),
  ports(settings) {
    const portsIn = (list: string) => settings[list] as readonly ScriptPort[];
    const carried = (valueType: string) => (valueType === noValue ? {} : { valueType: valueType as ValueTypeReference });
    return {
      inputs: Object.fromEntries(portsIn("inputs").map(({ name, valueType }) => [name, { portType: "state", valueType: valueType as ValueTypeReference }])),
      calls: Object.fromEntries(portsIn("calls").map(({ name, valueType }) => [name, valueType === noValue ? {} : { arguments: { value: { valueType: valueType as ValueTypeReference } } }])),
      outputs: {
        ...Object.fromEntries(portsIn("outputs").map(({ name, valueType }) => [name, { portType: "state" as const, valueType: valueType as ValueTypeReference }])),
        ...Object.fromEntries(portsIn("events").map(({ name, valueType }) => [name, { portType: "event" as const, ...carried(valueType) }])),
        log: { portType: "event", valueType: "string@1", description: "What the script writes with log" },
      },
    };
  },
  problem(settings) {
    const namesIn = (...lists: string[]) => lists.flatMap((list) => (settings[list] as readonly ScriptPort[]).map(({ name }) => name));
    // The function for an input and for a call is found by the name, and so is what an output and an event are.
    for (const names of [namesIn("inputs", "calls"), namesIn("outputs", "events")]) {
      const wrong = names.find((name) => !/^[a-zA-Z][a-zA-Z0-9]*$/.test(name) || name === "log" || name === "error");
      if (wrong !== undefined) return `"${wrong}" cannot be the name of a port. Use letters and digits, and begin with a letter${wrong === "log" || wrong === "error" ? `. "${wrong}" is there already` : ""}`;
      const twice = names.find((name, place) => names.indexOf(name) !== place);
      if (twice !== undefined) return `There are two ports with the name "${twice}"`;
    }
    return undefined;
  },
};

/** In the order that the editor shows them. */
export const nodeTypes: readonly NodeType[] = [toggle, setValue, compare, combine, delay, schedule, script];

export const nodeTypeOf = (name: string): NodeType | undefined => nodeTypes.find((type) => type.name === name);

/** The settings of a node with the defaults filled in, also in place of a value that does not fit, such as one from before the type was changed. */
export function completeSettings(type: NodeType, given: Settings): Settings {
  const complete: Record<string, unknown> = {};
  // The first fields decide what the later ones are.
  for (const name of Object.keys(type.settings(given))) {
    const field = type.settings({ ...given, ...complete })[name]!;
    const value = given[name];
    complete[name] = value !== undefined && problemWithValue(field.valueType, value) === undefined ? value : field.default;
  }
  return complete;
}

/** What is wrong with the settings of a node, or `undefined` if it can run. */
export function problemWithSettings(type: NodeType, given: Settings): string | undefined {
  const complete = completeSettings(type, given);
  for (const [name, field] of Object.entries(type.settings(complete))) {
    const problem = given[name] === undefined ? undefined : problemWithValue(field.valueType, given[name]);
    if (problem !== undefined) return `${field.name ?? name}: ${problem}`;
  }
  return type.problem?.(complete);
}

function typeName(valueType: unknown): SimpleValueType {
  return typeof valueType === "string" && Object.hasOwn(simpleValueTypes, valueType) ? (valueType as SimpleValueType) : "number@1";
}
