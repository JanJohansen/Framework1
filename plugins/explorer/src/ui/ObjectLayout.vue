<script setup lang="ts">
/**
 * How an object looks: its header, and tabs for what can be controlled, its configuration, what is linked to it, what is known of it, and its debug ports.
 * This is what `ObjectTemplate` shows, and a plugin can fill a slot with something else for a whole tab. Without slots, it is the generic look.
 *
 * In the panel of another plugin, which has tabs of its own, it is either the ports alone, or the rest below each other. The subscribers and the recording
 * are left out there, since they are about F1 and not about what the user does in that plugin.
 */
import { useSlots } from "vue";
import { ConfigurationEditor, isFilled, TabsControl, TemplateSlot } from "@f1/sdk/vue";
import Card from "./building-blocks/Card.vue";
import { chosenTab } from "./chosen-tab.ts";
import DebugPorts from "./DebugPorts.vue";
import ObjectFacts from "./ObjectFacts.vue";
import ObjectHeader from "./ObjectHeader.vue";
import ObjectLinks from "./ObjectLinks.vue";
import ObjectNotices from "./ObjectNotices.vue";
import PortTable from "./PortTable.vue";
import RecordingEditor from "./RecordingEditor.vue";
import UsedBy from "./UsedBy.vue";
import UserTagEditor from "./UserTagEditor.vue";
import { useShownObject } from "./use-shown-object.ts";

const slots = useSlots();
const shown = useShownObject();

const isWhole = shown.part === undefined;
const names = { control: "Control", configuration: "Configuration", links: "Links", about: "About", debug: "Debug" } as const;
type Tab = keyof typeof names;

/** Whether the object has anything for the tab. */
const hasContent: Readonly<Record<Tab, () => boolean>> = {
  control: () => shown.inputs.length + shown.outputs.length + shown.calls.length + shown.events.length > 0,
  configuration: () => shown.hasConfiguration || (isWhole && shown.canBeRecorded),
  links: () => isWhole || shown.linkGroups.length > 0,
  about: () => true,
  debug: () => shown.debug.length > 0,
};
const data = () => ({ object: shown.object });
/** Called while it is drawn, since only then is it known what a plugin has put in the slots. A slot that is filled with nothing removes the tab. */
function tabs() {
  const isShown = (tab: Tab) => (slots[tab] ? isFilled(slots[tab], data()) : hasContent[tab]());
  const isInPart = (tab: Tab) => shown.part === undefined || (shown.part === "control") === (tab === "control");
  // Below each other, what it is comes before what leads to it.
  const inOrder: Tab[] = shown.part === undefined ? (Object.keys(names) as Tab[]) : ["control", "about", "links", "configuration", "debug"];
  return inOrder.filter((tab) => isInPart(tab) && isShown(tab));
}
/** The user has chosen a tab that this object may not have. */
const openOf = (all: readonly Tab[]) => (shown.part !== undefined ? all : all.filter((tab) => tab === (all.includes(chosenTab.value as Tab) ? chosenTab.value : all[0])));
</script>

<template>
  <ObjectHeader v-if="shown.part === undefined" />
  <ObjectNotices v-if="shown.part !== 'about'" />
  <template v-for="all in [tabs()]" :key="0">
    <TabsControl v-if="shown.part === undefined" :label="`Parts of ${shown.object.name ?? shown.id}`" :tabs="all.map((tab) => ({ value: tab, name: names[tab] }))" :model-value="openOf(all)[0]" @update:model-value="(tab: string) => (chosenTab = tab)" />
    <p v-if="all.length === 0">It has no ports.</p>
    <div v-for="tab in openOf(all)" :key="tab" class="part" role="tabpanel" :aria-label="names[tab]">
      <TemplateSlot :content="slots[tab]" :data="data()">
        <PortTable v-if="tab === 'control'" />
        <template v-else-if="tab === 'configuration'">
          <Card v-if="shown.hasConfiguration" title="Configuration"><ConfigurationEditor :object="shown.id" /></Card>
          <Card v-if="isWhole && shown.canBeRecorded" title="Recording">
            <RecordingEditor :id="shown.id" :choices="shown.recordingChoices" :label-of="shown.labelOfOutput" :can-change="shown.canChange" />
          </Card>
        </template>
        <template v-else-if="tab === 'links'">
          <Card v-if="shown.linkGroups.length > 0" title="Links to it" :count="shown.linkGroups.reduce((sum, { ids }) => sum + ids.length, 0)">
            <ObjectLinks :groups="shown.linkGroups" :name-of="shown.nameOf" @select="shown.select" @show-all="shown.showAll" />
          </Card>
          <Card v-if="isWhole" title="Subscribers"><UsedBy :id="shown.id" :name-of="shown.nameOf" /></Card>
        </template>
        <template v-else-if="tab === 'about'">
          <Card title="Facts" spaced><ObjectFacts /></Card>
          <Card v-if="shown.canChange || Object.keys(shown.userTags).length > 0" title="User tags">
            <UserTagEditor :user-tags="shown.userTags" :can-change="shown.canChange" :change="shown.changeUserTags" />
          </Card>
        </template>
        <Card v-else title="Debug"><DebugPorts /></Card>
      </TemplateSlot>
    </div>
  </template>
</template>

<style scoped>
.part {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
}

p {
  color: var(--f1-quiet);
  margin: 0;
}
</style>
