/**
 * The made-up story: a team that lets a small program count words in several files. It is a list of entries with a time, and what each of them changes. The
 * state at any time is found by going through those before it, so the story can be played, stepped and moved in freely. An entry can depend on what has been answered.
 */
export type MemberId = "you" | "pm" | "dev1" | "dev2" | "test1";
export type EntryType = "message" | "request" | "tool" | "handover" | "question";
export type Mode = "Plan" | "Manual" | "Accept edits";

export interface Member {
  id: MemberId;
  name: string;
  role: string;
  harness?: string;
  model?: string;
  mode?: Mode;
  /** What the agents that it is connected to are told about it. */
  canDo?: string;
}

export const members: Member[] = [
  { id: "you", name: "You", role: "Person" },
  { id: "pm", name: "Project manager", role: "Project manager", harness: "Simple 1", model: "Muse Glimmer 30B", mode: "Plan", canDo: "Refines user requests into tasks, and answers what a task means." },
  { id: "dev1", name: "Developer 1", role: "Developer", harness: "Simple 2", model: "Muse Glimmer 30B", mode: "Accept edits", canDo: "Writes and changes TypeScript. Give me one task at a time, with what it must fulfil." },
  { id: "dev2", name: "Developer 2", role: "Developer", harness: "Simple 3", model: "Qwen4 35B", mode: "Accept edits", canDo: "Writes and changes TypeScript. Give me one task at a time, with what it must fulfil." },
  { id: "test1", name: "Tester 1", role: "Tester", harness: "Pi 1", model: "Qwen4 35B", mode: "Manual", canDo: "Tries a result against what the task says, and tells what is wrong." },
];
export const memberOf = (id: MemberId) => members.find((member) => member.id === id)!;

/** Who may give work to whom, and ask. */
export const lines: { from: MemberId; to: MemberId; isBothWays?: boolean }[] = [
  { from: "you", to: "pm" },
  { from: "pm", to: "dev1", isBothWays: true },
  { from: "pm", to: "dev2", isBothWays: true },
  { from: "dev1", to: "test1", isBothWays: true },
  { from: "dev2", to: "test1", isBothWays: true },
];

export const columns = ["Pending", "Ready", "In development", "Testing", "For approval", "Done"] as const;
export type Column = (typeof columns)[number];

export interface Task {
  id: number;
  title: string;
  description: string;
  column: Column;
  madeBy: MemberId;
  holder?: MemberId;
  lastHolder?: MemberId;
  waitsFor: number[];
  sentBack: number;
  result?: string;
}

/** What the person asked for. It is kept among the tasks here, but is shown as something else. */
export const userRequest = 11;
export const nameOf = (id: number) => (id === userRequest ? `user request ${id}` : `task ${id}`);

export interface Answer {
  choice: string;
  at: number;
  comment?: string;
}
export type Answers = Record<string, Answer>;

export interface Question {
  id: string;
  text: string;
  command?: string;
  choices: { value: string; label: string; hasComment?: boolean }[];
  /** The story cannot go past this time before there is an answer. */
  gate: number;
}

export interface State {
  tasks: Record<number, Task>;
  current: Partial<Record<MemberId, number>>;
}

export interface Entry {
  id: string;
  /** In seconds from the beginning of the story. */
  start: number;
  lasts: number;
  member: MemberId;
  task: number;
  type: EntryType;
  title: string;
  text?: string;
  /** Of a message that did not come from the agent itself. */
  from?: MemberId;
  tool?: { name: string; arguments: Record<string, unknown>; result: string; allowedBy?: string };
  request?: { model: string; instructions: string; messages: number; tokensIn: number; tokensOut: number; says: string };
  question?: Question;
  /** Work or a question on its way from one member to another. */
  travel?: { from: MemberId; to: MemberId; label: string };
  change?: (state: State) => void;
  when?: (answers: Answers) => boolean;
}

const entries: Entry[] = [];

/** Writes what one member does, one thing after the other. */
function lane(member: MemberId) {
  let time = 0;
  let task = 0;
  let count = 0;
  let conditions: ((answers: Answers) => boolean)[] = [];
  const add = (entry: Pick<Entry, "type" | "title"> & Partial<Entry>) => {
    const when = conditions.length === 0 ? undefined : ((all) => (answers: Answers) => all.every((one) => one(answers)))(conditions);
    entries.push({ id: `${member}-${++count}`, member, task, start: time, lasts: 1, when, ...entry });
    time += entry.lasts ?? 1;
  };
  let messages = 2;
  const self = {
    get at() {
      return time;
    },
    set at(value: number) {
      time = value;
    },
    /** A new session, at a time when another member has made it possible. */
    begin(id: number, at = time, change?: (state: State) => void) {
      time = Math.max(time, at);
      task = id;
      messages = 2;
      add({ type: "message", title: `Begins with ${nameOf(id)}`, text: `New session about ${nameOf(id)}.`, lasts: 0.5, change: (state) => { state.current[member] = id; change?.(state); } });
    },
    about(id: number) {
      task = id;
    },
    until(at: number) {
      time = Math.max(time, at);
    },
    request(lasts: number, tokensIn: number, tokensOut: number, says: string) {
      const { model = "", role, canDo } = memberOf(member);
      const colleagues = lines.flatMap(({ from, to, isBothWays }) => (from === member ? [to] : to === member && isBothWays ? [from] : [])).map((id) => `- ${memberOf(id).name}: ${memberOf(id).canDo}`);
      messages += 2;
      add({ type: "request", title: `Request to ${model}`, lasts, request: { model, messages, tokensIn, tokensOut, says, instructions: `You are ${memberOf(member).name}, a ${role.toLowerCase()}. ${canDo}\n\nYou may give work to and ask:\n${colleagues.join("\n")}\n\nYou work on ${nameOf(task)}.` } });
    },
    say(text: string, change?: (state: State) => void) {
      add({ type: "message", title: text, text, lasts: 1, change });
    },
    tool(name: string, given: Record<string, unknown>, result: string, lasts = 1, allowedBy?: string) {
      add({ type: "tool", title: `${name} ${Object.values(given)[0]}`, lasts, tool: { name, arguments: given, result, allowedBy } });
    },
    give(to: MemberId, title: string, text: string, label: string, change?: (state: State) => void) {
      add({ type: "handover", title, text, lasts: 1, travel: { from: member, to, label }, change });
    },
    ask(question: Omit<Question, "gate">, wait = 6, change?: (state: State) => void) {
      add({ type: "question", title: question.command ?? question.text, lasts: wait, question: { ...question, gate: time + wait }, change });
    },
    /** Different things happen, depending on what has been answered. The story goes on after the longest of them. */
    either(...branches: [(answers: Answers) => boolean, () => void][]) {
      const [begins, before] = [time, conditions];
      let ends = begins;
      for (const [condition, happens] of branches) {
        time = begins;
        conditions = [...before, condition];
        happens();
        ends = Math.max(ends, time);
      }
      [time, conditions] = [ends, before];
    },
  };
  return self;
}

const move = (id: number, column: Column, holder?: MemberId) => (state: State) => {
  const task = state.tasks[id]!;
  if (task.holder) {
    task.lastHolder = task.holder;
    if (state.current[task.holder] === id) delete state.current[task.holder];
  }
  Object.assign(task, { column, holder });
};
const make = (task: Pick<Task, "id" | "title" | "description" | "column" | "madeBy"> & Partial<Task>) => (state: State) => {
  state.tasks[task.id] = { waitsFor: [], sentBack: 0, ...task };
};
const all = (...changes: ((state: State) => void)[]) => (state: State) => changes.forEach((change) => change(state));

const testCommand = "bun run test";
const permission = [{ value: "yes", label: "Yes" }, { value: "always", label: "Always allow this" }, { value: "no", label: "No" }];
const alwaysAfter = (...questions: string[]) => (answers: Answers) => questions.some((id) => answers[id]?.choice === "always");
const not = (condition: (answers: Answers) => boolean) => (answers: Answers) => !condition(answers);
const chose = (question: string, ...choices: string[]) => (answers: Answers) => choices.includes(answers[question]?.choice ?? "");

/** Runs the tests, and asks first unless one of the earlier questions was answered with "Always allow this". */
function runTests(who: ReturnType<typeof lane>, id: string, earlier: string[], result: string, wait = 6) {
  who.either(
    [alwaysAfter(...earlier), () => who.tool("run_command", { command: testCommand }, result, 4, "It is on the list of the project")],
    [
      not(alwaysAfter(...earlier)),
      () => {
        who.ask({ id, text: "May I run this command?", command: testCommand, choices: permission }, wait);
        who.either(
          [chose(id, "yes", "always"), () => who.tool("run_command", { command: testCommand }, result, 4, "You allowed it")],
          [chose(id, "no"), () => who.tool("run_command", { command: testCommand }, "Refused: the person said no", 1)],
        );
      },
    ],
  );
}

const you = lane("you");
const pm = lane("pm");
const dev1 = lane("dev1");
const dev2 = lane("dev2");
const test1 = lane("test1");

you.about(11);
you.give("pm", "Gives user request 11", "The program counts the words in one file. I want to give it several files, and to be able to count lines too.", "11", make({ id: 11, title: "Count several files, and lines", description: "The program counts the words in one file. I want to give it several files, and to be able to count lines too.", column: "Pending", madeBy: "you" }));

pm.begin(11, 2, (state) => { state.tasks[11]!.holder = "pm"; });
pm.request(5, 1840, 96, "I look at what the program does today.");
pm.tool("read_file", { path: "README.md" }, "# word-counter\n\nCounts the words in a file.\n\n    bun src/main.ts story.txt");
pm.tool("read_file", { path: "src/main.ts" }, 'const [file] = process.argv.slice(2);\nconsole.log(countWords(await Bun.file(file).text()));');
pm.request(6, 2610, 240, "These are two changes that do not touch each other, so two developers can work at the same time.");
pm.say("These are two changes that do not touch each other, so two developers can work at the same time. The README is changed when both are done.");
pm.tool("list_colleagues", { of: "Project manager" }, "Developer 1: free\nDeveloper 2: free");
pm.give("dev1", "Gives task 12", "The program takes any number of files. It writes the number for each, and then the sum.", "12", make({ id: 12, title: "Take several files", description: "The program takes any number of files. It writes the number for each, and then the sum.", column: "Ready", madeBy: "pm" }));
const task12Given = pm.at;
pm.give("dev2", "Gives task 13", "With --lines, the program counts lines instead of words.", "13", make({ id: 13, title: "Count lines with --lines", description: "With --lines, the program counts lines instead of words.", column: "Ready", madeBy: "pm" }));
const task13Given = pm.at;
pm.say("Task 14 waits until 12 and 13 are done.", all(make({ id: 14, title: "Explain both in the README", description: "The README shows several files and --lines, each with an example.", column: "Pending", madeBy: "pm", waitsFor: [12, 13] }), (state) => { delete state.tasks[11]!.holder; state.tasks[11]!.lastHolder = "pm"; delete state.current.pm; }));

dev1.begin(12, task12Given + 2, move(12, "In development", "dev1"));
dev1.request(5, 1920, 88, "I read the program and its tests.");
dev1.tool("read_file", { path: "src/main.ts" }, 'const [file] = process.argv.slice(2);\nconsole.log(countWords(await Bun.file(file).text()));');
dev1.tool("find_in_files", { text: "countWords" }, "src/main.ts:1\nsrc/main.ts:4\ntest/count.test.ts:2");
dev1.request(9, 2740, 610, "I change the program, and add a test with two files.");
dev1.tool("write_file", { path: "src/main.ts", change: "- const [file] = process.argv.slice(2);\n+ const files = process.argv.slice(2);\n+ let sum = 0;\n+ for (const file of files) { … }" }, "Written, 14 lines");
dev1.tool("write_file", { path: "test/files.test.ts", change: '+ test("writes the number for each file, and the sum", …)' }, "Written, 18 lines");
dev1.request(3, 3480, 42, "I run the tests.");
runTests(dev1, "dev1-tests", [], "12 pass\n0 fail", 14);
dev1.either(
  [not(chose("dev1-tests", "no")), () => dev1.request(4, 3610, 120, "It works. I report the result.")],
  [chose("dev1-tests", "no"), () => dev1.request(4, 3610, 120, "I may not run the tests, so I report the result and say that they have not been run.")],
);
dev1.give("test1", "Reports task 12 as finished", "The program takes several files, and writes the sum last. There is a test with two files.", "12", all((state) => { state.tasks[12]!.result = "The program takes several files, and writes the sum last."; }, move(12, "Testing")));

dev2.begin(13, task13Given + 2, move(13, "In development", "dev2"));
dev2.request(6, 1880, 104, "I read the program first.");
dev2.tool("read_file", { path: "src/count.ts" }, "export const countWords = (text: string) => text.split(/\\s+/).filter(Boolean).length;");
dev2.request(5, 2300, 130, "The task does not say whether an empty last line counts. I ask the project manager.");
dev2.give("pm", "Asks the project manager", "Does an empty line at the end of a file count as a line?", "?");
const asked = dev2.at;
pm.until(asked + 1);
pm.about(13);
pm.request(3, 2900, 60, "This is a choice for a person.");
pm.ask({ id: "empty-line", text: "Does an empty line at the end of a file count as a line? Developer 2 needs to know.", choices: [{ value: "no", label: "No, as in other programs" }, { value: "yes", label: "Yes" }] }, 12);
pm.either(
  [chose("empty-line", "no"), () => pm.give("dev2", "Answers Developer 2", "No, an empty last line does not count.", "!")],
  [chose("empty-line", "yes"), () => pm.give("dev2", "Answers Developer 2", "Yes, an empty last line counts.", "!")],
);
dev2.until(pm.at + 1);
dev2.request(8, 2710, 480, "Now I can write it.");
dev2.tool("write_file", { path: "src/count.ts", change: "+ export const countLines = (text: string) => …" }, "Written, 9 lines");
dev2.tool("write_file", { path: "test/lines.test.ts", change: '+ test("counts lines with --lines", …)' }, "Written, 22 lines");
dev2.request(3, 3300, 90, "The tester can take over.");
dev2.give("test1", "Reports task 13 as finished", "--lines counts lines. It has not been run together with several files.", "13", all((state) => { state.tasks[13]!.result = "--lines counts lines."; }, move(13, "Testing")));

test1.begin(12, dev1.at + 1.5, (state) => { state.tasks[12]!.holder = "test1"; });
test1.request(5, 2050, 75, "I run the tests, and then I try what the task does not mention.");
runTests(test1, "test1-tests", ["dev1-tests"], "12 pass\n0 fail");
test1.request(6, 2890, 160, "What happens when one of the files does not exist?");
test1.tool("read_file", { path: "src/main.ts" }, "for (const file of files) {\n  const count = countWords(await Bun.file(file).text());");
test1.say("A file that does not exist stops the program, and the others are not counted.");
test1.give("dev1", "Sends task 12 back", "A file that does not exist stops the program. Write that it is missing, and count the others.", "12", all(move(12, "In development"), (state) => { state.tasks[12]!.sentBack = 1; }));
const sentBack = test1.at;

dev1.begin(12, sentBack + 1.5, move(12, "In development", "dev1"));
dev1.request(6, 3900, 210, "I handle a file that is missing, and add a test for it.");
dev1.tool("write_file", { path: "src/main.ts", change: "+ if (!(await Bun.file(file).exists())) { console.error(`${file} does not exist`); continue; }" }, "Written, 17 lines");
runTests(dev1, "dev1-tests-again", ["dev1-tests", "test1-tests"], "13 pass\n0 fail");
dev1.give("test1", "Reports task 12 as finished again", "A missing file is written about, and the others are counted.", "12", all((state) => { state.tasks[12]!.result = "The program takes several files, and goes on when one is missing."; }, move(12, "Testing")));

test1.begin(13, Math.max(sentBack + 1, dev2.at + 1), (state) => { state.tasks[13]!.holder = "test1"; });
test1.request(6, 2120, 140, "The tests cover an empty file, one line and an empty last line.");
test1.tool("read_file", { path: "test/lines.test.ts" }, 'test("counts lines with --lines", …)\ntest("an empty file has no lines", …)');
test1.request(3, 2700, 50, "It does what the task says.");
test1.give("you", "Task 13 is ready for approval", "It does what the task says.", "13", move(13, "For approval", "you"));
you.until(test1.at + 1);

test1.begin(12, Math.max(test1.at + 2, dev1.at + 1.5), (state) => { state.tasks[12]!.holder = "test1"; });
test1.request(5, 2380, 110, "I try the missing file again.");
test1.tool("read_file", { path: "src/main.ts" }, "if (!(await Bun.file(file).exists())) { … continue; }");
test1.give("you", "Task 12 is ready for approval", "A missing file no longer stops the program.", "12", move(12, "For approval", "you"));

const approval = [{ value: "approve", label: "Approve" }, { value: "back", label: "Send back", hasComment: true }];
const bothTested = test1.at;
you.about(13);
you.ask({ id: "approve-13", text: "Developer 2 has made --lines, and Tester 1 says that it does what the task says. Do you approve it?", choices: approval }, bothTested - you.at + 6);
const decided13 = you.at;
you.either(
  [chose("approve-13", "approve"), () => you.say("Approves task 13", move(13, "Done"))],
  [
    chose("approve-13", "back"),
    () => {
      you.give("dev2", "Sends task 13 back", "Please look at my comment.", "13", all(move(13, "In development"), (state) => { state.tasks[13]!.sentBack++; }));
      dev2.at = you.at;
      dev2.either([chose("approve-13", "back"), () => {
        dev2.begin(13, you.at + 1, move(13, "In development", "dev2"));
        dev2.request(6, 3700, 190, "I change what the comment says.");
        dev2.tool("write_file", { path: "src/count.ts", change: "+ …" }, "Written, 11 lines");
        dev2.give("test1", "Reports task 13 as finished again", "The comment is taken care of.", "13", move(13, "Testing"));
        test1.at = dev2.at;
        test1.either([chose("approve-13", "back"), () => {
          test1.begin(13, dev2.at + 1, (state) => { state.tasks[13]!.holder = "test1"; });
          test1.request(4, 2600, 60, "It does what the comment says.");
          test1.give("you", "Task 13 is ready for approval", "It does what the comment says.", "13", move(13, "For approval", "you"));
        }]);
        you.until(test1.at + 1);
      }]);
      you.ask({ id: "approve-13-again", text: "Developer 2 has changed what you asked for. Do you approve it?", choices: [{ value: "approve", label: "Approve" }] }, 6);
      you.say("Approves task 13", move(13, "Done"));
    },
  ],
);
you.about(12);
const both = Math.max(you.at, decided13 + 1);
you.until(both);
you.ask({ id: "approve-12", text: "Developer 1 has made it possible to count several files. It was sent back once, for a file that is missing. Do you approve it?", choices: [{ value: "approve", label: "Approve" }] }, 6);
you.say("Approves task 12", all(move(12, "Done"), (state) => { Object.assign(state.tasks[14]!, { column: "Ready", waitsFor: [] }); }));

dev1.begin(14, you.at + 2, move(14, "In development", "dev1"));
dev1.request(6, 1990, 260, "I write the two examples.");
dev1.tool("write_file", { path: "README.md", change: "+     bun src/main.ts one.txt two.txt\n+     bun src/main.ts --lines story.txt" }, "Written, 12 lines");
dev1.request(5, 2400, 80, "The README is finished.");
dev1.give("test1", "Reports task 14 as finished", "The README shows both, each with an example.", "14", move(14, "Testing"));
test1.begin(14, dev1.at + 1.5, (state) => { state.tasks[14]!.holder = "test1"; });
test1.request(5, 2010, 70, "I compare the examples with what the program does.");
test1.give("you", "Task 14 is ready for approval", "Both examples are right.", "14", move(14, "For approval", "you"));
you.until(test1.at + 1);
you.about(14);
you.ask({ id: "approve-14", text: "Developer 1 has explained both in the README. It is the last task of your request. Do you approve it?", choices: [{ value: "approve", label: "Approve" }] }, 6);
you.say("Approves task 14", all(move(14, "Done"), move(userRequest, "Done")));
you.about(userRequest);
you.say("User request 11 is finished: all of its tasks are done.");

export const story: readonly Entry[] = entries.sort((first, second) => first.start - second.start);
