<script setup lang="ts">
/**
 * The lines of a log, dense, with the latest at the bottom. It follows the end for as long as the end is seen. Whoever has scrolled up stays there, and gets a
 * button that says how many lines have come since and leads back.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { lineTime } from "./log.ts";

type Lines = Readonly<Record<string, { readonly ts: number; readonly text: string }>>;

const { address, timeFormat, label } = defineProps<{ address: string; timeFormat: string; label: string }>();
const lines = shallowRef<Lines>({});
const isLoaded = ref(false);
const problem = ref("");
const following = useF1().subscribe(address as `${string}:outputs.${string}`);
const take = () => (lines.value = (following.data as Lines | undefined) ?? {});
following.onChange(take);
following.ready.then(
  () => {
    take();
    isLoaded.value = true;
  },
  (error: Error) => (problem.value = error.message),
);

// The numbers are whole and only grow, so they are in order.
const shown = computed(() => Object.entries(lines.value).map(([number, { ts, text }]) => ({ number: Number(number), ts, text })));
const lastNumber = computed(() => shown.value.at(-1)?.number ?? 0);

const box = useTemplateRef("box");
const isAtEnd = ref(true);
/** The number of the last line when the end was seen last. */
const lastSeen = ref(0);
const newLines = computed(() => shown.value.filter(({ number }) => number > lastSeen.value).length);

/** In pixels. A zoomed page has parts of pixels. */
const near = 2;
const seesEnd = ({ scrollHeight, scrollTop, clientHeight }: HTMLElement) => scrollHeight - scrollTop - clientHeight <= near;
/** Where the box was scrolled to when it was looked at last. */
let lastTop = 0;
function look() {
  const { scrollTop } = box.value!;
  const goesUp = scrollTop < lastTop;
  lastTop = scrollTop;
  if (!seesEnd(box.value!)) isAtEnd.value = false;
  // The first small step up is still near the end, and does not mean that the user is back there.
  else if (!goesUp) isAtEnd.value = true;
  if (isAtEnd.value) lastSeen.value = lastNumber.value;
}
function goToEnd() {
  box.value!.scrollTop = box.value!.scrollHeight;
  look();
}
/** Before the scrolling has begun, so that a line that comes at the same moment does not stop it. */
function wheel({ deltaY, ctrlKey }: WheelEvent) {
  if (deltaY < 0 && !ctrlKey && box.value!.scrollTop > 0) isAtEnd.value = false;
}
watch(shown, async (now) => {
  // After a restart of F1 the numbers begin again.
  if (lastNumber.value < lastSeen.value) lastSeen.value = 0;
  // The user can have scrolled without that the browser has told it yet. The lines are not in the page before the next tick.
  const follows = now.length === 0 || (isAtEnd.value && (!box.value || seesEnd(box.value)));
  await nextTick();
  if (follows && box.value) goToEnd();
});
// Another size, or a time that takes more room, moves the end.
const resizing = new ResizeObserver(() => isAtEnd.value && goToEnd());
onMounted(() => resizing.observe(box.value!));
onBeforeUnmount(() => resizing.disconnect());
watch(() => timeFormat, () => isAtEnd.value && goToEnd(), { flush: "post" });
</script>

<template>
  <div class="lines">
    <!-- It keeps the pointer, so that the text can be selected, and the keys, so that they scroll. -->
    <div ref="box" class="box" role="log" :aria-label="label" tabindex="0" data-own-pointer data-own-wheel data-own-keys @scroll.passive="look" @wheel.passive="wheel">
      <p v-if="problem" role="alert">{{ problem }}</p>
      <p v-else-if="isLoaded && shown.length === 0">No lines yet. Link the output log of a script to Write.</p>
      <div v-for="{ number, ts, text } in shown" :key="number" v-memo="[ts, text, timeFormat]" class="line"><time v-if="timeFormat !== 'none'">{{ lineTime(ts, timeFormat) }}</time>{{ text }}</div>
    </div>
    <button v-if="!isAtEnd" type="button" class="to-end" title="Follows the log again" @click="goToEnd">↓ {{ newLines === 0 ? "Latest" : `${newLines} new ${newLines === 1 ? "line" : "lines"}` }}</button>
  </div>
</template>

<style scoped>
.lines {
  flex: 1;
  min-height: 0;
  position: relative;
}

.box {
  background: var(--f1-surface);
  box-sizing: border-box;
  cursor: text;
  font: 0.7rem/1.25 ui-monospace, Consolas, monospace;
  height: 100%;
  overflow: hidden auto;
  padding: 0.2rem 0.4rem;
  touch-action: pan-y;
  user-select: text;
}

.line {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

/* A margin and not a space, so that it is as wide as one also when the text begins with some. */
time {
  color: var(--f1-quiet);
  margin-right: 1ch;
}

p {
  color: var(--f1-quiet);
  font-family: system-ui, sans-serif;
  font-size: 0.8rem;
  margin: 0.3rem;
}

.to-end {
  bottom: 0.4rem;
  font-size: 0.72rem;
  min-height: 0;
  padding: 0.15rem 0.6rem;
  position: absolute;
  right: 1.2rem;
}
</style>
