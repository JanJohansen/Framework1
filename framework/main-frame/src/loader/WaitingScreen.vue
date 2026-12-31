<script setup lang="ts">
import { ref } from "vue";
import type { EnterAdministratorCode } from "@f1/sdk";
import { appOfPage } from "./app-of-page.ts";

/** `isDisabled` when an administrator has shut this browser out, and `isRefused` when one has refused to let it in. Otherwise it is new. */
const { code, enterAdministratorCode, isDisabled, isRefused } = defineProps<{
  code: string;
  enterAdministratorCode: EnterAdministratorCode;
  isDisabled: boolean;
  isRefused: boolean;
}>();

const entered = ref("");
const problem = ref("");
const isChecking = ref(false);
/** One that is not new normally only has to wait, and then the field would be confusing. */
const asksForCode = ref(!isDisabled && !isRefused);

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
    <p class="app"><img v-if="appOfPage.icon" :src="appOfPage.icon" alt="" />{{ appOfPage.title }}</p>
    <template v-if="isDisabled">
      <h1>This browser is disabled</h1>
      <p>An administrator has disabled it. The page goes on by itself when it is enabled again.</p>
    </template>
    <template v-else-if="isRefused">
      <h1>This browser has been refused</h1>
      <p>An administrator of {{ appOfPage.title }} has refused it, and is not asked again. If that was a mistake, an administrator can let it ask again under Admin.</p>
    </template>
    <template v-else>
      <h1>Waiting for approval</h1>
      <p>This browser has not used {{ appOfPage.title }} before. Its code is</p>
      <p class="code">{{ code }}</p>
      <p>An administrator can approve it under Admin, in a browser that is already approved. This page then goes on by itself.</p>
    </template>
    <button v-if="!asksForCode" type="button" @click="asksForCode = true">Use an administrator code</button>
    <template v-else>
      <p v-if="!isDisabled && !isRefused">If there is no such browser, {{ appOfPage.title }} has written an administrator code in the terminal or the log where it runs.</p>
      <p>{{ isDisabled ? "To enable it" : isRefused ? "To let it in anyway" : "To get another code" }}, run this command on the computer where {{ appOfPage.title }} runs, in its folder:</p>
      <p><code>{{ appOfPage.administratorCodeCommand }}</code></p>
      <form @submit.prevent="send">
        <label for="administrator-code">Enter the administrator code</label>
        <input id="administrator-code" v-model="entered" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" />
        <button class="primary" :disabled="isChecking">{{ isDisabled ? "Enable" : "Approve" }}</button>
        <p v-if="problem" class="error" role="alert">{{ problem }}</p>
      </form>
    </template>
  </main>
</template>

<style scoped>
.waiting {
  font-size: var(--f1-text-large);
  margin: 0 auto;
  max-width: 40rem;
  padding: calc(var(--f1-step) * 4);
}

.app {
  align-items: center;
  display: flex;
  font-size: var(--f1-text-large);
  font-weight: 600;
  gap: calc(var(--f1-step) * 2.5);
}

.app img {
  height: 2.5rem;
  width: 2.5rem;
}

.code {
  font-size: var(--f1-text-number);
  font-variant-numeric: tabular-nums;
  margin: 0;
}

.error {
  color: var(--f1-bad);
  flex-basis: 100%;
}

form {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}

label {
  flex-basis: 100%;
}

input {
  flex: 1;
  min-width: 0;
  text-transform: uppercase;
}

input::placeholder {
  text-transform: none;
}
</style>
