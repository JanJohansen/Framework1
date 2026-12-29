/** Plays the story, and holds what is selected, which is the same in all views and is in the address. */
import { computed, reactive, ref, watch } from "vue";
import { memberOf, story, type Answers, type Entry, type MemberId, type Mode, type Question, type State } from "./story.ts";

const given = new URLSearchParams(location.search);
export const at = ref(Number(given.get("at")) || 0);
export const isPlaying = ref(!given.has("at"));
export const speed = ref(2);
export const isStopped = ref(false);
/** Whether the graph or the board is shown. */
export const top = ref(given.get("top") === "board" ? "board" : "graph");
export const member = ref<MemberId>((given.get("agent") as MemberId) || "pm");
export const task = ref<number | undefined>(Number(given.get("task")) || undefined);
/** Without one, the inspector shows the latest of the selected member. */
export const chosenEntry = ref<string | undefined>(given.get("entry") ?? undefined);
export const modes = reactive<Partial<Record<MemberId, Mode>>>({});

/** What the person has done in the page, apart from answering. */
const own = ref<Entry[]>([]);
const answers = ref<Answers>({});
// An address from later in the story: everything before it has been answered with yes.
for (const { question, when } of story) if (question && question.gate <= at.value && (!when || when(answers.value))) answers.value[question.id] = { choice: question.choices[0]!.value, at: question.gate };

const possible = computed(() => story.filter(({ when }) => !when || when(answers.value)));
const everything = computed(() => [...possible.value, ...own.value].sort((first, second) => first.start - second.start));
/** Everything that has happened. */
export const entries = computed(() => everything.value.filter(({ start }) => start <= at.value));
export const answerTo = (question: Question) => answers.value[question.id];
export const open = computed(() => entries.value.filter((entry) => entry.question && !answers.value[entry.question.id]));
export const end = computed(() => Math.max(...possible.value.map(({ start, lasts }) => start + lasts)));
/** A question that must be answered before the story can go on. */
const gate = computed(() => Math.min(end.value, ...possible.value.flatMap(({ question }) => (question && !answers.value[question.id] ? [question.gate] : []))));
export const isHeld = computed(() => open.value.length > 0 && at.value >= gate.value);
export const isAtEnd = computed(() => at.value >= end.value);

export const state = computed(() => {
  const now: State = { tasks: {}, current: {} };
  for (const { change } of entries.value) change?.(now);
  return now;
});
export const endOf = ({ start, lasts, question }: Entry) => (question ? (answers.value[question.id]?.at ?? at.value) : Math.min(at.value, start + lasts));
export const isGoingOn = (entry: Entry) => (entry.question ? !answers.value[entry.question.id] : entry.start + entry.lasts > at.value);
export const entriesOf = (id: MemberId) => entries.value.filter((entry) => entry.member === id);

export const selected = computed(() => entries.value.find(({ id }) => id === chosenEntry.value) ?? entriesOf(member.value).at(-1));
export const statusOf = (id: MemberId): "Waiting for you" | "Asks a colleague" | "Working" | "Free" | "Stopped" => {
  if (isStopped.value && id !== "you") return "Stopped";
  if (open.value.some((entry) => entry.member === id)) return "Waiting for you";
  if (id === "you") return "Free";
  const latest = entriesOf(id).at(-1);
  if (latest?.travel?.label === "?" && !isGoingOn(latest)) return "Asks a colleague";
  return state.value.current[id] !== undefined || entriesOf(id).some(isGoingOn) ? "Working" : "Free";
};
export const tokensOf = (some: Entry[]) => some.reduce((sum, { request }) => sum + (request ? request.tokensIn + request.tokensOut : 0), 0);
/** Commands that run without asking. */
export const allowed = computed(() => [...new Set(entries.value.flatMap(({ question }) => (question?.command && answers.value[question.id]?.choice === "always" ? [question.command] : [])))]);

export function selectMember(id: MemberId) {
  member.value = id;
  chosenEntry.value = undefined;
  task.value = open.value.find((entry) => entry.member === id)?.task ?? state.value.current[id] ?? entriesOf(id).at(-1)?.task;
}
export function selectTask(id: number) {
  task.value = id;
  const { holder, lastHolder, madeBy } = state.value.tasks[id]!;
  const latest = entries.value.filter((entry) => entry.task === id);
  member.value = holder ?? lastHolder ?? madeBy;
  chosenEntry.value = (latest.filter((entry) => entry.member === member.value).at(-1) ?? latest.at(-1))?.id;
}
export function selectEntry(entry: Entry) {
  chosenEntry.value = entry.id;
  member.value = entry.member;
  task.value = entry.task;
}
/** To the latest of the selected member, which is then shown as it changes. */
export function showLatest() {
  selectMember(member.value);
}

export function answer(question: Question, choice: string, comment?: string) {
  answers.value[question.id] = { choice, at: at.value, comment };
}
export function write(entry: Pick<Entry, "title"> & Partial<Entry>) {
  const id = `own-${own.value.length + 1}-${Math.round(at.value * 100)}`;
  own.value.push({ id, member: member.value, task: task.value ?? 11, type: "message", start: at.value, lasts: 1, from: "you", ...entry });
}
export function setMode(mode: Mode) {
  modes[member.value] = mode;
  write({ title: `Mode is now ${mode}`, text: `You changed the mode to ${mode}.` });
}
export const modeOf = (id: MemberId) => modes[id] ?? memberOf(id).mode;

/** Moves in the story. What was answered or written after that time is forgotten. */
export function goTo(time: number) {
  const target = Math.max(0, time);
  if (target < at.value) {
    for (const { question } of story) if (question && answers.value[question.id] && answers.value[question.id]!.at > target) delete answers.value[question.id];
    own.value = own.value.filter(({ start }) => start <= target);
  }
  at.value = Math.min(target, gate.value);
}
export function step() {
  isPlaying.value = false;
  const next = everything.value.find(({ start }) => start > at.value + 0.001);
  goTo(next ? next.start : end.value);
}
export function restart() {
  goTo(0);
  isStopped.value = false;
  selectMember("pm");
  isPlaying.value = true;
}

let before = performance.now();
function tick(now: number) {
  const passed = Math.min(0.2, (now - before) / 1000);
  before = now;
  if (isPlaying.value && !isStopped.value) {
    const next = everything.value.find(({ start }) => start > at.value)?.start;
    const isQuiet = !entries.value.some((entry) => !entry.question && isGoingOn(entry));
    // Nothing happens for a while after some answers.
    const from = isQuiet && next !== undefined && next > at.value + 2 ? next - 0.5 : at.value;
    goTo(from + passed * speed.value);
    if (isAtEnd.value) isPlaying.value = false;
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

/** The time is only in it while the story stands still, or it would change all the time. */
watch([top, member, task, chosenEntry, isPlaying, () => (isPlaying.value ? 0 : at.value)], () => {
  const address = new URLSearchParams({ top: top.value, agent: member.value });
  if (task.value) address.set("task", String(task.value));
  if (chosenEntry.value) address.set("entry", chosenEntry.value);
  if (!isPlaying.value) address.set("at", at.value.toFixed(2));
  history.replaceState(null, "", `?${address}`);
});

export const clock = (time: number) => new Date(Date.UTC(2026, 11, 30, 9) + time * 1000).toISOString().slice(11, 19);
export const inThousands = (tokens: number) => (tokens < 1000 ? String(tokens) : `${(tokens / 1000).toFixed(1)}k`);
export const typeNames = { message: "Message", request: "Request to the model", tool: "Tool call", handover: "Hand-over", question: "Question" } as const;
