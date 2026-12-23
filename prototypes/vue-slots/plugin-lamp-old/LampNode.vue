<script setup lang="ts">
import { ref } from "vue";
import { NodeTemplate } from "@proto/flow-sdk";
defineProps<{ object: any }>();
const clicks = ref(0);
</script>
<template>
  <NodeTemplate>
    <template #title="{ selected }">Lamp: {{ object.name }}<b v-if="selected"> (selected)</b>, {{ clicks }} clicks</template>
    <template #body>
      <button class="lamp-button" @click="clicks++">{{ object.on ? "On" : "Off" }}</button>
    </template>
    <template v-if="clicks > 1" #footer>Clicked more than once</template>
  </NodeTemplate>
</template>
