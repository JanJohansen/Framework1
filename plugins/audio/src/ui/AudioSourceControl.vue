<script setup lang="ts">
/** The control for what a player plays: either a file, from a list of the sounds and the music, or a URL. The option `folder` of the value type is that of the player, and the list then has only the files in it. It is used wherever one is chosen, such as beside a flow. */
import { computed, ref, watch } from "vue";
import { isUrl } from "../types/index.ts";
import { noSource, sourceText } from "./source-text.ts";
import { useSources } from "./use-sources.ts";

const { modelValue = "", valueType } = defineProps<{ id?: string; label: string; modelValue?: string; disabled?: boolean; valueType?: unknown }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const { groups, isLoaded } = useSources(() => String((valueType as { folder?: unknown } | null | undefined)?.folder ?? ""));

/** What the user has chosen here. The value stays as it is until there is another one to play. */
const wantsUrl = ref(isUrl(modelValue));
watch(() => modelValue, (now) => now !== "" && (wantsUrl.value = isUrl(now)));
const file = computed(() => (isUrl(modelValue) ? "" : modelValue));
/** One that has been removed is still what is chosen, until another is. */
const isGone = computed(() => file.value !== "" && !groups.value.some(({ sources }) => sources.includes(file.value)));
const valueOf = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;
</script>

<template>
  <span class="source">
    <select :id="id" :aria-label="`${label}, file or URL`" :value="wantsUrl ? 'url' : 'file'" :disabled="disabled" @change="wantsUrl = valueOf($event) === 'url'">
      <option value="file">File</option>
      <option value="url">URL</option>
    </select>
    <input v-if="wantsUrl" type="url" placeholder="https://" :aria-label="label" :value="isUrl(modelValue) ? modelValue : ''" :disabled="disabled" @change="emit('update:modelValue', valueOf($event).trim())" />
    <select v-else class="file" :aria-label="label" :value="file" :disabled="disabled" @change="emit('update:modelValue', valueOf($event))">
      <option value="">{{ noSource }}</option>
      <option v-if="isGone" :value="file">{{ sourceText(file) }}{{ isLoaded ? ", which is gone" : "" }}</option>
      <optgroup v-for="{ title, sources } in groups" :key="title" :label="title">
        <option v-for="source in sources" :key="source" :value="source">{{ sourceText(source) }}</option>
      </optgroup>
    </select>
  </span>
</template>

<style scoped>
.source {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  max-width: 100%;
  min-width: 0;
}

input,
.file {
  flex: 1 1 10rem;
  max-width: 100%;
  min-width: 0;
}
</style>
