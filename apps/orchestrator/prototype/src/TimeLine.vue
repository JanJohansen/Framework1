<script setup lang="ts">
/** Who did what and when, with a row for each member. */
import { nextTick, ref, watch } from "vue";
import { at, clock, endOf, entriesOf, isGoingOn, isPlaying, member, selected, selectEntry, selectMember, task, typeNames } from "./player.ts";
import { members } from "./story.ts";

/** Pixels for each second. */
const zoom = ref(9);
const onlyTask = ref(false);
const scroller = ref<HTMLElement>();
const ticks = () => Array.from({ length: Math.floor(at.value / every()) + 1 }, (_, index) => index * every());
const every = () => (zoom.value > 14 ? 5 : zoom.value > 6 ? 10 : 30);

/** While it plays, the present is always seen. */
watch([at, zoom], async () => {
  if (!isPlaying.value) return;
  await nextTick();
  scroller.value!.scrollLeft = scroller.value!.scrollWidth;
}, { immediate: false });
/** One that is chosen somewhere else is brought into view. */
watch(() => selected.value?.id, async () => {
  if (isPlaying.value) return;
  await nextTick();
  scroller.value?.querySelector(".entry.selected")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}, { immediate: true });
</script>

<template>
  <div class="timeline">
    <div class="card-heading">
      Debugger
      <span class="legend"><span v-for="(name, type) in typeNames" :key="type" :class="`type-${type}`"><i />{{ name }}</span></span>
      <label v-if="task" class="only" title="Dims what is about something else than the selected task or user request"><input v-model="onlyTask" type="checkbox" />Only this</label>
      <input v-model.number="zoom" type="range" min="2" max="30" aria-label="Zoom" title="Zoom" />
    </div>
    <div class="rows">
      <div class="names">
        <span class="ruler" />
        <button v-for="{ id, name } in members" :key="id" type="button" class="quiet" :class="{ selected: member === id }" @click="selectMember(id)">{{ name }}</button>
      </div>
      <div ref="scroller" class="scroller">
        <div class="lanes" :style="{ width: `${at * zoom + 24}px` }">
          <div class="ruler"><span v-for="tick in ticks()" :key="tick" :style="{ left: `${tick * zoom}px` }">{{ clock(tick) }}</span></div>
          <div v-for="{ id } in members" :key="id" class="lane" :class="{ selected: member === id }">
            <button
              v-for="entry in entriesOf(id)"
              :key="entry.id"
              type="button"
              class="entry"
              :class="[`type-${entry.type}`, { selected: selected?.id === entry.id, other: onlyTask && entry.task !== task, waiting: entry.question && isGoingOn(entry) }]"
              :style="{ left: `${entry.start * zoom}px`, width: `${Math.max(6, (endOf(entry) - entry.start) * zoom - 1)}px` }"
              :title="`${clock(entry.start)} ${entry.title}`"
              :aria-label="`${typeNames[entry.type]}: ${entry.title}`"
              @click="selectEntry(entry)"
            >{{ (endOf(entry) - entry.start) * zoom > 60 ? entry.title : "" }}</button>
          </div>
          <div class="now" :style="{ left: `${at * zoom}px` }" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline { border-right: 1px solid var(--f1-line); display: flex; flex-direction: column; min-height: 0; }
.card-heading { border-radius: 0; gap: 0.3rem 0.8rem; padding-inline: 0.7rem; }
.legend { display: flex; flex: 1; flex-wrap: wrap; font-size: 0.72rem; font-weight: 400; gap: 0 0.7rem; }
.legend span { white-space: nowrap; }
.legend i { background: var(--type); border-radius: 2px; display: inline-block; height: 0.6rem; margin-right: 0.3rem; width: 0.6rem; }
.only { align-items: center; display: flex; font-size: 0.8rem; font-weight: 400; gap: 0.35rem; white-space: nowrap; }
input[type="range"] { width: 5rem; }
.rows { display: flex; flex: 1; min-height: 0; overflow-y: auto; }
.names { display: flex; flex: none; flex-direction: column; }
.names button { border-radius: 0; height: 2.4rem; text-align: left; }
.names .selected, .lane.selected { background: var(--f1-raised); }
.ruler { flex: none; height: 1.4rem; position: relative; }
.ruler span { border-left: 1px solid var(--f1-line); color: var(--f1-quiet); font-size: 0.7rem; padding-left: 0.2rem; position: absolute; }
.scroller { flex: 1; min-width: 0; overflow-x: auto; overflow-y: hidden; }
.lanes { min-width: 100%; position: relative; }
.lane { border-top: 1px solid var(--f1-line); box-sizing: border-box; height: 2.4rem; position: relative; }
.entry { background: var(--type); border: 0; border-radius: 3px; color: #0b0d12; font-size: 0.72rem; font-weight: 550; height: 1.6rem; min-height: 0; overflow: hidden; padding: 0 0.3rem; position: absolute; text-align: left; top: 0.35rem; white-space: nowrap; }
.entry:hover:enabled { background: color-mix(in srgb, var(--type), white 30%); }
.entry.selected { outline: 2px solid var(--f1-text); outline-offset: 1px; z-index: 1; }
.entry.other { opacity: 0.2; }
.entry.waiting { background: repeating-linear-gradient(45deg, var(--type) 0 8px, color-mix(in srgb, var(--type), white 35%) 8px 16px); }
.now { background: var(--f1-accent); inset-block: 0; position: absolute; width: 2px; }
</style>
