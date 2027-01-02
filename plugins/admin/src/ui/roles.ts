import { accessLevels, accessLevelTexts, administratorRole, readAccessRules, withoutVersion, type AccessedObject, type AccessLevel, type AccessRules, type LiveObject, type Match, type ObjectRule, type TagRule, type TypeRule } from "@f1/sdk";

/** What the list of roles needs to know about each. */
export const roleParts = ["description", "outputs.baseLevel", "outputs.typeRules", "outputs.tagRules", "outputs.objectRules", "outputs.followsLinks", "outputs.isBuiltIn", "outputs.isEdited"] as const;
export type RoleMatch = Match<unknown, (typeof roleParts)[number]>;

/** How long the name of a role can be. F1 refuses a longer one. */
export const longestRoleName = 60;

export interface ShownRole {
  readonly id: string;
  /** What its address has, such as `guest`. */
  readonly key: string;
  readonly name: string;
  readonly description?: string;
  readonly rules: AccessRules;
  /** F1 comes with it, so it cannot be removed. */
  readonly isBuiltIn: boolean;
  /** An administrator has decided its rules. Otherwise they can change with the version of F1. */
  readonly isEdited: boolean;
  /** Whether it has rules that can be changed. The role Administrator does not. */
  readonly canBeEdited: boolean;
}

/** The levels in order, as choices. */
export const levelChoices = accessLevels.map((value) => ({ value, ...accessLevelTexts[value] }));

const keyOf = (id: string) => id.slice("role/".length);
const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
/** Those for people come first, from the least access to the most, then those of F1 for programs, and then those that an administrator has added. */
const first = ["guest", "developer", "administrator", "plugin", "agent"];
const placeOf = ({ key }: ShownRole) => (first.includes(key) ? first.indexOf(key) : first.length);

export function readRoles(matches: Readonly<Record<string, RoleMatch>>): ShownRole[] {
  return Object.values(matches)
    .map(({ id, name, description, outputs }) => ({
      id,
      key: keyOf(id),
      name: name ?? id,
      ...(description !== undefined && { description }),
      rules: readAccessRules(outputs as LiveObject["outputs"]),
      isBuiltIn: outputs.isBuiltIn?.value === true,
      isEdited: outputs.isEdited?.value === true,
      canBeEdited: id !== administratorRole,
    }))
    .sort((one, other) => placeOf(one) - placeOf(other) || compare(one.name, other.name));
}

/** The lists of rules of a role, by the names that the call `change` has for them. */
export type RuleList = "typeRules" | "tagRules" | "objectRules";
export type AnyRule = TypeRule | TagRule | ObjectRule;

/** What tells a rule from the others in its list. Two rules about the same would be confusing, since only the lowest counts. */
export const subjectOf = (rule: AnyRule): string => ("object" in rule ? rule.object : "type" in rule ? withoutVersion(rule.type) : JSON.stringify([rule.tag.toLowerCase(), rule.value]));

/** With the rule, instead of the one about the same if there is one. */
export function withRule<Rule extends AnyRule>(rules: readonly Rule[], rule: Rule): Rule[] {
  const place = rules.findIndex((each) => subjectOf(each) === subjectOf(rule));
  return place < 0 ? [...rules, rule] : rules.with(place, rule);
}
export const withoutRule = <Rule extends AnyRule>(rules: readonly Rule[], rule: Rule): Rule[] => rules.filter((each) => subjectOf(each) !== subjectOf(rule));

/** What is given in the fields, as a rule, or `undefined` when it is not complete. */
export function ruleFrom(list: RuleList, { subject, value }: { subject: string; value: string }, level: AccessLevel): AnyRule | undefined {
  const about = subject.trim();
  if (about === "") return undefined;
  if (list === "typeRules") return { type: withoutVersion(about), level };
  if (list === "objectRules") return { object: about, level };
  return { tag: about, ...(value.trim() !== "" && { value: value.trim() }), level };
}

/** What rules can be made for, from the objects that there are. */
export interface Subjects {
  /** Without their versions. */
  readonly types: readonly string[];
  /** The values of each tag, by its name. */
  readonly tags: ReadonlyMap<string, readonly string[]>;
  readonly objects: readonly { readonly id: string; readonly name?: string }[];
}

export function subjectsOf(objects: Iterable<AccessedObject & { readonly name?: string }>): Subjects {
  const types = new Set<string>();
  const tags = new Map<string, Set<string>>();
  const found: { id: string; name?: string }[] = [];
  for (const { id, name, type, tags: own = {}, userTags = {} } of objects) {
    found.push({ id, ...(name !== undefined && { name }) });
    for (const each of type) types.add(withoutVersion(each));
    for (const [tag, values] of [...Object.entries(own), ...Object.entries(userTags)]) {
      const known = tags.get(tag) ?? new Set();
      tags.set(tag, known);
      for (const value of values) known.add(value);
    }
  }
  return {
    types: [...types].sort(compare),
    tags: new Map([...tags].sort(([one], [other]) => compare(one, other)).map(([tag, values]) => [tag, [...values].sort(compare)])),
    objects: found.sort((one, other) => compare(one.id, other.id)),
  };
}
