<script setup lang="ts">
// Not a part of the design. Switches between the versions, and between light and dark.
import { ref, watch } from "vue";
const variant = defineModel<string>({ required: true });
const names: Record<string, string> = { A: "Docked panels", B: "Top bar and cards", C: "Top bar and flat panels", D: "One dark frame" };
const look = ref(new URLSearchParams(location.search).get("look") ?? "dark");
watch(look, () => (document.documentElement.style.colorScheme = look.value), { immediate: true });
const flip = (step: number) => (variant.value = "ABCD"[("ABCD".indexOf(variant.value) + step + 4) % 4]!);
watch(variant, () => {
  const url = new URL(location.href);
  url.searchParams.set("variant", variant.value);
  history.replaceState(null, "", url);
});
addEventListener("keydown", ({ key, target }) => {
  if ((key === "ArrowLeft" || key === "ArrowRight") && target === document.body) flip(key === "ArrowLeft" ? -1 : 1);
});
</script>

<template>
  <div class="prototype-bar" data-own-look>
    <button aria-label="Previous version" @click="flip(-1)">←</button>
    <span>Prototype {{ variant }}: {{ names[variant] }}</span>
    <button aria-label="Next version" @click="flip(1)">→</button>
    <select v-model="look" aria-label="Light or dark"><option value="light dark">As the device</option><option value="light">Light</option><option value="dark">Dark</option></select>
  </div>
</template>

<style scoped>
.prototype-bar { align-items: center; background: #111; border-radius: 2rem; bottom: 2.4rem; box-shadow: 0 2px 12px #0006; color: white; display: flex; font-size: 0.75rem; gap: 0.6rem; left: 50%; padding: 0.35rem 0.9rem; position: fixed; transform: translateX(-50%); white-space: nowrap; z-index: 10; }
button { background: none; border: none; color: inherit; cursor: pointer; font-size: 1rem; }
select { background: #333; border: none; border-radius: 1rem; color: inherit; font: inherit; padding: 0.15rem 0.4rem; }
@media (max-width: 700px) { .prototype-bar { bottom: 5rem; } }
</style>
