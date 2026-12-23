<script setup lang="ts">
import { ref } from "vue";
import type { EnterAdministratorCode } from "@f1/sdk";

const { code, enterAdministratorCode } = defineProps<{ code: string; enterAdministratorCode: EnterAdministratorCode }>();

const entered = ref("");
const problem = ref("");
const isChecking = ref(false);

/** When the code is right, the page replaces this screen by itself. */
async function send() {
  problem.value = "";
  isChecking.value = true;
  try {
    await enterAdministratorCode(entered.value);
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  } finally {
    isChecking.value = false;
  }
}
</script>

<template>
  <main class="waiting">
    <h1>Waiting for approval</h1>
    <p>This browser has not used Framework1 before. Its code is</p>
    <p class="code">{{ code }}</p>
    <p>To approve it, run this command on the computer where Framework1 runs, in the folder of Framework1:</p>
    <p><code>bun run administrator-code</code></p>
    <form @submit.prevent="send">
      <label for="administrator-code">Enter the administrator code that it prints</label>
      <input id="administrator-code" v-model="entered" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" />
      <button :disabled="isChecking">Approve</button>
      <p v-if="problem" class="error" role="alert">{{ problem }}</p>
    </form>
  </main>
</template>
