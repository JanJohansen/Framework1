<script setup lang="ts">
/**
 * The ports of a node, with a checkbox for each that says whether the node shows it: what goes in at the left and what comes out at the right, as on the
 * node itself. Any can be hidden, except those with a link, which must end somewhere.
 */
import { computed } from "vue";
import { valueText } from "@f1/sdk";
import { isBlock, type DrawnNode } from "../types/flow-graph.ts";
import { hideUnlinked, showPort, withChosenPorts } from "./edit-flow-graph.ts";
import { errorPort, linkedPorts, portsOf, viewOf, type PortView } from "./node-view.ts";
import PanelSection from "./PanelSection.vue";
import { pairsOf } from "./port-rows.ts";
import PortMark from "./PortMark.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: DrawnNode; editor: Editor; /** Whether the values and the descriptions are here, since they are nowhere else. */ isDescribed?: boolean }>();
const known = computed(() => (isBlock(node) ? undefined : editor.known.get(node.object)));
const ports = computed(() => (isBlock(node) ? editor.allPortsOf(node) : portsOf(known.value?.described ?? {})));
const rows = computed(() => pairsOf(ports.value));
const linked = computed(() => linkedPorts(editor.flowGraph.value, node.id));
/** Those that the node shows as long as the user has not chosen anything. */
const usual = computed(() => {
  if (isBlock(node)) return new Set(ports.value.map(({ address }) => address).filter((address) => address !== errorPort));
  const { inputs, outputs } = viewOf(withChosenPorts(node, {}), { nodes: [], links: [] }, known.value, false);
  return new Set([...inputs, ...outputs].map(({ address }) => address));
});
const isShown = ({ address }: PortView) => linked.value.has(address) || (!node.hidden?.includes(address) && (usual.value.has(address) || node.shown?.includes(address) === true));
const choose = (address: string, shown: boolean) => editor.changeNode(node.id, (now) => showPort(now, address, shown, usual.value));
/** Also closes a node that shows all of its ports for now, since the choice would otherwise not be seen. */
function hideAll() {
  editor.open.delete(node.id);
  editor.changeNode(node.id, (now) => hideUnlinked(now, ports.value.map(({ address }) => address), linked.value));
}
const isChosen = computed(() => node.hidden !== undefined || node.shown !== undefined);
const isAnyLeft = computed(() => ports.value.some((port) => isShown(port) && !linked.value.has(port.address)));
const textOf = (port: PortView) => valueText(editor.valueAt(node, port.address), port.valueType);
/** Once, when both have the same. */
const descriptionsOf = (both: readonly PortView[]) => [...new Set(both.flatMap(({ description }) => description ?? []))];
</script>

<template>
  <PanelSection v-if="rows.length > 0" title="Shown on the node" flat>
    <template v-if="editor.mayEdit.value" #actions>
      <button v-if="isChosen" type="button" title="Shows the ports that a new node would show" :disabled="!editor.canEdit.value" @click="editor.changeNode(node.id, (now) => withChosenPorts(now, {}))">Show the usual</button>
      <button type="button" title="Hides every port without a link" :disabled="!editor.canEdit.value || !isAnyLeft" @click="hideAll">Hide unlinked</button>
    </template>
    <p v-if="editor.hidesUnlinked.value" class="hint">The flow hides all ports without a link now, so what you choose here is seen when “Hide unlinked ports” is turned off below the flow graph.</p>
    <div role="table" aria-label="Shown on the node">
      <div class="row head" role="row"><span role="columnheader">Inputs</span><span role="columnheader">Port</span><span role="columnheader">Outputs</span></div>
      <div v-for="{ label, input, output } in rows" :key="(input ?? output)!.address" class="row port" role="row" :class="{ off: ![input, output].some((port) => port && isShown(port)) }">
        <template v-for="(port, place) in [input, output]" :key="place">
          <span role="cell" :class="place === 0 ? 'in' : 'out'">
            <label v-if="port" :title="linked.has(port.address) ? 'It has a link, so it cannot be hidden' : undefined">
              <PortMark class="mark" :port-type="port.portType" :side="port.side" />
              <input
                type="checkbox"
                :aria-label="`${label}, ${port.portType === 'call' ? 'call' : port.side}`"
                :disabled="!editor.canEdit.value || linked.has(port.address)"
                :checked="isShown(port)"
                @change="(event) => choose(port.address, (event.target as HTMLInputElement).checked)"
              />
            </label>
          </span>
        </template>
        <span class="what" role="rowheader" :title="isDescribed ? undefined : descriptionsOf([input ?? output!]).join()">
          {{ label }}
          <template v-if="isDescribed">
            <span v-if="textOf(output ?? input!)" class="value">{{ textOf(output ?? input!) }}</span>
            <small v-for="text in descriptionsOf([input, output].filter((port) => port !== undefined))" :key="text">{{ text }}</small>
          </template>
        </span>
      </div>
    </div>
  </PanelSection>
</template>

<style scoped>
.row {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: grid;
  gap: 0 calc(var(--f1-step) * 1.5);
  grid-template-columns: 4rem minmax(0, 1fr) 4rem;
  min-height: 2.2rem;
  padding: 0 calc(var(--f1-step) * 1.5);
  text-align: center;
}

.hint {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  margin: 0;
  padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3);
}

.head {
  border-top: none;
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 600;
  min-height: 1.9rem;
}

/* The name is between the checkboxes, and the names of the cells are read in the order of the page. */
.in,
.what,
.out {
  grid-row: 1;
}

.in {
  grid-column: 1;
}

.what {
  grid-column: 2;
  overflow-wrap: anywhere;
  padding-block: var(--f1-step);
}

.out {
  grid-column: 3;
}

label {
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: calc(var(--f1-step) * 1.5);
  justify-content: center;
}

/* The mark of a port is at the edge, as on the node. */
.out label {
  flex-direction: row-reverse;
}

.mark {
  flex: none;
  height: 18px;
  width: 18px;
}

.off .what {
  color: var(--f1-quiet);
}

.value {
  color: var(--f1-quiet);
  font-variant-numeric: tabular-nums;
  margin-left: var(--f1-step);
}

small {
  color: var(--f1-quiet);
  display: block;
  font-size: var(--f1-text-small);
  line-height: 1.3;
}
</style>
