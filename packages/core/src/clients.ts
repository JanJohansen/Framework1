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
  /** Tells a client that waits already that the reason has changed. */
  mustWait(connection: Connection): void;
  /** Ends the connection in such a way that the client connects again, and calls `leave`. */
  disconnect(connection: Connection): Promise<void>;
  /** Removes everything that the client owns. */
  removeObjects(name: string): Promise<void>;
}

/** Why a client can do nothing: nobody has approved it, or an administrator has disabled it. */
export type WaitingReason = "new" | "disabled";

/**
 * Decides who may use F1, and shows each client as an object, such as `client/kitchen-tablet`. The hub
 * calls `greet` when a connection says hello and `leave` when it ends. A client that nobody has approved
 * waits, until an administrator approves it or one of its connections enters the administrator code.
 *
 * A client that an administrator has disabled waits too, until it is enabled. It keeps its approval meanwhile.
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
  greet(connection: Connection, hello: Hello, fromBrowser: boolean): Promise<void>;
  /** `undefined` for a client that has been welcomed. */
  whyWaiting(connection: Connection): WaitingReason | undefined;
  /** Approves the client, makes it an administrator, and enables it if it is disabled. Fails if the code is not valid. */
  enterAdministratorCode(connection: Connection, code: string): Promise<void>;
  leave(connection: Connection): Promise<void>;
  /** Whether the client may make the calls on the objects of F1. */
  isAdministrator(name: string): Promise<boolean>;
  /** What an administrator can do with a client. */
  readonly calls: OwnCalls;
}

/**
 * What a client is, for showing it in the Explorer: a plugin with a process of its own, a browser, which says where its page came
 * from, or any other program, which is a device. It is saved with the object and gives no access.
 */
export type ClientType = "plugin" | "browser" | "device";

interface ConnectedClient<Connection> {
  type: ClientType;
  name: string;
  secretHash: string;
  /** What it last said about itself, to be shown if it has to be approved. */
  introduction: { description?: string; code?: string };
  whyWaiting: WaitingReason | undefined;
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
      disabled: { portType: "state", valueType: "boolean@1", description: "Whether an administrator has shut the client out for now" },
      connections: { portType: "state", valueType: "number@1", description: "How many connections the client has now" },
      code: { portType: "state", valueType: "string@1", description: "What the client shows while it waits, so that a user can recognise it" },
      type: {
        portType: "state",
        valueType: { type: "enum@1", choices: [{ value: "plugin" }, { value: "browser" }, { value: "device" }] },
        description: "What the client is: a plugin, a browser, or any other program, which is a device",
      },
      _subscriptions: {
        portType: "state",
        valueType: { type: "list@1", items: "string@1" },
        description: "The addresses that the client subscribes to, queries included. F1 computes it only while somebody follows it",
      },
      _requests: {
        portType: "state",
        valueType: { type: "list@1", items: { type: "record@1", fields: { address: "string@1", ts: "number@1" } } },
        description: "The inputs and calls that the client has used, each with its address and when it last did. Not the values",
      },
      _traffic: {
        portType: "state",
        valueType: {
          type: "record@1",
          fields: {
            from: { type: "record@1", fields: { messages: "number@1", bytes: "number@1" } },
            to: { type: "record@1", fields: { messages: "number@1", bytes: "number@1" } },
          },
        },
        description: "Messages and bytes per second, from the client and to it. Counted only while somebody follows it",
      },
    },
  },
};

/** The debug outputs that F1 computes for each client. They are on demand: F1 computes them while somebody follows them, and does not keep them. */
const onDemandOutputs = { _subscriptions: { onDemand: true }, _requests: { onDemand: true }, _traffic: { onDemand: true } };

const newClient = {
  type: ["client@1"],
  outputs: {
    waiting: { value: false },
    administrator: { value: false },
    disabled: { value: false },
    connections: { value: 0 },
    ...onDemandOutputs,
  },
};

export function createClients<Connection>(options: ClientsOptions<Connection>): Clients<Connection> {
  const { coreDb, approveAll, set, patch, welcome, mustWait, disconnect, removeObjects } = options;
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
    const outputs = { waiting: { value: false }, administrator: { value: administrator }, disabled: { value: false }, code: null };
    await describe(client.name, { persist: true, outputs });
    letIn(client);
  }

  function letIn(client: ConnectedClient<Connection>) {
    client.whyWaiting = undefined;
    for (const waiting of client.connections) welcome(waiting, client.name);
  }

  /** Shows a client that nobody has approved, with what a user can recognise it by. */
  async function describeNew({ name, type, introduction: { description, code }, connections }: ConnectedClient<Connection>) {
    await describe(name, {
      ...(description !== undefined && { description }),
      outputs: { waiting: { value: true }, connections: { value: connections.size }, type: { value: type }, ...(code !== undefined && { code: { value: code } }) },
    });
  }

  async function outputsOf(name: string): Promise<LiveObject["outputs"]> {
    return ((await coreDb.get(`client/${name}:outputs`)) ?? {}) as LiveObject["outputs"];
  }

  async function isAdministrator(name: string): Promise<boolean> {
    const { waiting, administrator, disabled } = await outputsOf(name);
    return waiting?.value === false && administrator?.value === true && disabled?.value !== true;
  }

  /** Whether nobody could approve others without this client. That another one is not connected makes no difference. */
  async function isLastAdministrator(name: string): Promise<boolean> {
    if (!(await isAdministrator(name))) return false;
    const others = Object.keys((await coreDb.get(queryId({ type: "client@1" }))) as object).map((id) => id.slice("client/".length));
    for (const other of others) if (other !== name && (await isAdministrator(other))) return false;
    return true;
  }

  function refusePlugin(name: string) {
    if (plugins.has(name)) throw new F1Error("conflict", `"${name}" is an installed plugin, and is not approved like other clients`);
  }

  async function requireAnotherAdministrator(name: string) {
    if (!(await isLastAdministrator(name))) return;
    throw new F1Error("conflict", `"${name}" is the last administrator. Make another client an administrator first`);
  }

  async function requireApproved(name: string) {
    refusePlugin(name);
    if ((await outputsOf(name)).waiting?.value !== false) throw new F1Error("conflict", `"${name}" has not been approved yet`);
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
        if (client?.whyWaiting !== "new") throw new F1Error("conflict", `"${name}" does not wait for approval`);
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
        if (!value) await requireAnotherAdministrator(name);
        await patch(`client/${name}`, { outputs: { administrator: { value } } });
      },
    },
    setDisabled: {
      definition: {
        description: "Shuts the client out until it is enabled again. It keeps its approval",
        arguments: { value: { valueType: "boolean@1" } },
      },
      async carryOut(name, { value }) {
        await requireApproved(name);
        if (((await outputsOf(name)).disabled?.value === true) === value) return;
        if (value) await requireAnotherAdministrator(name);
        await patch(`client/${name}`, { outputs: { disabled: { value } } });
        const client = connected.get(name);
        if (!client) return;
        if (!value) return letIn(client);
        return async () => {
          for (const connection of [...client.connections]) await disconnect(connection);
        };
      },
    },
    withdraw: {
      definition: { description: "Forgets the client, which must then ask for approval as a new one. It must be disabled first" },
      async carryOut(name) {
        refusePlugin(name);
        if ((await outputsOf(name)).disabled?.value !== true) throw new F1Error("conflict", `"${name}" can be withdrawn only when it is disabled`);
        await coreDb.savePrivate(secretOf(name), null);
        await patch(`client/${name}`, null);
        await removeObjects(name);
        // Its connections wait already, so they can go on waiting for something else.
        const client = connected.get(name);
        if (!client) return;
        client.whyWaiting = "new";
        await describeNew(client);
        for (const connection of client.connections) mustWait(connection);
      },
    },
  };

  async function approvedHash(name: string): Promise<string | undefined> {
    if (plugins.has(name)) return plugins.get(name)!.secretHash;
    return (await outputsOf(name)).waiting?.value === false ? ((await coreDb.getPrivate(secretOf(name))) as string | undefined) : undefined;
  }

  return {
    async prepare() {
      await set("type/client@1", { ...clientType, definition: { ...clientType.definition, calls: definitionOf(calls) } });
      // The numbers are from when F1 was last running, and it may have been an older version with other calls.
      for (const id of Object.keys((await coreDb.get(queryId({ type: "client@1" }))) as Record<string, LiveObject>)) {
        // An earlier version called the output `type` `kind`.
        const { disabled, type, kind } = await outputsOf(id.slice("client/".length));
        await patch(id, {
          calls: callsOn(calls),
          outputs: {
            connections: { value: 0 },
            disabled: { value: disabled?.value === true },
            ...(kind && { kind: null, ...(!type && { type: { value: kind.value } }) }),
            ...onDemandOutputs,
          },
        });
      }
    },

    admitPlugin(name, secret, onConnections) {
      plugins.set(name, { secretHash: hashOf(secret), onConnections });
    },

    async greet(connection, { name, description, secret, code }, fromBrowser) {
      if (secret === undefined && !approveAll) throw new F1Error("invalid", "hello must have a secret");
      const secretHash = hashOf(secret ?? "");
      const approved = await approvedHash(name);
      const known = approved ?? connected.get(name)?.secretHash;
      if (!approveAll && known !== undefined && !isSameHash(known, secretHash)) {
        throw new F1Error("not-allowed", `Another client is called "${name}", or this one has lost the secret it was approved with`);
      }

      const client = connected.getOrInsertComputed(name, () => {
        return { name, secretHash, type: plugins.has(name) ? "plugin" : fromBrowser ? "browser" : "device", introduction: {}, whyWaiting: undefined, connections: new Set() };
      });
      // The other connections of a client that waits already wait for the same.
      if (client.connections.size === 0) {
        const isNew = !approveAll && approved === undefined;
        client.whyWaiting = isNew ? "new" : (await outputsOf(name)).disabled?.value === true ? "disabled" : undefined;
      }
      client.introduction = { description, code };
      client.connections.add(connection);
      clientOf.set(connection, client);
      if (client.whyWaiting === "new") return describeNew(client);
      await describe(name, { ...(description !== undefined && { description }), outputs: { connections: { value: client.connections.size }, type: { value: client.type } } });
      if (client.whyWaiting) return;
      welcome(connection, name);
      plugins.get(name)?.onConnections?.(client.connections.size);
    },

    whyWaiting: (connection) => clientOf.get(connection)?.whyWaiting,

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
      if (client.whyWaiting === "new" && client.connections.size === 0) await patch(`client/${client.name}`, null);
      else await describe(client.name, { outputs: { connections: { value: client.connections.size } } });
      plugins.get(client.name)?.onConnections?.(client.connections.size);
    },
  };
}

/** The private data in the Core DB that holds the hash of the secret. */
function secretOf(name: string): string {
  return `secret/${name}`;
}
