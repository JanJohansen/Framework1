<script setup lang="ts">
/**
 * How an object looks: its header, a card for each port type, and the parts below them. This is what `ObjectTemplate` shows, and a plugin can fill any of
 * its slots. Without slots, it is the generic look.
 */
import { useSlots } from "vue";
import { TemplateSlot } from "@f1/sdk/vue";
import ConfigurationEditor from "./ConfigurationEditor.vue";
import ObjectHeader from "./ObjectHeader.vue";
import ObjectLinks from "./ObjectLinks.vue";
import ObjectPart from "./ObjectPart.vue";
import ObjectPorts from "./ObjectPorts.vue";
import { provideObjectSlots } from "./object-slots.ts";
import OutputPort from "./OutputPort.vue";
import RecordingEditor from "./RecordingEditor.vue";
import UsedBy from "./UsedBy.vue";
import { useShownObject } from "./use-shown-object.ts";
import UserTagEditor from "./UserTagEditor.vue";

const slots = useSlots();
const shown = useShownObject();
provideObjectSlots(slots);
</script>

<template>
  <TemplateSlot :content="slots.object" :data="{ object: shown.object }">
    <TemplateSlot :content="slots.header" :data="{ object: shown.object }">
      <ObjectHeader :object="shown.object" :facts="shown.facts" :errors="shown.errors" @select="shown.select" @show-in-architecture="shown.showInArchitecture" />
    </TemplateSlot>
    <TemplateSlot :content="slots.top" :data="{ object: shown.object }" />
    <ObjectPorts />
    <TemplateSlot :content="slots.links" :data="{ object: shown.object }">
      <ObjectPart v-if="shown.linkGroups.length > 0" title="Links to it" :count="shown.linkGroups.reduce((sum, { ids }) => sum + ids.length, 0)">
        <ObjectLinks :groups="shown.linkGroups" :name-of="shown.nameOf" @select="shown.select" @show-all="shown.showAll" />
      </ObjectPart>
    </TemplateSlot>
    <TemplateSlot :content="slots.subscribers" :data="{ object: shown.object }">
      <ObjectPart v-slot="{ isOpen }" title="Subscribers">
        <UsedBy v-if="isOpen" :id="shown.id" :name-of="shown.nameOf" />
      </ObjectPart>
    </TemplateSlot>
    <TemplateSlot :content="slots.userTags" :data="{ object: shown.object }">
      <ObjectPart v-if="shown.canChange || Object.keys(shown.userTags).length > 0" title="User tags" :count="Object.keys(shown.userTags).length">
        <UserTagEditor :user-tags="shown.userTags" :can-change="shown.canChange" :change="shown.changeUserTags" />
      </ObjectPart>
    </TemplateSlot>
    <TemplateSlot :content="slots.configuration" :data="{ object: shown.object }">
      <ObjectPart v-if="shown.configRows.length > 0" title="Configuration">
        <ConfigurationEditor :rows="shown.configRows" :can-change="shown.canChange" :failures="shown.configurationProblems" @save="shown.saveConfiguration" />
      </ObjectPart>
    </TemplateSlot>
    <TemplateSlot :content="slots.recording" :data="{ object: shown.object }">
      <ObjectPart v-if="shown.canBeRecorded" v-slot="{ isOpen }" title="Recording" :count="Object.keys(shown.recordingChoices).length">
        <RecordingEditor v-if="isOpen" :id="shown.id" :choices="shown.recordingChoices" :label-of="shown.labelOfOutput" :can-change="shown.canChange" />
      </ObjectPart>
    </TemplateSlot>
    <TemplateSlot :content="slots.debug" :data="{ object: shown.object }">
      <ObjectPart v-if="shown.debug.length > 0" v-model:open="shown.isDebugOpen" class="debug" title="Debug">
        <ul class="ports">
          <li v-for="port in shown.debug" :key="`${port.role}-${port.name}`"><OutputPort :port="port" is-debug /></li>
        </ul>
      </ObjectPart>
    </TemplateSlot>
    <TemplateSlot :content="slots.bottom" :data="{ object: shown.object }" />
  </TemplateSlot>
</template>

<style scoped>
.ports {
  list-style: none;
  margin: 0;
  padding: 0;
}
</style>
