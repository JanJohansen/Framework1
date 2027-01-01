<script setup lang="ts">
/** How a speaker group looks in the Explorer and beside a flow: its members are chosen among the browsers. */
import { ref } from "vue";
import { Card, ObjectTemplate, PortTable } from "@f1/explorer-sdk";
import GroupMembers from "./GroupMembers.vue";
import { problemOf, useAudio } from "./use-audio.ts";

const { id } = defineProps<{ id: string }>();
const audio = useAudio();
const { groups, browsers, canChange } = audio;
const problem = ref<string>();

async function change(members: string[]) {
  problem.value = undefined;
  try {
    await audio.call(id, "change", { members });
  } catch (error) {
    problem.value = problemOf(error);
  }
}
</script>

<template>
  <ObjectTemplate>
    <template #control>
      <Card title="Browsers" spaced>
        <GroupMembers v-for="group in groups.filter((each) => each.id === id)" :key="group.id" :group="group" :browsers="browsers" :can-change="canChange" @change="change" />
        <p v-if="problem" role="alert">{{ problem }}</p>
      </Card>
      <PortTable :ports="['audio', 'announcement', 'alarm', 'announcementVolume', 'isPlaying', 'error']" />
    </template>
  </ObjectTemplate>
</template>

<style scoped>
p {
  margin: calc(var(--f1-step) * 2) 0 0;
}
</style>
