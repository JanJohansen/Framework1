<script setup lang="ts">defineProps<{ name: string; output?: boolean }>();</script>
<template><span class="port" :data-port="name">{{ output ? `${name} ◆` : `● ${name}` }}</span></template>
