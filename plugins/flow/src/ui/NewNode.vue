<script setup lang="ts">
/** What `NewNodeTemplate` shows, which is nothing where it is: it tells the list of blocks about the entry, for as long as it is there. */
import { onScopeDispose, useId, watchEffect } from "vue";
import type { NewNodeObject } from "@f1/flow-sdk";
import { newNodes } from "./new-nodes.ts";

const { title, description, category, picture, make } = defineProps<{ title: string; description: string; category: string; picture?: string; make: () => Promise<NewNodeObject> }>();
const key = useId();
watchEffect(() => newNodes.set(key, { key, title, description, category, picture, make }));
onScopeDispose(() => newNodes.delete(key));
</script>

<template><!-- Nothing. --></template>
