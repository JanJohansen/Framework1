<script setup lang="ts">
import { inject, type Ref } from "vue";
import FlowPort from "./FlowPort.vue";
const selected = inject<Ref<boolean>>("selected")!;
</script>
<template>
  <section class="node" :class="{ selected }">
    <!-- Everything inside is the default. A plugin can replace one part, or all of it with the slot "node". -->
    <slot name="node" :selected="selected">
      <header><slot name="title" :selected="selected">Untitled</slot></header>
      <div class="ports"><slot name="inputs"><FlowPort name="on" /></slot><slot name="outputs"><FlowPort name="on" output /></slot></div>
      <main><slot name="body">Default body</slot></main>
      <footer><slot name="footer">Default footer</slot></footer>
    </slot>
  </section>
</template>
