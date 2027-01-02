import type { CallDefinition } from "./definitions.ts";
import { ownerOf } from "./address.ts";
import { isRecord } from "./patch.ts";

/** How much somebody may do with an object, from the least to the most. Each level includes those before it. */
export const accessLevels = ["none", "read", "use", "change", "administer"] as const;
export type AccessLevel = (typeof accessLevels)[number];

/** What people call the levels, and what each allows. */
export const accessLevelTexts: Readonly<Record<AccessLevel, { readonly name: string; readonly description: string }>> = {
  none: { name: "None", description: "Nothing. For its clients, the object does not exist" },
  read: { name: "Read", description: "Read, subscribe, history, and streams from an output" },
  use: { name: "Use", description: "Also inputs, ordinary calls, and streams to an input" },
  change: { name: "Change", description: "Also configuration, user tags, recording, and calls that change what it is" },
  administer: { name: "Administer", description: "Also calls that decide what others may do" },
};

/** All versions of an object type. `type` is without the version, such as `flow.flow`. */
export interface TypeRule {
  readonly type: string;
  readonly level: AccessLevel;
}
/** A tag of the owner or of a user, whatever its value is, or with one value. Upper and lower case mean the same in its name. */
export interface TagRule {
  readonly tag: string;
  readonly value?: string;
  readonly level: AccessLevel;
}
export interface ObjectRule {
  /** The ID. */
  readonly object: string;
  readonly level: AccessLevel;
}

/** What a role allows, as the outputs of its object have it. */
export interface AccessRules {
  /** For everything that no rule mentions. */
  readonly baseLevel: AccessLevel;
  readonly typeRules: readonly TypeRule[];
  readonly tagRules: readonly TagRule[];
  readonly objectRules: readonly ObjectRule[];
  /** Whether using an object also needs Use on everything that links lead to from it. */
  readonly followsLinks: boolean;
}

/** What access depends on. An object, and also what a query says about one, has it. */
export interface AccessedObject {
  readonly id: string;
  readonly type: readonly string[];
  readonly tags?: Readonly<Record<string, readonly string[]>>;
  readonly userTags?: Readonly<Record<string, readonly string[]>>;
}

/** What decided a level: one of the rules, or the base level. */
export type AccessReason = ObjectRule | TypeRule | TagRule | "base";

export interface Access {
  readonly level: AccessLevel;
  readonly reason: AccessReason;
}

/** The ID of the role that may do everything. It cannot be changed or removed. */
export const administratorRole = "role/administrator";

/** Whether the first level allows what needs the other. */
export function allows(level: AccessLevel, needed: AccessLevel): boolean {
  return accessLevels.indexOf(level) >= accessLevels.indexOf(needed);
}

/** The level that a call needs. One that only says `forAdministrators`, as all did before there were roles, needs Administer. */
export function levelOfCall(call: Pick<CallDefinition, "accessLevel" | "forAdministrators"> | undefined): AccessLevel {
  return call?.accessLevel ?? (call?.forAdministrators ? "administer" : "use");
}

/** The name of an object type without its version. */
export function withoutVersion(type: string): string {
  return type.replace(/@[^@]*$/, "");
}

/** The rules in the form that a check needs, so that it does not depend on how many there are. */
interface Prepared {
  readonly types: ReadonlyMap<string, TypeRule>;
  /** By the name of the tag in lower case, and then by the value, or `undefined` for all values. */
  readonly tags: ReadonlyMap<string, ReadonlyMap<string | undefined, TagRule>>;
  readonly objects: ReadonlyMap<string, ObjectRule>;
}
const prepared = new WeakMap<AccessRules, Prepared>();

/**
 * What a role allows on an object, and why. A rule for the object decides first, then the lowest level of the rules for its types and tags, and then the
 * base level. It takes as long as the object has types and tags, however many rules there are. The hub and the page use the same function. It does not know that the owner of an
 * object, and everybody who reads what every client needs, always has access: see `isForEveryClient`.
 */
export function accessOf(rules: AccessRules, { id, type, tags = {}, userTags = {} }: AccessedObject): Access {
  const { types, tags: tagRules, objects } = prepared.get(rules) ?? prepare(rules);
  const forObject = objects.get(id);
  if (forObject) return { level: forObject.level, reason: forObject };
  let lowest: TypeRule | TagRule | undefined;
  const consider = (rule: TypeRule | TagRule | undefined) => {
    if (rule && (!lowest || !allows(rule.level, lowest.level))) lowest = rule;
  };
  if (types.size > 0) for (const name of type) consider(types.get(withoutVersion(name)));
  if (tagRules.size > 0) {
    for (const each of [tags, userTags]) {
      for (const [tag, values] of Object.entries(each)) {
        const rulesOfTag = tagRules.get(tag.toLowerCase());
        if (!rulesOfTag) continue;
        consider(rulesOfTag.get(undefined));
        for (const value of values) consider(rulesOfTag.get(value));
      }
    }
  }
  return lowest ? { level: lowest.level, reason: lowest } : { level: rules.baseLevel, reason: "base" };
}

/** When two rules are about the same, the lowest level counts here too. */
function prepare(rules: AccessRules): Prepared {
  const types = new Map<string, TypeRule>();
  const tags = new Map<string, Map<string | undefined, TagRule>>();
  const objects = new Map<string, ObjectRule>();
  const put = <Key, Rule extends { level: AccessLevel }>(map: Map<Key, Rule>, key: Key, rule: Rule) => {
    const before = map.get(key);
    if (!before || !allows(rule.level, before.level)) map.set(key, rule);
  };
  for (const rule of rules.typeRules) put(types, withoutVersion(rule.type), rule);
  for (const rule of rules.objectRules) put(objects, rule.object, rule);
  for (const rule of rules.tagRules) {
    const name = rule.tag.toLowerCase();
    const values = tags.get(name) ?? new Map<string | undefined, TagRule>();
    tags.set(name, values);
    put(values, rule.value, rule);
  }
  const result = { types, tags, objects };
  prepared.set(rules, result);
  return result;
}

/** Whether the role can keep an object from being read at all. When it cannot, reading needs no check. */
export function hidesObjects({ baseLevel, typeRules, tagRules, objectRules }: AccessRules): boolean {
  return baseLevel === "none" || [...typeRules, ...tagRules, ...objectRules].some(({ level }) => level === "none");
}

/** Whether every client can read the object whatever its role says, since neither the SDK nor the page works without it. */
export function isForEveryClient(id: string): boolean {
  return id === "f1/app" || id.startsWith("type/") || id.startsWith("value-type/");
}

/**
 * What a client may do with an object: the rules of its role, and what holds for all roles. An owner may do everything with its own objects, and every client can read its own
 * client, its role, and what `isForEveryClient` says.
 */
export function accessOfClient(client: { readonly name: string; readonly role: string; readonly rules: AccessRules }, object: AccessedObject): Access {
  const { name, role, rules } = client;
  if (role === administratorRole || ownerOf(object.id) === name) return { level: "administer", reason: "base" };
  const access = accessOf(rules, object);
  const isNeeded = access.level === "none" && (isForEveryClient(object.id) || object.id === role || object.id === `client/${name}` || object.id === `plugin/${name}`);
  return isNeeded ? { level: "read", reason: "base" } : access;
}

/** Reads the rules from the values of the outputs of a role. What is missing or not known allows nothing more than reading. */
export function readAccessRules(outputs: Readonly<Record<string, { readonly value?: unknown }>> = {}): AccessRules {
  const levelFrom = (value: unknown, otherwise: AccessLevel): AccessLevel => (accessLevels.includes(value as AccessLevel) ? (value as AccessLevel) : otherwise);
  const listFrom = <Rule>(name: string) => (Array.isArray(outputs[name]?.value) ? outputs[name].value : []).filter(isRecord).map((rule) => ({ ...rule, level: levelFrom(rule.level, "none") })) as Rule[];
  return {
    baseLevel: levelFrom(outputs.baseLevel?.value, "read"),
    typeRules: listFrom<TypeRule>("typeRules"),
    tagRules: listFrom<TagRule>("tagRules"),
    objectRules: listFrom<ObjectRule>("objectRules"),
    followsLinks: outputs.followsLinks?.value === true,
  };
}

/** What a rule is about, in words for a user, such as `the tag “protected”`. */
export function ruleText(reason: AccessReason): string {
  if (reason === "base") return "the base level";
  if ("object" in reason) return `the object ${reason.object}`;
  if ("type" in reason) return `the type ${withoutVersion(reason.type)}`;
  return reason.value === undefined ? `the tag “${reason.tag}”` : `the tag “${reason.tag}” with the value “${reason.value}”`;
}
