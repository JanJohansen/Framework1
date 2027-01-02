import { computed, onScopeDispose, ref, shallowReactive, watch } from "vue";
import type { NodeInfo, NodeSource } from "@f1/flow-sdk";
import { labelOf, type Described, type LiveObject, type Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { blockTypeOf, completeSettings } from "../../types/block-types.ts";
import { endsOfLink, isBlock, type FlowGraph } from "../../types/flow-graph.ts";
import { pathOf } from "../flow-address.ts";

/**
 * What a look is told about its node when it is not in the flow editor. A block is read from what its flow has deployed. An object that exists without a flow, such as a lamp,
 * has no settings, and nothing is linked to it here. `name` is what the user calls the card. Call it in `setup`.
 */
export function useCardNode(id: string, name: () => string | undefined) {
  const f1 = useF1();
  const live = f1.subscribe(id) as Subscription<LiveObject | undefined>;
  const isLoaded = ref(false);
  live.ready.then(() => (isLoaded.value = true), () => {});

  // A block says which flow it is in, and its ID begins with that of the flow.
  const flowId = id.slice(0, id.lastIndexOf("/"));
  const nodeId = id.slice(flowId.length + 1);
  const isInFlow = computed(() => live.data?.tags?.flow?.includes(flowId) === true);
  const flow = ref<Subscription<LiveObject | undefined>>();
  watch(isInFlow, (is) => is && (flow.value ??= f1.subscribe(flowId) as Subscription<LiveObject | undefined>), { immediate: true });

  const flowGraph = computed(() => flow.value?.data?.outputs.deployed?.value as FlowGraph | undefined);
  const block = computed(() => flowGraph.value?.nodes.filter(isBlock).find((each) => each.id === nodeId));
  const settings = computed(() => {
    const type = block.value && blockTypeOf(block.value.type);
    return type ? completeSettings(type, block.value!.settings) : {};
  });

  /** What is linked to each input, as addresses. */
  const linked = computed(() => {
    const found: Record<string, string[]> = {};
    for (const link of flowGraph.value?.links ?? []) {
      if (link.to.node !== nodeId || !link.to.port.startsWith("inputs.")) continue;
      const from = endsOfLink(flowId, flowGraph.value!, link)?.from;
      if (from !== undefined) (found[link.to.port.slice("inputs.".length)] ??= []).push(from);
    }
    return found;
  });
  const partsOf = (address: string) => ({ object: address.slice(0, address.indexOf(":")), output: address.slice(address.lastIndexOf(".") + 1) });

  /** What the objects are called, and what their outputs are. One that is gone keeps its ID. */
  const known = shallowReactive(new Map<string, { name?: string; described?: Described }>());
  let isStopped = false;
  onScopeDispose(() => (isStopped = true));
  watch(
    () => Object.values(linked.value).flat().map((address) => partsOf(address).object).join("\n"),
    (joined) => {
      for (const object of new Set(joined.split("\n").filter(Boolean))) {
        if (known.has(object)) continue;
        known.set(object, {});
        Promise.all([f1.get(object) as Promise<LiveObject>, f1.describe(object)]).then(([{ name }, described]) => isStopped || known.set(object, { ...(name !== undefined && { name }), described }), () => {});
      }
    },
    { immediate: true },
  );
  function sourceAt(address: string): NodeSource {
    const { object, output } = partsOf(address);
    const { name = object, described } = known.get(object) ?? {};
    const port = described?.outputs[output];
    const valueType = port && "valueType" in port ? port.valueType : undefined;
    return { address, nodeName: name, label: port?.name ?? labelOf(output), ...(valueType !== undefined && { valueType }) };
  }

  return {
    node: computed((): NodeInfo => ({
      objectId: id,
      ...(live.data && { object: live.data }),
      name: name() ?? live.data?.name ?? nodeId,
      settings: settings.value,
      sources: Object.fromEntries(Object.entries(linked.value).map(([input, addresses]) => [input, addresses.map(sourceAt)])),
      isSelected: false,
      canEdit: false,
    })),
    /** Where the block is in the flow editor. */
    flowPath: computed(() => (isInFlow.value ? pathOf({ flow: flowId.slice(flowId.indexOf("/") + 1), selected: [nodeId] }) : undefined)),
    /** Whether a look can be shown. It counts on the settings of a block from the start. */
    isReady: computed(() => isLoaded.value && live.data !== undefined && (!isInFlow.value || block.value !== undefined)),
  };
}
