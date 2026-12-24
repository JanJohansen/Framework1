<script setup lang="ts">
defineProps<{ text?: string }>();
</script>
<template>
  <span class="tip" :title="text"><slot /></span>
</template>
