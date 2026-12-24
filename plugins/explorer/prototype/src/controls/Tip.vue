<script setup lang="ts">
/** A name with its description, which is shown when the mouse is on it, when it has the focus, and when it is tapped. */
import { useId } from "vue";
defineProps<{ text?: string }>();
const id = useId();
</script>
<template>
  <span v-if="text" class="tip" tabindex="0" :aria-describedby="id"><slot /><span :id="id" role="tooltip" class="tooltip">{{ text }}</span></span>
  <span v-else><slot /></span>
</template>
