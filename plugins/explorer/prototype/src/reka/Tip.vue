<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from "reka-ui";
defineProps<{ text?: string }>();
</script>
<template>
  <TooltipProvider v-if="text" :delay-duration="250">
    <TooltipRoot>
      <TooltipTrigger as="span" class="tip"><slot /></TooltipTrigger>
      <TooltipPortal><TooltipContent class="tooltip" :side-offset="6">{{ text }}</TooltipContent></TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
  <span v-else class="tip"><slot /></span>
</template>
