import { F1Error, problemWithValue } from "@f1/sdk";
import { emptyFlowGraph, isBlock, isRecord, readFlowGraph, type FlowGraph } from "./flow-graph.ts";
import { withPresentBlocks } from "./earlier-blocks.ts";
import { flowTree, type FlowTree, type FlowTreeItem } from "./flow-tree.ts";
import { readDescription, type ObjectDescription } from "./object-description.ts";
import { latestOf, portLists, readContent, readVersionName, slugOf, type ScriptContent, type ScriptType, type ScriptVersion } from "./script-types.ts";

const { findItem, isFolder, withLeaves } = flowTree;

/** What is known about an object that the flows of a file use, and that exists without them. */
export interface ExportedObject extends ObjectDescription {
  readonly name: string;
}

export interface ExportedFlow {
  /** What it was where it was exported. It gets a new one when it is imported. */
  readonly id: string;
  readonly name: string;
  /** Its flow graph. The name is from the first version of the file, which users have saved. */
  readonly drawing: FlowGraph;
}

export interface ExportedType {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  /** Missing in a file from before there were notes. */
  readonly notes?: string;
  readonly category: string;
  readonly versions: readonly ScriptVersion[];
}

/** Flows and script types as a file, to be read into another F1 or kept as a backup. There is only this one type, whatever is in it. */
export interface ExportFile {
  readonly format: "f1.export";
  readonly version: 1;
  readonly madeAt: number;
  /** Folders, and the flows in them. */
  readonly tree: FlowTree;
  readonly flows: readonly ExportedFlow[];
  readonly scriptTypes: readonly ExportedType[];
  /** What the flows use that exists without them, such as lamps, by ID. */
  readonly objects: Readonly<Record<string, ExportedObject>>;
}

/** What a user wants to export. */
export type ExportChoice = { readonly what: "flow"; readonly flow: string } | { readonly what: "folder"; readonly folder: string } | { readonly what: "type"; readonly slug: string } | { readonly what: "everything" };

/** Everything that can be exported. */
export interface Exportable {
  /** With every flow in it. */
  readonly tree: FlowTree;
  readonly flows: ReadonlyMap<string, { readonly name: string; readonly deployed?: FlowGraph; readonly draft?: FlowGraph }>;
  /** By their slugs. */
  readonly types: ReadonlyMap<string, ScriptType>;
}

/** The parts of a file that somebody has chosen. The flows are as they are seen in the editor. `withTypes` includes the script types that they use. */
export function exportedParts(choice: ExportChoice, { tree, flows, types }: Exportable, withTypes: boolean): Pick<ExportFile, "tree" | "flows" | "scriptTypes"> {
  const wanted = (type: ScriptType, versions: readonly ScriptVersion[]): ExportedType => ({ slug: slugOf(type.id), name: type.name, description: type.description, ...(type.notes !== "" && { notes: type.notes }), category: type.category, versions });
  if (choice.what === "type") {
    const type = types.get(choice.slug);
    return { tree: [], flows: [], scriptTypes: type ? [wanted(type, [latestOf(type)])] : [] };
  }
  const item = choice.what === "everything" ? undefined : findItem(tree, choice.what === "flow" ? choice.flow : choice.folder);
  const items = choice.what === "everything" ? tree : item ? [item] : [];
  const exported = flowsIn(items).flatMap((id): ExportedFlow[] => {
    const flow = flows.get(id);
    return flow ? [{ id, name: flow.name, drawing: flow.draft ?? flow.deployed ?? emptyFlowGraph }] : [];
  });
  if (choice.what === "everything") return { tree: items, flows: exported, scriptTypes: [...types.values()].map((type) => wanted(type, type.versions)) };
  const used = usedVersions(exported);
  const scriptTypes = [...types].flatMap(([slug, type]) => {
    const versions = type.versions.filter(({ number }) => used.get(slug)?.has(number));
    return versions.length > 0 ? [wanted(type, versions)] : [];
  });
  return { tree: items, flows: exported, scriptTypes: withTypes ? scriptTypes : [] };
}

const flowsIn = (items: FlowTree): string[] => items.flatMap((item) => (isFolder(item) ? flowsIn(item.items) : [item.flow]));

/** The numbers of the versions of script types that the flows have, by the slugs of the types. */
export function usedVersions(flows: readonly ExportedFlow[]): Map<string, Set<number>> {
  const used = new Map<string, Set<number>>();
  for (const { drawing: flowGraph } of flows) {
    for (const node of flowGraph.nodes) {
      const version = isBlock(node) ? readVersionName(node.type) : undefined;
      if (version) used.set(version.slug, (used.get(version.slug) ?? new Set()).add(version.number));
    }
  }
  return used;
}

/** Whether an object is a block of one of these flows, which comes with its flow. */
const isInFlows = (object: string, flows: readonly ExportedFlow[]) => flows.some(({ id }) => object.startsWith(`${id}/`));

/** The objects that the flows use and that exist without them, with their names, and the addresses of the ports that have links. */
export function linkedObjects(flows: readonly ExportedFlow[]): Map<string, { name: string; ports: Set<string>; described?: ObjectDescription }> {
  const found = new Map<string, { name: string; ports: Set<string>; described?: ObjectDescription }>();
  for (const { drawing: flowGraph } of flows) {
    for (const node of flowGraph.nodes) {
      if (isBlock(node) || isInFlows(node.object, flows)) continue;
      const object = found.get(node.object) ?? { name: node.name ?? node.object, ports: new Set<string>() };
      for (const { from, to } of flowGraph.links) for (const end of [from, to]) if (end.node === node.id) object.ports.add(end.port);
      found.set(node.object, { ...object, ...(node.described && { described: node.described }) });
    }
  }
  return found;
}

const invalid = (text: string) => new F1Error("invalid", text);

/** Reads what a file has, or refuses it with the reason. Blocks from an earlier version of F1 become those that there are now. */
export function readExportFile(value: unknown): ExportFile {
  if (!isRecord(value) || value.format !== "f1.export") throw invalid("This is not a file that F1 has exported");
  if (value.version !== 1) throw invalid("The file is from a newer version of F1 than this one");
  const { madeAt, tree, flows, scriptTypes = [], objects = {} } = value;
  if (!Array.isArray(flows) || !Array.isArray(scriptTypes) || !isRecord(objects)) throw invalid("The file has no list of flows, script types or objects");
  const readFlows = flows.map(readFlow);
  const readTypes = scriptTypes.map(readType);
  refuseTwice(readFlows.map(({ id }) => id));
  refuseTwice(readTypes.map(({ slug }) => slug));
  return {
    format: "f1.export",
    version: 1,
    madeAt: typeof madeAt === "number" ? madeAt : 0,
    tree: withLeaves(readTree(tree), readFlows.map(({ id }) => id)),
    flows: readFlows,
    scriptTypes: readTypes,
    objects: Object.fromEntries(
      Object.entries(objects).map(([id, object]) => {
        const described = readDescription(object, `The object "${id}"`);
        return [id, { name: nameIn(object as Record<string, unknown>, `The object "${id}"`), ...described }];
      }),
    ),
  };
}

function nameIn({ name }: Record<string, unknown>, what: string): string {
  if (typeof name !== "string" || name.trim() === "") throw invalid(`${what} must have a name`);
  return name.trim();
}

function refuseTwice(ids: readonly string[]) {
  const twice = ids.find((id, place) => ids.indexOf(id) !== place);
  if (twice !== undefined) throw invalid(`"${twice}" is in the file twice`);
}

/** Runs something that can refuse, and says what it was about. */
function about<Result>(what: string, read: () => Result): Result {
  try {
    return read();
  } catch (error) {
    throw invalid(`${what}: ${(error as Error).message}`);
  }
}

function readFlow(value: unknown): ExportedFlow {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id.includes("/")) throw invalid("There is a flow without an ID in the file");
  const name = nameIn(value, `The flow "${value.id}"`);
  return { id: value.id, name, drawing: about(`The flow "${name}"`, () => withPresentBlocks(readFlowGraph(value.drawing))) };
}

function readType(value: unknown): ExportedType {
  if (!isRecord(value) || typeof value.slug !== "string") throw invalid("There is a script type without an ID in the file");
  const { slug, description, notes, category, versions } = value;
  if (!/^[a-z0-9-]+$/.test(slug)) throw invalid(`"${slug}" cannot be used as the ID of a script type`);
  const name = nameIn(value, `The script type "${slug}"`);
  const text = (given: unknown, otherwise: string) => (typeof given === "string" && given.trim() !== "" ? given.trim() : otherwise);
  return { slug, name, description: text(description, ""), ...(text(notes, "") !== "" && { notes: text(notes, "") }), category: text(category, "Script"), versions: about(`The script type "${name}"`, () => readVersions(versions)) };
}

function readVersions(value: unknown): ScriptVersion[] {
  if (!Array.isArray(value) || value.length === 0) throw invalid("it has no versions");
  const versions = value.map((given): ScriptVersion => {
    const content = readContent(given);
    const { number, madeAt } = given as Record<string, unknown>;
    if (!Number.isInteger(number) || (number as number) < 1) throw invalid("it has a version without a number");
    const lists = portLists.map((list) => {
      const ports = content[list].map(({ startsWith, ...port }: ScriptContent["inputs"][number]) => {
        const isStart = list === "inputs" && startsWith !== undefined && problemWithValue(port.valueType, startsWith) === undefined;
        return { ...port, key: typeof port.key === "string" ? port.key : port.name, ...(isStart && { startsWith }) };
      });
      if (new Set(ports.map(({ key }) => key)).size < ports.length) throw invalid("two ports have the same key");
      return [list, ports] as const;
    });
    return { number: number as number, madeAt: typeof madeAt === "number" ? madeAt : 0, ...(Object.fromEntries(lists) as unknown as Pick<ScriptVersion, (typeof portLists)[number]>), code: content.code };
  });
  if (versions.some(({ number }, place) => place > 0 && number <= versions[place - 1]!.number)) throw invalid("its versions are not in order");
  return versions;
}

function readTree(value: unknown): FlowTree {
  if (!Array.isArray(value)) throw invalid("The folders in the file cannot be read");
  return value.map((item): FlowTreeItem => {
    if (isRecord(item) && typeof item.flow === "string") return { flow: item.flow };
    if (!isRecord(item) || typeof item.folder !== "string") throw invalid("The folders in the file cannot be read");
    return { folder: item.folder, name: nameIn(item, "A folder"), items: readTree(item.items) };
  });
}
