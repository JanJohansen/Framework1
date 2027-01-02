import { standardTypeOf, valueTypeText, type ObjectDefinition } from "@f1/sdk";
import { blockTypes, completeSettings, scriptBlock, type BlockType, type Settings } from "../types/block-types.ts";
import { scriptDeclarations } from "../types/script-declarations.ts";
import { blockTypeOfVersion, latestOf, type ScriptType } from "../types/script-types.ts";

/** What an agent reads before it draws a flow or writes a script. The blocks are described from the blocks themselves, and a test runs the examples. */
export function flowGuide(scriptTypes: Iterable<ScriptType>): string {
  const made = [...scriptTypes].map((type) => blockTypeOfVersion(type, latestOf(type)));
  return [introduction, "## The blocks", ...blockTypes.map((type) => describeBlock(type)), "## The script types that users have made", made.length === 0 ? "There are none yet." : "Each is a block too, in its latest version.", ...made.map((type) => describeBlock(type)), scripts].join("\n\n");
}

const introduction = `# Flows

A flow does something by itself. It has nodes, and links that carry values between them. A node is either an object that exists, such as a pump, or a block that the flow makes, such as a delay.

## How to work

1. Find the real objects with find_objects, and read them with read_objects to see their outputs, inputs and calls. Never guess an ID or a port.
2. Save the flow with save_flow_draft. All that is wrong is said at once. Correct it, and save again. check_flow says the same without saving.
3. Give the user the address that you get. What you save is a draft, which does nothing. The user looks at it and presses Deploy, and you must say so. If you have the tool deploy_flow, you can do it for them, but only when they have asked for it. Read then what the tool answers, and correct what is wrong.

To change a flow, read it with read_flow, and send all the nodes and links that it is to have, with the version that you read. A node that stays as it is needs only its id, and a block only the settings that change. The user can have changed the draft, so read it again when the version is refused.

Use blocks where they are enough, since the user can see and change what they do. Write a script when several blocks would be hard to follow. Make a script type when the same script is useful in more than one flow.

## Nodes and links

A node has an id that you choose, of letters and digits, which is unique in the flow. Do not give x and y, since a new node then gets a place by itself.

- An object: {"id":"pump","object":"acme/pump"}
- A block: {"id":"wait","type":"flow.delay@1","name":"Five minutes","settings":{"offAfter":300000}}. Settings that are left out have their defaults. values holds what an input has while nothing is linked to it, such as {"b":true}. Give a block a name that says what it is for.

A link is a text: "low.outputs.on > wait.inputs.on". It goes from an output to an input or a call.

- An output is a state, which always has a value, or an event, which happens.
- A state can be linked to an input, and never to a call. The input follows it.
- An event can start a call, and can set an input when it carries a value.
- A stream, such as sound, can be linked only to an input that takes a stream with a common format, and an input takes only one, unless it is said to accept several senders. No block has streams, so they go from one object to another.
- Nothing is converted, so the types of the values must match. A number does not fit a boolean. When both ends have a unit, it must be the same one.
- An input can follow only one state. Use flow.or@1 or flow.and@1 to put several together.
- A link sets an input when the state changes. A pump that somebody turns off by hand stays off until the state changes again. A state that gets the same value once more does nothing, so a script that counts readings does not see it.

## Examples

The objects in them are made up: a float in a tank, which is on when the water is low, and a pump. The first turns the pump on while the water is low, and off five minutes later:

{"name":"Fill the tank","nodes":[{"id":"low","object":"acme/float"},{"id":"wait","type":"flow.delay@1","name":"Five minutes","settings":{"offAfter":300000}},{"id":"pump","object":"acme/pump"}],"links":["low.outputs.on > wait.inputs.on","wait.outputs.on > pump.inputs.on"]}

The same, but only at night:

{"name":"Fill the tank at night","nodes":[{"id":"low","object":"acme/float"},{"id":"night","type":"flow.schedule@1","name":"Night","settings":{"from":"22:00","to":"06:00"}},{"id":"both","type":"flow.and@1","name":"Low at night"},{"id":"pump","object":"acme/pump"}],"links":["low.outputs.on > both.inputs.a","night.outputs.on > both.inputs.b","both.outputs.result > pump.inputs.on"]}

A button that switches the pump, through a script that counts:

{"name":"A button that counts","nodes":[{"id":"button","type":"flow.button@2","name":"Press"},{"id":"count","type":"flow.script@1","name":"Every second press","settings":{"calls":[{"name":"press","valueType":"none"}],"outputs":[{"name":"presses","valueType":"number@1"},{"name":"on","valueType":"boolean@1"}],"code":"function setup() {\\n  calls.press.onCall(() => {\\n    // The output still has its value when the flow starts again.\\n    outputs.presses.value = (outputs.presses.value ?? 0) + 1;\\n    outputs.on.value = outputs.presses.value % 2 === 1;\\n    log(\\"Presses:\\", outputs.presses.value);\\n  });\\n}"}},{"id":"pump","object":"acme/pump"}],"links":["button.outputs.clicked > count.calls.press","count.outputs.on > pump.inputs.on"]}`;

const scripts = `## Scripts

A script is a node of the type ${scriptBlock.name}. Its settings are its ports and its code:

- inputs, calls, outputs and events are lists of ports, such as {"name":"level","valueType":"number@1"}. The types are number@1, boolean@1, string@1, and json@1 for anything else. A call or an event that carries nothing has none.
- The name of a port is of letters and digits, and begins with a letter. log and error are taken.
- In links, outputs and events are both outputs: "code.outputs.level > pump.inputs.speed".

The code is TypeScript, with two functions that F1 calls:

- setup runs when the flow starts. Say there what is to happen, with onChange, onSet and onCall, and start timers. It must be there, and can be async.
- cleanup is optional. It runs when the flow stops, and has one second. Timers are cleared by themselves.

An input has no value until it has been set, so use inputs.level.value ?? 0. A variable outside the functions begins again each time the flow starts, while an output keeps its value. A loop that never ends stops the flow. What throws an error is shown on the node, with its line. Do not write import. A user who opens the script also sees where the types do not fit, which you are not told, so be careful with them.

With f1, a script reads any objects by itself, such as everything that has a battery, without links to them: f1.get once, f1.subscribe for as long as the flow runs, and f1.describe for the names, value types and units of the ports. onChange of a query gives a patch with only what has changed, by the ID of the object, and null for one that is gone. The whole objects are in data of the subscription. Use links when it is about few objects that are known, since the user sees them in the flow graph. Objects can only be read, so everything that is controlled goes through the outputs. With notifications it shows notifications. Give a key when it is about something that lasts, and end it with the same key.

This is what a script can use, besides inputs, outputs and calls with the names of its ports, and what Bun has:

${scriptDeclarations.trim()}

The user can go directly to the code of a script in a flow, in a large window. Put this after the address of the flow, with the ID of the node: :selected=code:window=large

## Script types

A script type is a script that all flows can use, as a block. Make one with save_script_type. startsWith of an input is the value that a new node begins with. A node of it is written as {"id":"average","type":"flow.script.average@1"}, without the ports and the code.

Write notes for each script type: what it does, how it works, and what one must know to use it or change it. Read them before you change it, and keep them true when you do. The user writes in them too, so keep what the user has written.

A change makes a new version. The nodes that exist keep the version that they have, until the user gives them the new one, or you change the type of a node in a draft. A port keeps its links when it has the same name, or when it has another name and the same key, which read_script_type shows.`;

/** One block with its settings and ports. Those of some blocks depend on the type of value that has been chosen, so they are there for each. */
function describeBlock(type: BlockType): string {
  const fields = type.settings({});
  const choices = fields.valueType && standardTypeOf(fields.valueType.valueType).choices;
  const variants: Settings[] = Array.isArray(choices) ? choices.map(({ value }: { value: unknown }) => ({ valueType: value })) : [{}];
  const isOwnScript = type.name === scriptBlock.name;
  const describe = (given: Settings) => [...(type.name.startsWith("flow.script.") ? [] : settingLines(type, given)), ...(isOwnScript ? ["- Its ports are those that its settings say"] : portLines(type.ports(completeSettings(type, given))))];
  const body = variants.length === 1 ? describe({}) : variants.flatMap((given) => [`With "valueType":${JSON.stringify(given.valueType)}:`, ...describe(given)]);
  const growing = type.growing ? [`Only the inputs that have a link or a value count. Take them in order, beginning with ${type.growing.inputs[0]}`] : [];
  return [`### ${type.name}, ${type.title}`, type.description, ...growing, ...body].filter(Boolean).join("\n");
}

function settingLines(type: BlockType, given: Settings): string[] {
  const complete = completeSettings(type, given);
  return Object.entries(type.settings(complete)).map(([name, { valueType, name: label, description }]) => {
    const isDuration = standardTypeOf(valueType).type === "duration@1";
    return `- setting ${[name, `${valueTypeText(valueType)}${isDuration ? ", in milliseconds" : ""}`, `${JSON.stringify(complete[name])} if left out`, label, description].filter(Boolean).join(" | ")}`;
  });
}

/** An event of a block that always sends the same text has that text as its only choice, which here is only the default. */
function eventText(valueType: unknown): string {
  const { type, choices } = standardTypeOf(valueType);
  return Array.isArray(choices) && choices.length === 1 ? valueTypeText(type) : valueTypeText(valueType);
}

function portLines({ inputs = {}, calls = {}, outputs = {} }: ObjectDefinition): string[] {
  const line = (address: string, what: string, { name, description }: { name?: string; description?: string }) => `- ${[address, what, name, description].filter(Boolean).join(" | ")}`;
  return [
    ...Object.entries(inputs).map(([name, port]) => line(`inputs.${name}`, valueTypeText(port.valueType), port)),
    ...Object.entries(calls).map(([name, call]) => line(`calls.${name}`, Object.entries(call.arguments ?? {}).map(([argument, { valueType }]) => `takes ${argument}: ${valueTypeText(valueType)}`).join(", "), call)),
    ...Object.entries(outputs).map(([name, port]) => line(`outputs.${name}`, port.portType === "event" ? `event${port.valueType === undefined ? "" : ` with ${eventText(port.valueType)}`}` : `state, ${valueTypeText(port.valueType)}`, port)),
  ];
}
