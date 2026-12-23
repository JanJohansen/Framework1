<script setup lang="ts">
// PROTOTYPE C: cards below a bar. F1 is the bar that everything hangs from, and each program shows its last 40 seconds.
// For an object, the drawing becomes a table: a row for each program, and a column for each output.
import { computed } from "vue";
import { isSent, programs, subscribed, total, whySent, type Kind, type MadeUpObject, type Program } from "./made-up.ts";
import PartMark from "./PartMark.vue";

const { object, selected } = defineProps<{ object?: MadeUpObject; selected?: string }>();
const emit = defineEmits<{ select: [name: string] }>();
const titles: Record<Kind, string> = { plugin: "Plugins", browser: "Browsers", device: "Devices" };
const groups = computed(() => (Object.keys(titles) as Kind[]).map((kind) => ({ kind, members: programs.value.filter((one) => one.kind === kind) })).filter(({ members }) => members.length > 0));
const owner = computed(() => programs.value.find(({ name }) => name === object?.owner));
const receivers = computed(() => (object ? programs.value.filter(({ name }) => subscribed[object.id]![name]) : []));

/** Both directions around a middle line: to F1 above it, and from F1 below. */
function graph({ history }: Program, direction: "up" | "down") {
  const most = Math.max(4, ...history.map(({ up, down }) => Math.max(up, down)));
  const points = history.map((values, index) => `${index * (120 / 39)},${direction === "up" ? 14 - (values.up / most) * 13 : 14 + (values.down / most) * 13}`);
  return `0,14 ${points.join(" ")} 120,14`;
}
</script>

<template>
  <div class="area">
    <div class="hub"><strong>F1</strong><span>{{ programs.filter(({ problem }) => !problem).length }} programs · {{ total }} messages per second</span></div>
    <div v-if="!object" class="groups">
      <section v-for="{ kind, members } in groups" :key="kind">
        <h2>{{ titles[kind] }} <small>{{ members.length }}</small></h2>
        <button v-for="one in members" :key="one.name" type="button" class="card" :class="{ problem: one.problem && !one.isAway, away: one.isAway }" :aria-pressed="selected === one.name" @click="emit('select', one.name)">
          <span class="name"><strong>{{ one.title }}</strong><small v-if="one.problem">{{ one.problem }}</small><small v-else>{{ [one.owns && `${one.owns} ${one.owns === 1 ? "object" : "objects"}`, one.subscriptions && `${one.subscriptions} subscriptions`].filter(Boolean).join(" · ") }}</small></span>
          <template v-if="!one.problem">
            <svg viewBox="0 0 120 28" preserveAspectRatio="none" aria-hidden="true"><polygon :points="graph(one, 'up')" fill="var(--f1-accent)" /><polygon :points="graph(one, 'down')" fill="var(--f1-good)" /></svg>
            <span class="rates"><span class="up">↑ {{ one.up }}</span><span class="down">↓ {{ one.down }}</span></span>
          </template>
        </button>
      </section>
    </div>
    <div v-else class="path">
      <table>
        <thead><tr><th>{{ object.name }}</th><th v-for="part in object.parts" :key="part.name"><span class="part"><PartMark :kind="part.kind" :is-filled="isSent(object, part)" />{{ part.name }}</span></th></tr></thead>
        <tbody>
          <tr class="owner"><td><small>Sent by</small><button type="button" class="quiet" @click="emit('select', owner!.name)">{{ owner!.title }}</button></td><td v-for="part in object.parts" :key="part.name" :class="{ off: !isSent(object, part) }">{{ whySent(object, part) }}</td></tr>
          <tr v-for="(one, index) in receivers" :key="one.name"><td><small v-if="index === 0">Received by</small><button type="button" class="quiet" @click="emit('select', one.name)">{{ one.title }}</button></td><td v-for="part in object.parts" :key="part.name"><span v-if="subscribed[object.id]![one.name]!.includes(part.name)" class="yes">● gets it</span><span v-else class="off">–</span></td></tr>
          <tr v-if="receivers.length === 0"><td :colspan="object.parts.length + 1" class="off">Nobody subscribes to it now.</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.area { box-sizing: border-box; min-height: 100%; padding: 0.75rem 1rem; }
.hub { align-items: baseline; background: var(--f1-raised); border: 2px solid var(--f1-accent); border-radius: 0.6rem; display: flex; gap: 0.9rem; padding: 0.4rem 0.9rem; }
.hub strong { font-size: 1.2rem; }
small, .hub span, .off { color: var(--f1-quiet); }
.groups { align-items: start; display: grid; gap: 0 1.25rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
section { border-left: 2px solid var(--f1-accent); margin-left: 0.75rem; padding: 0.75rem 0 0.5rem 0.75rem; }
h2 { margin: 0 0 0.4rem; }
.card { align-items: center; background: var(--f1-frame); border: 1px solid var(--f1-border); border-radius: 0.6rem; display: grid; gap: 0.25rem 0.6rem; grid-template-columns: 1fr auto; margin-bottom: 0.5rem; padding: 0.45rem 0.65rem; text-align: left; width: 100%; }
.name { display: flex; flex-direction: column; grid-column: 1 / -1; line-height: 1.3; }
.card svg { height: 28px; width: 100%; }
.rates { display: flex; flex-direction: column; font-size: 0.75rem; font-variant-numeric: tabular-nums; line-height: 1.25; width: 2.6rem; }
.up { color: var(--f1-accent); } .down, .yes { color: var(--f1-good); }
.card[aria-pressed="true"] { background: var(--f1-selected); border-color: var(--f1-accent); }
.problem { border: 1px dashed var(--f1-bad); } .problem small { color: var(--f1-bad); }
.away { border-style: dashed; }
.path { margin-top: 1rem; overflow-x: auto; }
.part { align-items: center; display: flex; gap: 0.35rem; }
td small { display: block; padding-left: 0.65rem; }
.owner td { background: var(--f1-frame); }
</style>
