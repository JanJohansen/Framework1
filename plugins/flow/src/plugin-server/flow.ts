import { F1Error, linkType, nameFrom, notificationsFrom, notificationSource, problemWithValue, defineType, replacingPatch, type Announcement, type LiveObject, type NotificationSource, type ObjectDefinition, type OwnedObject, type Scope } from "@f1/sdk";
import { emptyFlowGraph, endsOfLink, isBlock, isSameData, isSameFlow, problemWithLinks, readFlowGraph, type FlowGraph, type BlockNode } from "../types/flow-graph.ts";
import { presentTypeOf, withPresentBlocks } from "../types/earlier-blocks.ts";
import { changeType } from "../types/change-type.ts";
import { flowTypes } from "../types/flow-types.ts";
import { defaultValuesOf, problemWithValues } from "../types/default-values.ts";
import { portsOfBlock } from "../types/block-ports.ts";
import { completeSettings, problemWithSettings, type BlockType, type FindBlockType, type Settings } from "../types/block-types.ts";
import { isScript, missingTypeText, readVersionName } from "../types/script-types.ts";
import type { DrawnFlow } from "../types/type-uses.ts";
import { requireUse } from "./require-use.ts";
import { report } from "./report.ts";
import { startReader, type ObjectReader } from "./object-reader.ts";
import { createKeptLines, type KeptLines } from "./kept-lines.ts";
import type { Ask, LogLine, StartedNode } from "./thread-messages.ts";
import { startThread, type FlowThread, type ThreadTimes } from "./thread.ts";

/** How many lines of the logs of a flow are kept. */
const mostLines = 100;

/** Everybody can see a flow, but a script can do whatever the computer lets it, so changing one needs the access level Change. */
export const flowType = defineType({
  name: flowTypes.flow,
  description: "A flow that a user has drawn, which runs on the server",
  outputs: {
    deployed: { portType: "state", valueType: "json@1", description: "The deployed flow graph" },
    draft: { portType: "state", valueType: "json@1", description: "The draft. Missing when it is the same as the deployed flow graph" },
    draftVersion: { portType: "state", valueType: "number@1", name: "Version of the draft", description: "It goes up each time the draft is changed" },
    running: { portType: "state", valueType: "boolean@1", description: "Whether the flow runs" },
    deployedByAgent: { portType: "state", valueType: "json@1", name: "Deployed by an agent", description: "When an AI agent changed what runs, and the flow graph before that. It is there until a user keeps it, deploys the flow or brings the flow graph back" },
    disabled: { portType: "state", valueType: "boolean@1", description: "Whether a user has disabled the flow, so that it does nothing until it is enabled again" },
  },
  calls: {
    saveDraft: {
      name: "Save the draft",
      description: "Saves a flow graph without running it, and returns its version",
      arguments: { flowGraph: { valueType: "json@1" }, basedOn: { valueType: "number@1", description: "The version that was changed. A newer one is not overwritten", optional: true } },
      result: "number@1",
      accessLevel: "change",
    },
    deploy: { description: "Deploys the draft", accessLevel: "change" },
    discardDraft: { name: "Discard the draft", description: "Discards the draft, and returns to the deployed flow graph", accessLevel: "change" },
    restart: { description: "Restarts the flow, such as after a script has stopped it", accessLevel: "change" },
    setDisabled: {
      name: "Disable or enable",
      description: "Stops the flow until it is enabled again, also when F1 is started again meanwhile",
      arguments: { value: { valueType: "boolean@1" } },
      accessLevel: "change",
    },
    bringBack: { name: "Bring back", description: "Lets the flow graph from before an agent deployed the flow run again. A flow that had none becomes a draft", accessLevel: "change" },
    keepChange: { name: "Keep the change", description: "Keeps what an agent has deployed. The flow graph before it is forgotten", accessLevel: "change" },
    rename: { arguments: { name: { valueType: "string@1" } }, accessLevel: "change" },
    remove: { description: "Removes the flow with everything that it has made", accessLevel: "change" },
  },
});

/** The output `deployedByAgent`. `before` is missing when nothing had been deployed before. */
export interface DeployedByAgent {
  /** Milliseconds since 1970 in UTC. */
  readonly at: number;
  readonly before?: FlowGraph;
}

/** What is different when an agent does something, and not a user. */
export interface DoneBy {
  readonly isByAgent?: boolean;
}

/** The objects of a flow that were saved, by their IDs: the flow itself, its nodes and its links. */
export type SavedObjects = ReadonlyMap<string, LiveObject>;

export interface FlowOptions {
  f1: Scope;
  /** The object name of the flow, such as `evening-lights`. */
  slug: string;
  name: string;
  /** What a new flow begins with, such as one from a file. */
  firstDraft?: FlowGraph;
  saved: SavedObjects;
  times: ThreadTimes;
  /** Finds the type of each block, also those that users have made. */
  findType: FindBlockType;
  /** What runs or the draft is another one now. */
  flowGraphChanged(): void;
  /** The flow has been removed. */
  removed(): void;
  /** The flow has stopped by itself, with the reason. Without one, that is over. */
  stoppedBecause(reason?: string): void;
}

/** One flow. It announces its own object and those of its nodes and links, and has a thread for the nodes. */
export interface Flow {
  drawn(): DrawnFlow;
  /** What a reader of the flow wants to know besides the flow graphs. */
  state(): { readonly draftVersion: number; readonly isDisabled: boolean; readonly isRunning: boolean };
  /** Returns the version of the draft. Fails when it is newer than `basedOn`. Nothing else is checked before the flow is deployed. */
  saveDraft(flowGraph: FlowGraph, basedOn?: number): number;
  /** What the scripts have written since the flow was last started, the oldest first and at most 100 lines. They are there also when a script has stopped the flow. */
  latestLines(): readonly LogLine[];
  /**
   * Gives nodes of a script type this version of it, in what runs and in the draft. Other changes in the draft stay undeployed. If what runs would not work
   * with it, nothing is changed, and it fails with the reason.
   */
  updateNodes(ids: readonly string[], typeName: string, by?: DoneBy): Promise<void>;
  /** Lets the draft run. Fails when it is newer than `basedOn`. What ran before an agent did it can be brought back. */
  deploy(options?: DoneBy & { readonly basedOn?: number }): Promise<void>;
  restart(): Promise<void>;
  setDisabled(value: boolean): Promise<void>;
  /** Ends the thread at once, and leaves the objects as they are. */
  stop(): void;
}

/** What is remembered of a node that the flow has made, also while it is deployed again. */
interface MadeNode {
  readonly type: string;
  readonly object?: OwnedObject;
  readonly ports: ObjectDefinition;
  /** The latest values of its inputs. */
  readonly inputs: Record<string, unknown>;
  readonly outputs: Record<string, { value: unknown; ts: number }>;
  /** What a block Log has. */
  readonly lines?: KeptLines;
}

interface MadeLink {
  readonly object?: OwnedObject;
  readonly from: string;
  readonly to: string;
}

/** Announces the flow and runs what was deployed. */
export function startFlow({ f1, slug, name, firstDraft, saved, times, findType, flowGraphChanged, removed, stoppedBecause }: FlowOptions): Flow {
  const flowId = `${f1.name}/${slug}`;
  const nodes = new Map<string, MadeNode>();
  const links = new Map<string, MadeLink>();
  /** The scripts whose log somebody follows. */
  const wantedLogs = new Set<string>();
  /** What scripts have written before F1 has asked for their logs, for those whose log is linked to something. `setup` runs that early the first time. */
  const heldBack = new Map<string, string[]>();
  let thread: FlowThread | undefined;
  /** What the nodes find in F1, for as long as the thread is there. */
  let reader: ObjectReader | undefined;
  /** What the notifications of the flow come from, while what is deployed can send any. */
  let source: NotificationSource | undefined;
  let lines: readonly LogLine[] = [];
  /** Whether the flow has been removed, or the engine is stopping. */
  let isOver = false;

  const { outputs: savedOutputs } = saved.get(flowId) ?? { outputs: {} as LiveObject["outputs"] };
  const savedFlowGraph = (value: unknown) => (value === undefined ? undefined : withPresentBlocks(value as FlowGraph));
  let deployed = savedFlowGraph(savedOutputs.deployed?.value);
  let draft = firstDraft ?? savedFlowGraph(savedOutputs.draft?.value);
  let draftVersion = (savedOutputs.draftVersion?.value as number | undefined) ?? 0;
  let isDisabled = savedOutputs.disabled?.value === true;
  let byAgent = savedOutputs.deployedByAgent?.value as DeployedByAgent | undefined;
  if (byAgent?.before) byAgent = { ...byAgent, before: savedFlowGraph(byAgent.before) };
  /** An agent often tries several times, and the user wants back what ran before the first one. */
  const noteAgent = (before: FlowGraph | undefined) => (byAgent = byAgent ? { ...byAgent, at: Date.now() } : { at: Date.now(), ...(before && { before }) });
  /** What each of these outputs has now, so that what a new value lacks is removed from it. A patch would otherwise keep that. */
  const inOutputs: { deployed?: FlowGraph; draft?: FlowGraph; deployedByAgent?: DeployedByAgent } = { deployed, draft, deployedByAgent: byAgent };
  function replaced<Name extends keyof typeof inOutputs>(output: Name, value: (typeof inOutputs)[Name]) {
    const change = value === undefined ? null : { value: replacingPatch(inOutputs[output], value) };
    inOutputs[output] = value;
    return { [output]: change };
  }
  for (const [id, object] of saved) {
    if (!id.startsWith(`${flowId}/`) || object.type.includes(notificationSource.name)) continue;
    const part = id.slice(flowId.length + 1);
    if (object.type.includes(linkType)) links.set(part, { from: object.from!, to: object.to! });
    else {
      const node = readSavedNode(object);
      nodes.set(part, { ...node, type: presentTypeOf(node.type, part, deployed) });
    }
  }

  /** Stopping takes a while, since the scripts clean up. What is asked for meanwhile waits for it. */
  let work: Promise<unknown> = Promise.resolve();
  function inTurn(what: () => unknown): Promise<void> {
    const done = work.then(async () => {
      if (isOver) throw new F1Error("offline", "The flow is not there any more");
      await what();
    });
    work = done.catch(() => {});
    return done;
  }

  const flow = f1.announce(slug, {
    type: [flowType],
    name,
    persist: true,
    outputs: {
      ...(deployed && { deployed: { value: deployed } }),
      ...(draft && { draft: { value: draft } }),
      draftVersion: { value: draftVersion },
      running: { value: false },
      disabled: { value: isDisabled },
      ...(byAgent && { deployedByAgent: { value: byAgent } }),
    },
    onCall: {
      async saveDraft({ flowGraph: given, basedOn }, { from }) {
        const flowGraph = readFlowGraph(given);
        await requireUse(f1, from, { id: flowId, name }, [flowGraph]);
        return saveDraft(flowGraph, basedOn);
      },
      async deploy(_given, { from }) {
        await requireUse(f1, from, { id: flowId, name }, [deployed, draft]);
        await deploy();
      },
      bringBack: () =>
        inTurn(async () => {
          if (!byAgent) throw new F1Error("conflict", "There is no previous version to restore");
          const { before } = byAgent;
          const forget = () => {
            byAgent = undefined;
            return replaced("deployedByAgent", undefined);
          };
          if (before) await letRun(before, forget);
          else await undeploy(forget);
        }),
      keepChange() {
        byAgent = undefined;
        flow.patch({ outputs: replaced("deployedByAgent", undefined) });
        flowGraphChanged();
      },
      discardDraft() {
        draft = undefined;
        flow.patch({ outputs: { ...replaced("draft", undefined), draftVersion: { value: ++draftVersion } } });
        flowGraphChanged();
      },
      restart: () => restart(),
      setDisabled: ({ value }) => setDisabled(value),
      rename({ name: given }) {
        name = nameFrom(given, "A flow");
        flow.patch({ name });
        source?.rename(name);
      },
      remove: () =>
        inTurn(async () => {
          await thread?.stop();
          isOver = true;
          keepSource(emptyFlowGraph);
          removeUnwanted(emptyFlowGraph);
          stoppedBecause();
          flow.remove();
          removed();
        }),
    },
  });

  function saveDraft(flowGraph: FlowGraph, basedOn?: number): number {
    if (basedOn !== undefined && basedOn !== draftVersion) throw new F1Error("conflict", `The flow has been changed in another window meanwhile. It was version ${basedOn}, and is now version ${draftVersion}`);
    draft = flowGraph;
    flow.patch({ outputs: { ...replaced("draft", draft), draftVersion: { value: ++draftVersion } } });
    flowGraphChanged();
    return draftVersion;
  }

  const deploy: Flow["deploy"] = ({ basedOn, isByAgent } = {}) =>
    inTurn(async () => {
      if (basedOn !== undefined && basedOn !== draftVersion) throw new F1Error("conflict", `The flow has been changed meanwhile. It was version ${basedOn}, and is now version ${draftVersion}`);
      const before = deployed;
      const wanted = draft ?? deployed ?? emptyFlowGraph;
      await letRun(wanted, () => {
        draft = undefined;
        if (isByAgent) noteAgent(before);
        else byAgent = undefined;
        return { ...replaced("draft", undefined), ...replaced("deployedByAgent", byAgent) };
      });
    });

  /**
   * Makes this what runs. Fails with the reason, and changes nothing, when it cannot. `changed` is called when it is sure, before
   * it runs, and returns what else is shown at the same moment, so that nobody sees the one without the other.
   */
  async function letRun(wanted: FlowGraph, changed: () => object): Promise<void> {
    const problem = problemWith(wanted);
    if (problem !== undefined) throw new F1Error("invalid", problem);
    const isSame = deployed !== undefined && thread !== undefined && isSameFlow(deployed, wanted, (type, setting) => findType(type)?.onlySeen?.includes(setting) === true);
    forgetDefaultValues(deployed ?? emptyFlowGraph, wanted);
    deployed = wanted;
    flow.patch({ outputs: { ...replaced("deployed", deployed), ...changed() } });
    flowGraphChanged();
    keepSource(wanted);
    if (!isSame && !isDisabled) await run(wanted);
  }

  /** Nothing runs any more, and what did is the draft, unless there is a newer one. */
  async function undeploy(changed: () => object) {
    await thread?.stop();
    if (isOver) return;
    thread = undefined;
    draft ??= deployed;
    deployed = undefined;
    keepSource(emptyFlowGraph);
    removeUnwanted(emptyFlowGraph);
    stoppedBecause();
    flow.patch({ outputs: { ...replaced("deployed", undefined), ...replaced("draft", draft), draftVersion: { value: ++draftVersion }, running: { value: false }, error: { value: [] }, ...changed() } });
    flowGraphChanged();
  }

  const restart = () =>
    inTurn(async () => {
      if (isDisabled) throw new F1Error("conflict", "The flow is disabled. Enable it to start it");
      if (deployed) await run(deployed);
    });

  const setDisabled = (value: boolean) =>
    inTurn(async () => {
      if (value === isDisabled) return;
      isDisabled = value;
      if (value) await disable();
      flow.patch({ outputs: { disabled: { value } } });
      if (!value && deployed) await run(deployed);
    });

  /** What keeps the flow graph from running, in words. */
  function problemWith(flowGraph: FlowGraph): string | undefined {
    for (const node of flowGraph.nodes) {
      if (!isBlock(node)) continue;
      const type = findType(node.type);
      if (!type) return missingTypeText(node.type);
      const problem = problemWithSettings(type, node.settings);
      const wrong = problem ?? problemWithValues(node.values ?? {}, portsOfBlock(type, node, flowGraph, "running"));
      if (wrong !== undefined) return `“${node.name ?? type.title}”: ${wrong}`;
    }
    return problemWithLinks(flowId, flowGraph);
  }

  /** Announces the source of the notifications when the flow graph can send any, so that an administrator finds it before there is one. */
  function keepSource(flowGraph: FlowGraph) {
    const sends = flowGraph.nodes.some((node) => isBlock(node) && canSend(node, findType(node.type)));
    if (sends) source ??= notificationsFrom(f1, `${slug}/notification-source`, { name, description: "Notifications from this flow" });
    else if (source) {
      source.remove().catch(report);
      source = undefined;
    }
  }

  /** Each node has keys of its own, so that two of them can use the same. */
  async function carryOut(node: string, ask: Ask, from: ObjectReader): Promise<unknown> {
    if (ask.what !== "show" && ask.what !== "end") return from.ask(node, ask);
    if (!source) throw new Error("The flow cannot send notifications");
    if (ask.what === "end") return source.end(ask.key === undefined ? { startsWith: `${node}/` } : `${node}/${ask.key}`);
    const { key } = ask.given;
    return source.show({ ...ask.given, ...(key !== undefined && { key: `${node}/${key}` }) });
  }

  /** How many objects a script subscribes to, since no links show it. */
  function showSubscriptions(id: string, count: number) {
    if (nodes.get(id)?.ports.outputs?.log) nodes.get(id)!.object!.patch({ outputs: { _subscriptions: { value: count } } });
  }

  /** Makes the objects of the flow graph, and starts its nodes. */
  async function run(flowGraph: FlowGraph): Promise<void> {
    if (thread) await thread.stop();
    if (isOver) return;
    removeUnwanted(flowGraph);
    // Announcing a node ends what somebody follows for a moment, and `setup` can write in the log before it has begun again.
    const followed = [...wantedLogs];
    const own = flowGraph.nodes.filter(isBlock).map((node) => announceNode(node, flowGraph));
    const linkedLogs = own.map(({ id }) => id).filter((id) => nodes.get(id)!.ports.outputs?.log && flowGraph.links.some(({ from }) => from.node === id && from.port === "outputs.log"));
    heldBack.clear();
    for (const id of linkedLogs) if (!wantedLogs.has(id)) heldBack.set(id, []);
    lines = [];
    const keep = (more: readonly LogLine[]) => void (lines = [...lines, ...more].slice(-mostLines));
    reader?.close();
    const ownReader = startReader(f1, (news) => ownThread.tell(news), showSubscriptions);
    reader = ownReader;
    const ownThread: FlowThread = startThread(own, [...new Set([...followed, ...linkedLogs])], { ask: (node, ask) => carryOut(node, ask, ownReader), unsubscribe: ownReader.unsubscribe, outputs: showOutputs, event: sendEvent, error: showError, log: sendLine, lines: keep, ended }, times);
    thread = ownThread;
    stoppedBecause();
    // Last, since the values that they carry are for the new nodes. One that is as it was does not repeat what it has carried, but tries again if it was stopped.
    for (const link of flowGraph.links) {
      const ends = endsOfLink(flowId, flowGraph, link)!;
      const target = flowGraph.nodes.find(({ id }) => id === link.to.node);
      const isOnlyRead = target !== undefined && isBlock(target) && findType(target.type)?.readsSources === true;
      const object = f1.announce(`${slug}/${link.id}`, { type: [linkType], ...ends, persist: true, ...(isOnlyRead && { outputs: { disabled: { value: true } } }), tags: { flow: [flowId] }, name: `${nameOf(flowGraph, link.from.node, findType)} → ${nameOf(flowGraph, link.to.node, findType)}` });
      links.set(link.id, { object, ...ends });
    }
    flow.patch({ outputs: { running: { value: true }, error: { value: [] } } });
  }

  function removeUnwanted(flowGraph: FlowGraph) {
    const remove = (id: string, object: OwnedObject | undefined) => {
      if (object) object.remove();
      // It is left from before the restart, and has not been announced again.
      else f1.patch(`${flowId}/${id}`, null).catch((error) => console.error(`Flow plugin: ${flowId}/${id}: ${error.message}`));
    };
    for (const [id, made] of links) {
      const link = flowGraph.links.find((each) => each.id === id);
      const ends = link && endsOfLink(flowId, flowGraph, link);
      // The ends of a link cannot be changed.
      if (ends && ends.from === made.from && ends.to === made.to) continue;
      links.delete(id);
      remove(id, made.object);
    }
    for (const [id, made] of nodes) {
      const node = flowGraph.nodes.find((each) => each.id === id);
      if (node && isBlock(node) && isSameType(node.type, made.type)) continue;
      nodes.delete(id);
      wantedLogs.delete(id);
      made.lines?.stop();
      source?.end({ startsWith: `${id}/` }).catch(report);
      remove(id, made.object);
    }
  }

  /** An input that had a default value and has it no longer does not keep it. What it gets from now on comes from a link, or from nobody. */
  function forgetDefaultValues(before: FlowGraph, wanted: FlowGraph) {
    for (const node of before.nodes.filter(isBlock)) {
      const now = wanted.nodes.find(({ id }) => id === node.id);
      const kept = now && isBlock(now) ? defaultValuesOf(wanted, now) : {};
      const made = nodes.get(node.id);
      for (const name of Object.keys(defaultValuesOf(before, node))) {
        if (!made || Object.hasOwn(kept, name)) continue;
        delete made.inputs[name];
        // F1 would otherwise remember it, as it does for an input that is announced without a value.
        made.object?.patch({ inputs: { [name]: null } });
      }
    }
  }

  /** The node gets the values that it had, as far as they still fit. Default values are the same each time the flow starts. */
  function announceNode(node: BlockNode, flowGraph: FlowGraph): StartedNode {
    const { id, type: typeName, name, settings: given } = node;
    const type = findType(typeName)!;
    const settings = completeSettings(type, given);
    const ports = portsOfBlock(type, node, flowGraph, "running");
    const before = nodes.get(id);
    const { inputs: kept, outputs } = keepFitting(before, ports);
    const inputs = { ...kept, ...defaultValuesOf(flowGraph, node) };
    const lines = typeName === logBlock ? (before?.lines ?? createKeptLines(settings.lines as number, (changes) => nodes.get(id)?.object?.patch({ outputs: { _lines: { value: changes } } }))) : undefined;
    const object = f1.announce(`${slug}/${id}`, announcementOf(type, name, ports, inputs, outputs, id, lines) as unknown as Announcement);
    nodes.set(id, { type: typeName, object, ports, inputs, outputs, ...(lines && { lines }) });
    // Afterwards, so that those who look already are told which ones are gone.
    lines?.setMost(settings.lines as number);
    return { id, type: typeName, settings, ports, inputs, outputs: Object.fromEntries(Object.entries(outputs).map(([output, { value }]) => [output, value])) };
  }

  function announcementOf({ name: typeName, title, description }: BlockType, name: string | undefined, ports: ObjectDefinition, inputs: MadeNode["inputs"], outputs: MadeNode["outputs"], id: string, lines: KeptLines | undefined) {
    const own = lines && { write: ({ value }: Record<string, unknown>) => lines.write(value), clear: () => lines.clear() };
    const debugPorts = { ...(ports.outputs?.log && { _subscriptions: subscriptionsPort }), ...(lines && { _lines: linesPort }) };
    return {
      type: [{ name: typeName, description }],
      name: name ?? title,
      persist: true,
      tags: { flow: [flowId] },
      definition: Object.keys(debugPorts).length > 0 ? { ...ports, outputs: { ...ports.outputs, ...debugPorts } } : ports,
      inputs: Object.fromEntries(Object.entries(inputs).map(([input, value]) => [input, { value }])),
      outputs: { ...outputs, ...(lines && { _lines: { onDemand: true, value: lines.showAll() } }) },
      onInput: Object.fromEntries(
        Object.entries(ports.inputs ?? {}).filter(([, { portType }]) => portType !== "stream").map(([input]) => [
          input,
          (value: unknown) => {
            inputs[input] = value;
            thread?.input(id, input, value);
          },
        ]),
      ),
      onCall: own ?? Object.fromEntries(Object.keys(ports.calls ?? {}).map((call) => [call, (values: Record<string, unknown>) => thread?.call(id, call, values)])),
      ...(ports.outputs?.log && {
        whileNeeded: {
          log() {
            wantedLogs.add(id);
            thread?.setLogWanted(id, true);
            const held = heldBack.get(id) ?? [];
            heldBack.delete(id);
            for (const line of held) sendEvent(id, "log", line);
            return () => {
              wantedLogs.delete(id);
              thread?.setLogWanted(id, false);
            };
          },
        },
      }),
    };
  }

  function showOutputs(id: string, values: Record<string, unknown>) {
    const node = nodes.get(id)!;
    const ts = Date.now();
    // What a record had before, and the new one lacks, is removed. A patch would otherwise keep it.
    const changes = Object.entries(values).map(([output, value]) => [output, { value: replacingPatch(node.outputs[output]?.value, value) }]);
    for (const [output, value] of Object.entries(values)) node.outputs[output] = { value, ts };
    node.object!.patch({ outputs: Object.fromEntries(changes) });
  }

  function sendEvent(id: string, event: string, data: unknown) {
    nodes.get(id)!.object!.emit(event, data);
  }

  function sendLine(id: string, line: string) {
    const held = heldBack.get(id);
    if (!held) return sendEvent(id, "log", line);
    held.push(line);
    if (held.length > mostHeldBack) held.shift();
  }

  function showError(id: string, text: string | undefined) {
    nodes.get(id)!.object!.patch({ outputs: { error: { value: text === undefined ? [] : [text] } } });
  }

  /** Stops the nodes, and the links too, since those directly between two devices would go on without them. */
  async function disable() {
    await thread?.stop();
    if (isOver) return;
    closePorts();
    // Nobody knows any more whether what they are about goes on.
    source?.end().catch(report);
    stoppedBecause();
    for (const { object } of links.values()) object?.patch({ outputs: { disabled: { value: true } } });
    flow.patch({ outputs: { running: { value: false }, error: { value: [] } } });
  }

  /** The thread is gone, so that nothing can be asked of the nodes until the flow is started again. */
  function closePorts() {
    thread = undefined;
    reader?.close();
    const noPorts = (ports: object | undefined) => Object.fromEntries(Object.keys(ports ?? {}).map((port) => [port, null]));
    for (const { object, ports } of nodes.values()) object?.patch({ inputs: noPorts(ports.inputs), calls: noPorts(ports.calls) });
  }

  /** The thread has ended, although nobody has asked for it. */
  function ended(reason: "hangs" | "ended", hanging: string | undefined) {
    closePorts();
    const who = hanging === undefined ? "a script" : `“${nameOf(deployed!, hanging, findType)}”`;
    const seconds = Math.round((times.checkEvery * times.missedChecks) / 1000);
    const text = reason === "hangs" ? `Stopped, because ${who} was busy for more than ${seconds} seconds, perhaps in a loop that never ends` : `Stopped, because ${who} ended the flow`;
    flow.patch({ outputs: { running: { value: false }, error: { value: [text] } } });
    stoppedBecause(text);
    if (hanging !== undefined) showError(hanging, reason === "hangs" ? "This stopped the flow, because it did not finish" : "This ended the flow");
  }

  if (deployed) keepSource(deployed);
  if (!deployed) removeUnwanted(emptyFlowGraph);
  else if (!isDisabled) void run(deployed);
  return {
    drawn: () => ({ id: flowId, name, ...(deployed && { deployed }), ...(draft && { draft }), ...(byAgent?.before && { before: byAgent.before }) }),
    state: () => ({ draftVersion, isDisabled, isRunning: thread !== undefined }),
    saveDraft,
    latestLines: () => lines,
    deploy,
    restart,
    setDisabled,
    updateNodes: (ids, typeName, { isByAgent } = {}) =>
      inTurn(async () => {
        const { slug: wanted } = readVersionName(typeName)!;
        const updated = (flowGraph: FlowGraph) =>
          ids.reduce((before, id) => {
            const node = before.nodes.find((each) => each.id === id);
            return node && isBlock(node) && readVersionName(node.type)?.slug === wanted ? changeType(before, id, typeName, {}, findType).flowGraph : before;
          }, flowGraph);
        const [before, running] = [deployed, deployed && updated(deployed)];
        const isChanged = before !== undefined && running !== undefined && !isSameData(before, running);
        const problem = isChanged ? problemWith(running) : undefined;
        if (problem !== undefined) throw new F1Error("invalid", problem);
        if (isChanged) {
          forgetDefaultValues(before, running);
          deployed = running;
          if (isByAgent) noteAgent(before);
          // What the user gives the nodes now is not taken back with what an agent did earlier.
          else if (byAgent?.before) byAgent = { ...byAgent, before: updated(byAgent.before) };
        }
        draft &&= updated(draft);
        // What was tried in the draft can be what runs now.
        if (draft && deployed && isSameData(draft, deployed)) draft = undefined;
        flow.patch({ outputs: { ...replaced("deployed", deployed), ...replaced("draft", draft), draftVersion: { value: ++draftVersion }, ...replaced("deployedByAgent", byAgent) } });
        flowGraphChanged();
        if (deployed) keepSource(deployed);
        if (isChanged && !isDisabled) await run(running);
      }),
    stop() {
      isOver = true;
      for (const { lines } of nodes.values()) lines?.stop();
      thread?.kill();
      reader?.close();
    },
  };
}

const logBlock = "flow.log@1";
/** How many lines of a script wait until F1 asks for its log. */
const mostHeldBack = 1000;
const linesPort = { portType: "state", valueType: "json@1", name: "Lines", description: "The lines that are kept, by their numbers, each with its time and its text" } as const;
const subscriptionsPort = { portType: "state", valueType: "number@1", name: "Subscriptions", description: "How many objects the script subscribes to" } as const;

/** Whether the block sends notifications. A script does when its code has the word, since that is the only way to them. */
function canSend({ type: name, settings }: BlockNode, type: BlockType | undefined): boolean {
  if (name === "flow.send-notification@1") return true;
  return type !== undefined && isScript(name) && /\bnotifications\b/.test(String(completeSettings(type, settings).code));
}

/** What the user calls the node, or else what it is. */
function nameOf({ nodes }: FlowGraph, id: string, findType: FindBlockType): string {
  const node = nodes.find((each) => each.id === id)!;
  return node.name ?? (isBlock(node) ? (findType(node.type)?.title ?? node.type) : node.object);
}

/** Whether an object of the one type can go on as the other. A script can become a type, get another version, and leave the type, without losing its values. */
const isSameType = (first: string, second: string) => first === second || (isScript(first) && isScript(second));

function readSavedNode({ type, definition, inputs = {}, outputs }: LiveObject): MadeNode {
  const values = Object.entries(outputs).filter(([name, { value }]) => name !== "error" && value !== undefined);
  return {
    type: type[0]!,
    ports: (definition ?? {}) as ObjectDefinition,
    inputs: Object.fromEntries(Object.entries(inputs).flatMap(([name, input]) => (input?.value === undefined ? [] : [[name, input.value]]))),
    outputs: Object.fromEntries(values.map(([name, { value, ts }]) => [name, { value, ts: ts ?? Date.now() }])),
  };
}

function keepFitting(before: MadeNode | undefined, ports: ObjectDefinition): Pick<MadeNode, "inputs" | "outputs"> {
  const fits = (port: { portType: string; valueType?: Settings[string] } | undefined, value: unknown) =>
    port?.portType === "state" && problemWithValue(port.valueType as Parameters<typeof problemWithValue>[0], value) === undefined;
  return {
    inputs: Object.fromEntries(Object.entries(before?.inputs ?? {}).filter(([name, value]) => fits(ports.inputs?.[name], value))),
    outputs: Object.fromEntries(Object.entries(before?.outputs ?? {}).filter(([name, { value }]) => fits(ports.outputs?.[name], value))),
  };
}
