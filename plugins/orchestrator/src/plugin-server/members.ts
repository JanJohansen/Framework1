import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { defineType, F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { agent, harnessType, modes, statuses, type AgentStatus, type AgentTool, type Entry, type Mode, type Question } from "@f1/orchestrator-sdk";
import { memberTypeName, permissionChoices, type AgentAction } from "../types/own-types.ts";
import { createAnswers, type Answers } from "./answers.ts";
import type { Definitions, NamedDefinition } from "./definitions.ts";
import { existingFolder, removeIfEmpty } from "./folder.ts";
import type { Questions } from "./questions.ts";

const text = { type: "string@1", maxLength: 100_000 } as const;
const name = { type: "string@1", maxLength: 80 } as const;
const texts = { type: "list@1", items: "string@1" } as const;
const mode = { type: "enum@1", choices: modes } as const;

const memberType = defineType({
  name: memberTypeName,
  names: { one: "Agent", several: "Agents" },
  description: "An AI agent, which stays when F1 is started again. A harness runs it",
  outputs: {
    answered: { portType: "event", valueType: "string@1", name: "Answered", description: "The complete answer, once for each. What it says before it uses a tool is not one" },
    status: { portType: "state", valueType: { type: "enum@1", choices: statuses }, name: "Status", description: "Whether it can be given work" },
    definition: { portType: "state", valueType: "string@1", name: "Definition", description: "The ID of the agent definition" },
    team: { portType: "state", valueType: "string@1", name: "Team", description: "The ID of its team. Missing when it has none" },
    folder: { portType: "state", valueType: "string@1", name: "Folder", description: "Where it works when it has no task" },
    agent: { portType: "state", valueType: "string@1", name: "Agent", description: "The ID of the agent that the harness runs for it. Missing while there is none" },
    session: { portType: "state", valueType: "string@1", name: "Session", description: "Its present conversation. Missing when it has none" },
    actions: {
      portType: "state",
      valueType: { type: "list@1", items: { type: "record@1", fields: { at: "date-time@1", name: "string@1", link: "string@1", what: "string@1" } } },
      name: "Done",
      description: "What it has done and changed with tools of F1, such as turning on a lamp, with the latest first",
    },
    problem: { portType: "state", valueType: "string@1", name: "Problem", description: "Why no harness runs it. Missing when nothing is wrong" },
    mode: { portType: "state", valueType: mode, name: "Permission mode", description: "What it does without asking" },
    models: { portType: "state", valueType: texts, name: "Models", description: "The first that can be used is used. Without any, it is the one that is loaded" },
    allowedCommands: { portType: "state", valueType: texts, name: "Allowed commands", description: "Those that it runs without asking" },
  },
  calls: {
    send: { name: "Send", description: "Tells it something. It begins a session if it has none", accessLevel: "change", arguments: { text: { valueType: text } } },
    interrupt: { name: "Interrupt", description: "It stops what it does, and keeps its conversation", accessLevel: "change" },
    stop: { name: "Stop", description: "It stops, and its session is over", accessLevel: "change" },
    restart: { name: "Restart", description: "Restarts its harness. Its session is over", accessLevel: "change" },
    setMode: { name: "Set the permission mode", description: "It holds at once, also while the agent works", accessLevel: "change", arguments: { mode: { valueType: mode } } },
    setModels: { name: "Set the models", description: "In the order in which they are tried", accessLevel: "change", arguments: { models: { valueType: texts } } },
    setAllowedCommands: { name: "Set the allowed commands", description: "For one in a team, they are those of the project", accessLevel: "change", arguments: { commands: { valueType: texts } } },
    remove: { name: "Remove", description: "The agent ends. What it has done stays in the log. One in a team ends with the team", accessLevel: "change" },
  },
});

const makerType = defineType({
  name: "orchestrator.members@1",
  names: { one: "Maker of members" },
  isSystem: true,
  description: "Makes agents from their definitions",
  outputs: { made: { portType: "state", valueType: "number@1", name: "Created", description: "How many have been created in total. The number of a removed one is not reused" } },
  calls: {
    create: {
      name: "Create an agent",
      description: "Returns its ID",
      accessLevel: "change",
      arguments: { name: { valueType: name }, definition: { valueType: "string@1", description: "The ID of the agent definition" }, folder: { valueType: "string@1", optional: true, description: "The whole path of a folder on the computer of F1, where it works. Without one, it gets an empty folder of its own" } },
      result: "string@1",
    },
  },
});

/** What is saved of a member. */
interface Kept {
  readonly name: string;
  readonly definition: string;
  readonly folder: string;
  readonly team?: string;
  readonly session?: string;
  readonly mode: Mode;
  readonly models: readonly string[];
  readonly allowedCommands: readonly string[];
  /** What it has done with the tools of F1, the latest first. */
  readonly actions?: readonly AgentAction[];
}

/** What a member is given to do. */
export interface Work {
  /** The name of the new session. It gets one by itself otherwise. */
  readonly session?: string;
  readonly text: string;
  readonly folder: string;
  readonly allowedCommands: readonly string[];
  /** What it must know besides its definition, such as who its colleagues are. */
  readonly instructions?: string;
  readonly tools?: readonly AgentTool[];
}

/**
 * The agents as members, which last although the harnesses that run them come and go. Get them with `startMembers`. It asks the harness of each member for an agent whenever
 * there is none, such as after a restart, and opens what the agents ask as questions.
 */
export interface Members {
  /** The ID of the member that an agent of a harness is, or `undefined` for one of somebody else. */
  memberOf(agent: string): string | undefined;
  /** Those that use a definition. */
  namesWith(definition: string): string[];
  definitionChanged(id: string, now: NamedDefinition, before: NamedDefinition): void;
  /** Begins a new session, and returns its name. */
  begin(member: string, work: Work): Promise<string>;
  /** Makes one for a team, and returns its ID. */
  make(given: { name: string; definition: string; folder: string; team: string; allowedCommands: readonly string[] }): string;
  /** Also one of a team. */
  remove(member: string): void;
  /** The IDs of all, also of those without a team. */
  ids(): string[];
  /** `undefined` when there is no such member. */
  stateOf(member: string): MemberState | undefined;
  /** Tells it something in its present session. */
  tell(member: string, text: string, from?: string): Promise<void>;
  interrupt(member: string): Promise<void>;
  /** What it has told in its present session after an entry, from its harness, since the log can be a little behind. */
  entriesAfter(member: string, number: number): Promise<readonly (Entry & { readonly number: number })[]>;
  /** Starts its harness again. */
  restart(member: string): Promise<void>;
  /** It has said something or has read a message, so there can be an answer. */
  hasTold(member: string): void;
  /** Adds something to the list of what it has done in F1. */
  noteAction(member: string, action: AgentAction): void;
  /** Changes what it runs without asking, without calling `onAllowed`. */
  allow(member: string, commands: readonly string[]): void;
}

/** How a member is now. */
export interface MemberState {
  readonly name: string;
  readonly definition: NamedDefinition;
  readonly definitionId: string;
  /** That of its agent. Missing while no harness runs it, such as right after a start. */
  readonly status?: AgentStatus;
  readonly session?: string;
  readonly tokensUsed?: number;
  /** Why it stopped by itself. */
  readonly problem?: string;
  /** Where its present session works. Missing when that is not known, such as after a restart of F1. */
  readonly sessionFolder?: string;
}

/** What a person has done with a member directly. */
export type Touch = "send" | "interrupt" | "stop";

export interface MembersOptions {
  /** Has a folder for each agent that is not given another. */
  readonly agentsFolder: string;
  readonly saved: ReadonlyMap<string, LiveObject>;
  readonly definitions: Definitions;
  readonly questions: Questions;
  /** The tools of F1 that the definition gives, and what the agent must know about them. */
  toolsOf(definition: string): Promise<{ tools: readonly AgentTool[]; instructions?: string }>;
  /** Anything about any of the agents has changed. */
  onChange(): void;
  /** The list of commands of a member of a team has changed, such as with "Always allow this". */
  onAllowed(member: string, commands: readonly string[]): void;
  /** Called before a person sends a member something. Fails with the reason when it may not work now. What it returns is called when the member has been told, or could not be. */
  beforeSend(member: string): () => void;
  /** How many requests to a model an agent may make for one message. */
  mostRequests(): number;
  /** The number of the last entry of a session that is in the log. The answers up to there were given before F1 was started again. */
  lastNumber(member: string, session: string): number;
  /** Called before a person interrupts or stops a member of a team, and after they have sent it something. */
  onTouch(member: string, touch: Touch): void;
}

interface Member {
  readonly id: string;
  readonly kept: Kept;
  change(changes: Partial<Kept>): void;
  show(changes: { agent?: string | null; problem?: string | null; status?: AgentStatus }): void;
  answered(text: string): void;
  begin(work: Work): Promise<string>;
  remove(): void;
}

/** How many of the things that an agent has done in F1 are kept. */
const mostActions = 50;

/** A name for a session, which no other has. */
export const newSession = () => `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 4)}`;

const keyPattern = /^(.+)\/agent\/(member-\d+)$/;

export async function startMembers(f1: Client, { agentsFolder, saved, definitions, questions, toolsOf, onChange, onAllowed, beforeSend, mostRequests, lastNumber, onTouch }: MembersOptions): Promise<Members> {
  const members = new Map<string, Member>();
  const sessionFolders = new Map<string, string>();
  const harnesses = f1.subscribe({ type: harnessType, online: true }, ["outputs.usable.value"]);
  const agents = f1.subscribe({ type: agent, online: true }, ["outputs.session.value", "outputs.status.value", "outputs.question.value", "outputs.allowedCommands.value", "outputs.tokensUsed.value", "outputs.problem.value"]);
  const harnessOf = ({ definition }: Kept) => definitions.get(definition)?.harness;
  const keyOf = (id: string) => id.slice(f1.name.length + 1);
  const agentOf = ({ id, kept }: Member) => `${harnessOf(kept)}/agent/${keyOf(id)}`;
  /** That of the agent now, or an error that says why there is none. */
  function runningAgent(member: Member): string {
    const id = agentOf(member);
    if (!agents.data[id]) throw new F1Error("offline", `${member.kept.name} does not run. ${problemOf(member) ?? "It is being started"}`);
    return id;
  }
  const problemOf = ({ kept }: Member) => (harnesses.data[`${harnessOf(kept)}/type`] ? undefined : `The harness ${harnessOf(kept) ?? ""} is not there. Add its plugin in Admin`);

  /** The answers of each member in its present session. */
  const answers = new Map<string, { session: string; status?: AgentStatus | undefined; found: Answers }>();
  /** The sessions from before F1 was started, and how far they had come. */
  const earlier = new Map<string, { session: string; number: number }>();

  function followAnswers(member: Member) {
    const agent = agentOf(member);
    const { session, status } = agents.data[agent]?.outputs ?? {};
    if (session?.value === undefined) return;
    let followed = answers.get(member.id);
    if (followed?.session !== session.value) {
      followed?.found.stop();
      const before = earlier.get(member.id);
      const found = createAnswers({
        entriesAfter: (number) => entriesAfter(member, number),
        isFinished: () => agents.data[agentOf(member)]?.outputs.status?.value === "free",
        onAnswer: member.answered,
      }, before?.session === session.value ? before.number : 0);
      answers.set(member.id, (followed = { session: session.value, found }));
    }
    if (status?.value === "free" && followed.status !== "free") followed.found.look();
    followed.status = status?.value;
  }
  const entriesAfter = async (member: Member, number: number) => ((await f1.call(`${runningAgent(member)}:calls.entriesAfter`, { number })) as { entries: (Entry & { number: number })[] }).entries;

  /** Those that wait until the harness has said that a session has begun. */
  const arriving = new Set<() => void>();
  /** Finished when the agent is known to be in the session, or is gone. Another message would otherwise begin one more. */
  const arrived = (member: Member, session: string) =>
    new Promise<void>((resolve) => {
      const look = () => {
        const now = agents.data[agentOf(member)];
        if (now && now.outputs.session?.value !== session && members.has(member.id) && member.kept.session === session) return;
        arriving.delete(look);
        resolve();
      };
      arriving.add(look);
      look();
    });

  const ownFolder = (number: number) => join(agentsFolder, `member-${number}`);
  const isOwnFolder = (folder: string) => dirname(folder) === agentsFolder;

  function start(id: string, first: Kept) {
    let kept = first;
    // Backups do not have it.
    if (isOwnFolder(kept.folder)) mkdirSync(kept.folder, { recursive: true });
    /** What people and flows send, one at a time, so that two that come together are in the same session. */
    let sending: Promise<unknown> = Promise.resolve();
    if (kept.session !== undefined) earlier.set(id, { session: kept.session, number: lastNumber(id, kept.session) });
    const object = f1.announce(keyOf(id), {
      type: [memberType],
      name: kept.name,
      persist: true,
      tags: { definition: [kept.definition], ...(kept.team !== undefined && { team: [kept.team] }) },
      outputs: { status: { value: "stopped" }, ...(kept.team !== undefined && { team: { value: kept.team } }), definition: { value: kept.definition }, folder: { value: kept.folder }, mode: { value: kept.mode }, models: { value: [...kept.models] }, allowedCommands: { value: [...kept.allowedCommands] }, ...(kept.session !== undefined && { session: { value: kept.session } }), actions: { value: [...(kept.actions ?? [])] } },
      onCall: {
        send({ text }) {
          if (text.trim() === "") throw new F1Error("invalid", "Write something first");
          const sent = sending.then(() => send(text));
          sending = sent.catch(() => {});
          return sent;
        },
        async interrupt() {
          const agent = runningAgent(member);
          if (kept.team !== undefined) onTouch(id, "interrupt");
          await f1.call(`${agent}:calls.interrupt`);
        },
        async stop() {
          runningAgent(member);
          if (kept.team !== undefined) onTouch(id, "stop");
          await f1.call(`${runningAgent(member)}:calls.stop`);
          member.change({ session: undefined });
        },
        restart: () => restart(member),
        async setMode({ mode }) {
          member.change({ mode });
          if (agents.data[agentOf(member)]) await f1.call(`${agentOf(member)}:calls.setMode`, { mode });
        },
        async setModels({ models }) {
          member.change({ models });
          if (agents.data[agentOf(member)]) await f1.call(`${agentOf(member)}:calls.setModels`, { models });
        },
        async setAllowedCommands({ commands }) {
          const allowedCommands = [...new Set(commands.map((command) => command.trim()).filter(Boolean))];
          member.change({ allowedCommands });
          if (kept.team !== undefined) onAllowed(id, allowedCommands);
          if (agents.data[agentOf(member)]) await f1.call(`${agentOf(member)}:calls.setAllowedCommands`, { commands: allowedCommands });
        },
        remove() {
          if (kept.team !== undefined) throw new F1Error("conflict", "It belongs to a team, and ends with it");
          member.remove();
        },
      },
    });
    async function send(text: string) {
      const sent = beforeSend(id);
      try {
        const agent = runningAgent(member);
        // After a restart, the harness has forgotten the conversation.
        if (kept.session !== undefined && agents.data[agent]!.outputs.session?.value === kept.session) await f1.call(`${agent}:calls.send`, { text });
        else await arrived(member, await member.begin({ text, folder: kept.folder, allowedCommands: kept.allowedCommands }));
        if (kept.team !== undefined) onTouch(id, "send");
      } finally {
        sent();
      }
    }
    const member: Member = {
      id,
      get kept() {
        return kept;
      },
      change(changes) {
        kept = { ...kept, ...changes };
        const { session, mode, models, allowedCommands, actions = [] } = kept;
        object.patch({ outputs: { session: { value: session ?? null }, mode: { value: mode }, models: { value: [...models] }, allowedCommands: { value: [...allowedCommands] }, ...(changes.actions && { actions: { value: [...actions] } }) } });
      },
      answered: (text) => object.emit("answered", text),
      show: ({ agent, problem, status }) => object.patch({ outputs: { ...(status !== undefined && { status: { value: status } }), ...(agent !== undefined && { agent: { value: agent } }), ...(problem !== undefined && { problem: { value: problem } }) } }),
      remove() {
        members.delete(id);
        sessionFolders.delete(id);
        answers.get(id)?.found.stop();
        answers.delete(id);
        object.remove();
        if (isOwnFolder(kept.folder)) void removeIfEmpty(kept.folder);
        review();
      },
      async begin({ text, folder, allowedCommands, instructions, tools = [], session = newSession() }) {
        const agent = runningAgent(member);
        member.change({ session });
        sessionFolders.set(id, folder);
        const ofF1 = await toolsOf(kept.definition);
        await f1.call(`${agent}:calls.startSession`, { start: { session, folder, instructions: [instructionsOf(kept.name, definitions.get(kept.definition)!), instructions, ofF1.instructions].filter(Boolean).join("\n\n"), text, allowedCommands, tools: [...tools, ...ofF1.tools], mostRequests: mostRequests() } });
        return session;
      },
    };
    members.set(id, member);
  }

  async function restart(member: Member) {
    const agent = runningAgent(member);
    member.change({ session: undefined });
    await f1.call(`${agent.replace("/agent/", "/harness/")}:calls.restart`);
  }

  function add(kept: Kept): string {
    const id = `${f1.name}/member-${++made}`;
    maker.patch({ outputs: { made: { value: made } } });
    start(id, kept);
    review();
    return id;
  }

  let made = (saved.get(`${f1.name}/members`)?.outputs.made?.value as number | undefined) ?? 0;
  const maker = f1.announce("members", {
    type: [makerType],
    name: "Agents",
    persist: true,
    outputs: { made: { value: made } },
    onCall: {
      create({ name: given, definition, folder = "" }) {
        const wanted = definitions.get(definition);
        if (!wanted) throw new F1Error("not-found", "Choose an agent definition");
        const name = nameFrom(given, "An agent");
        return add({ name, definition, folder: folder.trim() === "" ? ownFolder(made + 1) : existingFolder(folder), mode: wanted.mode, models: wanted.models, allowedCommands: [] });
      },
    },
  });
  for (const [id, { type, name, outputs }] of saved) {
    if (!type.includes(memberTypeName)) continue;
    const value = <Value>(output: string) => outputs[output]?.value as Value;
    start(id, { name: name ?? id, definition: value("definition"), folder: value("folder"), team: value("team"), session: value("session"), mode: value("mode"), models: value("models"), allowedCommands: value("allowedCommands"), actions: value("actions") });
  }

  /** The agents that a harness is being asked to make or end. */
  const busy = new Set<string>();
  function once(id: string, act: () => Promise<unknown>, onError: (error: Error) => void) {
    if (busy.has(id)) return;
    busy.add(id);
    act().catch(onError).finally(() => busy.delete(id));
  }

  /** Before that, an agent that runs would be taken for one that does not. */
  let hasArrived = false;

  /** Makes the agents what they should be, whatever has happened. */
  function review() {
    if (!hasArrived) return;
    const wanted = new Set<string>();
    for (const member of members.values()) {
      const agent = agentOf(member);
      wanted.add(agent);
      const isThere = agents.data[agent] !== undefined;
      member.show({ agent: isThere ? agent : null, status: agents.data[agent]?.outputs.status?.value ?? "stopped", problem: isThere ? null : (problemOf(member) ?? null) });
      followAnswers(member);
      if (isThere || problemOf(member) !== undefined) continue;
      const { name, models, mode } = member.kept;
      once(agent, () => f1.call(`${harnessOf(member.kept)}/type:calls.create`, { key: keyOf(member.id), name, models, mode }), (error) => {
        // After a short loss of contact, the harness has it already and is about to say so.
        if (!agents.data[agent]) member.show({ problem: error.message });
      });
    }
    // One whose member is gone, or has got another harness.
    for (const agent of Object.keys(agents.data)) {
      if (keyPattern.test(agent) && !wanted.has(agent)) once(agent, () => f1.call(`${agent.replace("/agent/", "/harness/")}:calls.end`), (error) => console.error(`${agent} could not be ended: ${error.message}`));
    }
    askWhatWaits();
  }

  /** The key of the open question of each member. */
  const asking = new Map<string, string>();
  function askWhatWaits() {
    const open = new Set<string>();
    for (const member of members.values()) {
      const agent = agentOf(member);
      const question = agents.data[agent]?.outputs.question?.value as ({ id: string } & Question) | undefined;
      if (!question) continue;
      const key = `${keyOf(member.id)}-${question.id.toLowerCase().replaceAll(/[^a-z0-9-]/g, "-")}`;
      open.add(key);
      asking.set(key, member.id);
      questions.open({
        key, member: member.id, name: `${member.kept.name} asks`, text: question.text, detail: question.detail, entry: question.id,
        choices: question.choices.map((choice) => permissionChoices[choice]),
        leadsTo: `#/orchestrator/agents/${keyOf(member.id)}`,
        onAnswer: async (choice, comment) => void (await f1.call(`${agent}:calls.answer`, { question: question.id, choice, ...(comment !== undefined && { comment }) })),
      });
    }
    for (const key of [...asking.keys()]) {
      if (open.has(key)) continue;
      asking.delete(key);
      questions.close(key);
    }
  }

  agents.onChange((changes) => {
    for (const member of members.values()) {
      const agent = agentOf(member);
      const allowed = agents.data[agent]?.outputs.allowedCommands?.value as string[] | undefined;
      // "Always allow this" changes the list in the harness, and it is to last. An agent without a session has not been given the list yet. When something else has changed, the harness
      // may not have been told yet about a command that has been taken away.
      if (changes[agent]?.outputs?.allowedCommands !== undefined && allowed && member.kept.session !== undefined && agents.data[agent]!.outputs.session?.value === member.kept.session && !Bun.deepEquals(allowed, member.kept.allowedCommands)) {
        member.change({ allowedCommands: allowed });
        if (member.kept.team !== undefined) onAllowed(member.id, allowed);
      }
    }
    for (const look of [...arriving]) look();
    review();
    onChange();
  });
  harnesses.onChange(review);
  await Promise.all([agents.ready, harnesses.ready]);
  hasArrived = true;
  review();

  return {
    memberOf(agent) {
      const key = keyPattern.exec(agent)?.[2];
      return key && members.has(`${f1.name}/${key}`) ? `${f1.name}/${key}` : undefined;
    },
    namesWith: (definition) => [...members.values()].filter(({ kept }) => kept.definition === definition).map(({ kept }) => kept.name),
    definitionChanged(id, now, before) {
      for (const member of members.values()) {
        const { kept } = member;
        if (kept.definition !== id) continue;
        // What somebody has chosen for this agent alone stays.
        const mode = kept.mode === before.mode ? now.mode : kept.mode;
        const models = Bun.deepEquals(kept.models, before.models) ? now.models : kept.models;
        const agent = agentOf(member);
        const report = (error: Error) => console.error(`${kept.name} was not told about its new definition: ${error.message}`);
        if (agents.data[agent] && mode !== kept.mode) f1.call(`${agent}:calls.setMode`, { mode }).catch(report);
        if (agents.data[agent] && models !== kept.models) f1.call(`${agent}:calls.setModels`, { models }).catch(report);
        member.change({ mode, models });
      }
      review();
    },
    begin: async (id, work) => existing(id).begin(work),
    make({ name, definition, folder, team, allowedCommands }) {
      const { mode, models } = definitions.get(definition)!;
      return add({ name, definition, folder, team, mode, models, allowedCommands });
    },
    remove: (id) => members.get(id)?.remove(),
    ids: () => [...members.keys()],
    stateOf(id) {
      const member = members.get(id);
      if (!member) return undefined;
      const outputs = agents.data[agentOf(member)]?.outputs;
      return { name: member.kept.name, definition: definitions.get(member.kept.definition)!, definitionId: member.kept.definition, status: outputs?.status?.value as AgentStatus | undefined, session: outputs?.session?.value, tokensUsed: outputs?.tokensUsed?.value, problem: outputs?.problem?.value, sessionFolder: sessionFolders.get(id) };
    },
    tell: async (id, text, from) => void (await f1.call(`${runningAgent(existing(id))}:calls.send`, { text, ...(from !== undefined && { from }) })),
    interrupt: async (id) => void (await f1.call(`${runningAgent(existing(id))}:calls.interrupt`)),
    entriesAfter: async (id, number) => entriesAfter(existing(id), number),
    hasTold: (id) => answers.get(id)?.found.look(),
    restart: async (id) => restart(existing(id)),
    noteAction(id, action) {
      const member = members.get(id);
      member?.change({ actions: [action, ...(member.kept.actions ?? [])].slice(0, mostActions) });
    },
    allow(id, commands) {
      const member = existing(id);
      if (Bun.deepEquals(commands, member.kept.allowedCommands)) return;
      member.change({ allowedCommands: commands });
      const agent = agentOf(member);
      if (agents.data[agent]) f1.call(`${agent}:calls.setAllowedCommands`, { commands }).catch((error: Error) => console.error(`${member.kept.name} was not told about its commands: ${error.message}`));
    },
  };

  function existing(id: string): Member {
    const member = members.get(id);
    if (!member) throw new F1Error("not-found", `There is no agent ${id}`);
    return member;
  }
}

function instructionsOf(name: string, { role, instructions }: NamedDefinition): string {
  return `You are ${name}${role ? `, ${role}` : ""}. You work on the project in your folder, together with people and perhaps other agents.\n\n${instructions}`.trim();
}
