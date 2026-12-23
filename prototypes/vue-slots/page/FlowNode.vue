<script setup lang="ts">
import { inject, type Ref } from "vue";
import { TemplatePart } from "@proto/flow-sdk";
import FlowPort from "./FlowPort.vue";
const selected = inject<Ref<boolean>>("selected")!;
</script>
<template>
  <section class="node" :class="{ selected }">
    <!-- Everything inside is the default. A plugin can replace one part, or all of it with the slot "node". -->
    <slot name="node" :selected="selected">
      <TemplatePart as="header" :content="$slots.title" :selected="selected">Untitled</TemplatePart>
      <div class="ports"><slot name="inputs"><FlowPort name="on" /></slot><slot name="outputs"><FlowPort name="on" output /></slot></div>
      <TemplatePart as="main" :content="$slots.body">Default body</TemplatePart>
      <TemplatePart as="footer" :content="$slots.footer">Default footer</TemplatePart>
    </slot>
  </section>
</template>
