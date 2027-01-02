<script setup lang="ts">
/**
 * The look of the block Button: the whole node is one button. A click presses it for a moment, and holding it presses it until it is let go of. Dragging it
 * moves the node, so it is not pressed before the pointer has been still for a while.
 */
import { onBeforeUnmount, ref } from "vue";
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
import { useF1 } from "@f1/sdk/vue";

const { node } = defineProps<{ node: NodeInfo }>();
const f1 = useF1();
const failure = ref("");

const tell = (sent: Promise<unknown>) => {
  failure.value = "";
  sent.catch((error: Error) => (failure.value = error.message));
};
const hold = (isHeld: boolean) => tell(f1.patch(node.objectId, { inputs: { pressed: { value: isHeld } } }));

/** In milliseconds. How long the pointer is still before it holds the button. */
const holdAfter = 200;
/** In pixels. A finger is never quite still. */
const stillWithin = 4;
let start: { x: number; y: number; waiting: ReturnType<typeof setTimeout> } | undefined;
let isHeld = false;
/** The browser sends a click also after the button was held, which must not press it again. */
let wasHeld = false;

function begin({ button, clientX: x, clientY: y }: PointerEvent) {
  if (button !== 0) return;
  end();
  wasHeld = false;
  start = { x, y, waiting: setTimeout(() => ((isHeld = wasHeld = true), hold(true)), holdAfter) };
  // The pointer can be let go of anywhere, and the flow graph can have taken it.
  addEventListener("pointermove", move, true);
  for (const each of ["pointerup", "pointercancel"]) addEventListener(each, end, true);
  // Only that of the window. While capturing, those of everything on the page would come too.
  addEventListener("blur", end);
}
function move({ clientX, clientY }: PointerEvent) {
  if (start && Math.hypot(clientX - start.x, clientY - start.y) > stillWithin) end();
}
function end() {
  clearTimeout(start?.waiting);
  start = undefined;
  removeEventListener("pointermove", move, true);
  for (const each of ["pointerup", "pointercancel"]) removeEventListener(each, end, true);
  removeEventListener("blur", end);
  if (isHeld) hold(false);
  isHeld = false;
}
onBeforeUnmount(end);

function press() {
  if (!wasHeld) tell(f1.call(`${node.objectId}:calls.press`));
  wasHeld = false;
}
</script>

<template>
  <NodeTemplate :min-width="80" :min-height="60">
    <template #node>
      <button type="button" class="press" :disabled="!node.object" :title="node.object ? failure || undefined : 'It works when the flow has been deployed'" @pointerdown="begin" @click="press" @contextmenu="(event) => (start || isHeld) && event.preventDefault()">
        {{ node.name }}
        <small v-if="!node.object">Not deployed</small>
        <small v-else-if="failure" role="alert">{{ failure }}</small>
      </button>
    </template>
    <template #inputs />
    <template #calls />
  </NodeTemplate>
</template>

<style scoped>
.press {
  align-content: center;
  background: var(--f1-accent);
  border: none;
  border-radius: 0.35rem;
  color: var(--f1-on-accent);
  display: grid;
  /* On a small card, the letters are smaller. In a flow it is always 1rem, since there is no container. */
  font-size: clamp(0.7rem, 22cqi, 1rem);
  font-weight: 600;
  height: calc(100% - 12px);
  inset: 6px;
  justify-items: center;
  min-height: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  padding: 0 min(0.9rem, 8%);
  position: absolute;
  transition: scale 0.08s;
  width: calc(100% - 12px);
}

.press:active:enabled {
  scale: 0.97;
}

.press:disabled {
  background: var(--f1-raised);
  color: var(--f1-quiet);
}

small {
  font-size: 0.72rem;
  font-weight: 400;
}
</style>
