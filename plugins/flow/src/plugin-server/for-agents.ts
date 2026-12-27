import { agentTools, defineType, F1Error, momentText, type AgentAnswer, type AgentTool, type Client, type LiveObject } from "@f1/sdk";
import { placesFor } from "../types/arrange.ts";
import { problemsWithSettings, scriptBlock, type FindBlockType } from "../types/block-types.ts";
import { emptyDrawing, isBlock, isSameFlow, type DrawnNode, type Drawing } from "../types/drawing.ts";
import { headerHeight, moreHeight, rowHeight, usualWidth } from "../types/node-size.ts";
import { latestOf, longestNotes, nameOfVersion, portLists, slugOf, typeFolder, type ScriptType, type ScriptVersion } from "../types/script-types.ts";
import { usesOf } from "../types/type-uses.ts";
import { linesOfDrawing, readGivenDrawing, type GivenDrawing } from "./agent-drawing.ts";
import { flowGuide } from "./agent-guide.ts";
import { lookUpNodes, problemsWithDrawing, type KnownNode } from "./check-drawing.ts";
import type { Flow } from "./flow.ts";
import type { ScriptTypes } from "./script-types.ts";
import { problemsWithCode } from "./script.ts";

/** The object name of what gives agents the tools, which no flow can have. */
export const toolsName = "for-agents";

const tools: AgentTool[] = [
  { call: "guide", name: "read_flow_guide", level: "look" },
  { call: "read", name: "read_flow", level: "look" },
  { call: "check", name: "check_flow", level: "look" },
  { call: "save", name: "save_flow_draft", level: "make" },
  { call: "readScriptType", name: "read_script_type", level: "look" },
  { call: "saveScriptType", name: "save_script_type", level: "make" },
];

const nameValue = { type: "string@1", maxLength: 80 } as const;
const drawingArguments = {
  nodes: { valueType: { type: "list@1", items: "json@1" }, description: 'All the nodes, such as {"id":"lamp","object":"home-assistant/device/ceiling"} and {"id":"wait","type":"flow.delay@1","settings":{"offAfter":300000}}' },
  links: { valueType: { type: "list@1", items: "string@1" }, description: 'All the links, such as "wait.outputs.on > lamp.inputs.on"' },
} as const;
const portsValue = (what: string) => ({ valueType: { type: "list@1", items: "json@1" }, description: `${what}, such as {"name":"level","valueType":"number@1"}`, optional: true }) as const;

const forAgentsType = defineType({
  name: "flow.for-agents@1",
  description: "Lets AI agents read flows and script types, and make drafts",
  calls: {
    guide: { name: "Read the guide to flows and scripts", description: "How flows and scripts are written: nodes, links, every block with its settings and ports, the script types that users have made, and examples. Read it before you make a flow or a script", result: "json@1" },
    read: {
      name: "Read a flow",
      description: "Whether a flow runs, its errors, its nodes and links, its version, and what its scripts have written in their logs lately. The flows are found with find_objects and the type flow.flow",
      arguments: { id: { valueType: "string@1", description: "Such as flow/evening-lights" } },
      result: "json@1",
    },
    check: {
      name: "Check a flow",
      description: "Says all that is wrong with the nodes and links of a flow, and saves nothing",
      arguments: { id: { valueType: "string@1", description: "The flow that they are a change of, if any", optional: true }, ...drawingArguments },
      result: "json@1",
    },
    save: {
      name: "Save the draft of a flow",
      description: "Makes a new flow, or changes the draft of one when it gets an id. A draft does nothing before the user deploys it. Says all that is wrong when it is not saved. Read read_flow_guide first",
      arguments: {
        id: { valueType: "string@1", description: "The flow to change. Leave it out to make a new one", optional: true },
        basedOn: { valueType: "number@1", description: "The version that you have read, when you change one. It is not saved if somebody has changed it since", optional: true },
        name: { valueType: nameValue, description: "What a new flow is called. One that exists keeps its name", optional: true },
        ...drawingArguments,
      },
      result: "json@1",
      forAdministrators: true,
    },
    readScriptType: {
      name: "Read a script type",
      description: "The notes, the ports and the code of the latest version of a script type, and the flows that use it. They are found with find_objects and the type flow.script-type",
      arguments: { id: { valueType: "string@1", description: "Such as flow/script-types/average" } },
      result: "json@1",
    },
    saveScriptType: {
      name: "Save a script type",
      description: "Makes a script that all flows can use, or a new version of one when it gets an id. No node that exists gets the new version by that. Says all that is wrong when it is not saved. Read read_flow_guide first",
      arguments: {
        id: { valueType: "string@1", description: "The script type to change. Leave it out to make a new one", optional: true },
        basedOn: { valueType: "number@1", description: "The version that you have read, when you change one. It is not saved if there is a newer one", optional: true },
        name: { valueType: nameValue, description: "What a new one is called", optional: true },
        description: { valueType: "string@1", description: "What a new one does, in a sentence", optional: true },
        category: { valueType: { type: "string@1", maxLength: 40 }, description: "What a new one is listed under, such as Logic, Time, Values or Script", optional: true },
        notes: { valueType: { type: "string@1", maxLength: longestNotes }, description: "What it does and how it works, in several lines, for whoever uses or changes it. They replace those that are there. With only notes, no new version is made", optional: true },
        inputs: portsValue("The inputs, which can also have startsWith"),
        calls: portsValue("The calls"),
        outputs: portsValue("The outputs"),
        events: portsValue("The events"),
        code: { valueType: "string@1", description: "The TypeScript. In a new version, what is left out stays as it was, and so do the ports", optional: true },
      },
      result: "json@1",
      forAdministrators: true,
    },
  },
});

export interface ForAgentsOptions {
  f1: Client;
  /** All flows, by their IDs. */
  flows: ReadonlyMap<string, Flow>;
  scriptTypes: ScriptTypes;
  /** Makes an empty flow, and returns its ID. */
  create(name: string): string;
}

/** Announces the object whose calls are the tools of AI agents for flows and script types. None of them lets anything run. */
export function startForAgents({ f1, flows, scriptTypes, create }: ForAgentsOptions): void {
  const { find } = scriptTypes;
  const flowOf = (id: string): Flow => flows.get(id) ?? fail("not-found", `There is no flow "${id}"`);
  const typeOf = (id: string): ScriptType => scriptTypes.all().get(slugOf(id)) ?? fail("not-found", `There is no script type "${id}"`);
  /** What an agent changes: the draft, or what runs when there is none. */
  const latestDrawing = ({ deployed, draft }: ReturnType<Flow["drawn"]>) => draft ?? deployed ?? emptyDrawing;

  async function read(given: GivenDrawing, id: string | undefined): Promise<{ drawing: Drawing; problems: string[] }> {
    const { drawing, unplaced, problems } = readGivenDrawing(given, id === undefined ? undefined : latestDrawing(flowOf(id).drawn()));
    const known = await lookUpNodes(f1, drawing, find);
    const all = [...problems, ...(await problemsWithDrawing(f1, drawing, known, find))];
    return { drawing: withPlaces(drawing, unplaced, known, find), problems: all };
  }

  /** The errors that F1 shows on the flow, its nodes and its links. */
  async function errorsOf(id: string): Promise<string[]> {
    const parts = Object.keys(await f1.get({ owner: f1.name, tags: { flow: id } }));
    const objects = await Promise.all([id, ...parts].map((part) => (f1.get(part) as Promise<LiveObject>).catch(() => undefined)));
    return objects.flatMap((object) => ((object?.outputs.error?.value ?? []) as string[]).map((error) => `${object!.id === id ? "The flow" : `${object!.name ?? ""} (${object!.id.slice(id.length + 1)})`}: ${error}`));
  }

  f1.announce(toolsName, {
    type: [agentTools, forAgentsType],
    name: "Flows for AI agents",
    outputs: { tools: { value: tools } },
    onCall: {
      guide: (): AgentAnswer => ({ text: flowGuide(scriptTypes.all().values()) }),

      async read({ id }): Promise<AgentAnswer> {
        const flow = flowOf(id);
        const { name, deployed, draft } = flow.drawn();
        const { draftVersion, isDisabled, isRunning } = flow.state();
        const state = isDisabled ? "It is disabled by the user" : isRunning ? "It runs" : deployed ? "It has stopped" : "It has never been deployed, so it does nothing";
        const isChanged = draft !== undefined && !(deployed && isSameFlow(deployed, draft));
        const [errors, logs] = [await errorsOf(id), flow.latestLines()];
        const nameOf = (node: string) => deployed?.nodes.find((each) => each.id === node)?.name ?? node;
        return {
          text: [
            `${name} (${id}), version ${draftVersion}. ${state}`,
            ...(errors.length > 0 ? ["Errors:", ...errors.map((error) => `- ${error}`)] : []),
            ...(isChanged ? ["", deployed ? "The draft, which has not been deployed. This is what you change:" : "The draft:"] : [""]),
            ...linesOfDrawing(latestDrawing({ id, name, deployed, draft })),
            ...(isChanged && deployed ? ["", "What was deployed, which is different:", ...linesOfDrawing(deployed)] : []),
            ...(logs.length > 0 ? ["", "The latest lines in the logs of the scripts:", ...logs.map(({ node, ts, line }) => `${momentText(ts)} ${nameOf(node)}: ${line}`)] : []),
          ].join("\n"),
        };
      },

      async check({ id, nodes, links }): Promise<AgentAnswer> {
        const { problems } = await read({ nodes, links }, id);
        return { text: problems.length === 0 ? "Nothing is wrong. It has not been saved" : textOfProblems(problems) };
      },

      async save({ id, basedOn, name, nodes, links }): Promise<AgentAnswer> {
        const flow = id === undefined ? undefined : flowOf(id);
        if (flow && basedOn === undefined) fail("invalid", "Say in basedOn which version you have read with read_flow");
        if (!flow && !name?.trim()) fail("invalid", "A new flow needs a name. To change one that exists, say its id");
        // What the agent has not mentioned is taken from the latest draft, so it must be the one that the agent has read.
        const { draftVersion } = flow?.state() ?? {};
        if (flow && basedOn !== draftVersion) fail("conflict", `The flow has been changed meanwhile. You have read version ${basedOn}, and it is now version ${draftVersion}. Read it again`);
        const { drawing, problems } = await read({ nodes, links }, id);
        if (problems.length > 0) fail("invalid", `Nothing was saved. ${textOfProblems(problems)}`);
        const saved = id ?? create(name!);
        const version = flowOf(saved).saveDraft(drawing, basedOn);
        const called = flowOf(saved).drawn().name;
        return { text: `The draft of the flow ${called} is saved as ${saved}, version ${version}. It does nothing until the user has looked at it and pressed Deploy`, changed: { name: called, link: `#/${saved}` } };
      },

      readScriptType({ id }): AgentAnswer {
        const type = typeOf(id);
        const { number, code, ...version } = latestOf(type);
        const flowNames = usedIn(type).map(({ flowName, node, deployed, draft }) => `- ${flowName}, node ${node}, version ${[...new Set([deployed, draft])].filter((each) => each !== undefined).join(" and ")}`);
        return {
          text: [
            `${type.name} (${type.id}), version ${number}, which is the block ${nameOfVersion(slugOf(type.id), number)}`,
            type.description,
            type.notes === "" ? "It has no notes" : `Notes:\n${type.notes}`,
            ...portLists.map((list) => `${list}: ${JSON.stringify(version[list])}`),
            "code:",
            code,
            flowNames.length === 0 ? "No flow uses it" : "Used by:",
            ...flowNames,
          ].join("\n"),
        };
      },

      saveScriptType({ id, basedOn, name, description, category, notes, code, ...lists }): AgentAnswer {
        const type = id === undefined ? undefined : typeOf(id);
        if (type && basedOn === undefined) fail("invalid", "Say in basedOn which version you have read with read_script_type");
        if (!type && !name?.trim()) fail("invalid", "A new script type needs a name. To change one that exists, say its id");
        const before = type && latestOf(type);
        const link = (saved: string) => `#/explorer/${f1.name}/${typeFolder}/${slugOf(saved)}`;
        if (type && before && code === undefined && portLists.every((list) => lists[list] === undefined)) {
          if (notes === undefined) fail("invalid", "Say what is to be changed: the notes, the ports or the code");
          if (basedOn !== before.number) fail("conflict", `There is a newer version than ${basedOn}, which is ${before.number}. Read it again`);
          scriptTypes.setNotes(slugOf(type.id), notes!);
          return { text: `The notes of the script type ${type.name} are saved. It still has version ${before.number}`, changed: { name: type.name, link: link(type.id) } };
        }
        const version = { ...Object.fromEntries(portLists.map((list) => [list, withKeys(lists[list] ?? before?.[list] ?? [], before?.[list] ?? [])])), code: code ?? before?.code ?? "" };
        const problems = [...problemsWithSettings(scriptBlock, version), ...(version.code.trim() === "" ? ["There is no code"] : problemsWithCode(version.code))];
        if (problems.length > 0) fail("invalid", `Nothing was saved. ${textOfProblems(problems)}`);
        const saved = type?.id ?? scriptTypes.create({ name: name!, ...(description !== undefined && { description }), ...(notes !== undefined && { notes }), category: category?.trim() ? category : "Script", version });
        const slug = slugOf(saved);
        const number = type ? scriptTypes.addVersion(slug, version, basedOn!) : 1;
        if (type && notes !== undefined) scriptTypes.setNotes(slug, notes);
        const users = [...new Set(usedIn(typeOf(saved)).map(({ flowName }) => flowName))];
        const later = users.length > 0 ? [`These flows have an earlier version, until the user gives them this one: ${users.join(", ")}`] : [];
        const called = typeOf(saved).name;
        return { text: [`The script type ${called} is saved as ${saved}, version ${number}. In a flow, it is the block ${nameOfVersion(slug, number)}`, ...later].join("\n"), changed: { name: called, link: link(saved) } };
      },
    },
  });

  function usedIn(type: ScriptType) {
    return usesOf(type, [...flows.values()].map((flow) => flow.drawn()), find);
  }
}

function fail(code: ConstructorParameters<typeof F1Error>[0], text: string): never {
  throw new F1Error(code, text);
}

const textOfProblems = (problems: readonly string[]) => `${problems.length === 1 ? "This is wrong" : `These ${problems.length} things are wrong`}:\n${problems.map((problem) => `- ${problem}`).join("\n")}`;

/** A port with the same name as before is the same port, unless the agent says otherwise with a key. */
function withKeys(ports: readonly unknown[], before: ScriptVersion["inputs"]): unknown[] {
  return ports.map((port) => {
    const { name, key } = (port ?? {}) as { name?: unknown; key?: unknown };
    const same = key === undefined ? before.find((each) => each.name === name) : undefined;
    return same ? { ...(port as object), key: same.key } : port;
  });
}

/** In pixels, as large as the editor draws a node with so many ports. It is only an estimate, since the editor knows more. */
function sizeOf(node: DrawnNode, known: KnownNode | undefined, find: FindBlockType): { width: number; height: number } {
  const { inputs = {}, calls = {}, outputs = {} } = known?.ports ?? {};
  const mostShown = isBlock(node) ? Infinity : 6;
  const rows = Math.max(Object.keys(inputs).length + Object.keys(calls).length, Object.keys(outputs).length);
  const needed = Math.ceil((headerHeight + rowHeight * Math.min(rows, mostShown) + moreHeight) / 20) * 20;
  const size = isBlock(node) ? find(node.type)?.size : undefined;
  return { width: node.width ?? Math.max(usualWidth, size?.width ?? 0), height: node.height ?? Math.max(needed, size?.height ?? 0) };
}

/** Gives a place to the nodes that have none, and to an object the name that it has now, so that it can be drawn when it is gone. */
function withPlaces({ nodes, ...drawing }: Drawing, unplaced: ReadonlySet<string>, known: ReadonlyMap<string, KnownNode>, find: FindBlockType): Drawing {
  const sizes = new Map(nodes.map((node) => [node.id, { ...sizeOf(node, known.get(node.id), find), x: node.x, y: node.y }]));
  const sizesOf = (isWanted: (id: string) => boolean) => new Map([...sizes].filter(([id]) => isWanted(id)));
  const places = placesFor(sizesOf((id) => unplaced.has(id)), sizesOf((id) => !unplaced.has(id)), drawing.links);
  return {
    ...drawing,
    nodes: nodes.map((node) => {
      const name = isBlock(node) ? undefined : (node.name ?? known.get(node.id)?.name);
      return { ...node, ...places.get(node.id), ...(name !== undefined && { name }) };
    }),
  };
}
