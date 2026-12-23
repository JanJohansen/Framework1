<!--
Not a test that runs. `bun run check` fails if one of the lines marked with `@vue-expect-error` is accepted, or if another
one is refused. It shows that the editor knows the properties and slots of a template.
-->
<script setup lang="ts">
import { ref } from "vue";
import { defineTemplate, NavigationTemplate, StatusTemplate, TemplateSlot, ToolTemplate, ViewTemplate } from "@f1/sdk/vue";

const NodeTemplate = defineTemplate<{ title?: string; isWide?: boolean }, { heading: { selected: boolean }; default: {} }>("flow.node@1");
const rightOpen = ref(false);
const expectText = (text: string) => text;
</script>

<template>
  <NavigationTemplate title="Lamps">
    <template #icon>*</template>
    <template #badge>3</template>
  </NavigationTemplate>
  <ViewTemplate title="Lamps">A list</ViewTemplate>
  <ViewTemplate v-model:right-open="rightOpen" title="Lamps" left-title="Rooms" edge-to-edge>
    <template #left>Rooms</template>
    <template #toolbar>Buttons</template>
    A list
    <template v-if="rightOpen" #right>Details</template>
    <template #footer>All rooms</template>
  </ViewTemplate>
  <StatusTemplate>4 lamps on</StatusTemplate>
  <ToolTemplate title="Search">
    <template #icon>?</template>
    <template #default="{ close }"><button @click="close">Close</button></template>
  </ToolTemplate>
  <NodeTemplate is-wide>
    <template #heading="{ selected }">{{ selected ? "Selected" : "" }}</template>
    Body
  </NodeTemplate>
  <TemplateSlot as="header" class="title" :content="$slots.title" :data="{ selected: true }">Default</TemplateSlot>

  <!-- @vue-expect-error: the title is missing -->
  <NavigationTemplate />
  <!-- @vue-expect-error: the title is a text -->
  <ViewTemplate :title="5">A list</ViewTemplate>
  <!-- @vue-expect-error: the title is missing -->
  <ToolTemplate>Search</ToolTemplate>
  <!-- @vue-expect-error: it is open or not -->
  <ViewTemplate title="Lamps" :right-open="5">A list</ViewTemplate>
  <NavigationTemplate title="Lamps">
    <!-- @vue-expect-error: there is no such slot -->
    <template #bagde>3</template>
  </NavigationTemplate>
  <NodeTemplate>
    <template #heading="{ selected }">
      <!-- @vue-expect-error: it is true or false -->
      {{ expectText(selected) }}
    </template>
  </NodeTemplate>
</template>
