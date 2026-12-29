/** What the harness has told, and what is selected, which is in the address. */
import { computed, reactive, ref, watch } from "vue";
import type { Entry, EntryType, Facts } from "./types.ts";

export const typeNames: Record<EntryType, string> = { message: "Message", request: "Request to the model", tool: "Tool", question: "Question" };
export const entries = ref<Entry[]>([]);
export const facts = ref<Facts>();
export const task = ref("");
export const isConnected = ref(false);
export const now = ref(Date.now());
export const chosen = ref(new URLSearchParams(location.search).get("entry") ?? undefined);
export const selected = computed(() => entries.value.find(({ id }) => id === chosen.value) ?? entries.value.at(-1));
export const open = computed(() => entries.value.filter(({ question, end }) => question && !end));
setInterval(() => { if (facts.value?.status !== "Free") now.value = Date.now(); }, 200);
watch(chosen, (id) => history.replaceState(null, "", id ? `?entry=${id}` : location.pathname));

const events = new EventSource("/api/events");
events.onopen = () => (isConnected.value = true);
events.onerror = () => (isConnected.value = false);
events.onmessage = ({ data }) => {
  const told = JSON.parse(data);
  now.value = Date.now();
  if (told.facts) facts.value = told.facts;
  if (told.task) task.value = told.task;
  if (told.entries) entries.value = told.entries;
  if (told.entry) {
    const place = entries.value.findIndex(({ id }) => id === told.entry.id);
    if (place < 0) entries.value.push(told.entry);
    else entries.value[place] = told.entry;
  }
};
export const problems = reactive<string[]>([]);
export async function tell(action: string, given: object = {}) {
  const response = await fetch(`/api/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(given) }).catch(() => undefined);
  if (!response?.ok) problems.splice(0, 1, "The harness did not understand it, or is not running.");
  else problems.length = 0;
}
const two = (value: number) => String(value).padStart(2, "0");
export const clock = (moment: number) => { const date = new Date(moment); return [date.getHours(), date.getMinutes(), date.getSeconds()].map(two).join(":"); };
export const secondsOf = ({ start, end }: Entry) => Math.max(0, (end ?? now.value) - start) / 1000;
