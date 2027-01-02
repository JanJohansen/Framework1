import { defineType, F1Error, nameFrom, type OwnedObject, type Scope } from "@f1/sdk";
import type { FindBlockType } from "../types/block-types.ts";
import { isBlock } from "../types/flow-graph.ts";
import { flowTypes } from "../types/flow-types.ts";
import { freeTypeName, type PlannedType, type TypeChoice } from "../types/import-plan.ts";
import { findBlockTypeIn, latestOf, longestNotes, nameOfVersion, nextVersion, readContent, readVersionName, slugOf, typeFolder, type ScriptContent, type ScriptType, type ScriptVersion } from "../types/script-types.ts";
import { usesOf } from "../types/type-uses.ts";
import type { Flow, SavedObjects } from "./flow.ts";
import { freeSlug } from "./names.ts";

/** Everybody can see a script type. Changing one needs the access level Change, since a script can do whatever the computer lets it. */
export const scriptType = defineType({
  name: flowTypes.scriptType,
  description: "A script that a user has made once, for use in many flows",
  outputs: {
    versions: { portType: "state", valueType: "json@1", name: "Versions", description: "The ports and the code of each version. A version never changes" },
    category: { portType: "state", valueType: "string@1", name: "Category", description: "What it is listed under in the flow editor" },
    notes: { portType: "state", valueType: "string@1", name: "Notes", description: "What it does and how it works, for people and AI agents" },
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
      accessLevel: "change",
    },
    updateNodes: {
      name: "Give nodes the latest version",
      description: "Changes the nodes in what runs and in the drafts, and starts their flows again. Returns the flows that could not be changed, with the reasons",
      arguments: { nodes: { valueType: { type: "list@1", items: { type: "record@1", fields: { flow: "string@1", node: "string@1" } } } } },
      result: "json@1",
      accessLevel: "change",
    },
    change: {
      description: "Changes what it is called and where it is listed",
      arguments: {
        name: { valueType: { type: "string@1", maxLength: 80 }, optional: true },
        description: { valueType: "string@1", optional: true },
        notes: { valueType: { type: "string@1", maxLength: longestNotes }, description: "What it does and how it works. All of them, since they replace those that are there", optional: true },
        category: { valueType: { type: "string@1", maxLength: 40 }, optional: true },
      },
      accessLevel: "change",
    },
    remove: { description: "Removes the type with all its versions. It is refused while a node has it", accessLevel: "change" },
  },
});

/** What a type is made of when it is new. */
export interface NewScriptType {
  readonly name: string;
  readonly description?: string;
  readonly notes?: string;
  readonly category: string;
  /** The ports and the code, which nobody has checked yet. */
  readonly version: unknown;
}

/** All script types: their objects, which answer their own calls, and what the flows need to know about them. */
export interface ScriptTypes {
  readonly find: FindBlockType;
  /** By their slugs. */
  all(): ReadonlyMap<string, ScriptType>;
  /** Returns the ID of the new type. */
  create(given: NewScriptType): string;
  /** Saves a new version of a type, by its slug, and returns the number. Fails when there is a newer one than `basedOn`, unless that is meant. */
  addVersion(slug: string, version: unknown, basedOn: number, evenIfNewer?: boolean): number;
  /** Replaces the notes of a type, by its slug. */
  setNotes(slug: string, notes: string): void;
  /**
   * Makes what is missing of a type from a file. `choice` is needed for one that differs from the one here. Returns what each version in the file is called
   * here, by the name that it has in the flows of the file.
   */
  importType(planned: PlannedType, choice: TypeChoice | undefined): ReadonlyMap<string, string>;
  /** Removes the versions that no flow graph has, except the latest of each type. Returns how many there were. */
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
  const all = () => new Map([...types].map(([slug, { type }]) => [slug, type]));
  const find: FindBlockType = (name) => findBlockTypeIn(all())(name);
  const drawnFlows = () => [...flows().values()].map((flow) => flow.drawn());

  const slugFor = (name: string) => freeSlug(name, "script", (candidate) => types.has(candidate));
  const idOf = (slug: string) => `${f1.name}/${typeFolder}/${slug}`;
  function addVersion(slug: string, content: ScriptContent): number {
    const made = types.get(slug)!;
    const added = nextVersion(content, made.type.versions, Date.now());
    made.type = { ...made.type, versions: [...made.type.versions, added] };
    made.object.patch({ outputs: { versions: { value: made.type.versions } } });
    return added.number;
  }

  const addChecked: ScriptTypes["addVersion"] = (slug, version, basedOn, evenIfNewer) => {
    if (basedOn !== latestOf(types.get(slug)!.type).number && !evenIfNewer) throw new F1Error("conflict", "There is a newer version than the one that was changed");
    const number = addVersion(slug, readContent(version));
    versionAdded();
    return number;
  };

  function announce(type: ScriptType) {
    const slug = slugOf(type.id);
    const current = () => types.get(slug)!.type;
    const change = (changed: ScriptType) => void (types.get(slug)!.type = changed);
    const object = f1.announce(`${typeFolder}/${slug}`, {
      type: [scriptType],
      name: type.name,
      ...(type.description !== "" && { description: type.description }),
      persist: true,
      outputs: { versions: { value: type.versions }, category: { value: type.category }, notes: { value: type.notes } },
      onCall: {
        addVersion: ({ version, basedOn, evenIfNewer }) => addChecked(slug, version, basedOn, evenIfNewer),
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
        change({ name, description, notes, category }) {
          const before = current();
          change({ ...before, ...(name !== undefined && { name: nameFrom(name, "A script type") }), ...(description !== undefined && { description: description.trim() }), ...(notes !== undefined && { notes: notes.trim() }), ...(category !== undefined && { category: nameFrom(category, "A category") }) });
          const now = current();
          object.patch({ name: now.name, description: now.description === "" ? null : now.description, outputs: { category: { value: now.category }, notes: { value: now.notes } } });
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
    if (type.includes(scriptType.name)) announce({ id, name, description, notes: (outputs.notes?.value as string | undefined) ?? "", category: outputs.category!.value as string, versions: outputs.versions!.value as ScriptVersion[] });
  }

  return {
    find,
    all,
    create({ name: given, description = "", notes = "", category, version }) {
      const name = nameFrom(given, "A script type");
      const id = idOf(slugFor(name));
      announce({ id, name, description: description.trim(), notes: notes.trim(), category: nameFrom(category, "A category"), versions: [nextVersion(readContent(version), [], Date.now())] });
      return id;
    },
    addVersion: addChecked,
    setNotes(slug, notes) {
      const made = types.get(slug)!;
      made.type = { ...made.type, notes: notes.trim() };
      made.object.patch({ outputs: { notes: { value: made.type.notes } } });
    },
    importType({ type: given, state, here, same }, choice) {
      const isNewType = state === "new" || (state === "different" && choice === "type");
      if (isNewType) {
        const name = here ? freeTypeName(given.name, all().values()) : given.name;
        const slug = !here && !types.has(given.slug) ? given.slug : slugFor(name);
        const { description, notes = "", category, versions } = given;
        announce({ id: idOf(slug), name, description, notes, category, versions });
        return new Map(versions.map(({ number }) => [nameOfVersion(given.slug, number), nameOfVersion(slug, number)]));
      }
      const slug = slugOf(here!.id);
      return new Map(given.versions.map((version) => [nameOfVersion(given.slug, version.number), nameOfVersion(slug, same.get(version.number) ?? addVersion(slug, version))]));
    },
    removeOldVersions() {
      const flowGraphs = drawnFlows().flatMap(({ deployed, draft, before }) => [deployed, draft, before]);
      const used = new Set(flowGraphs.flatMap((flowGraph) => (flowGraph?.nodes ?? []).flatMap((node) => (isBlock(node) && readVersionName(node.type) ? [node.type] : []))));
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
