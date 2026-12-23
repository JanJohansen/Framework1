<script setup lang="ts">
// PROTOTYPE. Not a part of the design. Switches between the versions, also with the arrow keys.
import { onUnmounted } from "vue";
import { isLarge } from "./made-up.ts";
const variant = defineModel<string>({ required: true });
const names: Record<string, string> = { A: "Star", B: "From left to right", C: "Cards below a bar", D: "Who uses what" };
function flip(step: number) {
  variant.value = "ABCD"[("ABCD".indexOf(variant.value) + step + 4) % 4]!;
  const url = new URL(location.href);
  url.searchParams.set("variant", variant.value);
  history.replaceState(history.state, "", url);
}
function onKey({ key, target }: KeyboardEvent) {
  if ((key === "ArrowLeft" || key === "ArrowRight") && target instanceof HTMLElement && !target.closest("input, select, textarea, [role=separator]")) flip(key === "ArrowLeft" ? -1 : 1);
}
addEventListener("keydown", onKey);
onUnmounted(() => removeEventListener("keydown", onKey));
</script>

<template>
  <div class="prototype-bar" data-own-look>
    <button type="button" aria-label="Previous version" @click="flip(-1)">←</button>
    <span>{{ variant }}: {{ names[variant] }}</span>
    <button type="button" aria-label="Next version" @click="flip(1)">→</button>
    <label><input v-model="isLarge" type="checkbox" /> 24 programs</label>
  </div>
</template>

<style scoped>
.prototype-bar { align-items: center; background: #ffd34d; border-radius: 2rem; bottom: 0.1rem; box-shadow: 0 2px 12px #0008; color: #111; display: flex; font-size: 0.8rem; gap: 0.6rem; left: 50%; padding: 0.3rem 0.9rem; position: fixed; transform: translateX(-50%); white-space: nowrap; z-index: 10; }
button { background: none; border: none; color: inherit; cursor: pointer; font-size: 1.1rem; }
label { align-items: center; display: flex; gap: 0.3rem; }
@media (max-width: 700px) { .prototype-bar { bottom: 4.6rem; } }
</style>
