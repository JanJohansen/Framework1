<script setup lang="ts">
/** A switch that shows how something is. A click only asks for the opposite, and the switch moves when it has changed. */
const { isOn } = defineProps<{ isOn: boolean; label: string }>();
const emit = defineEmits<{ ask: [value: boolean] }>();
</script>

<template>
  <input type="checkbox" role="switch" :checked="isOn" :aria-label="label" @click.prevent="emit('ask', !isOn)" />
</template>
