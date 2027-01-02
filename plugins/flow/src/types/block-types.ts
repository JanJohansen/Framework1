import { notificationSeverities, problemWithValue, type Choice, type ConfigFieldDefinition, type ObjectDefinition, type ValueTypeReference } from "@f1/sdk";

export type Settings = Readonly<Record<string, unknown>>;
/** A setting, described like the configuration of an object. `width` is how much of a row in the panel it needs, so that those that belong together are beside each other. */
export type SettingField = ConfigFieldDefinition & { readonly width?: "half" | "third" };
/** What can be set. */
export type SettingFields = Readonly<Record<string, SettingField>>;

/**
 * A type of block, such as a toggle. It says what can be set and which ports that gives, so that the editor can draw the node before
 * it is deployed. What the block does is in `behaviours.ts`, which only the engine uses. Find one with `blockTypeOf`.
 */
export interface BlockType {
  /** Such as `flow.toggle@1`. */
  readonly name: `${string}@${number}`;
  readonly title: string;
  readonly description: string;
  /** What it is listed under. One of `categoryOrder` if it fits, so that two plugins do not write "Audio" and "Sound", or else one of its own. */
  readonly category: (typeof categoryOrder)[number] | (string & {});
  /** What a new block has, when that is more than the default values. */
  readonly startsWith?: Settings;
  /** The default values that a new one has, by the names of its inputs. */
  readonly startsWithValues?: Settings;
  /** The size of a new one, when that is more than it needs. */
  readonly size?: { readonly width: number; readonly height: number };
  /** Settings that make no difference to what the block does, so that the flow is not started again when one is changed. */
  readonly onlySeen?: readonly string[];
  /** The fields can depend on what has been set, since what a value is compared with has the type of that value. */
  settings(given: Settings): SettingFields;
  /** Gets settings that are complete, and gives all ports that the block can have. Those of a block in a flow graph are found with `portsOfBlock`. */
  ports(settings: Settings): ObjectDefinition;
  /** Inputs of the same type, which come one by one as they are needed, in this order. `least` are there from the beginning. */
  readonly growing?: { readonly inputs: readonly string[]; readonly least: number };
  /** Whoever looks at it reads the outputs that are linked to it, so F1 carries nothing to it. A camera otherwise ran for as long as the flow does. */
  readonly readsSources?: true;
  /** Why an output with this standard value type cannot be linked to the block, for one whose inputs are plain data but cannot use all of it. */
  refuses?(valueType: string): string | undefined;
  /** What is wrong with the settings, besides values that do not fit their field. */
  problem?(settings: Settings): string | undefined;
}

/** The usual categories of blocks, in the order in which they are listed. Others come after them. */
export const categoryOrder = ["Logic", "Time", "Values", "Controls", "Script", "Display", "Notifications", "Audio", "AI"] as const;

const choicesOf = (names: Readonly<Record<string, string>>): Choice[] => Object.entries(names).map(([value, name]) => ({ value, name }));
const choice = (names: Readonly<Record<string, string>>) => ({ type: "enum@1", choices: choicesOf(names) }) as const;

/** The types of value that a user can choose for a port. */
export const simpleValueTypes = { "boolean@1": "Boolean", "number@1": "Number", "string@1": "Text" } as const;
export type SimpleValueType = keyof typeof simpleValueTypes;
const valueTypeField = { name: "Type of value", valueType: choice(simpleValueTypes), default: "number@1", width: "half" } as const;
const firstValues: Readonly<Record<string, unknown>> = { "boolean@1": true, "number@1": 0, "string@1": "" };

/** A text can be long, so it has a row of its own. */
const widthOfValue = (valueType: unknown) => (typeName(valueType) === "string@1" ? {} : ({ width: "half" } as const));

const on = { portType: "state", valueType: "boolean@1", name: "On" } as const;
/** An event that also says whether something is true, so that it can turn a lamp on or off as well as start something. */
const event = (name: string, description?: string) => ({ portType: "event", valueType: "boolean@1", name, ...(description !== undefined && { description }) }) as const;
/** The outputs of a block that finds out whether something is true. A state cannot start a call, so there is an event for each change. */
const resultOutputs = {
  result: { portType: "state", valueType: "boolean@1", name: "Result", description: "Whether it is true right now" },
  becameTrue: event("Became true", "Carries true"),
  becameFalse: event("Became false", "Carries false"),
} as const;

const toggle: BlockType = {
  name: "flow.toggle@1",
  title: "Toggle",
  category: "Logic",
  description: "Switches between true and false each time something happens, such as to turn something on and off with one button",
  settings: () => ({}),
  ports: () => ({
    inputs: { on: { ...on, name: "Is on", description: "Tells the toggle how it really is, such as when it has been switched by hand" } },
    outputs: { on: { ...on, description: "The value that it has now" } },
    calls: {
      toggle: { name: "Toggle", description: "Switches to the other value" },
      turnOn: { name: "Turn on", description: "Sets it to true" },
      turnOff: { name: "Turn off", description: "Sets it to false" },
    },
  }),
};

const setValue: BlockType = {
  name: "flow.set-value@1",
  title: "Set value",
  category: "Values",
  description: "Sends a value that you choose, each time something happens",
  settings: ({ valueType }) => ({
    valueType: valueTypeField,
    value: { name: "Value", valueType: typeName(valueType), default: firstValues[typeName(valueType)], ...widthOfValue(valueType) },
  }),
  ports: ({ valueType, value }) => ({
    calls: { send: { name: "Send", description: "Sends the value" } },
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

const compare: BlockType = {
  name: "flow.compare@1",
  title: "Compare",
  category: "Logic",
  description: "Finds out whether a value is what you say, such as whether it is above 25",
  settings: ({ valueType }) => ({
    valueType: { ...valueTypeField, width: undefined },
    how: { name: "The value", valueType: choice(typeName(valueType) === "number@1" ? comparisons : equality), default: typeName(valueType) === "number@1" ? "above" : "equal", ...widthOfValue(valueType) },
    with: { name: "This", valueType: typeName(valueType), default: firstValues[typeName(valueType)], ...widthOfValue(valueType) },
  }),
  ports: ({ valueType }) => ({
    inputs: { value: { portType: "state", valueType: typeName(valueType), name: "Value", description: "What is compared" } },
    calls: { check: { name: "Check", description: "Checks a value that comes with an event, such as which button was pressed", arguments: { value: { valueType: typeName(valueType) } } } },
    outputs: { ...resultOutputs, matched: event("Matched", "What was checked is as you say. Carries true"), notMatched: event("Not matched", "Carries false") },
  }),
};

const combinedInputs = [..."abcdefgh"];

/** And and Or, which differ only in what they need to be true. */
const combining = (name: BlockType["name"], title: string, description: string): BlockType => ({
  name,
  title,
  category: "Logic",
  description,
  settings: () => ({
    isOpposite: { name: "Opposite result", description: "The result is false when it would be true, and true when it would be false", valueType: "boolean@1", default: false },
  }),
  ports: () => ({ inputs: Object.fromEntries(combinedInputs.map((input) => [input, { ...on, name: input.toUpperCase() }])), outputs: resultOutputs }),
  growing: { inputs: combinedInputs, least: 2 },
});
const and = combining("flow.and@1", "And", "Finds out whether all of its inputs are true");
const or = combining("flow.or@1", "Or", "Finds out whether any of its inputs is true");

const delay: BlockType = {
  name: "flow.delay@1",
  title: "Delay",
  category: "Time",
  description: "Becomes true or false a while later, such as for something that stays on for five minutes after it was needed last",
  settings: () => ({
    onAfter: { name: "Wait before it becomes true", valueType: { type: "duration@1", min: 0, max: longestDelay }, default: 0 },
    offAfter: { name: "Wait before it becomes false", valueType: { type: "duration@1", min: 0, max: longestDelay }, default: 300_000 },
  }),
  ports: () => ({
    inputs: { on: { ...on, description: "Is passed on after the wait" } },
    calls: { pulse: { name: "Pulse", description: "Becomes true at once, and false again after the wait. Another pulse meanwhile begins the wait again" } },
    outputs: { on: { ...on, description: "The input, after the wait" } },
  }),
};

/** In milliseconds: a week. A timer cannot wait for longer than 24 days. */
const longestDelay = 7 * 24 * 60 * 60 * 1000;

const days = { monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday", thursday: "Thursday", friday: "Friday", saturday: "Saturday", sunday: "Sunday" };

const schedule: BlockType = {
  name: "flow.schedule@1",
  title: "Schedule",
  category: "Time",
  description: "Is true between two times of day, on the days that you choose. The time is that of the computer that runs F1",
  settings: () => ({
    from: { name: "From", valueType: "time@1", default: "08:00", width: "half" },
    to: { name: "To", description: "When it is earlier than the start, it is the day after", valueType: "time@1", default: "22:00", width: "half" },
    days: { name: "Days on which it begins", valueType: { type: "list@1", items: choice(days) }, default: Object.keys(days) },
  }),
  ports: () => ({ outputs: { on: { ...on, description: "Whether it is between the two times" }, started: event("Started", "Carries true"), ended: event("Ended", "Carries false") } }),
};

const button: BlockType = {
  name: "flow.button@2",
  title: "Button",
  category: "Controls",
  description: "A button in the flow, which is on for as long as it is pressed. It has the name of the node",
  size: { width: 140, height: 80 },
  settings: () => ({}),
  ports: () => ({
    inputs: { pressed: { portType: "state", valueType: "boolean@1", name: "Pressed", description: "Holds it down, or lets go of it" } },
    calls: { press: { name: "Press", description: "Presses it for a moment" } },
    outputs: { pressed: { portType: "state", valueType: "boolean@1", name: "Pressed", description: "Whether it is pressed right now" }, clicked: event("Clicked", "Each time it is pressed. Carries true") },
  }),
};

const slider: BlockType = {
  name: "flow.slider@1",
  title: "Slider",
  category: "Controls",
  description: "A slider in the flow, whose value is the output",
  settings: () => ({
    min: { name: "Lowest value", valueType: "number@1", default: 0, width: "third" },
    max: { name: "Highest value", valueType: "number@1", default: 100, width: "third" },
    step: { name: "Step", valueType: "number@1", default: 1, width: "third" },
    unit: { name: "Unit", description: "Such as % or °C. An input with another unit cannot be linked", valueType: "string@1", default: "", width: "third" },
  }),
  ports({ min, max, step, unit }) {
    const valueType = { type: "number@1", min: min as number, max: max as number, step: step as number, ...(unit !== "" && { unit: unit as string }) } as const;
    return {
      inputs: { value: { portType: "state", valueType, name: "Value", description: "Moves the slider" } },
      outputs: { value: { portType: "state", valueType, name: "Value", description: "Where the slider is" } },
    };
  },
  problem({ min, max, step }) {
    if ((min as number) >= (max as number)) return "Highest value: it must be above the lowest one";
    return (step as number) > 0 ? undefined : "Step: it must be above 0";
  },
};

/** Each has a colour of its own, so there are no more than those that can be told apart. */
export const graphInputs = ["value1", "value2", "value3", "value4"] as const;
const graphTimes = { "600": "10 minutes", "3600": "An hour", "21600": "6 hours", "86400": "A day", "604800": "A week" };

const graph: BlockType = {
  name: "flow.graph@1",
  title: "Graph",
  category: "Display",
  description: "Shows up to four numbers or booleans over time, from what F1 has recorded of them and what happens now",
  size: { width: 360, height: 240 },
  onlySeen: ["seconds"],
  settings: () => ({
    seconds: { name: "Time", description: "How much of it is shown, up to now", valueType: choice(graphTimes), default: "3600" },
  }),
  ports: () => ({ inputs: Object.fromEntries(graphInputs.map((input, place) => [input, { portType: "state", valueType: "json@1", name: `Value ${place + 1}`, description: "A number or a boolean" }])) }),
  refuses: (valueType) => (["number@1", "boolean@1"].includes(valueType) ? undefined : "A graph can show only numbers and booleans"),
  growing: { inputs: graphInputs, least: 1 },
};

const video: BlockType = {
  name: "flow.video@1",
  title: "Video",
  category: "Display",
  description: "Shows the video of a camera or of anything else that has some. The camera runs only while somebody looks",
  size: { width: 360, height: 260 },
  readsSources: true,
  settings: () => ({}),
  ports: () => ({ inputs: { video: { portType: "stream", valueType: "video@1", name: "Video", description: "What is shown" } } }),
};

const lineTimes = { none: "None", seconds: "14:05:09", milliseconds: "14:05:09.120", local: "Date and time, local", utc: "Date and time, UTC (ISO 8601)" };

const log: BlockType = {
  name: "flow.log@1",
  title: "Log",
  category: "Display",
  description: "Shows the lines that scripts write with log, the latest at the bottom. Link the output log of a script to Write",
  size: { width: 480, height: 240 },
  onlySeen: ["time"],
  settings: () => ({
    time: { name: "Time", description: "How the time of each line is written", valueType: choice(lineTimes), default: "seconds" },
    lines: { name: "Lines", description: "How many are kept, the latest ones. They are gone when F1 is started again", valueType: { type: "number@1", min: 10, max: 5000, step: 1 }, default: 1000 },
  }),
  ports: () => ({
    calls: {
      write: { name: "Write", description: "Adds a line, such as from the output log of a script", arguments: { value: { valueType: "json@1" } } },
      clear: { name: "Clear", description: "Removes all lines, for everybody" },
    },
  }),
  problem: ({ lines }) => (Number.isInteger(lines) ? undefined : "Lines: it must be a whole number"),
};

const sendNotification: BlockType = {
  name: "flow.send-notification@1",
  title: "Send notification",
  category: "Notifications",
  description: "Shows a notification on every page that is open: while the input Active is true or the input Errors has something, or once each time Send is called",
  settings: () => ({
    title: { name: "Title", valueType: { type: "string@1", maxLength: 200 }, default: "Notification from a flow" },
    text: { name: "Text", description: "Is not used when the input has one", valueType: { type: "string@1", maxLength: 2000, multiline: true }, default: "" },
    level: { name: "Severity", description: "Information goes away from the corner by itself. An alarm stays until somebody acknowledges it", valueType: choice(Object.fromEntries(notificationSeverities.map(({ value, name }) => [value, name]))), default: "warning", width: "half" },
    to: { name: "Recipients", valueType: choice({ everybody: "Everybody", developers: "Developers and administrators", administrators: "Administrators" }), default: "everybody", width: "half" },
  }),
  ports: () => ({
    inputs: {
      active: { portType: "state", valueType: "boolean@1", name: "Active", description: "The notification is there while this is true" },
      text: { portType: "state", valueType: "string@1", name: "Text", description: "A text that is made in the flow, in place of the one in the settings" },
      errors: { portType: "state", valueType: { type: "list@1", items: "string@1" }, name: "Errors", description: "The notification is there while the list has something, with its texts. Made for the output Error, which every object has" },
    },
    calls: { send: { name: "Send", description: "Sends one that stays until somebody closes it" } },
    outputs: { closed: event("Closed", "Somebody has closed or acknowledged it. Carries true") },
  }),
  problem: ({ title }) => ((title as string).trim() === "" ? "Title: write what the notification says" : undefined),
};

const listNotifications: BlockType = {
  name: "flow.notifications@1",
  title: "Notifications",
  category: "Notifications",
  description: "The current notifications, and an event when one arrives, such as to start something when there is an alarm",
  settings: () => ({
    from: { name: "Only from", description: "The name of a source, as in the notification center, such as the name of a flow. Empty for all of them", valueType: "string@1", default: "" },
  }),
  ports: () => ({
    outputs: {
      // A new severity gets its own ports.
      ...Object.fromEntries(
        notificationSeverities.flatMap(({ name, one, several }) => [
          [several, { portType: "state" as const, valueType: "number@1", name: one === several ? name : `${name}s`, description: "How many there are now" }],
          [`${one}Arrived`, { portType: "event" as const, valueType: "string@1", name: `${name} arrived`, description: "Carries the title" }],
        ]),
      ),
      list: { portType: "state", valueType: "json@1", name: "List", description: "All of them, the newest first" },
    },
  }),
};

/** The ports of a script, as the user makes them. Their names are shown just as they are written, since the code uses them. */
export interface ScriptPort {
  /** What a port of a script type is recognised by when it gets another name. */
  readonly key?: string;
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

/** What a new script has, for its two first ports. It can be run as it is, and shows how each thing is written. */
const scriptTemplate = `// Script-local values, reinitialized
// each time the flow starts.
let count = 0;

// Lifecycle hook: the flow starts.
// Register handlers and timers here.
function setup() {
  inputs.input1.onChange((value) => {
    count++;
    outputs.output1.value = value;
    log("input1 is now", value);
    log("Changes so far:", count);
  });
}

// Lifecycle hook: the flow stops.
// Reset outputs and release resources.
function cleanup() {
}
`;

/** A script that belongs to its flow. Those of the script types are made from it, in `script-types.ts`. */
export const scriptBlock: BlockType = {
  name: "flow.script@1",
  title: "Script",
  category: "Script",
  description: "Runs your own TypeScript code",
  startsWith: { inputs: [{ name: "input1", valueType: "number@1" }], outputs: [{ name: "output1", valueType: "number@1" }], code: scriptTemplate },
  settings: () => ({
    inputs: portList("Inputs", "States. Read with inputs.name.value, and subscribe with inputs.name.onChange(…)"),
    calls: portList("Calls", "Triggered by events. Handle with calls.name.onCall(…)", "Nothing"),
    outputs: portList("Outputs", "States. Set with outputs.name.value = …"),
    events: portList("Events", "Emit with outputs.name.emit(…)", "Nothing"),
    code: { name: "Code", valueType: { type: "string@1", multiline: true }, default: "" },
  }),
  ports(settings) {
    const portsIn = (list: string) => settings[list] as readonly ScriptPort[];
    const carried = (valueType: string) => (valueType === noValue ? {} : { valueType: valueType as ValueTypeReference });
    return {
      inputs: Object.fromEntries(portsIn("inputs").map(({ name, valueType }) => [name, { portType: "state", name, valueType: valueType as ValueTypeReference }])),
      calls: Object.fromEntries(portsIn("calls").map(({ name, valueType }) => [name, valueType === noValue ? { name } : { name, arguments: { value: { valueType: valueType as ValueTypeReference } } }])),
      outputs: {
        ...Object.fromEntries(portsIn("outputs").map(({ name, valueType }) => [name, { portType: "state" as const, name, valueType: valueType as ValueTypeReference }])),
        ...Object.fromEntries(portsIn("events").map(({ name, valueType }) => [name, { portType: "event" as const, name, ...carried(valueType) }])),
        log: { portType: "event", valueType: "string@1", description: "What the script writes with log" },
      },
    };
  },
  problem(settings) {
    const namesIn = (...lists: string[]) => lists.flatMap((list) => (settings[list] as readonly ScriptPort[]).map(({ name }) => name));
    // An event is an output too.
    for (const names of [namesIn("inputs"), namesIn("calls"), namesIn("outputs", "events")]) {
      const problems = names.map((name, place) => problemWithPortName(name, names.slice(0, place)));
      const problem = problems.find((each) => each !== undefined);
      if (problem !== undefined) return problem;
    }
    return undefined;
  },
};

/** What is wrong with a name for a port of a script, in words. `others` are the names of the other ports that the code finds in the same place. */
export function problemWithPortName(name: string, others: readonly string[]): string | undefined {
  const isOwn = name === "log" || name === "error";
  if (isOwn || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(name)) return `"${name}" cannot be the name of a port. ${isOwn ? "It is there already" : "Use letters and digits, and begin with a letter"}`;
  return others.includes(name) ? `There is already a port with the name "${name}"` : undefined;
}

/** In the order that the editor shows them. */
export const blockTypes: readonly BlockType[] = [toggle, setValue, compare, and, or, delay, schedule, button, slider, graph, video, log, sendNotification, listNotifications, scriptBlock];

/** Finds a type of block by its name. */
export type FindBlockType = (name: string) => BlockType | undefined;

/** Finds only those that come with F1. */
export const blockTypeOf: FindBlockType = (name) => blockTypes.find((type) => type.name === name);

/** The settings of a block with the defaults filled in, also in place of a value that does not fit, such as one from before the type was changed. */
export function completeSettings(type: BlockType, given: Settings): Settings {
  const complete: Record<string, unknown> = {};
  // The first fields decide what the later ones are.
  for (const name of Object.keys(type.settings(given))) {
    const field = type.settings({ ...given, ...complete })[name]!;
    const value = given[name];
    complete[name] = value !== undefined && problemWithValue(field.valueType, value) === undefined ? value : field.default;
  }
  return complete;
}

/** All that is wrong with the settings of a block. It can run when there is nothing. */
export function problemsWithSettings(type: BlockType, given: Settings): string[] {
  const complete = completeSettings(type, given);
  const problems = Object.entries(type.settings(complete)).flatMap(([name, field]) => {
    const problem = given[name] === undefined ? undefined : problemWithValue(field.valueType, given[name]);
    return problem === undefined ? [] : [`${field.name ?? name}: ${problem}`];
  });
  const together = type.problem?.(complete);
  return together === undefined ? problems : [...problems, together];
}

/** The first of them, or `undefined` if the block can run. */
export const problemWithSettings = (type: BlockType, given: Settings): string | undefined => problemsWithSettings(type, given)[0];

function typeName(valueType: unknown): SimpleValueType {
  return typeof valueType === "string" && Object.hasOwn(simpleValueTypes, valueType) ? (valueType as SimpleValueType) : "number@1";
}
