<script setup lang="ts">
/** PROTOTYPE. Chooses the version, the theme and the size. Each version is in a frame, so that no library reaches the others. The address leads to the same view. */
import { computed, onMounted, onUnmounted, ref, watch } from "vue";

const versions = [
  { key: "chosen", name: "5. The one that was chosen" },
  { key: "reka", name: "1. Reka UI, a new design" },
  { key: "nuxt", name: "2. Nuxt UI" },
  { key: "vuetify", name: "3. Vuetify" },
  { key: "own", name: "4. Without a library" },
];
const given = new URLSearchParams(location.search);
const version = ref(versions.find(({ key }) => key === given.get("version"))?.key ?? "chosen");
/* The amber theme is only in the versions that were compared. */
const themesOf = (key: string) => [{ key: "night", name: "Night" }, ...(key === "chosen" ? [{ key: "lagoon", name: "Lagoon" }, { key: "violet", name: "Violet" }, { key: "workshop", name: "Workshop" }] : [{ key: "ember", name: "Ember" }])];
const themes = computed(() => themesOf(version.value));
const theme = ref(themes.value.find(({ key }) => key === given.get("theme"))?.key ?? "night");
const isPhone = ref(given.has("phone"));
const frame = ref<HTMLIFrameElement>();
const page = ref(location.hash || "#dashboard");
const addressOf = () => `app.html?version=${version.value}&theme=${theme.value}${page.value}`;
const source = ref(addressOf());

watch([version, theme, isPhone, page], () => history.replaceState(null, "", `?version=${version.value}&theme=${theme.value}${isPhone.value ? "&phone" : ""}${page.value}`));
watch(version, () => {
  if (!themes.value.some(({ key }) => key === theme.value)) theme.value = "night";
  source.value = addressOf();
});
const tellTheme = () => frame.value?.contentWindow?.postMessage({ theme: theme.value }, location.origin);
watch(theme, tellTheme);

function move(step: number) {
  const index = versions.findIndex(({ key }) => key === version.value);
  version.value = versions[(index + step + versions.length) % versions.length]!.key;
}
const hear = ({ data, origin }: MessageEvent) => origin === location.origin && data?.page && (page.value = data.page);
onMounted(() => addEventListener("message", hear));
onUnmounted(() => removeEventListener("message", hear));
</script>

<template>
  <header>
    <button aria-label="The version before" @click="move(-1)">←</button>
    <select v-model="version" aria-label="Version"><option v-for="each in versions" :key="each.key" :value="each.key">{{ each.name }}</option></select>
    <button aria-label="The next version" @click="move(1)">→</button>
    <span class="gap" />
    <button v-for="each in themes" :key="each.key" :aria-pressed="theme === each.key" @click="theme = each.key">{{ each.name }}</button>
    <span class="gap" />
    <button class="size" :aria-pressed="isPhone" @click="isPhone = !isPhone">Phone</button>
  </header>
  <main :class="{ phone: isPhone }"><iframe ref="frame" :key="source" :src="source" title="The version" @load="tellTheme" /></main>
</template>

<style>
html, body, #bar { height: 100%; margin: 0; }
body { background: #000; }
#bar { display: flex; flex-direction: column; }
header { align-items: center; background: #ffe14d; display: flex; flex: none; font: 600 13px/1 system-ui; gap: 4px; padding: 4px 8px; }
header button, header select { background: none; border: 1px solid #0006; border-radius: 4px; color: #000; font: inherit; height: 26px; min-width: 0; padding: 0 8px; }
header button[aria-pressed="true"] { background: #000; color: #ffe14d; }
.gap { width: 8px; }
main { flex: 1; min-height: 0; }
iframe { border: 0; display: block; height: 100%; width: 100%; }
main.phone { display: grid; place-items: center; }
main.phone iframe { border-radius: 24px; height: min(100%, 844px); width: 390px; }
@media (max-width: 700px) { .size, .gap { display: none; } }
</style>
