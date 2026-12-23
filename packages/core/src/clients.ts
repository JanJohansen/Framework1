import type { CoreDb } from "@f1/core-db";
import { applyPatch, F1Error, queryId, type Hello, type LiveObject, type PlainRecord } from "@f1/protocol";
import { useAdministratorCode } from "./administrator-code.ts";
import { hashOf, isSameHash } from "./hashes.ts";
import { callsOn, definitionOf, type OwnCalls } from "./own-calls.ts";

export interface ClientsOptions<Connection> {
  coreDb: CoreDb;
  /** Lets in every client under any name, for tests. */
  approveAll: boolean;
  /** Creates or replaces an object that F1 owns, and tells those who subscribe to it. */
  set(id: string, data: object): Promise<void>;
  /** Changes an object that F1 owns, or removes it with `null`. */
  patch(id: string, data: object | null): Promise<void>;
  /** The client may do everything from now on. */
  welcome(connection: Connection, name: string): void;
}

/**
 * Decides who may use F1, and shows each client as an object, such as `client/kitchen-tablet`. The hub
 * calls `greet` when a connection says hello and `leave` when it ends. A client that nobody has approved
 * waits, until an administrator approves it or one of its connections enters the administrator code.
 *
 * An approval consists of the object, which says that the client is not waiting, and the hash of its
 * secret, which the Core DB keeps as private data. One without the other is not an approval.
 */
export interface Clients<Connection> {
  /** To be called once, before any client is greeted. */
  prepare(): Promise<void>;
  /** Installing a plugin is its approval. Nobody else can use its name. `onConnections` is told how many connections it has. */
  admitPlugin(name: string, secret: string, onConnections?: (count: number) => void): void;
  /** Welcomes the client or lets it wait. Fails if it is refused. */
  greet(connection: Connection, hello: Hello): Promise<void>;
  isWaiting(connection: Connection): boolean;
  /** Approves the client and makes it an administrator. Fails if the code is not valid. */
  enterAdministratorCode(connection: Connection, code: string): Promise<void>;
  leave(connection: Connection): Promise<void>;
  /** Whether the client may make the calls on the objects of F1. */
  isAdministrator(name: string): Promise<boolean>;
  /** What an administrator can do with a client. */
  readonly calls: OwnCalls;
}

interface ConnectedClient<Connection> {
  name: string;
  secretHash: string;
  isWaiting: boolean;
  connections: Set<Connection>;
}

/** The calls are added to its definition where they are made. */
const clientType = {
  type: ["type@1"],
  description: "A program or device that uses Framework1",
  definition: {
    outputs: {
      waiting: { portType: "state", valueType: "boolean@1", description: "Whether the client waits for a user to approve it" },
      administrator: { portType: "state", valueType: "boolean@1", description: "Whether the client may approve others and decide what they may do" },
      connections: { portType: "state", valueType: "number@1", description: "How many connections the client has now" },
      code: { portType: "state", valueType: "string@1", description: "What the client shows while it waits, so that a user can recognise it" },
    },
  },
};

const newClient = {
  type: ["client@1"],
  outputs: { waiting: { value: false }, administrator: { value: false }, connections: { value: 0 } },
};

export function createClients<Connection>({ coreDb, approveAll, set, patch, welcome }: ClientsOptions<Connection>): Clients<Connection> {
  const plugins = new Map<string, { secretHash: string; onConnections?: (count: number) => void }>();
  const connected = new Map<string, ConnectedClient<Connection>>();
  const clientOf = new Map<Connection, ConnectedClient<Connection>>();

  /** In one step, so that nobody sees a new client that looks approved for a moment. */
  async function describe(name: string, changes: PlainRecord) {
    const id = `client/${name}`;
    if ((await coreDb.get(id)) === undefined) await set(id, applyPatch({ ...newClient, calls: callsOn(calls) }, changes) as object);
    else await patch(id, changes);
  }

  /** Everything that decides whether an approval is valid. The object comes last, since it is what makes it so. */
  async function approve(client: ConnectedClient<Connection>, administrator: boolean) {
    await coreDb.savePrivate(secretOf(client.name), client.secretHash);
    await describe(client.name, { persist: true, outputs: { waiting: { value: false }, administrator: { value: administrator }, code: null } });
    client.isWaiting = false;
    for (const waiting of client.connections) welcome(waiting, client.name);
  }

  async function isAdministrator(name: string): Promise<boolean> {
    const { waiting, administrator } = ((await coreDb.get(`client/${name}:outputs`)) ?? {}) as LiveObject["outputs"];
    return waiting?.value === false && administrator?.value === true;
  }

  /** Whether nobody could approve others without this client. That one is not connected makes no difference. */
  async function isLastAdministrator(name: string): Promise<boolean> {
    if (!(await isAdministrator(name))) return false;
    const others = Object.keys((await coreDb.get(queryId({ type: "client@1" }))) as object).map((id) => id.slice("client/".length));
    for (const other of others) if (other !== name && (await isAdministrator(other))) return false;
    return true;
  }

  function refusePlugin(name: string) {
    if (plugins.has(name)) throw new F1Error("conflict", `"${name}" is an installed plugin, and is not approved like other clients`);
  }

  async function requireApproved(name: string) {
    refusePlugin(name);
    if ((await coreDb.get(`client/${name}:outputs.waiting.value`)) !== false) throw new F1Error("conflict", `"${name}" has not been approved yet`);
  }

  const calls: OwnCalls = {
    approve: {
      definition: {
        description: "Lets in a client that waits",
        arguments: { administrator: { valueType: "boolean@1", optional: true, description: "Whether it also becomes an administrator" } },
      },
      async carryOut(name, { administrator = false }) {
        refusePlugin(name);
        const client = connected.get(name);
        if (!client?.isWaiting) throw new F1Error("conflict", `"${name}" does not wait for approval`);
        await approve(client, administrator as boolean);
      },
    },
    setAdministrator: {
      definition: {
        description: "Decides whether the client may approve others and decide what they may do",
        arguments: { value: { valueType: "boolean@1" } },
      },
      async carryOut(name, { value }) {
        await requireApproved(name);
        if (!value && (await isLastAdministrator(name))) {
          throw new F1Error("conflict", `"${name}" is the last administrator. Make another client an administrator first`);
        }
        await patch(`client/${name}`, { outputs: { administrator: { value } } });
      },
    },
  };

  async function approvedHash(name: string): Promise<string | undefined> {
    if (plugins.has(name)) return plugins.get(name)!.secretHash;
    const isApproved = (await coreDb.get(`client/${name}:outputs.waiting.value`)) === false;
    return isApproved ? ((await coreDb.getPrivate(secretOf(name))) as string | undefined) : undefined;
  }

  return {
    async prepare() {
      await set("type/client@1", { ...clientType, definition: { ...clientType.definition, calls: definitionOf(calls) } });
      // The numbers are from when F1 was last running, and it may have been an older version with other calls.
      for (const id of Object.keys((await coreDb.get(queryId({ type: "client@1" }))) as Record<string, LiveObject>)) {
        await patch(id, { calls: callsOn(calls), outputs: { connections: { value: 0 } } });
      }
    },

    admitPlugin(name, secret, onConnections) {
      plugins.set(name, { secretHash: hashOf(secret), onConnections });
    },

    async greet(connection, { name, description, secret, code }) {
      if (secret === undefined && !approveAll) throw new F1Error("invalid", "hello must have a secret");
      const secretHash = hashOf(secret ?? "");
      const approved = await approvedHash(name);
      const known = approved ?? connected.get(name)?.secretHash;
      if (!approveAll && known !== undefined && !isSameHash(known, secretHash)) {
        throw new F1Error("not-allowed", `Another client is called "${name}", or this one has lost the secret it was approved with`);
      }

      const client = connected.getOrInsertComputed(name, () => {
        return { name, secretHash, isWaiting: !approveAll && approved === undefined, connections: new Set() };
      });
      client.connections.add(connection);
      clientOf.set(connection, client);
      await describe(name, {
        ...(description !== undefined && { description }),
        outputs: {
          connections: { value: client.connections.size },
          ...(client.isWaiting && { waiting: { value: true }, ...(code !== undefined && { code: { value: code } }) }),
        },
      });
      if (client.isWaiting) return;
      welcome(connection, name);
      plugins.get(name)?.onConnections?.(client.connections.size);
    },

    isWaiting: (connection) => clientOf.get(connection)?.isWaiting ?? false,

    async enterAdministratorCode(connection, code) {
      const client = clientOf.get(connection)!;
      if (!(await useAdministratorCode(coreDb, code))) {
        throw new F1Error("not-allowed", "The administrator code is wrong, or it is too old or has been used");
      }
      await approve(client, true);
    },

    isAdministrator,
    calls,

    async leave(connection) {
      const client = clientOf.get(connection);
      if (!client) return;
      clientOf.delete(connection);
      client.connections.delete(connection);
      if (client.connections.size === 0) connected.delete(client.name);
      // A client that gives up is forgotten, so that it does not keep its name from others.
      if (client.isWaiting && client.connections.size === 0) await patch(`client/${client.name}`, null);
      else await describe(client.name, { outputs: { connections: { value: client.connections.size } } });
      plugins.get(client.name)?.onConnections?.(client.connections.size);
    },
  };
}

/** The private data in the Core DB that holds the hash of the secret. */
function secretOf(name: string): string {
  return `secret/${name}`;
}
