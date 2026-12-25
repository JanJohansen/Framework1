import { usedVersions, type ExportedType, type ExportFile } from "./export-file.ts";
import { isSameContent, type ScriptType } from "./script-types.ts";

/** What a script type of a file is, compared with those that are here. */
export interface PlannedType {
  readonly type: ExportedType;
  /** `same` has all its versions here already. `different` has at least one that is not, so somebody must choose what happens. */
  readonly state: "new" | "same" | "different";
  /** The type here that it is compared with: the one with the same ID, or else the one with the same name. */
  readonly here?: ScriptType;
  /** The versions here that have the same ports and code, by the numbers in the file. */
  readonly same: ReadonlyMap<number, number>;
}

/** What to do with a script type that differs from the one here: add a new version to that one, or make a type with another name. */
export type TypeChoice = "version" | "type";

/** Compares the script types of a file with those that are here, by their slugs. The window and the engine use the same rule. */
export function planScriptTypes(given: readonly ExportedType[], existing: ReadonlyMap<string, ScriptType>): PlannedType[] {
  const nameOf = (name: string) => name.trim().toLowerCase();
  return given.map((type) => {
    const here = existing.get(type.slug) ?? [...existing.values()].find(({ name }) => nameOf(name) === nameOf(type.name));
    if (!here) return { type, state: "new", same: new Map() };
    const same = new Map(
      type.versions.flatMap((version) => {
        const alike = here.versions.filter((each) => isSameContent(each, version));
        const found = alike.find(({ number }) => number === version.number) ?? alike.at(-1);
        return found ? [[version.number, found.number] as const] : [];
      }),
    );
    return { type, state: same.size === type.versions.length ? "same" : "different", here, same };
  });
}

/** The name that a type gets beside another one with the same name, such as "Room light 2". */
export function freeTypeName(name: string, existing: Iterable<ScriptType>): string {
  const taken = new Set([...existing].map((type) => type.name));
  let number = 2;
  while (taken.has(`${name} ${number}`)) number++;
  return `${name} ${number}`;
}

/** The versions that the flows of a file have, and that are neither in the file nor here, such as `room-light`, version 3. */
export function missingVersions({ flows, scriptTypes }: Pick<ExportFile, "flows" | "scriptTypes">, existing: ReadonlyMap<string, ScriptType>): { slug: string; number: number }[] {
  const has = (versions: readonly { number: number }[] | undefined, wanted: number) => versions?.some(({ number }) => number === wanted) === true;
  return [...usedVersions(flows)].flatMap(([slug, numbers]) => {
    const versions = (scriptTypes.find((type) => type.slug === slug) ?? existing.get(slug))?.versions;
    return [...numbers].filter((number) => !has(versions, number)).map((number) => ({ slug, number }));
  });
}
