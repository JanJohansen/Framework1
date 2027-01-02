import { F1Error, problemWithValue } from "@f1/sdk";
import { isRecord, isSameData, type BlockNode } from "./flow-graph.ts";
import { blockTypeOf, completeSettings, problemWithSettings, scriptBlock, type BlockType, type FindBlockType, type ScriptPort, type Settings } from "./block-types.ts";

/** What a script consists of: its ports and its code. The parts have the same names as the settings of a script. */
export interface ScriptContent {
  readonly inputs: readonly (ScriptPort & { readonly startsWith?: unknown })[];
  readonly calls: readonly ScriptPort[];
  readonly outputs: readonly ScriptPort[];
  readonly events: readonly ScriptPort[];
  readonly code: string;
}

/** A port of a script type. `key` stays when the port gets another name. `startsWith` is the default value that a new node begins with. */
export interface TypePort extends ScriptPort {
  readonly key: string;
  readonly startsWith?: unknown;
}

/** One version of a script type. It never changes, so its number says which code a node runs. */
export interface ScriptVersion extends ScriptContent {
  readonly number: number;
  readonly madeAt: number;
  readonly inputs: readonly TypePort[];
  readonly calls: readonly TypePort[];
  readonly outputs: readonly TypePort[];
  readonly events: readonly TypePort[];
}

/** A script that a user has made available to all flows, as both the engine and the editor see it. The versions are in order, and the last one is the latest. */
export interface ScriptType {
  /** Such as `flow/script-types/room-light`. */
  readonly id: string;
  readonly name: string;
  /** In a sentence. */
  readonly description: string;
  /** What it does and how it works, in several lines. They are about the type, so writing them makes no new version. */
  readonly notes: string;
  readonly category: string;
  readonly versions: readonly ScriptVersion[];
}

/** The type of a script that belongs to its flow. */
export const scriptName = scriptBlock.name;

/** The lists of ports that a script has, in the order in which they are shown. */
export const portLists = ["inputs", "calls", "outputs", "events"] as const;

/** In characters, of the notes of a script type. */
export const longestNotes = 10_000;

/** What the IDs of script types have after the name of the plugin. */
export const typeFolder = "script-types";
/** What a type is called in the names of its versions: the last part of its ID, such as `room-light`. */
export const slugOf = (id: string): string => id.slice(id.lastIndexOf("/") + 1);
export const latestOf = ({ versions }: ScriptType): ScriptVersion => versions.at(-1)!;

/** The name that a node has as its type, such as `flow.script.room-light@3`. */
export const nameOfVersion = (slug: string, number: number) => `flow.script.${slug}@${number}` as const;

/** The opposite. `undefined` for any other type of block, such as a script that belongs to its flow. */
export function readVersionName(name: string): { slug: string; number: number } | undefined {
  const [, slug, number] = name.match(/^flow\.script\.([a-z0-9-]+)@(\d+)$/) ?? [];
  return slug === undefined ? undefined : { slug, number: Number(number) };
}

/** Whether the type of a block has code that a user has written, in the flow itself or in a script type. */
export const isScript = (name: string): boolean => name === scriptName || readVersionName(name) !== undefined;

/** Finds the types that come with F1, and the versions of these script types, which are found by their slugs. */
export function findBlockTypeIn(types: ReadonlyMap<string, ScriptType>): FindBlockType {
  return (name) => {
    const wanted = readVersionName(name);
    if (!wanted) return blockTypeOf(name);
    const type = types.get(wanted.slug);
    const version = type?.versions.find(({ number }) => number === wanted.number);
    return type && version && blockTypeOfVersion(type, version);
  };
}

/** A version as a type of block. It is a script whose settings begin as those of the version, so that a node has settings only when it has been changed. */
export function blockTypeOfVersion({ id, name, description, category }: ScriptType, version: ScriptVersion): BlockType {
  const values = version.inputs.flatMap(({ name: input, startsWith }) => (startsWith === undefined ? [] : [[input, startsWith] as const]));
  return {
    ...scriptBlock,
    name: nameOfVersion(slugOf(id), version.number),
    title: name,
    description,
    category,
    startsWith: {},
    startsWithValues: Object.fromEntries(values),
    settings: (given) => Object.fromEntries(Object.entries(scriptBlock.settings(given)).map(([field, described]) => [field, { ...described, default: version[field as keyof ScriptContent] }])),
  };
}

/** What to say about a type of block that is not found. */
export function missingTypeText(name: string): string {
  const version = readVersionName(name);
  return version ? `Version ${version.number} of the script type "${version.slug}" does not exist any more. Choose another version, or another block` : `There is no type of block with the name "${name}"`;
}

/** The ports and the code that a script has now, or `undefined` when its type does not exist. */
export function contentOf({ type: name, settings }: Pick<BlockNode, "type" | "settings">, find: FindBlockType): ScriptContent | undefined {
  const type = find(name);
  return type && (completeSettings(type, settings) as unknown as ScriptContent);
}

/** Reads the ports and the code that somebody has sent, and refuses what a script cannot have. */
export function readContent(given: unknown): ScriptContent {
  if (!isRecord(given)) throw new F1Error("invalid", "A version has ports and code");
  const problem = problemWithSettings(scriptBlock, given);
  if (problem !== undefined) throw new F1Error("invalid", problem);
  return completeSettings(scriptBlock, given) as unknown as ScriptContent;
}

/** Whether a node of a script type has ports or code of its own, which its version does not have. */
export function isChangedFrom({ type, settings }: BlockNode, find: FindBlockType): boolean {
  if (!readVersionName(type)) return false;
  const [now, before] = [contentOf({ type, settings }, find), contentOf({ type, settings: {} }, find)];
  return !now || !before ? Object.keys(settings).length > 0 : !isSameContent(now, before);
}

/** Whether the two have the same ports, by their names and types, and the same code. */
export function isSameContent(first: ScriptContent, second: ScriptContent): boolean {
  const seen = (content: ScriptContent) => [...portLists.map((list) => content[list].map(({ name, valueType }) => [name, valueType])), content.code];
  return isSameData(seen(first), seen(second));
}

/**
 * What a script type or a new version of it is made of, from a node. New nodes begin with the values that the type had, since those of this node can be
 * chosen for one place only. With `takesValues`, they begin with those of this node instead. An input that is new always takes them.
 */
export function contentFrom(node: BlockNode, find: FindBlockType, takesValues: boolean): ScriptContent {
  const { inputs, calls, outputs, events, code } = contentOf(node, find)!;
  const withStart = (input: ScriptContent["inputs"][number]) => {
    const { startsWith: before, ...port } = input;
    const startsWith = takesValues || port.key === undefined ? node.values?.[port.name] : before;
    return { ...port, ...(startsWith !== undefined && { startsWith }) };
  };
  return { inputs: inputs.map(withStart), calls, outputs, events, code };
}

/**
 * The next version, from what somebody has sent. Each port keeps its key, and a new one gets a key that has never been used in the type, so that a link
 * always follows the right port. A start value that does not fit is left out.
 */
export function nextVersion(content: ScriptContent, earlier: readonly ScriptVersion[], madeAt: number): ScriptVersion {
  const portsOf = (list: (typeof portLists)[number]): TypePort[] => {
    const used = new Set(earlier.flatMap((version) => version[list].map(({ key }) => key)));
    const given = new Set<string>();
    const keyFor = ({ key, name }: ScriptPort) => {
      if (key !== undefined && used.has(key) && !given.has(key)) return key;
      let free = name;
      for (let number = 2; used.has(free) || given.has(free); number++) free = `${name}${number}`;
      return free;
    };
    return content[list].map((port: ScriptContent["inputs"][number]) => {
      const { name, valueType, startsWith } = port;
      const key = keyFor(port);
      given.add(key);
      const isStart = list === "inputs" && startsWith !== undefined && problemWithValue(valueType, startsWith) === undefined;
      return { key, name, valueType, ...(isStart && { startsWith }) };
    });
  };
  return { number: (earlier.at(-1)?.number ?? 0) + 1, madeAt, inputs: portsOf("inputs"), calls: portsOf("calls"), outputs: portsOf("outputs"), events: portsOf("events"), code: content.code };
}

/** The ports and the code as the settings of a script that belongs to its flow, without what only a type has. */
export function settingsOfOwnScript({ code, ...lists }: ScriptContent): Settings {
  const plain = Object.entries(lists).map(([list, ports]) => [list, (ports as readonly ScriptPort[]).map(({ name, valueType }) => ({ name, valueType }))]);
  return { ...Object.fromEntries(plain), code };
}
