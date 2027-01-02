import { F1Error } from "@f1/sdk";
import { isBlock, type FlowGraph, type DrawnNode } from "../types/flow-graph.ts";
import type { ExportFile } from "../types/export-file.ts";
import { flowTree, type FlowTree } from "../types/flow-tree.ts";
import { planScriptTypes, type TypeChoice } from "../types/import-plan.ts";
import type { ScriptTypes } from "./script-types.ts";

/** What the engine lends out, so that a file can be read into it. */
export interface ImportOptions {
  file: ExportFile;
  /** The folder that everything comes in, or the top level. */
  inside: string | undefined;
  /** What happens with each script type that differs from the one here, by its slug in the file. */
  choices: Readonly<Record<string, TypeChoice>>;
  scriptTypes: ScriptTypes;
  tree: FlowTree;
  /** The ID that a new flow with the name gets. It is another one each time. */
  reserveFlow(name: string): string;
  startFlow(id: string, name: string, draft: FlowGraph): void;
}

/**
 * Makes everything that is in a file, and returns the new flows and the tree with them. The flows are always new, and only drafts. Whatever can be refused
 * is refused before anything is made.
 */
export function importFile({ file, inside, choices, scriptTypes, tree, reserveFlow, startFlow }: ImportOptions): { flows: string[]; tree: FlowTree } {
  const planned = planScriptTypes(file.scriptTypes, scriptTypes.all());
  const undecided = planned.find(({ type, state }) => state === "different" && choices[type.slug] !== "version" && choices[type.slug] !== "type");
  if (undecided) throw new F1Error("conflict", `“${undecided.type.name}” is here already and differs from the one in the file. Choose between a new version of it and a type with another name`);

  /** The names of the versions in the file, and what they are called here. */
  const names = new Map(planned.flatMap((plan) => [...scriptTypes.importType(plan, choices[plan.type.slug])]));
  const ids = new Map(file.flows.map(({ id, name }) => [id, reserveFlow(name)]));

  function nodeHere(node: DrawnNode): DrawnNode {
    if (isBlock(node)) return { ...node, type: names.get(node.type) ?? node.type };
    // A block of another flow in the file is in the new flow now.
    const flow = file.flows.find(({ id }) => node.object.startsWith(`${id}/`))?.id;
    if (flow !== undefined) return { ...node, object: ids.get(flow)! + node.object.slice(flow.length) };
    const object = file.objects[node.object];
    if (!object) return node;
    const { name: _, ...described } = object;
    return { ...node, described };
  }
  for (const { id, name, drawing: flowGraph } of file.flows) startFlow(ids.get(id)!, name, { ...flowGraph, nodes: flowGraph.nodes.map(nodeHere) });

  const { freeFolder, insertItem, isFolder } = flowTree;
  let result = tree;
  const place = (items: FlowTree, folder: string | undefined) => {
    for (const item of items) {
      const key = isFolder(item) ? freeFolder(result) : undefined;
      result = insertItem(result, isFolder(item) ? { folder: key!, name: item.name, items: [] } : { flow: ids.get(item.flow)! }, { inside: folder })!;
      if (isFolder(item)) place(item.items, key);
    }
  };
  place(file.tree, inside);
  return { flows: [...ids.values()], tree: result };
}
