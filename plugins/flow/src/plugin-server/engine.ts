import { defineType, F1Error, type Client, type LiveObject } from "@f1/sdk";
import { flowTypes } from "../types/flow-types.ts";
import { flowType, startFlow, type Flow } from "./flow.ts";
import { usualThreadTimes, type ThreadTimes } from "./thread.ts";

export const engineType = defineType({
  name: flowTypes.engine,
  description: "Makes flows, and runs them",
  calls: {
    create: {
      name: "Create a flow",
      description: "Makes an empty flow, and returns its ID",
      arguments: { name: { valueType: { type: "string@1", maxLength: 80 } } },
      result: "string@1",
      forAdministrators: true,
    },
  },
});

/** What runs all flows. Each flow answers its own calls, see `flow.ts`. */
export interface FlowEngine {
  /** Ends the threads. The flows stay, and run again when the engine is started again. */
  stop(): void;
}

/** Starts every flow that was saved, and lets users make new ones. */
export async function startFlowEngine(f1: Client, times: Partial<ThreadTimes> = {}): Promise<FlowEngine> {
  const flows = new Map<string, Flow>();
  const saved = await readSaved(f1);
  let isStopped = false;

  function start(slug: string, name: string) {
    flows.set(slug, startFlow({ f1, slug, name, saved, times: { ...usualThreadTimes, ...times }, removed: () => flows.delete(slug) }));
  }

  for (const [id, { type, name }] of saved) if (type.includes(flowType.name)) start(id.slice(f1.name.length + 1), name ?? id);
  // A flow that is made later has nothing from before, also when it gets the name of one that has been removed.
  saved.clear();

  f1.announce("engine", {
    type: [engineType],
    name: "Flow engine",
    onCall: {
      create({ name: given }) {
        if (isStopped) throw new F1Error("offline", "The flow engine is stopping");
        const name = given.trim();
        if (name === "") throw new F1Error("invalid", "A flow must have a name");
        const slug = freeSlug(name, (candidate) => candidate === "engine" || flows.has(candidate));
        start(slug, name);
        return `${f1.name}/${slug}`;
      },
    },
  });

  return {
    stop() {
      isStopped = true;
      for (const flow of flows.values()) flow.stop();
    },
  };
}

/** Everything that the plugin has from before, by ID. */
async function readSaved(f1: Client): Promise<Map<string, LiveObject>> {
  const ids = Object.keys(await f1.get({ owner: f1.name }));
  const objects = await Promise.all(ids.map((id) => f1.get(id) as Promise<LiveObject>));
  return new Map(objects.map((object) => [object.id, object]));
}

/** What the IDs of the flow begin with, such as `evening-lights` for "Evening lights". It stays when the flow is renamed. */
function freeSlug(name: string, isTaken: (slug: string) => boolean): string {
  const plain = name.toLowerCase().replaceAll("æ", "ae").replaceAll("ø", "oe").replaceAll("å", "aa").normalize("NFKD").replace(/\p{M}/gu, "");
  const slug = plain.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "flow";
  if (!isTaken(slug)) return slug;
  let number = 2;
  while (isTaken(`${slug}-${number}`)) number++;
  return `${slug}-${number}`;
}
