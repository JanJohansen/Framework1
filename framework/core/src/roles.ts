import type { CoreDb } from "@f1/core-db";
import {
  accessLevels,
  accessLevelTexts,
  administratorRole,
  F1Error,
  isRecord,
  isTypeName,
  queryId,
  roles as roleTargets,
  withoutVersion,
  type AccessLevel,
  type AccessRules,
  type LiveObject,
  type ObjectRule,
  type PlainRecord,
  type TagRule,
  type TypeRule,
} from "@f1/protocol";
import type { Notifications } from "./notifications.ts";
import { callsOn, definitionOf, type OwnCalls } from "./own-calls.ts";

/** The object that new roles are made with. */
export const rolesId = "f1/roles";
export const guestRole = "role/guest";
export const pluginRole = "role/plugin";
export const agentRole = "role/agent";

/** The roles that F1 comes with and that an app can add rules to. The role Administrator has none. */
export type RoleWithRules = "guest" | "developer" | "plugin" | "agent";

/** What an app decides about access, since F1 knows none of its plugins. */
export interface AppAccess {
  /** The rules that name plugins and types of the app. They are added to those that F1 has, until an administrator changes the role. */
  readonly rules?: Readonly<Partial<Record<RoleWithRules, Partial<Pick<AccessRules, "typeRules" | "tagRules" | "objectRules">>>>>;
  /**
   * The type of the objects that each stand for an external AI agent, and have its client in the tag `client`. Those whose clients were administrators before F1 had roles get
   * the role Agent.
   */
  readonly agents?: string;
}

interface BuiltInRole extends AccessRules {
  readonly name: string;
  readonly description: string;
}

const noRules = { typeRules: [], tagRules: [], objectRules: [], followsLinks: false } as const;
/** An object with this tag, such as a freezer, is controlled neither by guests nor by AI agents. It is an ordinary rule, which an administrator can change. */
const protectedObjects: TagRule = { tag: "protected", level: "read" };
const ofTypes = (level: AccessLevel, ...types: string[]): TypeRule[] => types.map((type) => ({ type, level }));

/** By what follows `role/` in the ID. */
const builtInRoles: Readonly<Record<string, BuiltInRole>> = {
  guest: { ...noRules, name: "Guest", description: "Uses dashboards, and gets notifications", baseLevel: "use", typeRules: ofTypes("read", "plugin"), tagRules: [protectedObjects] },
  developer: {
    ...noRules,
    name: "Developer",
    description: "Has all pages and changes what is on them, and sees Admin without changing it",
    baseLevel: "change",
    typeRules: [...ofTypes("use", "plugin"), ...ofTypes("read", "client", "plugin-configuration", "backup", "role")],
  },
  administrator: { ...noRules, name: "Administrator", description: "Does everything, and decides what others may do", baseLevel: "administer" },
  plugin: { ...noRules, name: "Plugin", description: "An installed plugin, which does everything with its own objects", baseLevel: "use" },
  agent: {
    ...noRules,
    name: "Agent",
    description: "An AI agent, which its level under MCP or the tools in its definition also limit",
    baseLevel: "change",
    typeRules: ofTypes("read", "client", "plugin", "plugin-configuration", "backup", "role"),
    tagRules: [protectedObjects],
    followsLinks: true,
  },
};

const text = "string@1";
const level = { type: "enum@1", choices: accessLevels.map((value) => ({ value, name: accessLevelTexts[value].name })) };
const nameType = { type: text, maxLength: 60 };
/** The form of the rules is checked by `readRules`, since a field of a record cannot be left out. */
const ruleList = { type: "list@1", items: "json@1", maxItems: 500 };
const ruleOutputs = {
  baseLevel: { valueType: level, name: "Base level", description: "What its clients may do with everything that no rule mentions" },
  typeRules: { valueType: ruleList, name: "Rules for object types", description: "Each has `type`, which holds for all its versions, and `level`" },
  tagRules: { valueType: ruleList, name: "Rules for tags", description: "Each has `tag`, `level`, and `value` when it is only for that value" },
  objectRules: { valueType: ruleList, name: "Rules for single objects", description: "Each has `object`, which is an ID, and `level`. They come before all others" },
  followsLinks: { valueType: "boolean@1", name: "Follows links", description: "Whether using an object also needs the level Use on everything that links lead to from it" },
};

/** An object that a client may not use, and why, as `refusedObjects` of `f1/roles` gives it. */
export interface RefusedObject {
  readonly id: string;
  /** Missing when the client may not even read it. */
  readonly name?: string;
  /** Such as `the tag “protected”`. */
  readonly reason: string;
}

export interface RolesOptions {
  coreDb: CoreDb;
  app?: AppAccess;
  /** Creates or replaces an object that F1 owns, and tells those who subscribe to it. */
  set(id: string, data: object): Promise<void>;
  /** For a client whose role follows links: which of these objects, and of those that links lead to from them, it may not use. */
  refusedObjects(client: string, ids: readonly string[]): Promise<RefusedObject[]>;
}

/**
 * The objects of the roles, such as `role/guest`, and `f1/roles`, which makes new ones. A role says what its clients may do, and `accessOf` of the protocol reads it. `createRoles` makes
 * those that F1 comes with when `prepare` is called. One that no administrator has changed follows this version of F1 and of the app. See docs/design/access-control.md.
 */
export interface Roles {
  prepare(): Promise<void>;
  /** The calls on each role. */
  readonly calls: OwnCalls;
  /** The calls on `f1/roles`. */
  readonly ownCalls: OwnCalls;
  /** Fails if there is no role with this ID. */
  require(id: string): Promise<LiveObject>;
}

export function createRoles({ coreDb, app, set, refusedObjects }: RolesOptions): Roles {
  const nameOf = (id: string) => id.slice("role/".length);
  const isBuiltIn = (id: string) => Object.hasOwn(builtInRoles, nameOf(id));

  async function require(id: string): Promise<LiveObject> {
    const role = id.startsWith("role/") ? ((await coreDb.get(id)) as LiveObject | undefined) : undefined;
    if (!role) throw new F1Error("not-found", `There is no role "${id}"`);
    return role;
  }

  function requireChangeable(id: string) {
    if (id === administratorRole) throw new F1Error("conflict", "The role Administrator can be neither changed nor removed");
  }

  async function announce(id: string, name: string, rules: AccessRules, { description, isEdited }: { description?: string | undefined; isEdited: boolean }) {
    const outputs = Object.fromEntries(Object.entries({ ...valuesOf(rules), isBuiltIn: isBuiltIn(id), isEdited }).map(([output, value]) => [output, { value }]));
    const { rename, change, remove } = calls as Record<"rename" | "change" | "remove", OwnCalls[string]>;
    const possible = callsOn({ ...(id !== administratorRole && { rename, change }), ...(!isBuiltIn(id) && { remove }) });
    await set(id, { type: ["role@1"], name, ...(description !== undefined && { description }), persist: true, outputs, calls: possible });
  }

  /** Two roles with the same name could not be told apart when a client gets one. */
  async function requireFreeName(given: string, except?: string): Promise<string> {
    const name = given.trim();
    if (name === "") throw new F1Error("invalid", "A role must have a name");
    const roles = Object.values((await coreDb.get(queryId({ type: "role@1" }))) as Record<string, LiveObject>);
    if (roles.some((role) => role.id !== except && role.name?.toLowerCase() === name.toLowerCase())) throw new F1Error("conflict", `There is already a role called "${name}"`);
    return name;
  }

  async function clientsWith(id: string): Promise<LiveObject[]> {
    const ids = Object.keys((await coreDb.get(queryId({ type: "client@1" }))) as object);
    const clients = (await Promise.all(ids.map((client) => coreDb.get(client)))) as LiveObject[];
    return clients.filter(({ outputs }) => outputs.role?.value === id);
  }

  const calls: OwnCalls = {
    rename: {
      definition: { name: "Rename", arguments: { name: { valueType: nameType } } },
      async carryOut(name, given, change) {
        requireChangeable(`role/${name}`);
        await change({ name: await requireFreeName(given.name as string, `role/${name}`) });
      },
    },
    change: {
      definition: {
        name: "Change the rules",
        description: "Replaces what is given, and keeps the rest. It holds at once",
        arguments: Object.fromEntries(Object.entries(ruleOutputs).map(([argument, { valueType, description }]) => [argument, { valueType, description, optional: true }])),
      },
      async carryOut(name, given, change) {
        requireChangeable(`role/${name}`);
        const changed = Object.entries(readRules(given)).map(([output, value]) => [output, { value }]);
        if (changed.length > 0) await change({ outputs: { ...Object.fromEntries(changed), isEdited: { value: true } } });
      },
    },
    remove: {
      definition: { name: "Remove", description: "Only when no client has it, and only one that an administrator has added" },
      async carryOut(name, _given, _change, { write }) {
        const id = `role/${name}`;
        if (isBuiltIn(id)) throw new F1Error("conflict", "A role that F1 comes with cannot be removed");
        const clients = await clientsWith(id);
        if (clients.length > 0) throw new F1Error("conflict", `These clients have the role, and must get another first: ${clients.map((client) => client.name ?? client.id).join(", ")}`);
        await write(id, null);
      },
    },
  };

  const ownCalls: OwnCalls = {
    add: {
      definition: {
        name: "Add a role",
        description: "Makes a role, and returns its ID. It is a copy when it is made from another. Otherwise its clients can read everything, and nothing more",
        arguments: { name: { valueType: nameType }, copyOf: { valueType: text, optional: true, description: "The ID of a role, such as role/guest" } },
        result: text,
      },
      async carryOut(_name, { name: given, copyOf }) {
        const name = await requireFreeName(given as string);
        const original = copyOf === undefined ? undefined : await require(copyOf as string);
        const rules = original ? readRules(Object.fromEntries(Object.keys(ruleOutputs).map((output) => [output, original.outputs[output]?.value]))) : {};
        const first = slugFrom(name);
        let id = `role/${first}`;
        for (let number = 2; (await coreDb.get(id)) !== undefined; number++) id = `role/${first}-${number}`;
        await announce(id, name, { baseLevel: "read", ...noRules, ...rules }, { isEdited: true });
        return { result: id };
      },
    },
    refusedObjects: {
      needs: "use",
      definition: {
        name: "Refused objects",
        description: "For a plugin that does something on behalf of a client whose role follows links: which of these objects, and of those that links lead to from them, the client may not use, and why. Nothing for other roles",
        arguments: { client: { valueType: text, description: "The name of the client, such as agent-claude" }, objects: { valueType: { type: "list@1", items: text } } },
        result: { type: "list@1", items: "json@1" },
      },
      carryOut: async (_name, { client, objects }) => ({ result: await refusedObjects(client as string, objects as string[]) }),
    },
  };

  return {
    calls,
    ownCalls,
    require,
    async prepare() {
      const outputs = {
        ...Object.fromEntries(Object.entries(ruleOutputs).map(([name, output]) => [name, { portType: "state", ...output }])),
        isBuiltIn: { portType: "state", valueType: "boolean@1", name: "Comes with F1", description: "Whether F1 comes with the role. It then cannot be removed" },
        isEdited: { portType: "state", valueType: "boolean@1", name: "Edited", description: "Whether an administrator has decided its rules. Otherwise they follow the version of F1" },
      };
      await set("type/role@1", { type: ["type@1"], description: "A role: what the clients that have it may do", definition: { names: { one: "Role", several: "Roles" }, isSystem: true, outputs, calls: definitionOf(calls) } });
      await set("type/roles@1", { type: ["type@1"], description: "Makes roles", definition: { isSystem: true, calls: definitionOf(ownCalls) } });
      for (const [key, { name, description, ...rules }] of Object.entries(builtInRoles)) {
        const id = `role/${key}`;
        const saved = (await coreDb.get(id)) as LiveObject | undefined;
        const isEdited = saved?.outputs.isEdited?.value === true && id !== administratorRole;
        const added = app?.rules?.[key as RoleWithRules] ?? {};
        const withApp = { ...rules, typeRules: [...rules.typeRules, ...(added.typeRules ?? [])], tagRules: [...rules.tagRules, ...(added.tagRules ?? [])], objectRules: [...rules.objectRules, ...(added.objectRules ?? [])] };
        await announce(id, saved?.name ?? name, isEdited ? savedRules(saved!) : withApp, { description, isEdited });
      }
      // An earlier version can have saved other calls for the others.
      for (const id of Object.keys((await coreDb.get(queryId({ type: "role@1" }))) as object)) {
        if (isBuiltIn(id)) continue;
        const role = (await coreDb.get(id)) as LiveObject;
        await announce(id, role.name ?? nameOf(id), savedRules(role), { isEdited: true });
      }
      await set(rolesId, { type: ["roles@1"], name: "Roles", calls: callsOn(ownCalls) });
    },
  };
}

/** Tells administrators once that there are roles, when F1 has just got them and clients have become guests by that. It stays until somebody closes it. */
export async function administratorsAreTold(becameGuests: readonly string[], notifications: Notifications): Promise<void> {
  if (becameGuests.length === 0) return;
  const source = await notifications.ownSource("roles", { name: "Roles", description: "Tells administrators that clients have got roles" });
  source.now([
    {
      key: "became-guests",
      title: "Each client has a role now",
      text: `These clients are guests, who have dashboards and notifications: ${becameGuests.join(", ")}. Under Admin, an administrator can give them another role`.slice(0, 2000),
      to: [roleTargets.administrator],
      leadsTo: "#/admin",
    },
  ]);
}

/** What a client may do is shown as the outputs of its role, by the same names as the rules. */
const valuesOf = ({ baseLevel, typeRules, tagRules, objectRules, followsLinks }: AccessRules): PlainRecord => ({ baseLevel, typeRules, tagRules, objectRules, followsLinks });
const savedRules = ({ outputs }: LiveObject) => ({ baseLevel: "read", ...noRules, ...readRules(Object.fromEntries(Object.keys(ruleOutputs).map((name) => [name, outputs[name]?.value]))) }) as AccessRules;

/** Checks the rules that are given, and keeps only what belongs in them. */
function readRules(given: PlainRecord): Partial<AccessRules> {
  const wrong = (problem: string) => new F1Error("invalid", problem);
  const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
  function list<Rule>(name: string, what: string, read: (rule: PlainRecord) => Rule): Rule[] {
    const rules = given[name];
    if (!Array.isArray(rules)) throw wrong(`"${name}" must be a list of rules`);
    return rules.map((rule) => {
      if (!isRecord(rule) || !accessLevels.includes(rule.level as AccessLevel)) throw wrong(`Each rule for ${what} must have one of the levels ${accessLevels.join(", ")}`);
      return read(rule);
    });
  }
  const readers: Record<keyof AccessRules, () => unknown> = {
    baseLevel() {
      if (!accessLevels.includes(given.baseLevel as AccessLevel)) throw wrong(`The base level must be one of ${accessLevels.join(", ")}`);
      return given.baseLevel;
    },
    typeRules: () =>
      list("typeRules", "an object type", ({ type, level }): TypeRule => {
        if (!isText(type) || !(isTypeName(type) || isTypeName(`${type}@1`))) throw wrong("A rule for an object type must have its name, such as flow.flow");
        return { type: withoutVersion(type), level: level as AccessLevel };
      }),
    tagRules: () =>
      list("tagRules", "a tag", ({ tag, value, level }): TagRule => {
        if (!isText(tag) || (value !== undefined && value !== null && typeof value !== "string")) throw wrong("A rule for a tag must have its name, and can have one value");
        return { tag: tag.trim(), ...(typeof value === "string" && { value }), level: level as AccessLevel };
      }),
    objectRules: () =>
      list("objectRules", "an object", ({ object, level }): ObjectRule => {
        if (!isText(object) || !/^[^/\s:]+\/[^:]+$/.test(object)) throw wrong("A rule for an object must have its ID, such as acme/pump-3");
        return { object, level: level as AccessLevel };
      }),
    followsLinks: () => given.followsLinks === true,
  };
  return Object.fromEntries(Object.entries(readers).filter(([name]) => given[name] !== undefined).map(([name, read]) => [name, read()]));
}

/** What a name is in an ID, such as `guest-room-tablet`. */
function slugFrom(name: string): string {
  const plain = name.toLowerCase().replaceAll("ø", "oe").replaceAll("æ", "ae").replaceAll("ß", "ss").normalize("NFKD").replace(/\p{Mark}/gu, "");
  return plain.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "role";
}

