import {
  applyPatch,
  describedConfig,
  problemWithValue,
  F1Error,
  frameworkName,
  isQueryId,
  errorOutput,
  isRecord,
  ownerOf,
  parseAddress,
  readPath,
  replacingPatch,
  type History,
  type HistoryRequest,
  type RecordedOutput,
  type LiveObject,
  type ObjectChange,
  type ConfigDefinition,
  type Definition,
  type OutputDefinition,
  type PlainRecord,
} from "@f1/protocol";
import { changedParts } from "./changes.ts";
import { copyDatabase, type SavedPart } from "./copies/copies.ts";
import { describedPorts, portParts, readDefinition, singular, withStandardTypes, type PortPart } from "./definitions.ts";
import { splitOnDemand } from "./on-demand.ts";
import { isLink, readLink, requireLinkChange } from "./links.ts";
import { isTags, readOwnerParts, readRequest } from "./owner-parts.ts";
import { concernsQueries, createQueries } from "./queries.ts";
import { withInputTimestamps, withKnownInputs, withKnownTimestamps, withTimestamps } from "./timestamps.ts";
import { createLateSaving } from "./late-saving.ts";
import { openSavedData, type KeptParts } from "./saved-data.ts";
import { createHistoryKeeper } from "./history/history-keeper.ts";
import type { HistorySize, MissingPeriod, ToldHistory } from "./history/storage.ts";
import type { PortSize } from "./history/port-size.ts";
import type { RenamedOwners } from "./renamed-owners.ts";
import { createRecorder, notRecorded } from "./history/recorder.ts";
import { isTypeId, readTypeObject } from "./type-objects.ts";
import { unusedTypesOf } from "./unused-types.ts";

export interface Write {
  id: string;
  data: unknown;
  /** The name of the client that asks for the change. */
  from: string;
  /** The change can be saved a little later, as the values of other clients are, and is made also when the disk is full. Only for what nobody misses on an object of F1. */
  mayWait?: boolean;
}

export interface AcceptedRequest {
  changes: ObjectChange[];
  /** The whole value of each input that was asked for, for the owner to carry out. It is there also when nothing has changed. */
  inputs: Record<string, { value: unknown }>;
}

export interface CoreDbOptions {
  /** The SQLite file with what survives a restart. It is made if it does not exist. Without it, nothing survives. */
  file?: string;
  /**
   * The SQLite file with the history. It is made when something is recorded for the first time. Without it, history is kept in memory. Only
   * one program at a time may give it, since F1 otherwise seems to have stopped each time another one opens it.
   */
  historyFile?: string;
  /** Owners that have got another name since the files were made. What they have saved is there under the new one. */
  renamedOwners?: RenamedOwners;
  /** Called each time something is about to be saved in `file`. A test throws here what a full disk gives. */
  beforeSaving?(): void;
  /** Called each time something could not be saved because the disk is full, also history. */
  onDiskFull?(): void;
}

/** How history is doing. */
export interface HistoryStatus extends HistorySize {
  /** Why nothing can be saved, for a person. */
  problem?: string;
}

/**
 * The live store of all objects. Persistent ones are saved before `set` and `patch` are finished. It is
 * asynchronous and exchanges only plain data, so that it can be moved to a process of its own. Failures are rejections with an `F1Error`.
 */
export interface CoreDb {
  /** The object, or the part of it that the address leads to. `undefined` if there is none. For an index object, the matches. */
  get(address: string): Promise<unknown>;
  /** The outputs that the types of the object and its own definition describe. Empty if nothing is known. */
  describedOutputs(id: string): Promise<Record<string, OutputDefinition>>;
  /** The same for all its ports, also the output `error`, which every object has. Each value type of a plugin is replaced by what it is based on. */
  describedPorts(id: string): Promise<Required<Pick<Definition, PortPart>>>;
  /**
   * Creates the object, or replaces the owner's parts of it. Returns what changed. Any client can also
   * define a type in this way, and F1 then owns the object. `definesFor` is the plugin whose types it is to decide about, for one of several instances. Without it, that is `from`.
   */
  set(write: Write & { definesFor?: string }): Promise<ObjectChange[]>;
  /**
   * Changes only what the data contains. `null` as data removes the object. Returns what changed. F1 owns the
   * plugin objects, but a plugin can set the outputs of its own.
   */
  patch(write: Write): Promise<ObjectChange[]>;
  /**
   * Stores what a client asks of the inputs of an object, whoever owns it. `data` holds only `inputs`. Either
   * all of them are accepted or none.
   */
  request(write: Omit<Write, "from">): Promise<AcceptedRequest>;
  /** The owner has gone. The object keeps everything it has, and is online again when it is announced. */
  markOffline(id: string): Promise<ObjectChange[]>;
  /** Removes the object if it is offline and not persistent. */
  removeOffline(id: string): Promise<ObjectChange[]>;
  /**
   * Changes the configuration of an object, which only an administrator may do, and which the hub checks before it calls this.
   * `data` holds the fields that change, and `null` removes one. Kept for the object, saved, and kept when it is announced again.
   */
  configure(write: { id: string; data: unknown }): Promise<ObjectChange[]>;
  /**
   * The whole configuration with the defaults filled in, as the owner needs it: a secret text has its real value, so nobody else may get this.
   * `undefined` when nothing is described and nothing is set.
   */
  configForOwner(id: string): Promise<PlainRecord | undefined>;
  /** Sets user tags, which only an administrator may do. `null` in the data removes a tag. */
  tagAsUser(write: { id: string; data: unknown }): Promise<ObjectChange[]>;
  /** Chooses whether the object is recorded, which only an administrator may do. `null` in the data takes a choice away. */
  chooseRecording(write: { id: string; data: unknown }): Promise<ObjectChange[]>;
  /**
   * An event has happened, or an on-demand state has a whole new value. The Core DB does not keep either of them, and records them if that is
   * chosen.
   */
  happened(event: { id: string; output: string; ts: number; data: unknown }): Promise<void>;
  /** The events and on-demand states that are recorded, which have to be asked for all the time. */
  recordedOnRequest(id: string): Promise<string[]>;
  /** What has been recorded of an output, whether or not its object exists now. */
  history(address: string, request: HistoryRequest): Promise<History>;
  /** Deletes the history of an output, or of a whole object. It goes on from how things are now. */
  deleteHistory(target: string): Promise<void>;
  /**
   * Deletes all that is kept for the objects of a client besides the objects themselves, whether or not they exist now: their configuration, what administrators have
   * decided about them, and their history. Also for what F1 has under its name, such as `plugin/hue`.
   */
  forgetOwner(client: string): Promise<void>;
  /**
   * The times that ended before `end` in which nothing is known of an output, and that its owner can be asked about: the output is recorded, the object is there and
   * says that it gives history, and the owner has not been asked about it before.
   */
  missingHistory(end: number): Promise<MissingPeriod[]>;
  /** Puts what an owner has told into the history of an output, where nothing is known. The owner is not asked about that time again. */
  fillHistory(address: string, told: ToldHistory): Promise<void>;
  /** Forgets what owners have been asked about, so that they are asked again. */
  askForHistoryAgain(): Promise<void>;
  historyStatus(): Promise<HistoryStatus>;
  /** Every output that is recorded, and those that there is history of. The policies are those of now, and the sizes can be half a minute old. */
  recordedOutputs(): Promise<RecordedOutput[]>;
  /** Creates the index object if it does not exist. What `set` and `patch` return then includes changes to it. */
  openQuery(id: string): Promise<void>;
  /** Nobody needs the index object any longer. */
  closeQuery(id: string): Promise<void>;
  /** The IDs of the index objects that exist. */
  openQueries(): Promise<string[]>;
  /**
   * The IDs of the types of this client that can be removed, because nothing uses them. Those that have been sent since the Core DB was
   * started are left out, since the client still has them, unless `isGone` says that it has no use for any.
   */
  unusedTypes(client: string, options?: { isGone: boolean }): Promise<string[]>;
  /** What F1 keeps for itself under this name, or `undefined`. It is not part of any object, and no client can read it. */
  getPrivate(name: string): Promise<unknown>;
  /** Saved when it is finished. `null` removes it. Another program that has the same file open can read it at once. */
  savePrivate(name: string, data: unknown): Promise<void>;
  /** Fails with a `DiskFullError` when nothing can be saved because the disk is full. */
  trySaving(): Promise<void>;
  /**
   * Copies one part of what is saved to a file that must not exist, as it is now. It can take seconds, and nobody waits for that. Fails if there is
   * nothing saved, such as when no output has been recorded. `pluginFiles` is the folder with the files of the plugins, of which those that belong in a backup are copied with `framework1`.
   */
  copySaved(part: SavedPart, to: string, pluginFiles?: string): Promise<void>;
  /** Nothing else can be called afterwards. */
  close(): Promise<void>;
}

/** In milliseconds. Counting everything again each second would keep the disk busy. */
const sizesHoldFor = 30_000;

export function createCoreDb({ file, historyFile, renamedOwners, beforeSaving, onDiskFull }: CoreDbOptions = {}): CoreDb {
  const saved = openSavedData(file, renamedOwners, { beforeSaving, onDiskFull });
  // Those of a client are offline until it has announced them again.
  const objects = new Map(saved.objects().map((object) => [object.id, { ...object, online: object.owner === frameworkName }]));
  const lateSaving = createLateSaving((ids) => saved.saveObjects(ids.flatMap((id) => objects.get(id) ?? []).filter((object) => object.persist)));
  // What users have set, with the fields that are secret, so that a secret stays hidden even before its owner has described it again.
  const configs = saved.configs.all();
  // What else administrators have decided. Like the configuration, it is attached to an object when it first appears.
  const decided = { userTags: saved.userTags.all(), recording: saved.recordings.all() };
  /** The types that somebody has sent since the start. The others are only what was saved. */
  const sentTypes = new Set<string>();
  const queries = createQueries(objects);
  for (const object of objects.values()) queries.update(undefined, object);
  let historyProblem: string | undefined;
  const keeper = createHistoryKeeper({ file: historyFile, renamedOwners, onProblem: (problem) => (historyProblem = problem), onDiskFull });
  const recorder = createRecorder(objects, keeper);
  /** How much history there is of each output, as it was counted last. */
  let sizes: Promise<PortSize[]> | undefined;
  let sizesFrom = 0;

  /**
   * Applies a checked patch, and returns only what it changed, also in index objects. On-demand values are
   * passed on without being stored.
   */
  function store(id: string, patch: PlainRecord | null, mayWait = false): ObjectChange[] {
    const current = objects.get(id);
    // A configuration set before the object existed, such as a lamp that is announced again after a restart, is given to it when it appears.
    if (current === undefined && patch !== null && configs.has(id) && !Object.hasOwn(patch, "config")) {
      const stored = configs.get(id)!;
      const described = describedConfig({ type: (patch.type as string[] | undefined) ?? [], definition: patch.definition as Definition | undefined }, findType);
      patch = { ...patch, config: shownConfig(stored.values, new Set([...stored.secrets, ...secretNamesOf(described)])) };
    }
    if (current === undefined && patch !== null) {
      for (const [part, kept] of Object.entries(decided)) if (kept.has(id) && !Object.hasOwn(patch, part)) patch = { ...patch, [part]: kept.get(id) };
    }
    let onDemand: PlainRecord = {};
    if (isRecord(patch?.outputs)) {
      const currentOutputs = current?.outputs ?? {};
      const split = splitOnDemand(currentOutputs, withTimestamps(currentOutputs, patch.outputs, Date.now()));
      onDemand = split.onDemand;
      patch = { ...patch, outputs: split.stored };
    }
    const data = changedParts(current, patch) as ObjectChange["data"];
    const readsConfig = isRecord(data) && ["config", "type", "definition"].some((part) => Object.hasOwn(data, part));
    const configBefore = readsConfig ? withDefaults(id) : undefined;
    if (data !== undefined) replace(id, current, data === null ? undefined : (applyPatch(current, data) as LiveObject), data, mayWait);
    const othersToAsk = data === undefined ? [] : recorder.changed(id, current, data);

    const change: ObjectChange = { id };
    if (data !== undefined) change.data = data;
    if (data === null || current === undefined || (data !== undefined && accessParts.some((part) => Object.hasOwn(data, part)))) change.before = current === undefined ? null : accessedPartsOf(current);
    if (readsConfig) {
      const { config: _, ...others } = data as PlainRecord;
      const config = changedParts(configBefore, replacingPatch(configBefore, withDefaults(id)));
      change.dataWithDefaults = { ...others, ...(config !== undefined && { config }) };
    }
    if (Object.keys(onDemand).length > 0) change.onDemand = onDemand;
    const changes = change.data === undefined && change.onDemand === undefined ? [] : [change];
    changes.push(...othersToAsk.map((other) => ({ id: other, recordingChanged: true as const })));
    return data !== undefined && concernsQueries(data) ? [...changes, ...queries.update(current, objects.get(id))] : changes;
  }

  /** The parts that F1 holds for an object, and that an owner never sends. An announcement must keep them. */
  function heldParts(current: LiveObject | undefined): PlainRecord {
    const held: PlainRecord = {};
    if (current?.config !== undefined) held.config = current.config;
    if (current?.userTags !== undefined) held.userTags = current.userTags;
    if (current?.recording !== undefined) held.recording = current.recording;
    return held;
  }

  /**
   * Hides what has been set in a field that a description now marks as secret, after `changes` to the object or the type with this ID. Until then, it
   * was an ordinary text that everybody could read.
   */
  function withSecretsHidden(id: string, changes: ObjectChange[]): ObjectChange[] {
    const data = changes.find((change) => change.id === id)?.data;
    if (!data || !(Object.hasOwn(data, "type") || Object.hasOwn(data, "definition"))) return changes;
    const described = isTypeId(id) ? [...configs.keys()].filter((other) => objects.get(other)?.type.some((type) => `type/${type}` === id)) : [id];
    return [...changes, ...described.flatMap(hideSecrets)];
  }

  function hideSecrets(id: string): ObjectChange[] {
    const stored = configs.get(id);
    const object = objects.get(id);
    if (!stored || !object) return [];
    const secrets = [...new Set([...stored.secrets, ...secretNamesOf(describedConfig(object, findType))])];
    if (secrets.length === stored.secrets.length) return [];
    const kept = { ...stored, secrets };
    saved.configs.save(id, kept);
    configs.set(id, kept);
    return store(id, { config: replacingPatch(object.config, shownConfig(kept.values, new Set(secrets))) as PlainRecord });
  }

  /** Saves what an administrator has decided about an object, and shows it on the object. `null` in the data takes something away. */
  function decide<Part extends keyof typeof decided>(part: Part, table: KeptParts<any>, id: string, data: PlainRecord): ObjectChange[] {
    const merged = applyPatch(decided[part].get(id) ?? {}, data) as PlainRecord;
    const kept = Object.keys(merged).length > 0 ? merged : undefined;
    // First, so that nothing is changed when it fails.
    table.save(id, kept);
    if (kept === undefined) decided[part].delete(id);
    else (decided[part] as Map<string, PlainRecord>).set(id, kept);
    return store(id, { [part]: kept === undefined ? null : replacingPatch(objects.get(id)?.[part], kept) });
  }

  /**
   * Saves first, so that nobody sees a change that could not be saved. Only the values of what a client owns can wait, since they can change many times a
   * second. `data` is what has changed.
   */
  function replace(id: string, current: LiveObject | undefined, next: LiveObject | undefined, data: PlainRecord | null, mayWait: boolean) {
    const isValue = next?.owner !== frameworkName && Object.keys(data ?? {}).every((part) => valueParts.includes(part));
    const canWait = current?.persist && next?.persist && (mayWait || isValue);
    if (canWait) lateSaving.changed(id);
    else if (next?.persist) saved.saveObject(next);
    else if (current?.persist) saved.removeObject(id);
    if (next) objects.set(id, next);
    else objects.delete(id);
  }

  /** The configuration of an object as it is read: the defaults of its descriptions, with what an administrator has set on top. */
  function withDefaults(id: string): PlainRecord | undefined {
    const object = objects.get(id);
    if (!object) return undefined;
    const described = describedConfig(object, findType);
    return { ...shownConfig(defaultsOf(described), new Set(secretNamesOf(described))), ...(object.config ?? {}) };
  }

  function findType(name: string) {
    return objects.get(`type/${name}`)?.definition;
  }

  /**
   * Refuses a definition with the wrong form, and a port that is described in two ways. Returns the parts
   * with a patch that leads to the checked definition. `current` is what the parts are a change to.
   */
  function withCheckedDefinition(id: string, parts: PlainRecord, current?: LiveObject): PlainRecord {
    const { definition: change, type = current?.type } = parts;
    if (change === undefined && parts.type === undefined) return parts;
    const result = change === undefined ? current?.definition : applyPatch(current?.definition, change);
    const definition = result === undefined ? undefined : readDefinition(id, result);
    for (const part of portParts) {
      describedPorts(part, { type: type as string[], definition }, findType, (port, first, second) => {
        throw new F1Error("conflict", `"${id}" is refused, because its ${singular(part)} "${port}" is described differently by ${first} and ${second}`);
      });
    }
    if (change === undefined) return parts;
    return { ...parts, definition: definition ? replacingPatch(current?.definition, definition) : null };
  }

  return {
    async get(address) {
      const { id, path } = parseAddress(address);
      if (isQueryId(id)) {
        if (path.length > 0) throw new F1Error("invalid", `"${address}" leads into a query, which can only be read as a whole`);
        return queries.find(id);
      }
      // The configuration is read with the defaults of its descriptions filled in, so that a client never sees a field without a value.
      if (path[0] === "config") return readPath(withDefaults(id), path.slice(1));
      return readPath(objects.get(id), path);
    },

    async openQuery(id) {
      queries.open(id);
    },

    async closeQuery(id) {
      queries.close(id);
    },

    openQueries: async () => queries.openIds(),

    unusedTypes: async (client, { isGone } = { isGone: false }) => unusedTypesOf(client, objects, (id) => !isGone && sentTypes.has(id)),

    getPrivate: async (name) => saved.getPrivate(name),

    async savePrivate(name, data) {
      saved.savePrivate(name, data);
    },

    async copySaved(part, to, pluginFiles) {
      const from = part === "framework1" ? file : historyFile;
      if (from === undefined) throw new F1Error("not-found", "Nothing is saved in a file");
      if (part === "framework1") lateSaving.finish();
      // The answer comes when everything before it has been saved.
      else if ((await keeper.size()).ports === 0) throw new F1Error("not-found", "No history has been recorded yet");
      await copyDatabase(from, to, part === "framework1" ? pluginFiles : undefined);
    },

    trySaving: async () => saved.trySaving(),

    async close() {
      try {
        lateSaving.finish();
      } finally {
        await keeper.close();
        saved.close();
      }
    },

    async describedOutputs(id) {
      const object = objects.get(id);
      return object ? describedPorts("outputs", object, findType) : {};
    },

    async describedPorts(id) {
      const object = objects.get(id);
      const findValueType = (name: string) => objects.get(`value-type/${name}`)?.definition?.valueType;
      const portsOf = <Part extends PortPart>(part: Part) => (object ? withStandardTypes(describedPorts(part, object, findType), findValueType) : {}) as NonNullable<Definition[Part]>;
      return { inputs: portsOf("inputs"), outputs: { ...portsOf("outputs"), ...(object && { error: errorOutput }) }, calls: portsOf("calls") };
    },

    async set({ id, data, from, definesFor = from }) {
      if (isTypeId(id)) {
        const parts = readTypeObject(id, data, definesFor, objects.get(id));
        sentTypes.add(id);
        const type = applyPatch(emptyObject(id, frameworkName), parts) as PlainRecord;
        return withSecretsHidden(id, store(id, replacingPatch(objects.get(id), { ...type, ...heldParts(objects.get(id)) }) as PlainRecord));
      }
      requireOwner(id, from);
      const current = objects.get(id);
      const known = readOwnerParts(id, data);
      if (!known.type) throw new F1Error("invalid", `"${id}" must have at least one type`);
      const parts = isLink(known as Pick<LiveObject, "type">) ? readLink(id, data as PlainRecord, known, current) : known;
      const announced = applyPatch(emptyObject(id, from), withCheckedDefinition(id, parts)) as PlainRecord;
      if (isRecord(announced.outputs)) announced.outputs = withKnownTimestamps(current?.outputs ?? {}, announced.outputs);
      if (isRecord(announced.inputs)) announced.inputs = withKnownInputs(current?.inputs ?? {}, announced.inputs, Date.now());
      return withSecretsHidden(id, store(id, replacingPatch(current, { ...announced, ...heldParts(current) }) as PlainRecord));
    },

    async patch({ id, data, from, mayWait = false }) {
      if (!objects.has(id)) throw new F1Error("not-found", `"${id}" does not exist`);
      // What a link carries, and why it cannot, is known only by F1.
      const showsLink = from === frameworkName && isLink(objects.get(id)) && isRecord(data) && Object.keys(data).every((part) => part === "outputs");
      if (id === `plugin/${from}`) requireOnlyOutputs(id, data);
      else if (!showsLink) requireOwner(id, from);
      if (from !== frameworkName && isLink(objects.get(id)) && isRecord(data)) requireLinkChange(id, data);
      if (data === null) return store(id, null);
      const parts = withCheckedDefinition(id, readOwnerParts(id, data), objects.get(id));
      if (isRecord(parts.inputs)) parts.inputs = withInputTimestamps(parts.inputs, Date.now());
      // What a plugin says about itself on the object that F1 has for it is a value like those of its own objects.
      return withSecretsHidden(id, store(id, parts, mayWait || id === `plugin/${from}`));
    },

    async request({ id, data }) {
      const current = objects.get(id);
      if (!current) throw new F1Error("not-found", `"${id}" does not exist`);
      const asked = readRequest(id, data);
      const missing = Object.keys(asked).find((name) => !Object.hasOwn(current.inputs ?? {}, name));
      if (missing !== undefined) throw new F1Error("not-found", `"${id}" has no input "${missing}" right now`);
      const described = describedPorts("inputs", current, findType);
      const stream = Object.keys(asked).find((name) => described[name]?.portType === "stream");
      if (stream !== undefined) throw new F1Error("invalid", `The input "${stream}" of "${id}" takes a stream, and not a value`);
      const changes = store(id, { inputs: withInputTimestamps(asked, Date.now()) });
      // A request can hold only a part of a value that is a record, and the owner gets the whole of it.
      const inputs = Object.keys(asked).map((name) => [name, { value: objects.get(id)!.inputs![name]!.value }]);
      return { changes, inputs: Object.fromEntries(inputs) };
    },

    async configure({ id, data }) {
      if (!objects.has(id)) throw new F1Error("not-found", `"${id}" does not exist`);
      if (!isRecord(data)) throw new F1Error("invalid", `The configuration of "${id}" must be an object`);
      const described = describedConfig(objects.get(id)!, findType);
      for (const [field, value] of Object.entries(data)) {
        const problem = value === null || described[field] === undefined ? undefined : problemWithValue(described[field].valueType, value);
        if (problem) throw new F1Error("invalid", `The value of "${field}" in the configuration of "${id}" is refused: ${problem}`);
      }
      const previous = configs.get(id);
      const values = applyPatch(previous?.values ?? {}, data) as PlainRecord;
      const secrets = [...new Set([...(previous?.secrets ?? []), ...secretNamesOf(described)])];
      const stored = Object.keys(values).length > 0 ? { values, secrets } : undefined;
      // First, so that nothing is changed when it fails.
      saved.configs.save(id, stored);
      if (stored === undefined) configs.delete(id);
      else configs.set(id, stored);
      // A replacing patch, since the shown configuration is what the object must hold, and removed fields must go.
      const shown = stored === undefined ? null : (replacingPatch(objects.get(id)?.config, shownConfig(values, new Set(secrets))) as PlainRecord);
      return store(id, { config: shown });
    },

    async configForOwner(id) {
      const object = objects.get(id);
      const described = object ? describedConfig(object, findType) : {};
      const values = configs.get(id)?.values;
      if (values === undefined && Object.keys(described).length === 0) return undefined;
      return { ...defaultsOf(described), ...values };
    },

    async tagAsUser({ id, data }) {
      if (!objects.has(id)) throw new F1Error("not-found", `"${id}" does not exist`);
      if (!isRecord(data) || !isTags(data)) throw new F1Error("invalid", `The user tags of "${id}" must be a list of texts for each tag`);
      return decide("userTags", saved.userTags, id, data);
    },

    async chooseRecording({ id, data }) {
      if (!objects.has(id)) throw new F1Error("not-found", `"${id}" does not exist`);
      recorder.checkChoices(id, data);
      return decide("recording", saved.recordings, id, data as PlainRecord);
    },

    async happened({ id, output, ts, data }) {
      recorder.happened(id, output, ts, data);
    },

    recordedOnRequest: async (id) => recorder.askedFor(id),

    history: async (address, request) => recorder.read(address, request),

    async deleteHistory(target) {
      const { path } = parseAddress(target);
      if (path.length > 0 && (path.length !== 2 || path[0] !== "outputs")) throw new F1Error("invalid", `"${target}" has no history. Give the ID of an object, or the address of an output`);
      await keeper.remove(target);
      sizes = undefined;
    },

    async forgetOwner(client) {
      const isTheirs = (id: string) => id.startsWith(`${client}/`) || id === `plugin/${client}` || id === `client/${client}`;
      for (const [kept, table] of [[configs, saved.configs], [decided.userTags, saved.userTags], [decided.recording, saved.recordings]] as const) {
        for (const id of [...kept.keys()].filter(isTheirs)) {
          table.save(id, undefined);
          kept.delete(id);
        }
      }
      const withHistory = new Set((await keeper.sizes()).map(({ address }) => parseAddress(address).id));
      for (const id of withHistory) if (isTheirs(id)) await keeper.remove(id);
      sizes = undefined;
    },

    async missingHistory(end) {
      const canBeAsked = ({ online, givesHistory }: LiveObject) => online && givesHistory === true;
      const addresses = [...recorder.policies().keys()].filter((address) => canBeAsked(objects.get(parseAddress(address).id)!));
      return addresses.length === 0 ? [] : keeper.missing(addresses, end);
    },

    async fillHistory(address, told) {
      await keeper.fill(address, told);
      sizes = undefined;
    },

    askForHistoryAgain: () => keeper.askAgain(),

    async historyStatus() {
      const size = await keeper.size().catch(() => ({ bytes: 0, ports: 0 }));
      return { ...size, ...(historyProblem !== undefined && { problem: historyProblem }) };
    },

    async recordedOutputs() {
      if (sizes === undefined || Date.now() - sizesFrom > sizesHoldFor) {
        sizesFrom = Date.now();
        sizes = keeper.sizes().catch(() => []);
      }
      const measured = new Map((await sizes).map((size) => [size.address, size]));
      const policies = recorder.policies();
      return [...new Set([...policies.keys(), ...measured.keys()])].sort().map((address): RecordedOutput => {
        const { expectedBytes, ...size } = measured.get(address) ?? ({ address, entries: 0, bytes: 0 } satisfies PortSize as PortSize);
        const policy = policies.get(address);
        // The object says it better than its history does, but it can be gone.
        const valueGroup = recorder.valueGroupOf(address) ?? size.valueGroup;
        return { ...size, ...(valueGroup && { valueGroup }), policy: policy ?? notRecorded, ...(policy !== undefined && expectedBytes !== undefined && { expectedBytes }) };
      });
    },

    async markOffline(id) {
      return objects.has(id) ? store(id, { online: false }) : [];
    },

    async removeOffline(id) {
      const object = objects.get(id);
      return object && !object.online && !object.persist ? store(id, null) : [];
    },
  };
}

/** What changes while an object is used, unlike what it is. */
const valueParts = ["inputs", "outputs", "online"];

/** What the rules of a role look at. */
const accessParts = ["type", "tags", "userTags"] as const;
const accessedPartsOf = ({ id, type, tags, userTags }: LiveObject): NonNullable<ObjectChange["before"]> => ({ id, type, ...(tags && { tags }), ...(userTags && { userTags }) });

/** What an object has before its owner has said anything about it. */
function emptyObject(id: string, owner: string): PlainRecord {
  return { id, owner, online: true, outputs: { error: { value: [] } } };
}

/** What F1 says about a plugin, which the plugin cannot change. */
const outputsOfF1 = ["ui", "server", "disabled", "missing", "version", "icon", "instanceOf"];

/** A plugin knows best what is wrong with it. Everything else about its object is decided by F1. */
function requireOnlyOutputs(id: string, data: unknown): void {
  if (!isRecord(data) || Object.keys(data).some((part) => part !== "outputs")) {
    throw new F1Error("not-allowed", `The plugin can only change the outputs of "${id}"`);
  }
  // Removing all of them would remove those too.
  const given = data.outputs === null ? outputsOfF1 : isRecord(data.outputs) ? Object.keys(data.outputs) : [];
  const refused = given.find((output) => outputsOfF1.includes(output));
  if (refused !== undefined) throw new F1Error("not-allowed", `Only Framework1 can change the output "${refused}" of "${id}"`);
  const outputs = isRecord(data.outputs) ? Object.values(data.outputs) : [];
  if (outputs.some((output) => isRecord(output) && output.onDemand)) {
    throw new F1Error("invalid", `"${id}" cannot have on-demand states, since nobody could ask Framework1 for their values`);
  }
}

function requireOwner(id: string, client: string): void {
  if (client !== ownerOf(id)) throw new F1Error("not-allowed", `Only "${ownerOf(id)}" can change "${id}"`);
}

/**
 * The configuration as everybody else sees it. A secret text is shown only as `{ set: true }`, so that others learn whether it is set and
 * nothing more. The owner gets the real value from the hub when it changes, and the Core DB keeps it.
 */
export function shownConfig(config: PlainRecord, secrets: ReadonlySet<string>): PlainRecord {
  return Object.fromEntries(Object.entries(config).map(([name, value]) => [name, secrets.has(name) ? { set: true } : value]));
}

/** The values of the fields that nobody has set. */
function defaultsOf(described: Record<string, ConfigDefinition>): PlainRecord {
  return Object.fromEntries(Object.entries(described).flatMap(([name, field]) => (field.default === undefined ? [] : [[name, field.default]])));
}

/** The fields that a description marks secret. */
export function secretNamesOf(described: Record<string, ConfigDefinition>): string[] {
  return Object.keys(described).filter((name) => described[name]!.secret === true);
}


