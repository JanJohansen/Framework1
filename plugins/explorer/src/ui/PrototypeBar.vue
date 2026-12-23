<script setup lang="ts">
// PROTOTYPE. Not a part of the design.
import { isLarge } from "./made-up.ts";
</script>

<template><div class="prototype-bar" data-own-look>Prototype <label><input v-model="isLarge" type="checkbox" /> 24 programs</label></div></template>

<style scoped>
.prototype-bar { align-items: center; background: #ffd34d; border-radius: 2rem; bottom: 0.1rem; box-shadow: 0 2px 12px #0008; color: #111; display: flex; font-size: 0.8rem; gap: 0.8rem; left: 50%; padding: 0.3rem 0.9rem; position: fixed; transform: translateX(-50%); white-space: nowrap; z-index: 10; }
label { align-items: center; display: flex; gap: 0.3rem; }
@media (max-width: 700px) { .prototype-bar { bottom: 4.6rem; } }
</style>
