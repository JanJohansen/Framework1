import { problemWithValue } from "@f1/sdk";
import { isBlock, isSameData, type DrawnEnd, type DrawnLink, type DrawnNode, type Drawing, type BlockNode, type ObjectNode } from "../types/drawing.ts";
import { readVersionName } from "../types/script-types.ts";
import { fittingValues, withValues } from "../types/default-values.ts";
import { completeSettings, blockTypeOf, type BlockType, type FindBlockType, type ScriptPort } from "../types/block-types.ts";

/** What a user does to a drawing. Each function returns a new drawing and leaves the old one as it is, which is what makes undo simple. */

/** Places and sizes are rounded to this many pixels, so that nodes are easy to line up. The dots in the drawing are as far apart. */
export const grid = 20;
// Adding 0 makes 0 of -0, which JSON does not have.
const onGrid = (place: number) => Math.round(place / grid) * grid + 0;

/** The first free ID, such as `n4`. Nodes and links share them, since both become objects. */
export function freeId({ nodes, links }: Drawing, letter: "n" | "l"): string {
  const taken = new Set([...nodes, ...links].map(({ id }) => id));
  let number = 1;
  while (taken.has(`${letter}${number}`)) number++;
  return `${letter}${number}`;
}

/** A node without an ID, as it is before it is put in the drawing. */
export type NewNode = DrawnNode extends infer Node ? (Node extends DrawnNode ? Omit<Node, "id"> : never) : never;

export function addNode(drawing: Drawing, node: NewNode): { drawing: Drawing; id: string } {
  const id = freeId(drawing, "n");
  return { drawing: { ...drawing, nodes: [...drawing.nodes, { ...node, id, x: onGrid(node.x), y: onGrid(node.y) } as DrawnNode] }, id };
}

export function changeNode(drawing: Drawing, id: string, change: (node: DrawnNode) => DrawnNode): Drawing {
  return { ...drawing, nodes: drawing.nodes.map((node) => (node.id === id ? change(node) : node)) };
}

/** The node with exactly these lists of ports, without those that are empty. */
export function withChosenPorts(node: DrawnNode, { shown, hidden }: { readonly shown?: readonly string[]; readonly hidden?: readonly string[] }): DrawnNode {
  const { shown: _, hidden: __, ...rest } = node as ObjectNode;
  return { ...rest, ...(shown?.length && { shown }), ...(hidden?.length && { hidden }) };
}

/** Shows or hides a port of a node. `usual` are those that the node shows as long as the user has not chosen anything. */
export function showPort(node: DrawnNode, address: string, isShown: boolean, usual: ReadonlySet<string>): DrawnNode {
  const without = (list: readonly string[] = []) => list.filter((each) => each !== address);
  const [shown, hidden] = [without((node as ObjectNode).shown), without(node.hidden)];
  if (isShown !== usual.has(address)) (isShown ? shown : hidden).push(address);
  return withChosenPorts(node, { shown, hidden });
}

/** Leaves only the ports of a node that have a link. `all` are the addresses of every port that it has, so that none is counted as one more. */
export function hideUnlinked(node: DrawnNode, all: readonly string[], linked: ReadonlySet<string>): DrawnNode {
  return withChosenPorts(node, { hidden: all.filter((address) => !linked.has(address)) });
}

/**
 * Sets one thing of a block. What no longer fits after it is left out, such as the number to compare with when a text is compared
 * instead. The links and the default values stay at their ports: they follow a port of a script that is given another name, and those of a port that is
 * gone are removed. The code of the script follows the name too. `find` knows the types of blocks, also those that users have made.
 */
export function changeSetting(drawing: Drawing, id: string, name: string, value: unknown, find: FindBlockType = blockTypeOf): Drawing {
  const node = drawing.nodes.find((each) => each.id === id);
  const type = node && isBlock(node) ? find(node.type) : undefined;
  if (!node || !isBlock(node) || !type) return drawing;
  const complete = completeSettings(type, node.settings);
  const newNames = renamedPorts(name, complete[name], value);
  const { code } = complete;
  const given = { ...node.settings, [name]: value, ...(typeof code === "string" && newNames.size > 0 && { code: renameInCode(code, newNames) }) };
  const isVersion = readVersionName(node.type) !== undefined;
  const [before, after] = [type.settings(node.settings), type.settings(given)];
  const settings = Object.fromEntries(
    Object.entries(given).filter(([each, set]) => {
      const [was, is] = [before[each], after[each]];
      // A node of a script type has settings only where it differs from its version.
      if (isVersion && isSameData(set, is?.default)) return false;
      return each === name || (is !== undefined && (problemWithValue(is.valueType, set) === undefined || isSameData(was, is)));
    }),
  );
  const values = Object.entries(node.values ?? {}).map(([input, value]) => [newNames.get(`inputs.${input}`)?.slice("inputs.".length) ?? input, value]);
  const hidden = node.hidden?.map((address) => newNames.get(address) ?? address);
  const changed = withValues({ ...node, settings, ...(hidden && { hidden }) }, fittingValues(Object.fromEntries(values), type.ports(completeSettings(type, settings))));
  const portsBefore = portsOfNode(type, node);
  const portsAfter = portsOfNode(type, changed);
  const links = drawing.links.flatMap((link) => {
    const [from, to] = [link.from, link.to].map((end) => (end.node === id && newNames.has(end.port) ? { ...end, port: newNames.get(end.port)! } : end)) as [DrawnEnd, DrawnEnd];
    const isGone = [link.from, link.to].some((end, place) => end.node === id && portsBefore.has(end.port) && !portsAfter.has([from, to][place]!.port));
    return isGone ? [] : [from === link.from && to === link.to ? link : { ...link, from, to }];
  });
  return { ...drawing, nodes: drawing.nodes.map((each) => (each === node ? changed : each)), links };
}

/** Sets the default value of an input of a block, or takes it away with `undefined`. */
export function changeValue(drawing: Drawing, id: string, input: string, value: unknown): Drawing {
  return changeNode(drawing, id, (node) => {
    if (!isBlock(node)) return node;
    const { [input]: _, ...others } = node.values ?? {};
    return withValues(node, value === undefined ? others : { ...others, [input]: value });
  });
}

/** The addresses of the ports that the settings of the node give it. */
function portsOfNode(type: BlockType, { settings }: BlockNode): Set<string> {
  return new Set(Object.entries(type.ports(completeSettings(type, settings))).flatMap(([part, ports]) => Object.keys(ports as object).map((name) => `${part}.${name}`)));
}

/** The old and the new address of the port of a script that got another name. Two lists of the same length show that nothing was added or removed. */
function renamedPorts(list: string, before: unknown, after: unknown): Map<string, string> {
  const part = { inputs: "inputs", calls: "calls", outputs: "outputs", events: "outputs" }[list];
  if (part === undefined || !Array.isArray(before) || !Array.isArray(after) || before.length !== after.length) return new Map();
  const names = (before as ScriptPort[]).map(({ name }, place) => [name, (after as ScriptPort[])[place]!.name] as const);
  return new Map(names.filter(([old, now]) => old !== now).map(([old, now]) => [`${part}.${old}`, `${part}.${now}`]));
}

/**
 * The code with the new names of the ports, by their addresses: `inputs.old` becomes `inputs.new`. Names that the code takes out in another way, such as
 * `const { old } = inputs`, stay as they are, and the script then says that there is no such port.
 */
function renameInCode(code: string, newNames: ReadonlyMap<string, string>): string {
  return code.replace(/(?<![\w$.])(inputs|outputs|calls)(\s*\??\.\s*)([\w$]+)/g, (written, part: string, dot: string, name: string) => {
    const address = newNames.get(`${part}.${name}`);
    return address === undefined ? written : `${part}${dot}${address.slice(part.length + 1)}`;
  });
}

/** Moves the nodes by the same distance, from where they were when the user began. */
export function moveNodes(drawing: Drawing, ids: ReadonlySet<string>, x: number, y: number): Drawing {
  return { ...drawing, nodes: drawing.nodes.map((node) => (ids.has(node.id) ? { ...node, x: onGrid(node.x + x), y: onGrid(node.y + y) } : node)) };
}

/** Gives a node another width, height or both, and leaves out what was not dragged. Without a size, it gets the one that it has by itself. */
export function resizeNode(drawing: Drawing, id: string, size: { readonly width?: number; readonly height?: number } | undefined): Drawing {
  return changeNode(drawing, id, (node) => {
    const { width: _, height: __, ...rest } = node;
    if (!size) return rest as DrawnNode;
    const lengths = Object.entries(size).filter(([, length]) => length !== undefined);
    return { ...node, ...Object.fromEntries(lengths.map(([name, length]) => [name, Math.max(grid, onGrid(length))])) };
  });
}

const isSameEnd = (first: DrawnEnd, second: DrawnEnd) => first.node === second.node && first.port === second.port;

/**
 * Links an output to an input or a call. `isState` says that it is the output of a state: an input can follow only one of those, so the link that is
 * there is replaced. Which of the links come from a state is told by `isFromState`. The same link is not made twice.
 */
export function addLink(drawing: Drawing, from: DrawnEnd, to: DrawnEnd, isState: boolean, isFromState: (link: DrawnLink) => boolean): Drawing {
  if (drawing.links.some((link) => isSameEnd(link.from, from) && isSameEnd(link.to, to))) return drawing;
  const kept = isState && to.port.startsWith("inputs.") ? drawing.links.filter((link) => !isSameEnd(link.to, to) || !isFromState(link)) : drawing.links;
  // Taken from the whole drawing, so that the new link is not taken for the one that it replaces.
  return { ...drawing, links: [...kept, { id: freeId(drawing, "l"), from, to }] };
}

/** Hides the ports without a link on all nodes, or lets each node show its own choice again. */
export function hideAllUnlinked(drawing: Drawing, hides: boolean): Drawing {
  const { hidesUnlinked: _, ...rest } = drawing;
  return hides ? { ...rest, hidesUnlinked: true } : rest;
}

/** Removes nodes and links. The links of a node go with it. */
export function removeParts(drawing: Drawing, ids: ReadonlySet<string>): Drawing {
  const { nodes, links } = drawing;
  return { ...drawing, nodes: nodes.filter(({ id }) => !ids.has(id)), links: links.filter(({ id, from, to }) => !ids.has(id) && !ids.has(from.node) && !ids.has(to.node)) };
}

/** The chosen nodes, with the links between them, to be put in the same drawing or another one. */
export function copyParts({ nodes, links }: Drawing, ids: ReadonlySet<string>): Drawing {
  return { nodes: nodes.filter(({ id }) => ids.has(id)), links: links.filter(({ from, to }) => ids.has(from.node) && ids.has(to.node)) };
}

/** Puts in what was copied, a little to the side. Returns the IDs of the new nodes, which are then selected. */
export function pasteParts(drawing: Drawing, copied: Drawing, distance: number): { drawing: Drawing; ids: string[] } {
  const newIds = new Map<string, string>();
  let result = drawing;
  for (const { id, ...node } of copied.nodes) {
    const added = addNode(result, { ...node, x: node.x + distance, y: node.y + distance } as NewNode);
    newIds.set(id, added.id);
    result = added.drawing;
  }
  for (const { from, to } of copied.links) {
    const link = { id: freeId(result, "l"), from: { ...from, node: newIds.get(from.node)! }, to: { ...to, node: newIds.get(to.node)! } };
    result = { ...result, links: [...result.links, link] };
  }
  return { drawing: result, ids: [...newIds.values()] };
}
