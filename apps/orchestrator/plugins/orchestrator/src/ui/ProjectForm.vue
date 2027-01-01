<script setup lang="ts">
/** The form of a project, or of a new one. */
import { computed, ref, watch } from "vue";
import { ProgressText, tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import { useAction } from "./use-action.ts";
import { keyOf } from "./use-agents.ts";
import type { ShownProject } from "./use-projects.ts";

/** `project` is missing for a new one. */
const { project } = defineProps<{ project?: ShownProject }>();
const f1 = useF1();
const changePath = useViewPath();
const { isBusy, problem, run } = useAction();

const savedNow = () => ({ name: project?.name ?? "", folder: project?.folder ?? "", commands: project?.allowedCommands.join("\n") ?? "", ownFolders: project?.ownFolders ?? true, newFolderCommand: project?.newFolderCommand ?? "" });
const given = ref(savedNow());
/** What the form had when it was opened or last saved. */
const before = ref(JSON.stringify(given.value));
const isChanged = computed(() => JSON.stringify(given.value) !== before.value);
// When somebody else saves it, or "Always allow this" is chosen. What is being written here is not thrown away.
watch(() => JSON.stringify(savedNow()), (now) => {
  if (isChanged.value) return;
  given.value = savedNow();
  before.value = now;
});
tellEditing(() => isChanged.value);

/** What is in the folder and not in Git, which a person must have seen before F1 puts it there. */
interface NotInGit {
  readonly files: readonly string[];
  readonly count: number;
  readonly agreed: string;
}
const notInGit = ref<NotInGit>();
watch(() => given.value.folder, () => (notInGit.value = undefined));

async function make(name: string, folder: string) {
  const seen = notInGit.value;
  const now = (await f1.call("orchestrator/projects:calls.look", { folder })) as NotInGit;
  if (now.count > 0 && now.agreed !== seen?.agreed) {
    notInGit.value = now;
    return false;
  }
  changePath(`configuration/${keyOf((await f1.call("orchestrator/projects:calls.create", { name, folder, ...(now.count > 0 && { files: now.agreed }) })) as string)}`);
  return true;
}

async function save() {
  const { name, folder, commands, ownFolders, newFolderCommand } = given.value;
  await run(async () => {
    if (project) await f1.call(`${project.id}:calls.save`, { name, allowedCommands: commands.split("\n"), ownFolders, newFolderCommand });
    else if (!(await make(name, folder))) return;
    before.value = JSON.stringify(given.value);
  });
}
const remove = () => run(async () => {
  await f1.call(`${project!.id}:calls.remove`);
  changePath("configuration");
});
</script>

<template>
  <section class="card form" :aria-label="project?.name ?? 'New project'">
    <h2 class="card-heading"><slot name="before" />{{ project?.name ?? "New project" }}</h2>
    <form @submit.prevent="save">
      <label v-if="!project">Folder<input v-model="given.folder" required spellcheck="false" placeholder="C:\Projects\word-counter" /><small>On the computer of F1. A folder that is not there yet is made, and one without a Git repo gets one. For one that you have, use a copy of its own, and not the one that you work in.</small></label>
      <label>Name<input v-model="given.name" :required="project !== undefined" maxlength="80" :placeholder="project ? '' : 'That of the folder'" /></label>
      <template v-if="project">
        <p>It is in <code>{{ project.folder }}</code>, and approved tasks are merged into the branch <code>{{ project.branch }}</code>. Nothing is sent anywhere.</p>
        <label>Commands that agents run without asking, one on each line<textarea v-model="given.commands" class="commands" rows="4" spellcheck="false" placeholder="bun run test" /><small>Such a command runs what an agent has just written, before anybody has seen it.</small></label>
        <label class="check"><input v-model="given.ownFolders" type="checkbox" />Each task has a folder of its own<small>A Git worktree beside the project. Without it, all tasks share the folder of the project, and only one is worked on at a time.</small></label>
        <label v-if="given.ownFolders">Command for each new folder<input v-model="given.newFolderCommand" class="commands" maxlength="1000" spellcheck="false" placeholder="bun install" /><small>F1 runs it before the agent begins, for what is not in Git, such as packages. What it makes must be in <code>.gitignore</code>, since everything else in the folder is put in Git with the work of the agent.</small></label>
      </template>
      <div v-if="notInGit" class="not-in-git">
        <p>{{ notInGit.count === 1 ? "This file is" : `These ${notInGit.count} files are` }} not in Git yet. Agents only get what is in Git. Check for files that must not be committed, such as passwords, or folders with packages. List those in <code>.gitignore</code>, or remove them.</p>
        <ul class="files"><li v-for="file of notInGit.files" :key="file"><code>{{ file }}</code></li><li v-if="notInGit.count > notInGit.files.length">and {{ notInGit.count - notInGit.files.length }} more</li></ul>
      </div>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div class="buttons">
        <ProgressText v-if="isBusy" :text="project ? 'Saving' : 'Creating'" />
        <button class="primary" :disabled="isBusy || !isChanged">{{ project ? "Save" : notInGit ? "Add them to Git, and create the project" : "Create project" }}</button>
        <button v-if="project" type="button" class="danger" title="The folder stays as it is" :disabled="isBusy" @click="remove">Remove</button>
      </div>
    </form>
  </section>
</template>

<style scoped src="./form.css"></style>
<style scoped>
.files {
  max-height: 16rem;
  overflow: auto;
  overflow-wrap: anywhere;
}
</style>
