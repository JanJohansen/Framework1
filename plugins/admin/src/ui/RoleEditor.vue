<script setup lang="ts">
/** The rules of one role. Each change is sent at once, and holds at once for the clients that have the role. */
import { computed, reactive, ref } from "vue";
import type { AccessLevel } from "@f1/sdk";
import { IconButton, SwitchControl, useF1 } from "@f1/sdk/vue";
import { levelChoices, ruleFrom, subjectOf, subjectsOf, withoutRule, withRule, type AnyRule, type RuleList, type ShownRole } from "./roles.ts";

const { role, count, canChange } = defineProps<{ role: ShownRole; /** How many clients have it. */ count: number; canChange: boolean }>();
defineEmits<{ copy: []; rename: []; remove: [] }>();
const f1 = useF1();
const objects = f1.subscribe({ online: [true, false] });
const subjects = computed(() => subjectsOf(Object.values(objects.data)));
const isOpen = computed(() => canChange && role.canBeEdited);

const lists: readonly { readonly list: RuleList; readonly title: string; readonly about: string; readonly subject: string; readonly example: string }[] = [
  { list: "objectRules", title: "Single objects", about: "They decide before all other rules", subject: "ID of the object", example: "hue/lamp-3" },
  { list: "typeRules", title: "Object types", about: "Each holds for all versions of the type", subject: "Object type", example: "flow.flow" },
  { list: "tagRules", title: "Tags", about: "Without a value, a rule holds for all values of the tag", subject: "Tag", example: "room" },
];
const problem = ref("");
async function change(rules: object) {
  problem.value = "";
  try {
    await f1.call(`${role.id}:calls.change`, rules as Record<string, unknown>);
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
}
const rulesOf = (list: RuleList) => role.rules[list] as readonly AnyRule[];
const nameOf = (id: string) => subjects.value.objects.find((object) => object.id === id)?.name;
const textOf = (rule: AnyRule) => ("object" in rule ? rule.object : "type" in rule ? rule.type : rule.value === undefined ? rule.tag : `${rule.tag} = ${rule.value}`);

const empty = () => ({ subject: "", value: "", level: "use" as AccessLevel });
const added = reactive<Record<RuleList, ReturnType<typeof empty>>>({ typeRules: empty(), tagRules: empty(), objectRules: empty() });
async function add(list: RuleList) {
  const rule = ruleFrom(list, added[list], added[list].level);
  if (!rule) return;
  await change({ [list]: withRule(rulesOf(list), rule) });
  if (problem.value === "") added[list] = empty();
}
const levelIn = (event: Event) => (event.target as HTMLSelectElement).value as AccessLevel;
const choicesFor = (list: RuleList) =>
  list === "typeRules" ? subjects.value.types.map((value) => ({ value, label: undefined })) : list === "tagRules" ? [...subjects.value.tags.keys()].map((value) => ({ value, label: undefined })) : subjects.value.objects.map(({ id, name }) => ({ value: id, label: name }));
/** Only for the field that somebody writes in, since there can be thousands of objects. */
const focused = ref<RuleList>();
const valuesOfTag = computed(() => subjects.value.tags.get(added.tagRules.subject.trim()) ?? []);
</script>

<template>
  <section class="card" :aria-label="`The role ${role.name}`">
    <header>
      <div>
        <h2>{{ role.name }}</h2>
        <small v-if="role.description">{{ role.description }}</small>
      </div>
      <div class="buttons">
        <IconButton v-if="role.canBeEdited" icon="rename" title="Rename" :label="`Rename the role ${role.name}`" :disabled="!canChange" @click="$emit('rename')" />
        <IconButton icon="copy" title="Copy" :label="`Copy the role ${role.name}`" :disabled="!canChange" @click="$emit('copy')" />
        <IconButton v-if="!role.isBuiltIn" icon="remove" :title="count > 0 ? 'Clients have this role, so it cannot be removed' : 'Remove'" is-danger :label="`Remove the role ${role.name}`" :disabled="!canChange || count > 0" @click="$emit('remove')" />
      </div>
    </header>
    <p v-if="!role.canBeEdited">It may do everything, and cannot be changed, so that nobody is locked out.</p>
    <template v-else>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <div class="row">
        <div><strong>Base level</strong><small>For everything that no rule mentions</small></div>
        <select aria-label="Base level" :value="role.rules.baseLevel" :disabled="!isOpen" @change="change({ baseLevel: levelIn($event) })">
          <option v-for="level in levelChoices" :key="level.value" :value="level.value" :title="level.description">{{ level.name }}</option>
        </select>
      </div>
      <div class="row">
        <div><strong>Follows links</strong><small>Using an object then also needs Use on everything that links lead to from it</small></div>
        <SwitchControl :model-value="role.rules.followsLinks" label="Follows links" :disabled="!isOpen" @update:model-value="(value) => change({ followsLinks: value })" />
      </div>
      <section v-for="{ list, title, about, subject, example } in lists" :key="list" :aria-label="title">
        <h3>{{ title }}</h3>
        <small>{{ about }}</small>
        <ul>
          <li v-for="rule in rulesOf(list)" :key="subjectOf(rule)">
            <span class="subject">{{ textOf(rule) }}<small v-if="'object' in rule && nameOf(rule.object)" class="name">{{ nameOf(rule.object) }}</small></span>
            <select :aria-label="`Level for ${textOf(rule)}`" :value="rule.level" :disabled="!isOpen" @change="change({ [list]: withRule(rulesOf(list), { ...rule, level: levelIn($event) }) })">
              <option v-for="level in levelChoices" :key="level.value" :value="level.value" :title="level.description">{{ level.name }}</option>
            </select>
            <IconButton icon="remove" title="Remove" :label="`Remove the rule for ${textOf(rule)}`" :disabled="!isOpen" @click="change({ [list]: withoutRule(rulesOf(list), rule) })" />
          </li>
        </ul>
        <form v-if="isOpen" @submit.prevent="add(list)">
          <input v-model="added[list].subject" :aria-label="subject" :placeholder="`${subject}, such as ${example}`" :list="`${list}-choices`" autocomplete="off" spellcheck="false" @focus="focused = list" />
          <datalist :id="`${list}-choices`"><template v-if="focused === list"><option v-for="choice in choicesFor(list)" :key="choice.value" :value="choice.value" :label="choice.label" /></template></datalist>
          <template v-if="list === 'tagRules'">
            <input v-model="added.tagRules.value" aria-label="Value of the tag" placeholder="Any value" list="tag-values" autocomplete="off" spellcheck="false" />
            <datalist id="tag-values"><option v-for="value in valuesOfTag" :key="value" :value="value" /></datalist>
          </template>
          <select v-model="added[list].level" :aria-label="`Level of the new rule for ${title.toLowerCase()}`">
            <option v-for="level in levelChoices" :key="level.value" :value="level.value" :title="level.description">{{ level.name }}</option>
          </select>
          <button type="submit" :disabled="added[list].subject.trim() === ''">Add rule</button>
        </form>
      </section>
      <section aria-label="The access levels">
        <h3>The access levels</h3>
        <small>Each includes those before it. When several rules for types and tags match an object, the lowest level decides.</small>
        <dl>
          <template v-for="level in levelChoices" :key="level.value"><dt>{{ level.name }}</dt><dd>{{ level.description }}</dd></template>
        </dl>
      </section>
      <p v-if="role.isBuiltIn"><small>{{ role.isEdited ? "You have changed this role, so a new version of F1 does not change it." : "You have not changed this role, so its rules follow the version of F1." }}</small></p>
    </template>
  </section>
</template>

<style scoped>
.card {
  display: grid;
  gap: calc(var(--f1-step) * 5);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 4);
}

header,
.row {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 4);
  justify-content: space-between;
}

.row {
  --f1-switch-text: none;
}

.row strong,
.row small {
  display: block;
}

h2,
h3,
p,
ul,
dl,
dd {
  margin: 0;
}

h2 {
  font-size: var(--f1-text-large);
}

h3 {
  font-size: inherit;
}

small {
  color: var(--f1-quiet);
}

ul {
  list-style: none;
  padding: 0;
}

li {
  align-items: center;
  border-bottom: 1px solid var(--f1-line);
  display: flex;
  gap: calc(var(--f1-step) * 3);
  padding-block: calc(var(--f1-step) * 1.5);
}

.subject .name {
  margin-left: calc(var(--f1-step) * 2);
}

.subject {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.buttons {
  display: flex;
}

form {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  margin-top: calc(var(--f1-step) * 2);
}

form input {
  flex: 1 1 11rem;
  min-width: 0;
}

dl {
  column-gap: calc(var(--f1-step) * 4);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  margin-top: calc(var(--f1-step) * 2);
}

dd {
  color: var(--f1-quiet);
}

.problem {
  color: var(--f1-bad);
}
</style>
