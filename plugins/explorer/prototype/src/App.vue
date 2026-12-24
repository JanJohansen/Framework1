<script setup lang="ts">
import { computed, ref, watchEffect } from "vue";
import Bar from "./Bar.vue";
import ObjectList from "./ObjectList.vue";
import ObjectPage from "./ObjectPage.vue";
import { objects } from "./data.ts";
import { settings } from "./settings.ts";

const selected = ref("home-assistant/device/reading-lamp");
/** On a phone, either the list or the object is shown. */
const isOpen = ref(false);
const object = computed(() => objects.find(({ id }) => id === selected.value)!);
function select(id: string) {
  selected.value = id;
  isOpen.value = true;
  document.querySelector("main")?.scrollTo(0, 0);
}
watchEffect(() => { document.documentElement.dataset.theme = settings.colours; });
</script>

<template>
  <div class="frame" :class="{ open: isOpen }">
    <nav aria-label="Views"><b>F1</b><a class="here">Explorer</a><a>Admin</a></nav>
    <ObjectList :selected="selected" @select="select" />
    <main><ObjectPage :key="object.id" :object="object" @select="select" @back="isOpen = false" /></main>
  </div>
  <Bar />
</template>
