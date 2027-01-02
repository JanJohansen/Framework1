import { computed, onScopeDispose, reactive, watch } from "vue";
import type { Scope } from "@f1/sdk";
import { completeSettings } from "../types/block-types.ts";
import { isBlock, type DrawnNode, type FlowGraph } from "../types/flow-graph.ts";
import { replaceInFlows, type Ports, type Replacement } from "./replace-object.ts";
import type { Flows } from "./use-flows.ts";
import type { ScriptTypes } from "./use-script-types.ts";
import { useValueTypes } from "./use-value-types.ts";

/** What came of replacing an object in the other flows. */
export interface ReplacedElsewhere {
  /** The names of the flows that were changed. */
  readonly changed: readonly string[];
  /** How many links in them found no port. */
  readonly left: number;
  readonly refused: readonly { readonly name: string; readonly problem: string }[];
}

/**
 * The flows besides the open one that show an object, as they are seen in the editor, and what is needed to replace it in all of them. They get the change in
 * their drafts. Call it in `setup`. `flowId` is the open flow, and `object` the ID of what is to be replaced.
 */
export function useOtherFlows(f1: Scope, flows: Flows, types: ScriptTypes, flowId: string, object: string) {
  const findValueType = useValueTypes(f1);
  const own = f1.scope();
  onScopeDispose(own.close);

  const nodesWith = ({ nodes }: FlowGraph) => new Set(nodes.filter((node) => !isBlock(node) && node.object === object).map(({ id }) => id));
  const using = computed(() =>
    [...flows.byId.value.values()].flatMap(({ id, name, draft, deployed, draftVersion }) => {
      const flowGraph = draft ?? deployed;
      return id !== flowId && flowGraph && nodesWith(flowGraph).size > 0 ? [{ id, name, flowGraph, draftVersion }] : [];
    }),
  );
  const links = computed(() =>
    using.value.reduce((sum, { flowGraph }) => {
      const nodes = nodesWith(flowGraph);
      return sum + flowGraph.links.filter(({ from, to }) => nodes.has(from.node) || nodes.has(to.node)).length;
    }, 0),
  );

  /** The ports of the objects in these flows, which decide what the links can move to. `undefined` for one that does not exist. */
  const described = reactive(new Map<string, Ports | undefined>());
  const needed = computed(() => [...new Set(using.value.flatMap(({ flowGraph }) => flowGraph.nodes.flatMap((node) => (isBlock(node) ? [] : [node.object]))))]);
  watch(needed, (ids) => ids.filter((id) => !described.has(id)).forEach(async (id) => described.set(id, await own.describe(id).catch(() => undefined))), { immediate: true });
  function portsOfNode(node: DrawnNode): Ports | undefined {
    if (!isBlock(node)) return described.get(node.object) ?? node.described?.definition;
    const type = types.find(node.type);
    return type && (type.ports(completeSettings(type, node.settings)) as Ports);
  }
  const replaced = (by: Replacement) => replaceInFlows(using.value, new Map([[object, by]]), portsOfNode, findValueType);

  return {
    using,
    /** How many links the object has in these flows. */
    links,
    /** Whether the ports of everything in these flows are known. */
    isReady: computed(() => needed.value.every((id) => described.has(id))),
    /** How many of the links would find no port on an object that has these. */
    linksLeftBy: (definition: Ports) => replaced({ object: "", definition }).left,
    /** Changes the draft of each flow, unless somebody else has changed it meanwhile. Everything is sent at once, so that the window can be closed. */
    async replace(by: Replacement): Promise<ReplacedElsewhere> {
      const results = await Promise.all(
        using.value.map(async (flow) => {
          const { flows: [after], left } = replaceInFlows([flow], new Map([[object, by]]), portsOfNode, findValueType);
          try {
            await f1.call(`${flow.id}:calls.saveDraft`, { flowGraph: after!.flowGraph, basedOn: flow.draftVersion });
            return { name: flow.name, left };
          } catch (error) {
            return { name: flow.name, left: 0, problem: (error as Error).message };
          }
        }),
      );
      return {
        changed: results.filter(({ problem }) => problem === undefined).map(({ name }) => name),
        left: results.reduce((sum, { left }) => sum + left, 0),
        refused: results.flatMap(({ name, problem }) => (problem === undefined ? [] : [{ name, problem }])),
      };
    },
  };
}
