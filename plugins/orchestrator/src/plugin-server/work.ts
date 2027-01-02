import { existsSync } from "node:fs";
import { F1Error } from "@f1/sdk";
import { mostReturns, person, type Column, type TaskNote } from "../types/own-types.ts";
import type { AgentTools } from "./agent-tools.ts";
import { newSession, type Members, type MemberState, type Touch } from "./members.ts";
import type { QuestionGiven, Questions } from "./questions.ts";
import type { Assignment, Job, JobCalls, Jobs, Task, TaskKept } from "./tasks.ts";
import type { TaskPlace } from "./projects.ts";
import type { Team, TeamCalls, Teams } from "./teams.ts";
import { conflictText, goOnText, nudge, requestInstructions, requestText, taskInstructions, taskText, workBefore } from "./texts.ts";
import type { Usage } from "./usage.ts";

/** How many tasks one user request can become, so that an agent that repeats itself does not go on for ever. */
const mostTasks = 20;
/** How often an agent that stops without a report is told to go on. */
const mostNudges = 2;

export interface Limits {
  readonly agentsAtOnce: number;
  readonly tokensPerTask: number;
  readonly tokensPerDay: number;
  readonly requestsPerMessage: number;
}

export type Outcome = "done" | "back" | "stuck";

/**
 * Lets the agents of all teams work on what there is: it gives them tasks and user requests, moves the tasks over the board, and asks people when something cannot go on.
 * Get it with `startWork`. Everything that lasts is in the objects of the jobs, so `review` can always find out from them what is to happen next, also after a restart.
 */
export interface Work {
  readonly jobCalls: JobCalls;
  readonly teamCalls: TeamCalls;
  /** Looks at everything again. Called whenever something has changed. */
  review(): void;
  /** The ID of the task that a session is about. */
  taskOf(session: string): string | undefined;
  /** What a member has to do now. */
  jobOf(member: string): Job | undefined;
  /** Fails when a person may not write to a member now, since as many as may do so work already. Otherwise it has a place among them, at least until what is returned is called. */
  beforeSend(member: string): () => void;
  /** A person has done something with a member directly. */
  touched(member: string, touch: Touch): void;
  /** A member says that it is finished, or why it is not. Returns what it is told. Fails with a text for it when that is not possible. */
  report(member: string, outcome: Outcome, result: string): Promise<string>;
  /** A member makes a task that belongs to the same user request as what it works on. `after` has the numbers of tasks. Fails with a text for the member when that is not possible. */
  giveTask(member: string, given: { readonly title: string; readonly description: string; readonly after: readonly number[] }): Task;
  /** Counts tokens that somebody else has used for what a member works on. */
  spend(member: string, tokens: number): void;
}

export interface WorkOptions {
  readonly jobs: Jobs;
  readonly teams: Teams;
  readonly members: Members;
  readonly questions: Questions;
  readonly usage: Usage;
  limits(): Limits;
  readonly tools: AgentTools;
}

export function startWork({ jobs, teams, members, questions, usage, limits, tools }: WorkOptions): Work {
  /** The jobs that something is being done with, which are left alone meanwhile. */
  const busy = new Set<string>();
  const nudges = new Map<string, number>();
  /** The user requests whose agent has been told that it has made no task. */
  const warned = new Set<string>();
  /** How many tokens each member had used in its session when it was last looked at, and the job that the session was for. */
  const metered = new Map<string, { session: string; tokens: number; job?: string }>();
  /** The task of each session, also of those that are over, since the last entries come late. */
  const sessions = new Map<string, string>();
  /** The members that a person is writing to right now. */
  const beingTold = new Set<string>();
  /** The tasks whose new folder a command is run in now. */
  const preparing = new Map<string, AbortController>();
  for (const { id, kept, change } of jobs.tasks.values()) {
    if (kept.session !== undefined) sessions.set(kept.session, id);
    // F1 was stopped meanwhile. It is run again when the task goes on.
    if (kept.preparing !== undefined) change({ preparing: undefined });
  }

  const allJobs = (): Job[] => [...jobs.requests.values(), ...byAge(jobs.tasks.values())];
  const jobOf = (member: string) => allJobs().find(({ kept }) => kept.member === member);
  const teamOf = (job: Job) => teams.get(job.kept.team)!;
  const isThere = (job: Job) => (job.type === "task" ? jobs.tasks : jobs.requests).get(job.id) === job;
  const columnOf = (task: Task) => teamOf(task).plan.columns.find(({ key }) => key === task.kept.column)!;
  const isActive = (state: MemberState | undefined) => state?.status === "working" || state?.status === "waiting";
  const nobody = { member: undefined, session: undefined, resume: undefined, tokensCounted: 0 } as const satisfies Partial<Assignment>;

  let isDue = false;
  function review() {
    if (isDue) return;
    isDue = true;
    queueMicrotask(() => {
      isDue = false;
      for (const { id } of teams.all().flatMap((team) => team.members)) countAlone(id);
      tools.review();
      for (const job of allJobs()) if (job.kept.member !== undefined) follow(job, job.kept.member);
      for (const team of teams.all()) if (!team.paused) handOut(team);
      finishRequests();
      askPeople();
    });
  }

  /** Does something with a job that takes time. */
  async function doing(job: Job, act: () => Promise<void>): Promise<void> {
    if (busy.has(job.id)) throw new F1Error("conflict", "Something is being done with it. Try again in a moment");
    busy.add(job.id);
    try {
      await act();
    } finally {
      busy.delete(job.id);
      review();
    }
  }
  /** The same when nobody waits for it. */
  const later = (job: Job, act: () => Promise<void>) => void doing(job, act).catch((error: Error) => isThere(job) && hold(job, error.message));

  /** Stops a job until a person has answered. */
  function hold(job: Job, why: string) {
    if (job.kept.hold !== undefined) return;
    job.change({ hold: why });
    interrupt(job.kept.member);
    review();
  }

  /** Runs the command of the project in the folder of a task that is new. Says whether the task can go on, which it cannot when somebody has stopped it meanwhile. */
  async function prepare(task: Task, place: TaskPlace): Promise<boolean> {
    const { works } = teamOf(task);
    if (works.newFolderCommand === "" || place.branch === undefined || task.kept.prepared) return true;
    const stopping = new AbortController();
    preparing.set(task.id, stopping);
    task.change({ preparing: works.newFolderCommand });
    try {
      await works.prepare(place, stopping.signal);
      if (isThere(task)) task.change({ prepared: true });
    } catch (error) {
      // It fails because it was ended.
      if (!stopping.signal.aborted) throw error;
    } finally {
      preparing.delete(task.id);
      if (isThere(task)) task.change({ preparing: undefined });
    }
    return !stopping.signal.aborted;
  }

  function interrupt(member: string | undefined) {
    if (member === undefined || !isActive(members.stateOf(member))) return;
    members.interrupt(member).catch((error: Error) => console.error(`${member} could not be interrupted: ${error.message}`));
  }

  /** Looks at how an agent is getting on. */
  function follow(job: Job, member: string) {
    const state = members.stateOf(member);
    if (!state) return job.change(nobody);
    count(job, state);
    const { hold: isHeld, session } = job.kept;
    // Without a status, its harness is still starting, or the page says why it is not there.
    if (busy.has(job.id) || isHeld !== undefined || teamOf(job).paused || state.status === undefined) return;
    if (state.status === "stopped") return hold(job, `The program of ${state.name} has stopped`);
    if (job.kept.resume !== undefined) return takeTurn(job, member, job.kept.resume);
    // After a restart of its harness. What it has done is in its folder.
    if (state.session !== session) return begin(job, member);
    if (state.status !== "free") return;
    // It would only happen again, so it is not told to go on.
    if (state.problem !== undefined) return hold(job, `${state.name} has stopped: ${state.problem.replace(/\.$/, "")}`);
    const times = (nudges.get(job.id) ?? 0) + 1;
    nudges.set(job.id, times);
    if (times > mostNudges) return hold(job, `${state.name} stops without saying whether it is finished`);
    later(job, () => members.tell(member, nudge, "F1"));
  }

  /** Lets a job go on that a person has allowed to, as soon as there is room for its agent. */
  function takeTurn(job: Job, member: string, text: string) {
    if (!hasRoomFor(member)) return;
    if (members.stateOf(member)!.session !== job.kept.session) return begin(job, member);
    later(job, async () => {
      await members.tell(member, text);
      if (isThere(job)) job.change({ resume: undefined });
    });
  }

  function count(job: Job, { session, tokensUsed }: MemberState) {
    const { tokensCounted } = job.kept;
    if (session !== job.kept.session || tokensUsed === undefined || tokensUsed <= tokensCounted) return;
    job.change({ tokensCounted: tokensUsed });
    spend(job, tokensUsed - tokensCounted);
  }

  function spend(job: Job, tokens: number) {
    const { tokensAllowed } = job.kept;
    job.change({ tokensUsed: job.kept.tokensUsed + tokens });
    useToday(tokens);
    if (job.kept.tokensUsed >= tokensAllowed) hold(job, `It has used ${inWords(job.kept.tokensUsed)} tokens, and may use ${inWords(tokensAllowed)}`);
  }

  function useToday(tokens: number) {
    usage.add(tokens);
    if (usage.today() >= limits().tokensPerDay) for (const team of teams.all()) if (!team.paused) stopTeam(team);
  }

  /** Counts what a member uses without a job: its last words after it has handed one over, and what a person asks it. What a colleague asks is counted when it is answered. */
  function countAlone(member: string) {
    const { session, tokensUsed: tokens = 0 } = members.stateOf(member) ?? {};
    if (session === undefined) return;
    const last = metered.get(member);
    const isSame = last?.session === session;
    const job = jobOf(member)?.id ?? (isSame ? last.job : undefined);
    metered.set(member, { session, tokens, ...(job !== undefined && { job }) });
    // After a restart of F1, nobody knows what has been counted.
    const more = last === undefined ? 0 : tokens - (isSame ? last.tokens : 0);
    if (more <= 0 || jobOf(member) || tools.isAsked(member)) return;
    const its = job === undefined ? undefined : (jobs.tasks.get(job) ?? jobs.requests.get(job));
    its?.change({ tokensUsed: its.kept.tokensUsed + more });
    useToday(more);
  }

  /** Gives the job to a member in a new session. */
  function begin(job: Job, member: string) {
    const session = newSession();
    nudges.delete(job.id);
    job.change({ member, session, resume: undefined, tokensCounted: 0 });
    const isPresent = () => isThere(job) && job.kept.session === session;
    /** Somebody can stop it while its folder is made. It is begun when it goes on. */
    const isStopped = () => teamOf(job).paused || job.kept.hold !== undefined;
    later(job, async () => {
      const team = teamOf(job);
      let { folder } = team.works;
      if (job.type === "task") {
        sessions.set(session, job.id);
        const isNew = job.kept.folder === undefined || !existsSync(job.kept.folder);
        const place = await team.works.placeFor(job.key, job.kept.folder === undefined ? undefined : job.kept.branch !== undefined);
        folder = place.folder;
        if (!isPresent()) return;
        job.change({ folder, branch: place.branch, ...(isNew && { prepared: undefined }) });
        if (isStopped() || !(await prepare(job, place)) || !isPresent()) return;
      }
      if (isStopped()) return;
      const [text, about] = job.type === "task" ? [taskText(job, team), taskInstructions(team, columnOf(job))] : [requestText(job, tasksOf(job)), requestInstructions];
      await members.begin(member, { session, text, folder, allowedCommands: team.works.allowedCommands, instructions: [about, tools.colleaguesText(member, job)].filter(Boolean).join("\n\n"), tools: tools.toolsFor(member, job) });
      if (isPresent() && isStopped()) await members.interrupt(member);
    });
  }

  /** The members that take a place among those that may work at once. */
  function atWork(): Set<string> {
    // One that begins does not work yet, and one whose team is stopped has given up its place.
    const found = new Set(allJobs().flatMap((job) => {
      const { member, hold, resume } = job.kept;
      return member !== undefined && (busy.has(job.id) || (hold === undefined && resume === undefined && !teamOf(job).paused)) ? [member] : [];
    }));
    for (const member of beingTold) found.add(member);
    // One that has just handed over its task still says its last words, and one that is asked something has no task.
    const active = members.ids().filter((id) => isActive(members.stateOf(id)));
    for (const id of active) found.add(id);
    // Whoever waits for a colleague does nothing meanwhile, and gets the place back with the answer.
    for (const id of active) {
      const asker = tools.askerOf(id);
      if (asker !== undefined) found.delete(asker);
    }
    return found;
  }

  /** Whether one more may work, or this member, which can have a place already or take over that of whoever waits for its answer. */
  function hasRoomFor(member?: string): boolean {
    const { agentsAtOnce, tokensPerDay } = limits();
    if (usage.today() >= tokensPerDay) return false;
    const now = atWork();
    const asker = member === undefined ? undefined : tools.askerOf(member);
    return now.size < agentsAtOnce || (member !== undefined && now.has(member)) || (asker !== undefined && now.has(asker));
  }

  /** A free member in one of the places, and the same as last time if possible. */
  function freeAt(team: Team, places: readonly string[], task?: Task): string | undefined {
    const free = team.at(places).filter((member) => !jobOf(member) && !tools.isAsked(member) && members.stateOf(member)?.status === "free");
    const last = task?.kept.notes.findLast((note) => note.member !== undefined && free.includes(note.member))?.member;
    return last ?? free[0];
  }

  function handOut(team: Team) {
    const { columns, lines } = team.plan;
    const lead = lines.find(({ from }) => from === person)!.to;
    // From the end of the board, so that what has been begun is finished first.
    for (const [index, column] of [...columns.entries()].reverse()) {
      if (column.type !== "work" && column.type !== "queue") continue;
      for (const task of byAge(jobs.tasks.values())) {
        const { kept } = task;
        if (kept.team !== team.id || kept.column !== column.key || kept.member !== undefined || kept.hold !== undefined || busy.has(task.id)) continue;
        const mustWait = kept.folder === undefined && !team.works.ownFolders && isFolderInUse(task);
        if (column.type === "work") {
          if (mustWait) continue;
          const member = hasRoomFor() ? freeAt(team, column.places!, task) : undefined;
          if (member !== undefined) begin(task, member);
          continue;
        }
        if (kept.waitsFor.some((id) => jobs.tasks.has(id) && !isDone(jobs.tasks.get(id)!))) continue;
        const next = columns[index + 1]!;
        if (next.type === "work") {
          if (mustWait) continue;
          const member = hasRoomFor() ? freeAt(team, next.places!, task) : undefined;
          if (member === undefined) continue;
          task.change({ column: next.key });
          begin(task, member);
        } else later(task, async () => {
          await commit(task);
          await enter(task, next);
        });
      }
    }
    for (const request of jobs.requests.values()) {
      if (request.kept.team !== team.id || request.kept.state !== "waiting" || request.kept.hold !== undefined || busy.has(request.id)) continue;
      if (firstWork(team).places!.includes(lead)) {
        // Nobody refines it, so it is a single task.
        const { title, description } = request.kept;
        request.change({ state: "working" });
        makeReady(team, { title, description, request: request.id, madeBy: person, waitsFor: [] });
        continue;
      }
      const member = hasRoomFor() ? freeAt(team, [lead]) : undefined;
      if (member === undefined) continue;
      request.change({ state: "refining" });
      begin(request, member);
    }
  }

  const tasksOf = (request: Job) => byAge(jobs.tasks.values()).filter(({ kept }) => kept.request === request.id);
  const isDone = (task: Task) => columnOf(task).type === "done";
  /** Whether another task in the same shared folder has been begun and is not done. */
  const isFolderInUse = (task: Task) => {
    const { project } = teamOf(task);
    return [...jobs.tasks.values()].some((other) => other !== task && teamOf(other).project === project && ["work", "approve"].includes(columnOf(other).type) && (other.kept.member !== undefined || other.kept.folder !== undefined));
  };

  function finishRequests() {
    for (const request of jobs.requests.values()) {
      if (request.kept.state !== "working") continue;
      if (tasksOf(request).every(isDone)) request.change({ state: "finished", finished: Date.now() });
    }
  }

  /** The keys of the questions that are open. */
  let asked = new Set<string>();
  function askPeople() {
    const wanted: QuestionGiven[] = [];
    for (const job of allJobs()) {
      const { hold: why, title, team, member, result } = job.kept;
      const common = { leadsTo: `#/orchestrator/teams/${lastPart(team)}/${job.key}`, ...(job.type === "task" && { task: job.id }) };
      if (why !== undefined) {
        wanted.push({
          ...common, key: `${job.key}-stopped`, name: `${job.label} has stopped`, text: `${/[.?!]$/.test(why) ? why : `${why}.`} Shall “${title}” go on?`, ...(member !== undefined && { member }),
          choices: [{ value: "go-on", name: "Resume", hasComment: true, commentLabel: "What the agent is to know, if you want to say something" }],
          onAnswer: (_, comment) => jobCalls.goOn(job, comment),
        });
      } else if (job.type === "task" && columnOf(job).type === "approve") {
        wanted.push({
          ...common, key: `${job.key}-approval`, name: `${job.label} waits for approval`, text: `“${title}” is finished. Approve it, and it is merged into ${teamOf(job).works.branch}.`, ...(result && { detail: result }),
          choices: [{ value: "approve", name: "Approve" }, { value: "back", name: "Send back", hasComment: true, commentLabel: "What is to be different" }],
          onAnswer: (choice, comment) => (choice === "approve" ? jobCalls.approve(job) : jobCalls.sendBack(job, comment)),
        });
      }
    }
    const keys = new Set(wanted.map(({ key }) => key));
    for (const key of asked) if (!keys.has(key)) questions.close(key);
    for (const each of wanted) questions.open(each);
    asked = keys;
  }

  const placeOf = ({ kept: { folder, branch } }: Task): TaskPlace | undefined => (folder === undefined ? undefined : { folder, ...(branch !== undefined && { branch }) });
  /** Commits what has been done in the folder of a task, and says whether there was anything. */
  async function commit(task: Task, by = "Agents 1"): Promise<boolean> {
    const place = placeOf(task);
    return place !== undefined && teamOf(task).works.commit(place, `${task.label}: ${task.kept.title}`, by);
  }

  /** Takes a task from whoever has it and puts it into a column, when what it has done is committed. One that comes to the end is merged. */
  async function enter(task: Task, column: Column, changes: Partial<TaskKept> = {}): Promise<void> {
    const { works } = teamOf(task);
    const { title } = task.kept;
    const place = placeOf(task);
    if (column.type === "done" && place) {
      const { conflicts } = await works.finish(place, `${task.label}: ${title}`);
      if (conflicts.length > 0) {
        return task.change({ ...nobody, column: firstWork(teamOf(task)).key, notes: noted(task, { from: "F1", text: conflictText(conflicts, works.branch), isBack: true }) });
      }
    }
    if (isThere(task)) task.change({ ...nobody, ...changes, column: column.key, ...(column.type === "done" && { finished: Date.now(), hold: undefined }) });
  }

  const firstWork = (team: Team) => team.plan.columns.find(({ type }) => type === "work")!;
  const noted = (task: Task, note: Omit<TaskNote, "at">): TaskNote[] => [...task.kept.notes, { ...note, at: Date.now() }];

  /** Makes a task whose description is finished. */
  function makeReady(team: Team, given: Pick<TaskKept, "title" | "description" | "request" | "madeBy" | "waitsFor">): Task {
    const column = team.plan.columns.find(({ type }) => type !== "describe")!;
    const task = jobs.makeTask({ ...given, team: team.id, column: column.key, tokensAllowed: limits().tokensPerTask });
    review();
    return task;
  }

  /** What changes when a person lets a job go on. */
  function goOnChanges({ kept }: Job): Partial<Assignment> & { returns?: number } {
    return { hold: undefined, ...("returns" in kept && { returns: 0 }), ...(kept.tokensUsed >= kept.tokensAllowed && { tokensAllowed: kept.tokensUsed + limits().tokensPerTask }) };
  }

  function stopTeam(team: Team) {
    team.setPaused(true);
    for (const task of jobs.tasks.values()) if (task.kept.team === team.id) preparing.get(task.id)?.abort();
    for (const { id } of team.members) interrupt(id);
  }

  const jobCalls: JobCalls = {
    async move(task, key) {
      const column = teamOf(task).plan.columns.find((each) => each.key === key);
      if (!column) throw new F1Error("not-found", "There is no such column");
      if (key === task.kept.column) return;
      if (column.type === "done") throw new F1Error("invalid", "Approve it instead, so that its work is merged");
      if (isDone(task)) throw new F1Error("conflict", "It is done and merged. Make a new task for more");
      await doing(task, async () => {
        interrupt(task.kept.member);
        // While a conflict is not solved, it stays in the folder as it is, for whoever gets the task next.
        await commit(task).catch((error: Error) => console.error(`${task.label} is moved without a commit: ${error.message}`));
        await enter(task, column, { hold: undefined, returns: 0 });
      });
    },
    async approve(task) {
      if (columnOf(task).type !== "approve") throw new F1Error("conflict", "It is not finished yet");
      await doing(task, async () => {
        // Whoever approves has only seen what was committed.
        if (await commit(task)) throw new F1Error("conflict", "Something in its folder has been changed since it was reported. Look at what it changes again, and then approve it");
        await enter(task, teamOf(task).plan.columns.at(-1)!);
      });
    },
    async sendBack(task, comment) {
      if (columnOf(task).type !== "approve") throw new F1Error("conflict", "It is not finished yet");
      await doing(task, async () => task.change({ ...nobody, column: firstWork(teamOf(task)).key, returns: 0, notes: noted(task, { from: "The person", text: comment ?? "Look at it again.", isBack: true }) }));
    },
    async changes({ kept }) {
      if (kept.folder === undefined) return "";
      return teams.get(kept.team)!.works.changes({ folder: kept.folder, ...(kept.branch !== undefined && { branch: kept.branch }) });
    },
    async goOn(job, comment) {
      const { member, hold: why } = job.kept;
      if (why === undefined) throw new F1Error("conflict", "It has not stopped");
      // Otherwise it would work on although the tokens of the day are used, since only a team that is not stopped is stopped by that.
      if (teamOf(job).paused) throw new F1Error("conflict", "The team is stopped. Let the team go on first");
      nudges.delete(job.id);
      const changes = goOnChanges(job);
      if (job.type === "task" && comment !== undefined) job.change({ notes: noted(job, { from: "The person", text: comment }) });
      const state = member === undefined ? undefined : members.stateOf(member);
      if (member !== undefined && state?.status === "stopped") {
        // It gets a new session as soon as its program runs again.
        return doing(job, async () => {
          await members.restart(member);
          job.change({ ...changes, session: undefined, resume: comment ?? goOnText });
        });
      }
      // Its agent goes on when there is room for it. Without an agent, it is handed out like the others.
      job.change({ ...changes, ...(member !== undefined && { resume: comment ?? goOnText }) });
      review();
    },
    async remove(job) {
      preparing.get(job.id)?.abort();
      interrupt(job.kept.member);
      if (job.type === "request") for (const task of tasksOf(job)) await jobCalls.remove(task);
      job.remove();
      for (const { kept, change } of jobs.tasks.values()) if (kept.waitsFor.includes(job.id)) change({ waitsFor: kept.waitsFor.filter((id) => id !== job.id) });
      review();
    },
  };

  /** All jobs of the team, when none of them is left to do. */
  function withoutOpen(team: Team): Job[] {
    const its = allJobs().filter(({ kept }) => kept.team === team.id);
    const open = its.filter((job) => (job.type === "task" ? !isDone(job) : job.kept.state !== "finished"));
    if (open.length > 0) throw new F1Error("conflict", `It still has work to do: ${open.map(({ label }) => label).join(", ")}. Finish or remove that first`);
    return its;
  }

  const teamCalls: TeamCalls = {
    request(team, text) {
      const description = text.trim();
      if (!description) throw new F1Error("invalid", "Write what you want first");
      const [firstLine = ""] = description.split("\n");
      const request = jobs.makeRequest({ title: firstLine.length > 80 ? `${firstLine.slice(0, 79).trimEnd()}…` : firstLine, description, team: team.id, tokensAllowed: limits().tokensPerTask });
      review();
      return request.id;
    },
    addTask(team, { title, description, ready }) {
      const { columns } = team.plan;
      const given = { title, description, madeBy: person, waitsFor: [] };
      if (ready || columns[0]!.type !== "describe") return makeReady(team, given).id;
      return jobs.makeTask({ ...given, team: team.id, column: columns[0]!.key, tokensAllowed: limits().tokensPerTask }).id;
    },
    stop: stopTeam,
    stopAll() {
      const all = teams.all();
      for (const team of all) if (!team.paused) stopTeam(team);
      for (const id of members.ids()) if (!teams.of(id)) interrupt(id);
    },
    goOn(team) {
      if (usage.today() >= limits().tokensPerDay) throw new F1Error("conflict", "The tokens of today have been used. Allow more under Configuration in Admin, or go on tomorrow");
      team.setPaused(false);
      for (const job of allJobs()) {
        const { member, hold: why, resume } = job.kept;
        if (job.kept.team === team.id && member !== undefined && why === undefined && !busy.has(job.id)) job.change({ resume: resume ?? goOnText });
      }
      review();
    },
    beforeRemove(team) {
      for (const job of withoutOpen(team)) job.remove();
      review();
    },
    changePlan(team, change) {
      const its = withoutOpen(team);
      change();
      // All of them are done, in a column that can have got another key.
      for (const job of its) if (job.type === "task") job.change({ column: team.plan.columns.at(-1)!.key });
      review();
    },
  };

  return {
    jobCalls,
    teamCalls,
    review,
    jobOf,
    giveTask(member, { title, description, after }) {
      const job = jobOf(member);
      if (!job) throw new F1Error("not-found", "You have no user request, so there is nothing to make tasks for");
      const request = job.type === "request" ? job.id : job.kept.request;
      const team = teamOf(job);
      const others = byAge(jobs.tasks.values()).filter(({ kept }) => kept.team === team.id && kept.request === request);
      const same = others.find(({ kept }) => kept.title.toLowerCase() === title.toLowerCase());
      if (same) throw new F1Error("conflict", `${same.label} has this title already`);
      if (others.length >= mostTasks) throw new F1Error("conflict", `There are ${mostTasks} tasks for it already, and no more can be made. Report what you have`);
      const waitsFor = after.map((number) => {
        const found = [...jobs.tasks.values()].find(({ label, kept }) => label === `Task ${number}` && kept.team === team.id);
        if (!found) throw new F1Error("not-found", `There is no task ${number} that it can come after. There are ${others.map(({ label }) => label).join(", ") || "none"}`);
        return found.id;
      });
      return makeReady(team, { title, description, madeBy: member, waitsFor, ...(request !== undefined && { request }) });
    },
    spend(member, tokens) {
      const job = jobOf(member);
      if (tokens <= 0) return;
      if (job) spend(job, tokens);
      else useToday(tokens);
    },
    taskOf: (session) => sessions.get(session),
    beforeSend(member) {
      if (!hasRoomFor(member)) {
        const { agentsAtOnce, tokensPerDay } = limits();
        if (usage.today() >= tokensPerDay) throw new F1Error("conflict", "The tokens of today have been used. Allow more under Configuration in Admin, or go on tomorrow");
        throw new F1Error("conflict", `${agentsAtOnce} ${agentsAtOnce === 1 ? "agent works" : "agents work"} already, and no more may do so at once. Write again when one of them is finished`);
      }
      beingTold.add(member);
      return () => {
        beingTold.delete(member);
        review();
      };
    },
    touched(member, touch) {
      const job = jobOf(member);
      if (!job) return;
      const { name } = members.stateOf(member)!;
      if (touch !== "send") preparing.get(job.id)?.abort();
      if (touch === "send") {
        nudges.delete(job.id);
        if (job.kept.hold !== undefined || job.kept.resume !== undefined) job.change({ ...goOnChanges(job), resume: undefined });
      } else if (touch === "interrupt") job.change({ hold: `A person interrupted ${name}` });
      // Its conversation is over, so it gets a new one when it goes on.
      else job.change({ hold: `A person stopped ${name}`, session: undefined });
      review();
    },
    async report(member, outcome, result) {
      const job = jobOf(member);
      if (!job) throw new F1Error("not-found", "You have no task, so there is nothing to report");
      const { name } = members.stateOf(member)!;
      const over = "Your work with it is over. Stop now, and use no more tools.";
      if (outcome === "stuck") {
        job.change({ result, ...(job.type === "task" && { notes: noted(job, { from: name, member, text: result }) }) });
        // It is not interrupted, since it is about to stop by itself.
        job.change({ hold: `${name} cannot go on: ${result}` });
        review();
        return "A person has been told, and answers you here. Stop now, and use no more tools.";
      }
      if (job.type === "request") {
        if (outcome === "back") throw new F1Error("invalid", "A user request cannot be sent back. Ask the person instead");
        if (tasksOf(job).length === 0 && !warned.has(job.id)) {
          warned.add(job.id);
          throw new F1Error("conflict", "You have made no task, so nobody would do anything. Make the tasks with give_task. If nothing is to be done, report again");
        }
        job.change({ ...nobody, state: "working", result });
        review();
        return over;
      }
      const team = teamOf(job);
      const column = columnOf(job);
      if (outcome === "back") {
        const before = workBefore(team, column);
        if (!before) throw new F1Error("invalid", "There is nobody before you to send it back to. If you cannot go on, use the outcome stuck");
        const returns = job.kept.returns + 1;
        // Together with the move, or it would be handed out in between.
        const why = returns >= mostReturns ? { hold: `It has been sent back ${returns} times, the last time by ${name}: ${result}` } : {};
        await doing(job, async () => {
          await commit(job, name);
          await enter(job, before, { returns, notes: noted(job, { from: name, member, text: result, isBack: true }), result, ...why });
        });
        return `It has been sent back. ${over}`;
      }
      const next = team.plan.columns[team.plan.columns.indexOf(column) + 1]!;
      await doing(job, async () => {
        await commit(job, name);
        await enter(job, next, { notes: noted(job, { from: name, member, text: result }), result });
      });
      return `It has been handed over. ${over}`;
    },
  };
}

const byAge = (tasks: Iterable<Task>) => [...tasks].sort((first, second) => Number(lastPart(first.key)) - Number(lastPart(second.key)));
/** Of `orchestrator/team-1` it is `team-1`, and of `task-3` it is `3`. */
const lastPart = (id: string) => (id.includes("/") ? id.slice(id.indexOf("/") + 1) : id.slice(id.lastIndexOf("-") + 1));
const inWords = (tokens: number) => tokens.toLocaleString("en-GB");
