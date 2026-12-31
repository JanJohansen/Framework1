import { defineType, F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { requestTypeName, taskTypeName, type RequestState, type TaskNote } from "../types/own-types.ts";

const text = { type: "string@1", maxLength: 100_000 } as const;
const title = { type: "string@1", maxLength: 200 } as const;
const texts = { type: "list@1", items: "string@1" } as const;
const comment = { valueType: text, optional: true, description: "What the agent is told" } as const;
const number = (name: string, description: string) => ({ portType: "state", valueType: "number@1", name, description }) as const;
const id = (name: string, description: string) => ({ portType: "state", valueType: "string@1", name, description }) as const;

/** What a task and a user request both have, since an agent can have either. */
const jobOutputs = {
  team: id("Team", "The ID of the team"),
  description: { portType: "state", valueType: "string@1", name: "Description", description: "What is wanted" },
  member: id("Agent", "The ID of the agent that has it now. Missing when nobody has it"),
  session: id("Session", "The conversation in which it is worked on"),
  hold: { portType: "state", valueType: "string@1", name: "Stopped", description: "Why it does not go on before a person has answered. Missing when it goes on" },
  resume: { portType: "state", valueType: "string@1", name: "Goes on with", description: "What its agent is told when it is its turn. Missing when it does not wait for its turn" },
  result: { portType: "state", valueType: "string@1", name: "Result", description: "What was reported last" },
  tokensUsed: number("Tokens used", "In and out together, in all of its sessions"),
  tokensAllowed: number("Tokens allowed", "It stops and asks when it has used so many"),
  tokensCounted: { ...number("Tokens counted", "How many of the present session are in the tokens used"), group: "setting" },
  created: { portType: "state", valueType: "date-time@1", name: "Created", description: "When it was made" },
  finished: { portType: "state", valueType: "date-time@1", name: "Finished", description: "When it was done. Missing until then" },
} as const;

const taskType = defineType({
  name: taskTypeName,
  names: { one: "Task", several: "Tasks" },
  description: "A piece of work for an agent, which goes over the board of its team",
  outputs: {
    ...jobOutputs,
    request: id("User request", "The ID of what it is a part of, if it is"),
    column: { portType: "state", valueType: "string@1", name: "Column", description: "The key of its column on the board" },
    madeBy: { portType: "state", valueType: "string@1", name: "Made by", description: "The ID of the agent that made it, or person" },
    waitsFor: { portType: "state", valueType: texts, name: "Waits for", description: "The IDs of the tasks that must be done first" },
    notes: { portType: "state", valueType: "json@1", name: "Notes", description: "What agents have reported, and why it was sent back" },
    returns: number("Sent back", "How many times agents have sent it back since a person looked at it"),
    folder: { portType: "state", valueType: "string@1", name: "Folder", description: "Where it is worked on. Missing until somebody has begun" },
    branch: { portType: "state", valueType: "string@1", name: "Branch", description: "That of Git. Missing when it shares the folder of the project" },
    preparing: { portType: "state", valueType: "string@1", name: "Preparing", description: "The command that F1 runs in its new folder now. Missing when none is run" },
    prepared: { portType: "state", valueType: "boolean@1", name: "Prepared", description: "The command for a new folder has been run in its folder", group: "setting" },
  },
  calls: {
    save: { name: "Save", description: "An agent that has the task is not told, but the next one is", forAdministrators: true, arguments: { title: { valueType: title }, description: { valueType: text } } },
    move: { name: "Move", description: "Moves it to another column. An agent that has it stops", forAdministrators: true, arguments: { column: { valueType: "string@1", description: "The key of the column" } } },
    approve: { name: "Approve", description: "Merges it into the main branch of the project, and it is done", forAdministrators: true },
    sendBack: { name: "Send back", description: "Whoever did it gets it again", forAdministrators: true, arguments: { comment } },
    goOn: { name: "Go on", description: "For one that has stopped", forAdministrators: true, arguments: { comment } },
    changes: { name: "What it changes", description: "The difference to the main branch, as Git shows it", forAdministrators: true, result: "string@1" },
    remove: { name: "Remove", description: "Its folder and its branch stay, since they can have work in them", forAdministrators: true },
  },
});

const requestType = defineType({
  name: requestTypeName,
  names: { one: "User request", several: "User requests" },
  description: "What a person asks a team for. It is refined into tasks",
  outputs: {
    ...jobOutputs,
    state: { portType: "state", valueType: { type: "enum@1", choices: [{ value: "waiting", name: "Waiting" }, { value: "refining", name: "Being refined" }, { value: "working", name: "Being worked on" }, { value: "finished", name: "Finished" }] }, name: "State", description: "How far it has come" },
  },
  calls: {
    goOn: { name: "Go on", description: "For one that has stopped", forAdministrators: true, arguments: { comment } },
    remove: { name: "Remove", description: "Its tasks are removed too", forAdministrators: true },
  },
});

/** What a task and a user request both have. */
export interface Assignment {
  readonly member?: string;
  readonly session?: string;
  readonly hold?: string;
  readonly resume?: string;
  readonly result?: string;
  readonly tokensUsed: number;
  readonly tokensAllowed: number;
  readonly tokensCounted: number;
}
interface JobKept extends Assignment {
  readonly title: string;
  readonly description: string;
  readonly team: string;
  readonly created: number;
  readonly finished?: number;
}
export interface TaskKept extends JobKept {
  readonly request?: string;
  readonly column: string;
  readonly madeBy: string;
  readonly waitsFor: readonly string[];
  readonly notes: readonly TaskNote[];
  readonly returns: number;
  readonly folder?: string;
  readonly branch?: string;
  readonly preparing?: string;
  readonly prepared?: boolean;
}
export interface RequestKept extends JobKept {
  readonly state: RequestState;
}

interface Kept<Type> {
  readonly id: string;
  /** The last part of the ID, such as `task-3`. */
  readonly key: string;
  /** Such as `Task 3`. */
  readonly label: string;
  readonly kept: Type;
  change(changes: Partial<Type>): void;
  remove(): void;
}
export type Task = Kept<TaskKept> & { readonly type: "task" };
export type UserRequest = Kept<RequestKept> & { readonly type: "request" };
/** What an agent can have to do. */
export type Job = Task | UserRequest;

/** What people do with tasks and user requests. */
export interface JobCalls {
  move(task: Task, column: string): Promise<void>;
  approve(task: Task): Promise<void>;
  sendBack(task: Task, comment: string | undefined): Promise<void>;
  changes(task: Task): Promise<string>;
  goOn(job: Job, comment: string | undefined): Promise<void>;
  remove(job: Job): Promise<void>;
}

/** The tasks and the user requests, as objects that are saved. What happens with them is decided by `startWork`. Get them with `startJobs`. */
export interface Jobs {
  readonly tasks: ReadonlyMap<string, Task>;
  readonly requests: ReadonlyMap<string, UserRequest>;
  makeTask(given: Pick<TaskKept, "title" | "description" | "team" | "request" | "column" | "madeBy" | "waitsFor" | "tokensAllowed">): Task;
  makeRequest(given: Pick<RequestKept, "title" | "description" | "team" | "tokensAllowed">): UserRequest;
}

const countsType = defineType({
  name: "orchestrator.job-counts@1",
  names: { one: "Numbers of tasks" },
  isSystem: true,
  description: "Which numbers have been used, so that none is used again",
  outputs: { tasks: number("Tasks", "How many have ever been made"), requests: number("User requests", "How many have ever been made") },
});

/** `calls` is asked for only when somebody calls, since it needs the jobs itself. */
export function startJobs(f1: Client, saved: ReadonlyMap<string, LiveObject>, calls: () => JobCalls): Jobs {
  const tasks = new Map<string, Task>();
  const requests = new Map<string, UserRequest>();
  const savedCount = (name: string) => (saved.get(`${f1.name}/job-counts`)?.outputs[name]?.value as number | undefined) ?? 0;
  const made = { tasks: savedCount("tasks"), requests: savedCount("requests") };
  const counts = f1.announce("job-counts", { type: [countsType], name: "Numbers of tasks", persist: true, outputs: { tasks: { value: made.tasks }, requests: { value: made.requests } } });
  function nextKey(what: "tasks" | "requests"): string {
    counts.patch({ outputs: { [what]: { value: ++made[what] } } });
    return `${what === "tasks" ? "task" : "request"}-${made[what]}`;
  }
  const text = (comment: string | undefined) => comment?.trim() || undefined;

  function startTask(key: string, first: TaskKept): Task {
    let kept = first;
    const object = f1.announce(key, {
      type: [taskType],
      name: kept.title,
      persist: true,
      tags: { team: [kept.team], ...(kept.request !== undefined && { request: [kept.request] }) },
      outputs: outputsOf(kept, taskType.outputs) as never,
      onCall: {
        save: ({ title, description }) => task.change({ title: nameFrom(title, "A task"), description: description.trim() }),
        move: ({ column }) => calls().move(task, column),
        approve: () => calls().approve(task),
        sendBack: ({ comment }) => calls().sendBack(task, text(comment)),
        goOn: ({ comment }) => calls().goOn(task, text(comment)),
        changes: () => calls().changes(task),
        remove: () => calls().remove(task),
      },
    });
    const task: Task = {
      type: "task", id: object.id, key, label: `Task ${key.split("-")[1]}`,
      get kept() { return kept; },
      change(changes) {
        kept = { ...kept, ...changes };
        object.patch({ ...(changes.title !== undefined && { name: kept.title }), outputs: outputsOf(kept, taskType.outputs, changes) as never });
      },
      remove() {
        tasks.delete(object.id);
        object.remove();
      },
    };
    tasks.set(object.id, task);
    return task;
  }

  function startRequest(key: string, first: RequestKept): UserRequest {
    let kept = first;
    const object = f1.announce(key, {
      type: [requestType],
      name: kept.title,
      persist: true,
      tags: { team: [kept.team] },
      outputs: outputsOf(kept, requestType.outputs) as never,
      onCall: { goOn: ({ comment }) => calls().goOn(request, text(comment)), remove: () => calls().remove(request) },
    });
    const request: UserRequest = {
      type: "request", id: object.id, key, label: `User request ${key.split("-")[1]}`,
      get kept() { return kept; },
      change(changes) {
        kept = { ...kept, ...changes };
        object.patch({ outputs: outputsOf(kept, requestType.outputs, changes) as never });
      },
      remove() {
        requests.delete(object.id);
        object.remove();
      },
    };
    requests.set(object.id, request);
    return request;
  }

  for (const [objectId, { type, name, outputs }] of saved) {
    const kept = { title: name ?? objectId, ...Object.fromEntries(Object.entries(outputs).flatMap(([output, { value }]) => (value === undefined || value === null ? [] : [[output, value]]))) };
    const key = objectId.slice(f1.name.length + 1);
    if (type.includes(taskTypeName)) startTask(key, kept as unknown as TaskKept);
    else if (type.includes(requestTypeName)) startRequest(key, kept as unknown as RequestKept);
  }

  const fresh = () => ({ tokensUsed: 0, tokensCounted: 0, created: Date.now() });
  return {
    tasks,
    requests,
    makeTask(given) {
      if (!given.title.trim()) throw new F1Error("invalid", "The task needs a title");
      return startTask(nextKey("tasks"), { ...fresh(), notes: [], returns: 0, ...given, title: nameFrom(given.title, "A task"), description: given.description.trim() });
    },
    makeRequest: (given) => startRequest(nextKey("requests"), { ...fresh(), state: "waiting", ...given }),
  };
}

/** Every output of the type that is in `only`, or all of them. A value that is missing is taken away. */
function outputsOf(kept: object, outputs: object, only: object = outputs): Record<string, { value: unknown }> {
  return Object.fromEntries(Object.keys(outputs).filter((name) => name in only).map((name) => [name, { value: (kept as Record<string, unknown>)[name] ?? null }]));
}
