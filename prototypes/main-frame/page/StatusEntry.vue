<script setup lang="ts">
defineProps<{ plugin: string }>();
</script>
<template><span :data-plugin="plugin"><slot /></span></template>
