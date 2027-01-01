<script setup lang="ts">
/**
 * The log of F1: what the server, its plugins and an update write to stdout and stderr. It follows the end for as long as the end is seen. Whoever has scrolled up stays there, and gets a button that leads back.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { appFrom, momentText } from "@f1/sdk";
import { FilterChips, ProgressText, useF1, type ChosenFilters } from "@f1/sdk/vue";
import { filtered, filtersOf } from "./log-lines.ts";
import { useLog } from "./use-log.ts";

const { plugins } = defineProps<{ plugins: readonly { readonly id: string; readonly title: string }[] }>();
const f1 = useF1();
const app = appFrom(f1);
const { lines, isLoaded, hasLog, problem } = useLog();

const pluginNames = computed(() => new Map(plugins.map(({ id, title }) => [id, title])));
/** What people call the object that a line comes from. */
function nameOf(source: string): string {
  if (source === "f1/app") return app.title;
  if (source === "f1/update") return "Update";
  return pluginNames.value.get(source) ?? source.slice(source.indexOf("/") + 1);
}
const chosen = ref<ChosenFilters>({});
const filters = computed(() => filtersOf(lines.value, nameOf));
const shown = computed(() => filtered(lines.value, chosen.value));

const box = useTemplateRef("box");
const isAtEnd = ref(true);
/** The number of the last line when the end was seen last. */
const lastSeen = ref(0);
const newLines = computed(() => shown.value.filter(({ number }) => number > lastSeen.value).length);

/** In pixels. A zoomed page has parts of pixels. */
const near = 2;
/** Where the box was scrolled to when it was looked at last. */
let lastTop = 0;
function look() {
  const { scrollTop, scrollHeight, clientHeight } = box.value!;
  const goesUp = scrollTop < lastTop;
  lastTop = scrollTop;
  if (scrollHeight - scrollTop - clientHeight > near) isAtEnd.value = false;
  // The first small step up is still near the end, and does not mean that the user is back there.
  else if (!goesUp) isAtEnd.value = true;
  if (isAtEnd.value) lastSeen.value = lines.value.at(-1)?.number ?? 0;
}
function goToEnd() {
  if (!box.value) return;
  box.value.scrollTop = box.value.scrollHeight;
  lastTop = 0;
  look();
}
/** Before the scrolling has begun, so that a line that comes at the same moment does not stop it. */
function wheel({ deltaY, ctrlKey }: WheelEvent) {
  if (deltaY < 0 && !ctrlKey && box.value!.scrollTop > 0) isAtEnd.value = false;
}
watch(shown, async () => {
  const follows = isAtEnd.value;
  // The lines are not in the page before that.
  await nextTick();
  if (follows && isAtEnd.value) goToEnd();
});
// Another filter shows another list, and its end is what is new.
watch(chosen, () => nextTick(goToEnd));
const resizing = new ResizeObserver(() => isAtEnd.value && goToEnd());
onMounted(() => resizing.observe(box.value!));
onBeforeUnmount(() => resizing.disconnect());
</script>

<template>
  <!-- Not a card, so that long lines get the whole width. -->
  <div class="log" role="region" aria-label="Log">
    <FilterChips v-if="lines.length > 0" v-model:chosen="chosen" :filters="filters" />
    <p v-if="problem" class="problem" role="alert">The log could not be loaded: {{ problem }}</p>
    <p v-else-if="hasLog === false">There is no log. {{ app.title }} keeps one when it is started with <code>bun start</code> or in Docker, and not during development. If it was updated from a version without a log, stop it and start it again once.</p>
    <ProgressText v-else-if="!isLoaded" text="Loading" />
    <p v-else-if="shown.length === 0">{{ lines.length === 0 ? "The log is empty." : "No lines match the filters." }}</p>
    <div class="lines">
      <!-- The keys scroll it. -->
      <div ref="box" class="box" role="log" aria-label="Lines of the log" tabindex="0" @scroll.passive="look" @wheel.passive="wheel">
        <div v-for="line in shown" :key="line.number" v-memo="[line, nameOf(line.source)]" class="line" :class="{ error: line.isError }">
          <time>{{ momentText(line.ts) }}</time><span class="source" :title="line.source">{{ nameOf(line.source) }}</span><span v-if="line.isError" class="stream">stderr</span><span class="text">{{ line.text }}</span>
        </div>
      </div>
      <button v-if="!isAtEnd" type="button" class="to-end" @click="goToEnd">↓ {{ newLines === 0 ? "Latest" : `${newLines} new ${newLines === 1 ? "line" : "lines"}` }}</button>
    </div>
  </div>
</template>

<style scoped>
.log {
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 3);
  height: 100%;
}

p {
  color: var(--f1-quiet);
  margin: 0;
}

.problem {
  color: var(--f1-bad);
}

.lines {
  flex: 1;
  min-height: 0;
  position: relative;
}

.box {
  background: var(--f1-surface);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-card-radius);
  box-sizing: border-box;
  font: var(--f1-text-small)/1.5 var(--f1-code-font);
  height: 100%;
  overflow: hidden auto;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
}

.line {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

/* Margins and not spaces, which would be copied as a part of the text. */
time,
.source,
.stream {
  color: var(--f1-quiet);
  margin-right: 1.5ch;
}

.source {
  color: var(--f1-accent);
}

.error :is(.stream, .text) {
  color: var(--f1-bad);
}

.to-end {
  bottom: calc(var(--f1-step) * 2);
  position: absolute;
  right: calc(var(--f1-step) * 5);
}
</style>
