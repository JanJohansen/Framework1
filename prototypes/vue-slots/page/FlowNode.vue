<script setup lang="ts">
import { inject, type Ref } from "vue";
const selected = inject<Ref<boolean>>("selected")!;
</script>
<template>
  <section class="node" :class="{ selected }">
    <header><slot name="title" :selected="selected">Untitled</slot></header>
    <main><slot name="body">Default body</slot></main>
    <footer><slot name="footer">Default footer</slot></footer>
  </section>
</template>
