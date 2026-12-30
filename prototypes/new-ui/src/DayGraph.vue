<script setup lang="ts">
/** A day of the heat pump, which F1 draws itself in all versions. It takes its colours from `--graph` and `--graph-quiet`. */
import { isWorking, warmth } from "./home";
const [width, height, low, high] = [600, 170, 19, 23.500];
const x = (hour: number) => (hour / (warmth.length - 1)) * width;
const y = (value: number) => height - ((value - low) / (high - low)) * height;
const line = warmth.map((value, hour) => `${hour ? "L" : "M"}${x(hour).toFixed(1)} ${y(value).toFixed(1)}`).join("");
</script>
<template>
  <figure class="day-graph">
    <div class="plot">
      <svg :viewBox="`0 0 ${width} ${height}`" preserveAspectRatio="none" role="img" aria-label="Temperature during the last day">
        <defs><linearGradient id="below" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--graph)" stop-opacity=".28" /><stop offset="1" stop-color="var(--graph)" stop-opacity="0" /></linearGradient></defs>
        <path v-for="each in [20, 21, 22, 23]" :key="each" :d="`M0 ${y(each)}H${width}`" stroke="var(--graph-quiet)" stroke-opacity=".25" vector-effect="non-scaling-stroke" />
        <path :d="`${line}L${width} ${height}L0 ${height}Z`" fill="url(#below)" />
        <path :d="line" fill="none" stroke="var(--graph)" stroke-width="2.200" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      </svg>
      <span v-for="each in [20, 21, 22, 23]" :key="each" class="mark" :style="{ top: `${(y(each) / height) * 100}%` }">{{ each }}</span>
    </div>
    <div class="band" aria-label="When it was running"><i v-for="(each, hour) in isWorking" :key="hour" :class="{ on: each }" /></div>
    <div class="hours"><span>19:00</span><span>01:00</span><span>07:00</span><span>13:00</span><span>19:00</span></div>
  </figure>
</template>
<style scoped>
.day-graph { display: flex; flex-direction: column; font-size: 0.75rem; gap: 0.5rem; margin: 0; min-height: 0; }
.plot { height: 10rem; margin-left: 1.75rem; position: relative; }
svg { display: block; height: 100%; overflow: visible; width: 100%; }
.mark { color: var(--graph-quiet); left: -1.75rem; position: absolute; translate: 0 -50%; }
.band { display: flex; height: 0.4rem; margin-left: 1.75rem; }
.band i { background: color-mix(in srgb, var(--graph-quiet) 20%, transparent); flex: 1; }
.band i.on { background: var(--graph); }
.hours { color: var(--graph-quiet); display: flex; justify-content: space-between; margin-left: 1.75rem; }
</style>
