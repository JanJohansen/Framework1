<script setup lang="ts">
/** The form for a new model provider. Its key is set afterwards, where the other settings are. */
import { ref } from "vue";
import { ProgressText, tellEditing, useF1 } from "@f1/sdk/vue";
import { proxyId } from "@f1/model-providers-sdk/connection";
import { useAsking } from "./use-providers.ts";

const emit = defineEmits<{ made: [key: string] }>();
const f1 = useF1();
const { isBusy, problem, ask } = useAsking();

/** With the addresses that they have when nobody has changed them. */
const programs = [
  { name: "Unsloth", address: "http://127.0.0.1:8888/v1" },
  { name: "LM Studio", address: "http://127.0.0.1:1234/v1" },
  { name: "Ollama", address: "http://127.0.0.1:11434/v1" },
] as const;
const name = ref("");
const address = ref("");
let isMade = false;
tellEditing(() => !isMade && (name.value !== "" || address.value !== ""));

function choose(program: (typeof programs)[number]) {
  ({ name: name.value, address: address.value } = program);
}
const create = () => ask(async () => {
  const id = (await f1.call(`${proxyId}:calls.create`, { name: name.value, address: address.value })) as string;
  isMade = true;
  emit("made", id.slice(id.indexOf("/") + 1));
});
</script>

<template>
  <section class="card" aria-label="New model provider">
    <h2 class="card-heading">New model provider</h2>
    <form @submit.prevent="create">
      <div class="programs" role="group" aria-label="Fill in for"><button v-for="each in programs" :key="each.name" type="button" :aria-pressed="address === each.address" @click="choose(each)">{{ each.name }}</button></div>
      <label>Name<input v-model="name" required maxlength="200" placeholder="Unsloth" /></label>
      <label>Address<input v-model="address" required spellcheck="false" placeholder="http://127.0.0.1:8888/v1" /><small>That of a program or a service with the interface of OpenAI. It ends with /v1. 127.0.0.1 is the computer of F1.</small></label>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div class="buttons"><button class="primary" :disabled="isBusy">Create model provider</button><ProgressText v-if="isBusy" text="Connecting" /></div>
      <small>The key is set afterwards.</small>
    </form>
  </section>
</template>

<style scoped>
form { display: grid; gap: calc(var(--f1-step) * 3); max-width: 44rem; padding: calc(var(--f1-step) * 4); }
label { display: grid; gap: var(--f1-step); }
small { color: var(--f1-quiet); font-size: var(--f1-text-small); }
p { margin: 0; }
.programs, .buttons { align-items: center; display: flex; flex-wrap: wrap; gap: calc(var(--f1-step) * 1.5); }
</style>
