import { agentTools, F1Error, isProtected, problemWithValue, protectedBehind, type AgentAnswer, type Client, type Described, type LiveObject } from "@f1/sdk";
import { valueForAgent } from "./texts.ts";
import type { Tool } from "./tool.ts";

/** In milliseconds. How long a device gets to show what came of it. */
const longestAnswer = 3000;
/** In milliseconds. Other outputs often change just after the first one, such as the power after the lamp. */
const restOfAnswer = 300;
const askAgainEvery = 50;

/** Sets an input of a device. It is for what the user has asked for now, and a flow is for what happens later. */
export const setInput: Tool = {
  name: "set_input",
  level: "control",
  title: "Set an input",
  description: "Sets one input of an object, such as on of a lamp. It happens in the real home at once. Answers with what changed on the object. Read it first with read_objects, which has the inputs and their types.",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "The object, from find_objects" },
      input: { type: "string", description: "The name of the input, such as on" },
      value: { type: "string", description: 'The value as JSON, such as true, 40, "eco" or {"r":255,"g":0,"b":0}' },
    },
    required: ["id", "input", "value"],
    additionalProperties: false,
  },
  async run(f1, { id, input, value: text }) {
    const { object, described } = await reachable(f1, id);
    if (!Object.hasOwn(object.inputs ?? {}, input)) throw new F1Error("not-found", `${id} has no input "${input}" now. ${listed("Its inputs are", Object.keys(object.inputs ?? {}))}`);
    const value = readValue(text, described.inputs[input]?.valueType);
    const outcome = await outcomeOf(f1, object, described, () => f1.patch(id, { inputs: { [input]: { value } } }), { output: input, value });
    return answerAbout(object, `${input} = ${JSON.stringify(value)}`, [`${nameOf(object)} has been asked for ${input} = ${JSON.stringify(value)}.`, ...outcome]);
  },
};

/** Makes a call on a device. Those of F1 itself, and what only an administrator decides, are not for agents. */
export const makeCall: Tool = {
  name: "call",
  level: "control",
  title: "Make a call",
  description: "Makes a call on an object, such as pressing a button. It happens in the real home at once. Answers with what the call returned, and what changed on the object. Read it first with read_objects, which has the calls and their arguments.",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "The object, from find_objects" },
      call: { type: "string", description: "The name of the call, such as press" },
      arguments: { type: "object", description: "The arguments by their names. Leave it out when there are none" },
    },
    required: ["id", "call"],
    additionalProperties: false,
  },
  async run(f1, { id, call, arguments: given = {} }) {
    const { object, described } = await reachable(f1, id);
    if (!Object.hasOwn(object.calls ?? {}, call)) throw new F1Error("not-found", `${id} has no call "${call}" now. ${listed("Its calls are", Object.keys(object.calls ?? {}))}`);
    // The client of an agent is an administrator, so F1 would not refuse it. A tool has a level of its own, which this would get around.
    if (described.calls[call]?.forAdministrators || object.type.includes(agentTools.name)) throw new F1Error("not-allowed", "An agent cannot make this call. The user does it on the page, or there is a tool for it");
    if (/^remove/i.test(call)) throw new F1Error("not-allowed", "An agent does not remove anything. The user does it on the page");
    let returned: unknown;
    const outcome = await outcomeOf(f1, object, described, async () => (returned = await f1.call(`${id}:calls.${call}`, given)));
    const answered = returned === undefined || returned === null ? [] : [`It returned ${valueForAgent(returned, described.calls[call]?.result)}.`];
    const what = `${call}(${Object.entries(given).map(([name, value]) => `${name}: ${JSON.stringify(value)}`).join(", ")})`;
    return answerAbout(object, what, [`${nameOf(object)} has been asked for ${what}.`, ...answered, ...outcome]);
  },
};

const nameOf = ({ id, name }: LiveObject) => name ?? id;
const listed = (start: string, names: readonly string[]) => (names.length === 0 ? "It has none" : `${start} ${names.join(", ")}`);

function answerAbout(object: LiveObject, what: string, lines: readonly string[]): AgentAnswer {
  return { text: lines.join("\n"), did: { name: nameOf(object), link: `#/explorer/${object.id}`, what } };
}

/** The value, when it fits the input. An agent often leaves out the quotes of a text, also of one like `5`. */
function readValue(text: string, valueType: Parameters<typeof problemWithValue>[0]): unknown {
  let value: unknown = text;
  try {
    value = JSON.parse(text);
  } catch {}
  const problem = problemWithValue(valueType, value);
  if (problem === undefined) return value;
  if (problemWithValue(valueType, text) === undefined) return text;
  throw new F1Error("invalid", problem);
}

/** The object, when an agent may control it. */
async function reachable(f1: Client, id: string): Promise<{ object: LiveObject; described: Described }> {
  const [object, described] = await Promise.all([f1.get(id) as Promise<LiveObject>, f1.describe(id)]);
  if (isProtected(object)) throw new F1Error("not-allowed", `The user has protected ${nameOf(object)} from agents. Do not look for another way to control it`);
  const behind = await protectedBehind(f1, [id]);
  if (behind.length > 0) throw new F1Error("not-allowed", `Links lead from ${nameOf(object)} to ${behind.map(nameOf).join(", ")}, which the user has protected from agents. Do not look for another way to control it`);
  return { object, described };
}

/** Does something with an object, and says what came of it. When it is known which value an output is to get, that is waited for. */
async function outcomeOf(f1: Client, before: LiveObject, described: Described, act: () => Promise<unknown>, wanted?: { output: string; value: unknown }): Promise<string[]> {
  await act();
  const isWanted = (object: LiveObject) => wanted !== undefined && JSON.stringify(object.outputs[wanted.output]?.value) === JSON.stringify(wanted.value);
  const changesIn = ({ outputs }: LiveObject) => Object.entries(outputs).filter(([name, { value }]) => name !== "error" && JSON.stringify(value) !== JSON.stringify(before.outputs[name]?.value));
  if (isWanted(before)) return ["It had that value already."];
  const canBeSeen = wanted !== undefined && before.outputs[wanted.output] !== undefined;
  const last = Date.now() + longestAnswer;
  let object = before;
  do {
    await Bun.sleep(askAgainEvery);
    object = (await f1.get(before.id)) as LiveObject;
  } while (Date.now() < last && !(canBeSeen ? isWanted(object) : changesIn(object).length > 0));
  if (changesIn(object).length > 0) {
    await Bun.sleep(restOfAnswer);
    object = (await f1.get(before.id)) as LiveObject;
  }
  const textOf = (name: string, value: unknown) => valueForAgent(value, described.outputs[name]?.valueType);
  const changed = changesIn(object).map(([name, { value }]) => `- ${name} = ${textOf(name, value)}, and was ${before.outputs[name]?.value === undefined ? "not known" : textOf(name, before.outputs[name].value)}`);
  const errors = ((object.outputs.error?.value ?? []) as string[]).map((error) => `- ${error}`);
  return [
    ...(changed.length > 0 ? ["This has changed on it:", ...changed] : [`Nothing has changed on it within ${longestAnswer / 1000} seconds, so do not say that it is done. Read it again in a while.`]),
    ...(changed.length > 0 && canBeSeen && !isWanted(object) ? [`${wanted.output} does not have the wanted value yet.`] : []),
    ...(errors.length > 0 ? ["It has errors:", ...errors] : []),
  ];
}
