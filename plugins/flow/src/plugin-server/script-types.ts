import { defineType, F1Error, type OwnedObject, type Scope } from "@f1/sdk";
import { completeSettings, problemWithSettings, scriptBlock, type FindBlockType } from "../types/block-types.ts";
import { isBlock, isRecord } from "../types/drawing.ts";
import { flowTypes } from "../types/flow-types.ts";
import { findBlockTypeIn, latestOf, nameOfVersion, nextVersion, readVersionName, slugOf, typeFolder, type ScriptContent, type ScriptType, type ScriptVersion } from "../types/script-types.ts";
import { usesOf } from "../types/type-uses.ts";
import type { Flow, SavedObjects } from "./flow.ts";
import { freeSlug, nameFrom } from "./names.ts";

/** Everybody can see a script type. Only an administrator can change one, since a script can do whatever the computer lets it. */
export const scriptType = defineType({
  name: flowTypes.scriptType,
  description: "A script that a user has made once, for use in many flows",
  outputs: {
    versions: { portType: "state", valueType: "json@1", name: "Versions", description: "The ports and the code of each version. A version never changes" },
    category: { portType: "state", valueType: "string@1", name: "Category", description: "What it is listed under in the flow editor" },
  },
  calls: {
    addVersion: {
      name: "Add a version",
      description: "Saves a new version, and returns its number. No node gets it by that",
      arguments: {
        version: { valueType: "json@1", description: "The ports and the code" },
        basedOn: { valueType: "number@1", description: "The version that was changed" },
        evenIfNewer: { valueType: "boolean@1", description: "Whether it is meant, when there is a newer version than the one that was changed. What that one changed is then not in this one", optional: true },
      },
      result: "number@1",
      forAdministrators: true,
    },
    updateNodes: {
      name: "Give nodes the latest version",
      description: "Changes the nodes in what runs and in the drafts, and starts their flows again. Returns the flows that could not be changed, with the reasons",
      arguments: { nodes: { valueType: { type: "list@1", items: { type: "record@1", fields: { flow: "string@1", node: "string@1" } } } } },
      result: "json@1",
      forAdministrators: true,
    },
    change: {
      description: "Changes what it is called and where it is listed",
      arguments: {
        name: { valueType: { type: "string@1", maxLength: 80 }, optional: true },
        description: { valueType: "string@1", optional: true },
        category: { valueType: { type: "string@1", maxLength: 40 }, optional: true },
      },
      forAdministrators: true,
    },
    remove: { description: "Removes the type with all its versions. It is refused while a node has it", forAdministrators: true },
  },
});

/** What a type is made of when it is new. */
export interface NewScriptType {
  readonly name: string;
  readonly description?: string;
  readonly category: string;
  /** The ports and the code, which nobody has checked yet. */
  readonly version: unknown;
}

/** All script types: their objects, which answer their own calls, and what the flows need to know about them. */
export interface ScriptTypes {
  readonly find: FindBlockType;
  /** Returns the ID of the new type. */
  create(given: NewScriptType): string;
  /** Removes the versions that no drawing has, except the latest of each type. Returns how many there were. */
  removeOldVersions(): number;
}

export interface ScriptTypesOptions {
  f1: Scope;
  saved: SavedObjects;
  /** All flows, by their IDs. */
  flows(): ReadonlyMap<string, Flow>;
  /** There is a new version, so that an earlier one can be one that nobody has. */
  versionAdded(): void;
}

/** Announces the types that were saved. */
export function startScriptTypes({ f1, saved, flows, versionAdded }: ScriptTypesOptions): ScriptTypes {
  const types = new Map<string, { type: ScriptType; object: OwnedObject }>();
  const find: FindBlockType = (name) => findBlockTypeIn(new Map([...types].map(([slug, { type }]) => [slug, type])))(name);
  const drawnFlows = () => [...flows().values()].map((flow) => flow.drawn());

  function announce(type: ScriptType) {
    const slug = slugOf(type.id);
    const current = () => types.get(slug)!.type;
    const change = (changed: ScriptType) => void (types.get(slug)!.type = changed);
    const object = f1.announce(`${typeFolder}/${slug}`, {
      type: [scriptType],
      name: type.name,
      ...(type.description !== "" && { description: type.description }),
      persist: true,
      outputs: { versions: { value: type.versions }, category: { value: type.category } },
      onCall: {
        addVersion({ version, basedOn, evenIfNewer }) {
          const { versions } = current();
          if (basedOn !== latestOf(current()).number && !evenIfNewer) throw new F1Error("conflict", "There is a newer version than the one that was changed");
          const added = nextVersion(readContent(version), versions, Date.now());
          change({ ...current(), versions: [...versions, added] });
          object.patch({ outputs: { versions: { value: current().versions } } });
          versionAdded();
          return added.number;
        },
        async updateNodes({ nodes }) {
          const wanted = Map.groupBy(nodes as readonly { flow: string; node: string }[], ({ flow }) => flow);
          const newest = nameOfVersion(slug, latestOf(current()).number);
          // One flow does not wait for another, since the scripts of each can take a second to clean up.
          const results = await Promise.all(
            [...wanted].map(async ([id, chosen]) => {
              const flow = flows().get(id);
              const problem = flow ? await flow.updateNodes(chosen.map(({ node }) => node), newest).then(() => undefined, (error: Error) => error.message) : "The flow does not exist";
              return problem === undefined ? [] : [{ flow: id, problem }];
            }),
          );
          return results.flat();
        },
        change({ name, description, category }) {
          const before = current();
          change({ ...before, ...(name !== undefined && { name: nameFrom(name, "A script type") }), ...(description !== undefined && { description: description.trim() }), ...(category !== undefined && { category: nameFrom(category, "A category") }) });
          const now = current();
          object.patch({ name: now.name, description: now.description === "" ? null : now.description, outputs: { category: { value: now.category } } });
        },
        remove() {
          const places = new Set(usesOf(current(), drawnFlows(), find).map(({ flowName }) => `“${flowName}”`));
          if (places.size > 0) throw new F1Error("conflict", `It is used in ${[...places].join(", ")}`);
          types.delete(slug);
          object.remove();
        },
      },
    });
    types.set(slug, { type, object });
  }

  for (const [id, { type, name = id, description = "", outputs }] of saved) {
    if (type.includes(scriptType.name)) announce({ id, name, description, category: outputs.category!.value as string, versions: outputs.versions!.value as ScriptVersion[] });
  }

  return {
    find,
    create({ name: given, description = "", category, version }) {
      const name = nameFrom(given, "A script type");
      const slug = freeSlug(name, "script", (candidate) => types.has(candidate));
      const id = `${f1.name}/${typeFolder}/${slug}`;
      announce({ id, name, description: description.trim(), category: nameFrom(category, "A category"), versions: [nextVersion(readContent(version), [], Date.now())] });
      return id;
    },
    removeOldVersions() {
      const drawings = drawnFlows().flatMap(({ deployed, draft }) => [deployed, draft]);
      const used = new Set(drawings.flatMap((drawing) => (drawing?.nodes ?? []).flatMap((node) => (isBlock(node) && readVersionName(node.type) ? [node.type] : []))));
      let count = 0;
      for (const [slug, made] of types) {
        const { versions } = made.type;
        const kept = versions.filter((version, place) => place === versions.length - 1 || used.has(nameOfVersion(slug, version.number)));
        if (kept.length === versions.length) continue;
        count += versions.length - kept.length;
        made.type = { ...made.type, versions: kept };
        made.object.patch({ outputs: { versions: { value: kept } } });
      }
      return count;
    },
  };
}

/** Reads the ports and the code that somebody has sent, and refuses what a script cannot have. */
function readContent(given: unknown): ScriptContent {
  if (!isRecord(given)) throw new F1Error("invalid", "A version has ports and code");
  const problem = problemWithSettings(scriptBlock, given);
  if (problem !== undefined) throw new F1Error("invalid", problem);
  return completeSettings(scriptBlock, given) as unknown as ScriptContent;
}
