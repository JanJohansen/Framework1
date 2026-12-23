<script setup lang="ts">
import FlowEditor from "./FlowEditor.vue";
import FlowNode from "./FlowNode.vue";
import OtherFlowNode from "./OtherFlowNode.vue";
import PropertyEditorPlugin from "./PropertyEditorPlugin.vue";
defineProps<{ lamp: any; meter: any; view: any; oldPlugin: any; newPlugin: any }>();
</script>
<template>
  <h2>Flow editor</h2>
  <FlowEditor :look="FlowNode" :selected="view.selected">
    <div id="flow"><component :is="oldPlugin.LampNode" :object="lamp" /><component :is="newPlugin.MeterNode" :object="meter" /><component :is="oldPlugin.BigButtonNode" :object="lamp" /></div>
  </FlowEditor>
  <h2>Another flow editor, same plugins</h2>
  <FlowEditor :look="OtherFlowNode" :selected="false"><div id="other"><component :is="oldPlugin.LampNode" :object="lamp" /></div></FlowEditor>
  <PropertyEditorPlugin>
    <h2>Property editor, one field replaced</h2>
    <div id="editor"><component :is="oldPlugin.LampObject" :object="lamp" /></div>
    <h2>Property editor, layout decided by the lamp plugin</h2>
    <div id="layout"><component :is="oldPlugin.LampObjectOwnLayout" :object="lamp" /></div>
  </PropertyEditorPlugin>
  <h2>No flow editor installed</h2>
  <div id="missing"><component :is="oldPlugin.LampNode" :object="lamp" /></div>
</template>
