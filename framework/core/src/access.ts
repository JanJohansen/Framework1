import type { CoreDb } from "@f1/core-db";
import {
  accessLevelTexts,
  accessOfClient,
  administratorRole,
  allows,
  F1Error,
  frameworkName,
  hidesObjects,
  ownerOf,
  queryId,
  readAccessRules,
  ruleText,
  type Access,
  type AccessedObject,
  type AccessLevel,
  type AccessRules,
  type LiveObject,
  type ObjectChange,
} from "@f1/protocol";
import { guestRole, type RefusedObject } from "./roles.ts";

/** What decides what a client may do, at one moment. */
export interface AccessOfClient {
  readonly name: string;
  /** The ID of its role. */
  readonly role: string;
  readonly rules: AccessRules;
}

export interface AccessControlOptions {
  coreDb: CoreDb;
  /** The IDs of everything that links lead to from these objects, however many links that takes. */
  linkedFrom(ids: readonly string[]): readonly string[];
}

/**
 * Says what each client may do, from its role. The hub asks it, and calls `changed` with every change, so that it always knows the roles without reading them. Get one with
 * `createAccessControl`, and call `prepare` when the roles and clients are there.
 */
export interface AccessControl {
  prepare(): Promise<void>;
  /** What is known about the client now. One without a role is a guest. */
  of(client: string): AccessOfClient;
  /** Whether the client may do this much with the object. F1 itself may do everything. */
  allows(client: string, object: AccessedObject, needed: AccessLevel): boolean;
  /** Whether the role of the client can keep objects from being read. When it cannot, nothing has to be looked up to read. */
  hidesObjects(client: string): boolean;
  /** Fails with `not-found` for an object that the client may not read, as for one that does not exist, and with `not-allowed` for what it may not do. */
  require(client: string, object: LiveObject, needed: AccessLevel): void;
  /** The same for doing something with an object, which a role that follows links also refuses when links lead to something that it may not use. */
  requireWithLinks(client: string, object: LiveObject, needed: AccessLevel): Promise<void>;
  /** See `refusedObjects` of the roles. */
  refusedObjects(client: string, ids: readonly string[]): Promise<RefusedObject[]>;
  /** Takes over a change to a client or a role. Returns how it was before for each client whose access is another now. */
  changed(change: ObjectChange): AccessOfClient[];
}

const nameOfClient = (id: string) => id.slice("client/".length);

export function createAccessControl({ coreDb, linkedFrom }: AccessControlOptions): AccessControl {
  const roles = new Map<string, { name: string; rules: AccessRules; hides: boolean }>();
  /** The ID of the role of each client that has one. */
  const roleOf = new Map<string, string>();
  /** For a role that is gone, which cannot happen while a client has it. */
  const noRole = { name: "no role", rules: readAccessRules(), hides: false };

  const roleNow = (client: string) => roles.get(roleOf.get(client) ?? guestRole) ?? noRole;
  const of = (client: string): AccessOfClient => ({ name: client, role: roleOf.get(client) ?? guestRole, rules: roleNow(client).rules });
  const accessTo = (client: string, object: AccessedObject): Access => (client === frameworkName ? { level: "administer", reason: "base" } : accessOfClient(of(client), object));

  function takeRole({ id, name, outputs }: LiveObject) {
    const rules = readAccessRules(outputs);
    roles.set(id, { name: name ?? id, rules, hides: id !== administratorRole && hidesObjects(rules) });
  }

  function require(client: string, object: LiveObject, needed: AccessLevel) {
    const { level, reason } = accessTo(client, object);
    if (allows(level, needed)) return;
    if (level === "none") throw notFound(object.id);
    throw new F1Error("not-allowed", `This needs the access level ${accessLevelTexts[needed].name} to "${object.name ?? object.id}". The role ${roleNow(client).name} has ${accessLevelTexts[level].name}, because of ${ruleText(reason)}`);
  }

  async function refusedObjects(client: string, ids: readonly string[]): Promise<RefusedObject[]> {
    if (client === frameworkName || !roleNow(client).rules.followsLinks || of(client).role === administratorRole) return [];
    const refused: RefusedObject[] = [];
    for (const id of new Set([...ids, ...linkedFrom(ids)])) {
      const object = (await coreDb.get(id)) as LiveObject | undefined;
      if (!object) continue;
      const { level, reason } = accessTo(client, object);
      if (!allows(level, "use")) refused.push({ id, ...(level !== "none" && { name: object.name ?? id }), reason: ruleText(reason) });
    }
    return refused;
  }

  return {
    of,
    allows: (client, object, needed) => allows(accessTo(client, object).level, needed),
    hidesObjects: (client) => client !== frameworkName && roleNow(client).hides,
    require,
    refusedObjects,

    async requireWithLinks(client, object, needed) {
      require(client, object, needed);
      if (ownerOf(object.id) === client) return;
      const [first] = (await refusedObjects(client, [object.id])).filter(({ id }) => id !== object.id);
      if (!first) return;
      throw new F1Error("not-allowed", `Links lead from "${object.name ?? object.id}" to ${first.name === undefined ? "something" : `"${first.name}"`} that the role ${roleNow(client).name} may not use, because of ${first.reason}`);
    },

    async prepare() {
      for (const id of Object.keys((await coreDb.get(queryId({ type: "role@1" }))) as object)) takeRole((await coreDb.get(id)) as LiveObject);
      for (const id of Object.keys((await coreDb.get(queryId({ type: "client@1" }))) as object)) {
        const role = await coreDb.get(`${id}:outputs.role.value`);
        if (typeof role === "string") roleOf.set(nameOfClient(id), role);
      }
    },

    changed({ id, data }) {
      if (id.startsWith("role/")) {
        const before = [...roleOf].filter(([, role]) => role === id).map(([client]) => of(client));
        if (data === null) roles.delete(id);
        // A patch holds only what has changed. An output that got the value that it had is there without the value.
        else if (data) {
          const changed = Object.entries((data.outputs ?? {}) as LiveObject["outputs"]).filter(([, output]) => output?.value !== undefined);
          takeRole({ id, name: (data.name as string | undefined) ?? roles.get(id)?.name, outputs: { ...outputsFrom(roles.get(id)?.rules), ...Object.fromEntries(changed) } } as LiveObject);
        }
        return data === null || data?.outputs ? before : [];
      }
      if (!id.startsWith("client/")) return [];
      const client = nameOfClient(id);
      const before = of(client);
      const given = data === null ? null : (data?.outputs as LiveObject["outputs"] | undefined)?.role;
      // A role that the client had already is there without the value, as above.
      if (given === undefined || (given !== null && given.value === undefined)) return [];
      if (typeof given?.value === "string") roleOf.set(client, given.value);
      else roleOf.delete(client);
      return before.role === of(client).role ? [] : [before];
    },
  };
}

/** As the outputs of a role say it. */
const outputsFrom = (rules: AccessRules | undefined): LiveObject["outputs"] => Object.fromEntries(Object.entries(rules ?? {}).map(([name, value]) => [name, { value }]));

/** What somebody is told who may not know that the object exists. */
export const notFound = (id: string) => new F1Error("not-found", `"${id}" does not exist`);
