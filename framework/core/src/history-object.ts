import type { CoreDb } from "@f1/core-db";
import type { HistoryPeriod, RecordedOutput } from "@f1/protocol";
import { createHistoryFetcher } from "./history-fetcher.ts";
import { callsOn, definitionOf, type OwnCalls } from "./own-calls.ts";

/** The object that tells how history is doing. */
export const historyId = "f1/history";

/** How often its size is read. */
const updateEvery = 60_000;
/** How often it is told how far the fetching of earlier history is. */
const tellEvery = 1000;
/** How often the list of what is recorded is read, while somebody follows it. */
const listEvery = 1000;

const day = { type: "number@1", min: 0, step: 1, unit: "days" };

/** One for each type of value, which decides how entries can be compacted. The Core DB finds the one that applies. */
const policies = {
  numbers: { name: "Numbers", description: "Also events with a number. An hour or a day has the average, the lowest and the highest, and how many changes or events there were", ages: { everyEntry: 30, eachHour: 365, eachDay: 1825 } },
  choices: { name: "Booleans and choices", description: "Also events with one of these, and those without data. A day has how long each value lasted, and how many changes or events there were", ages: { everyEntry: 365, eachHour: 0, eachDay: 1825 } },
  // The others would mean nothing, since a text cannot be compacted.
  texts: { name: "Texts and everything else", description: "Also events with a text. They cannot be compacted, so each is kept or deleted", ages: { everyEntry: 30 } },
};

const ageTexts = {
  everyEntry: "Up to this age, every entry is kept",
  eachHour: "Then, up to this age, one entry is kept for each hour. It means nothing if it is not higher than the age before it",
  eachDay: "Then, up to this age, one entry is kept for each day. What is older than all three ages is deleted",
};

export interface HistoryObjectOptions {
  coreDb: CoreDb;
  /** Creates or replaces an object that F1 owns, and tells those who subscribe to it. */
  set(id: string, data: object): Promise<void>;
  /** Changes an object that F1 owns, when it is its turn among the messages. */
  patchLater(id: string, data: object): void;
  /** Called when `list` has something to give after it has been `null`, so that nobody has to wait for the next second. */
  listIsReady(): void;
  /** Asks the owner of an output about its history in a time that F1 knows nothing of. */
  askForHistory(address: string, period: HistoryPeriod): Promise<unknown>;
  /** See `after` of the history fetcher. */
  fetchAfter: number;
}

/**
 * The objects of F1 that are about history: the recording policies, such as `policy/numbers`, whose ages an administrator can change as
 * configuration, and `f1/history`, which tells how much is recorded and how far the fetching of earlier history is, and can delete and fetch again.
 */
export interface HistoryObject {
  /** Makes the objects. To be called before anything can be recorded. */
  prepare(): Promise<void>;
  readonly calls: OwnCalls;
  /** What the debug output `_recorded` is now. It is read only between `startList` and `stopList`, and is `null` before the first time. */
  list(): readonly RecordedOutput[] | null;
  startList(): void;
  stopList(): void;
  stop(): void;
}

export function createHistoryObject({ coreDb, set, patchLater, listIsReady, askForHistory, fetchAfter }: HistoryObjectOptions): HistoryObject {
  let timer: ReturnType<typeof setInterval> | undefined;
  let list: readonly RecordedOutput[] | null = null;
  let listTimer: ReturnType<typeof setTimeout> | undefined;
  /** Goes up each time somebody begins or ends, so that an answer that comes too late is not used. */
  let round = 0;

  /** Reads the list again a second after each answer, and not each second, since it can take longer than that the first time. */
  async function readList(asked: number) {
    const read = await coreDb.recordedOutputs().catch(() => list);
    if (asked !== round) return;
    const isFirst = list === null;
    list = read;
    if (isFirst) listIsReady();
    listTimer = setTimeout(readList, listEvery, asked);
  }
  function stopList() {
    round++;
    clearTimeout(listTimer);
    list = null;
  }

  const fetcher = createHistoryFetcher({
    coreDb,
    ask: askForHistory,
    after: fetchAfter,
    // It can change many times a second.
    changed: () =>
      (tellTimer ??= setTimeout(() => {
        tellTimer = undefined;
        patchLater(historyId, { outputs: fetchingOutputs() });
      }, Math.min(tellEvery, fetchAfter))),
  });
  let tellTimer: ReturnType<typeof setTimeout> | undefined;
  function fetchingOutputs() {
    const { left, done, waiting, finishedAt, notFetched } = fetcher.status();
    return { toFetch: { value: left }, fetched: { value: done }, waiting: { value: waiting }, ...(finishedAt !== undefined && { fetchedAt: { value: finishedAt } }), notFetched: { value: notFetched } };
  }

  const calls: OwnCalls = {
    fetchAgain: {
      needs: "change",
      definition: {
        description: "Runs the backfill again: asks plugins for the history from before F1 recorded their outputs, and from when it was not running. Only gaps are filled, also those of deleted history",
      },
      carryOut: () => fetcher.again(),
    },
    delete: {
      needs: "change",
      definition: {
        description: "Deletes the history of an output, or of a whole object. What is recorded goes on being recorded",
        arguments: { target: { valueType: "string@1", description: "The address of an output, such as acme/pump-3:outputs.on, or the ID of an object" } },
      },
      async carryOut(_name, { target }, change) {
        await coreDb.deleteHistory(target as string);
        await change({ outputs: await outputs() });
      },
    },
  };

  async function outputs() {
    const { bytes, ports, problem } = await coreDb.historyStatus();
    // Two decimals, so that the object does not change each minute in a quiet home.
    return { error: { value: problem === undefined ? [] : [problem] }, size: { value: Math.round(bytes / 10_000) / 100 }, ports: { value: ports } };
  }

  return {
    calls,
    list: () => list,
    startList: () => void readList(++round),
    stopList,
    async prepare() {
      await set("type/recording-policy@1", { type: ["type@1"], description: "Retention policy: how entries in the history are compacted and deleted as they get older" });
      for (const [name, { name: title, description, ages }] of Object.entries(policies)) {
        const config = Object.fromEntries(Object.entries(ages).map(([field, age]) => [field, { valueType: day, default: age, description: ageTexts[field as keyof typeof ageTexts] }]));
        await set(`policy/${name}`, { type: ["recording-policy@1"], name: title, description, definition: { config } });
      }
      await set("type/history@1", {
        type: ["type@1"],
        description: "What has been recorded",
        definition: {
          outputs: {
            size: { portType: "state", valueType: { type: "number@1", unit: "MB" }, name: "Size", description: "How much space the history takes" },
            ports: { portType: "state", valueType: "number@1", name: "Outputs with history", description: "How many outputs there is history of" },
            toFetch: { portType: "state", valueType: "number@1", name: "Outputs to fetch", description: "How many outputs are left to backfill" },
            fetched: { portType: "state", valueType: "number@1", name: "Outputs fetched", description: "How many outputs have been asked about since the fetching began that goes on now, or that was the last" },
            waiting: { portType: "state", valueType: "number@1", name: "Outputs that wait", description: "How many outputs could not be asked about, since the plugin did not answer. F1 tries again each minute" },
            fetchedAt: { portType: "state", valueType: "date-time@1", name: "Fetched at", description: "When everything had been asked about the last time. It has no value until that has happened since F1 started" },
            notFetched: {
              portType: "state",
              valueType: { type: "list@1", items: { type: "record@1", fields: { address: "string@1", reason: "string@1" } } },
              name: "Not fetched",
              description: "The outputs whose backfill failed, and why. F1 tries again each minute",
            },
            _recorded: {
              portType: "state",
              valueType: { type: "list@1", items: { type: "record@1", fields: { address: "string@1", valueGroup: "string@1", policy: "string@1", entries: "number@1", bytes: "number@1", expectedBytes: "number@1", since: "number@1" } } },
              description: "Each output that is recorded or that there is history of, with the value group, its policy and about how much room it takes",
            },
          },
          calls: definitionOf(calls),
        },
      });
      await set(historyId, { type: ["history@1"], name: "History", outputs: { ...(await outputs()), ...fetchingOutputs(), _recorded: { onDemand: true } }, calls: callsOn(calls) });
      timer = setInterval(async () => patchLater(historyId, { outputs: await outputs() }), updateEvery);
      fetcher.start();
    },
    stop() {
      clearInterval(timer);
      clearTimeout(tellTimer);
      fetcher.stop();
      stopList();
    },
  };
}
