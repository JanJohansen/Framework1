<!--
Not a test that runs. `bun run check` fails if one of the lines marked with `@vue-expect-error` is accepted, or if another
one is refused. It shows that the editor knows the properties and slots of a template.
-->
<script setup lang="ts">
import { ref } from "vue";
import { ChoiceControl, defineTemplate, FittingText, Icon, IconButton, SeveritySign, NavigationTemplate, ProblemText, ProgressText, SliderControl, StatusTemplate, SwitchControl, TabsControl, TemplateSlot, ToolTemplate, TreeControl, ValueControl, type TreeActions, ViewTemplate } from "@f1/sdk/vue";

const NodeTemplate = defineTemplate<{ title?: string; isWide?: boolean }, { heading: { selected: boolean }; default: {} }>("flow.node@1");
const rightOpen = ref(false);
const isOn = ref<boolean>();
const level = ref(5);
declare const actions: TreeActions;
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
  <SwitchControl v-model="isOn" label="Pump" disabled />
  <SliderControl v-model="level" label="Level" :min="0" :max="10" unit="%" />
  <ChoiceControl label="Mode" :choices="[{ value: 'eco', name: 'Low' }]" @update:model-value="(mode) => mode.length" />
  <ValueControl label="On" value-type="boolean@1" />

  <Icon name="rename" />
  <IconButton icon="remove" label="Remove" is-danger @click="isOn = false" />
  <SeveritySign severity="warning" label="Look at it" />
  <ProblemText title="It does not answer" text="The bridge is off" />
  <FittingText text="21.5" unit="°C" />
  <ProgressText text="Generating" />
  <ProgressText text="Copying" :done="3" :all="10" />
  <!-- @vue-expect-error: there is no such icon -->
  <Icon name="banana" />
  <!-- @vue-expect-error: a button without a text needs a label -->
  <IconButton icon="remove" />

  <TabsControl label="Parts" :tabs="[{ value: 'control', name: 'Control' }]" model-value="control" @update:model-value="expectText">Ports</TabsControl>

  <TreeControl label="Flows" leaf="flow" :entries="[{ key: 'h1', name: 'Home', items: [{ key: 'flow/lights', name: 'Lights' }] }]" :actions="actions" remove-question="Remove it?" empty-text="None yet" @open="expectText">
    <template #mark="{ key }">{{ key.length }}</template>
    <template #menu="{ isFolder, open }"><button v-if="isFolder" @click="open">Open</button></template>
  </TreeControl>
  <!-- @vue-expect-error: an entry needs a name -->
  <TreeControl label="Flows" leaf="flow" :entries="[{ key: 'h1' }]" :actions="actions" remove-question="Remove it?" empty-text="None yet" />

  <!-- @vue-expect-error: the label is missing -->
  <SwitchControl v-model="isOn" />
  <!-- @vue-expect-error: a tab needs a name -->
  <TabsControl label="Parts" :tabs="[{ value: 'control' }]" />
  <!-- @vue-expect-error: a number is not on or off -->
  <SwitchControl v-model="level" label="Pump" />
  <!-- @vue-expect-error: a slider needs a highest value -->
  <SliderControl v-model="level" label="Level" :min="0" />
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
