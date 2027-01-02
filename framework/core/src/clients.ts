import type { CoreDb } from "@f1/core-db";
import { administratorRole, applyPatch, F1Error, queryId, type Hello, type LiveObject, type PlainRecord } from "@f1/protocol";
import { createAdministratorCode, hasAdministratorCode, useAdministratorCode } from "./administrator-code.ts";
import { hashOf, isSameHash } from "./hashes.ts";
import { callsOn, definitionOf, type OwnCalls } from "./own-calls.ts";
import { agentRole, guestRole, pluginRole } from "./roles.ts";

export interface ClientsOptions<Connection> {
  coreDb: CoreDb;
  /** Lets in every client under any name, for tests. */
  approveAll: boolean;
  /** The type of the objects that stand for external AI agents, see `AppAccess`. */
  agents?: string | undefined;
  /** Fails if there is no role with this ID. */
  requireRole(id: string): Promise<unknown>;
  /** Creates or replaces an object that F1 owns, and tells those who subscribe to it. */
  set(id: string, data: object): Promise<void>;
  /** Changes an object that F1 owns, or removes it with `null`. With `mayWait`, it is saved a little later, and is done also when the disk is full. */
  patch(id: string, data: object | null, options?: { mayWait: boolean }): Promise<void>;
  /** The client may do everything from now on. */
  welcome(connection: Connection, name: string): void;
  /** Ends the connection in such a way that the client connects again, and calls `leave`. */
  disconnect(connection: Connection): Promise<void>;
  /** Tells a client that is not let in why, when the reason has changed. */
  tellWaiting(connection: Connection): void;
  /** Removes everything that the client owns. */
  removeObjects(name: string): Promise<void>;
  /** Shows a new administrator code to whoever has the computer, when a browser waits and no other can let it in. Without it, no code is made. */
  showAdministratorCode?(code: string): void;
  /**
   * Told when a browser has been approved as an administrator without a code, since no client was one, as on a new installation. Without it, the first browser waits like all
   * others.
   */
  onFirstBrowserApproved?(name: string, address: string): void;
}

/** Where a connection comes from. */
export interface Origin {
  /** Whether a page of a browser made it. */
  readonly fromBrowser: boolean;
  /** Its address on the network, such as `192.168.1.20`. */
  readonly address: string;
}

/** Why a client can do nothing: nobody has approved it, an administrator has refused it, or an administrator has disabled it. */
export type WaitingReason = "new" | "refused" | "disabled";

/**
 * Decides who may use F1, and shows each client as an object, such as `client/kitchen-tablet`. The hub
 * calls `greet` when a connection says hello and `leave` when it ends. A client that nobody has approved
 * waits, until an administrator approves it or one of its connections enters the administrator code.
 *
 * An administrator can also refuse one that waits. Its object is then saved, so that it is refused again each time it comes back under that name, until an administrator lets it ask again.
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
  /** The plugin is not used any more. It is disconnected, and its name is free. */
  forgetPlugin(name: string): Promise<void>;
  /** Welcomes the client or lets it wait. Fails if it is refused. */
  greet(connection: Connection, hello: Hello, origin: Origin): Promise<void>;
  /** `undefined` for a client that has been welcomed. */
  whyWaiting(connection: Connection): WaitingReason | undefined;
  /** The names of the clients that were no administrators before F1 had roles, and are guests now. Empty for a home that had roles already. */
  readonly becameGuests: readonly string[];
  /** Approves the client, makes it an administrator, and enables it if it is disabled. Fails if the code is not valid. */
  enterAdministratorCode(connection: Connection, code: string): Promise<void>;
  leave(connection: Connection): Promise<void>;
  /** What an administrator can do with a client. */
  readonly calls: OwnCalls;
}

/**
 * What a client is, for showing it in the Explorer: a plugin with a process of its own, a browser, which says where its page came
 * from, or any other program, which is a device. It is saved with the object and gives no access.
 */
export type ClientType = "plugin" | "browser" | "device";

/** How long the name that a client is given can be, since it is shown in lists. */
const nameType = { type: "string@1", maxLength: 60 };

interface ConnectedClient<Connection> {
  type: ClientType;
  name: string;
  secretHash: string;
  /** What it last said about itself, to be shown if it has to be approved. */
  introduction: { description?: string; code?: string };
  whyWaiting: WaitingReason | undefined;
  connections: Set<Connection>;
  /** Where the latest of its connections comes from. */
  address: string;
}

/** The calls are added to its definition where they are made. */
const clientType = {
  type: ["type@1"],
  description: "A program or device that uses the app",
  definition: {
    outputs: {
      waiting: { portType: "state", valueType: "boolean@1", description: "Whether the client waits for a user to approve it" },
      refused: { portType: "state", valueType: "boolean@1", description: "Whether an administrator has refused the client. It then keeps waiting, and no approval is requested. Missing for all others" },
      role: { portType: "state", valueType: "string@1", name: "Role", description: "The ID of the role of the client, such as role/guest, which says what it may do. Missing while it waits" },
      administrator: { portType: "state", valueType: "boolean@1", description: "Whether the client has the role Administrator, for programs from before there were roles" },
      disabled: { portType: "state", valueType: "boolean@1", description: "Whether an administrator has disabled the client" },
      connections: { portType: "state", valueType: "number@1", description: "How many connections the client has now" },
      lastConnected: { portType: "state", valueType: "date-time@1", description: "When the client last connected or disconnected" },
      networkAddress: { portType: "state", valueType: "string@1", description: "The address on the network that the client last connected from" },
      code: { portType: "state", valueType: "string@1", description: "What the client shows while it waits, so that a user can recognise it" },
      type: {
        portType: "state",
        valueType: { type: "enum@1", choices: [{ value: "plugin" }, { value: "browser" }, { value: "device" }] },
        description: "What the client is: a plugin, a browser, or any other program, which is a device",
      },
      _subscriptions: {
        portType: "state",
        valueType: { type: "list@1", items: "string@1" },
        description: "The addresses that the client subscribes to, queries included. F1 computes it only while somebody subscribes to it",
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
        description: "Messages and bytes per second, from the client and to it. Counted only while somebody subscribes to it",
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
  const { coreDb, approveAll, agents, requireRole, set, patch, welcome, disconnect, tellWaiting, removeObjects, showAdministratorCode, onFirstBrowserApproved } = options;
  const plugins = new Map<string, { secretHash: string; onConnections?: (count: number) => void }>();
  const connected = new Map<string, ConnectedClient<Connection>>();
  const clientOf = new Map<Connection, ConnectedClient<Connection>>();
  /** Since F1 was started. A code from before is not in what the user sees now. */
  let hasShownCode = false;
  /** Set before anything is awaited, so that only one of several browsers that come at the same time is approved as the first. */
  let hasFirstBrowser = false;
  const becameGuests: string[] = [];

  /** In one step, so that nobody sees a new client that looks approved for a moment. */
  async function describe(name: string, changes: PlainRecord, options?: { mayWait: boolean }) {
    const id = `client/${name}`;
    if ((await coreDb.get(id)) === undefined) await set(id, applyPatch({ ...newClient, calls: callsOn(calls) }, changes) as object);
    else await patch(id, changes, options);
  }

  /** Everything that decides whether an approval is valid. The object comes last, since it is what makes it so. */
  async function approve(client: ConnectedClient<Connection>, role: string, { givenName = "", outputs: others = {} }: { givenName?: string; outputs?: PlainRecord } = {}) {
    await coreDb.savePrivate(secretOf(client.name), client.secretHash);
    const outputs = { ...others, waiting: { value: false }, ...outputsOfRole(role), disabled: { value: false }, refused: null, code: null };
    await describe(client.name, { persist: true, outputs, ...(givenName.trim() && { name: givenName.trim() }) });
    letIn(client);
  }

  function letIn(client: ConnectedClient<Connection>) {
    client.whyWaiting = undefined;
    for (const waiting of client.connections) welcome(waiting, client.name);
  }

  /** A plugin is never approved by anybody, and neither is a client when a test lets in all. */
  async function roleIfMissing({ name, type }: ConnectedClient<Connection>): Promise<PlainRecord> {
    return (await outputsOf(name)).role === undefined ? outputsOfRole(type === "plugin" ? pluginRole : guestRole) : {};
  }

  /** What is seen of the connections of a client, to be saved when one begins or ends. */
  function connectionsNow({ connections, address }: ConnectedClient<Connection>) {
    return { connections: { value: connections.size }, lastConnected: { value: Date.now() }, networkAddress: { value: address } };
  }

  /** Shows a client that nobody has approved, with what a user can recognise it by. */
  async function describeNew(client: ConnectedClient<Connection>) {
    const { name, type, introduction: { description, code } } = client;
    await describe(name, {
      ...(description !== undefined && { description }),
      outputs: { waiting: { value: true }, ...connectionsNow(client), type: { value: type }, ...(code !== undefined && { code: { value: code } }) },
    });
  }

  async function outputsOf(name: string): Promise<LiveObject["outputs"]> {
    return ((await coreDb.get(`client/${name}:outputs`)) ?? {}) as LiveObject["outputs"];
  }

  async function isAdministrator(name: string): Promise<boolean> {
    const { waiting, administrator, disabled } = await outputsOf(name);
    return waiting?.value === false && administrator?.value === true && disabled?.value !== true;
  }

  async function isRefused(name: string): Promise<boolean> {
    return (await outputsOf(name)).refused?.value === true;
  }

  async function isBrowser(name: string): Promise<boolean> {
    return (await outputsOf(name)).type?.value === "browser";
  }

  /** Of all clients that have an object. What a query gives has no outputs. */
  async function clientNames(): Promise<string[]> {
    return Object.keys((await coreDb.get(queryId({ type: "client@1" }))) as object).map((id) => id.slice("client/".length));
  }

  /** That it is not connected makes no difference. */
  async function hasOtherAdministrator(name: string, onlyBrowsers: boolean): Promise<boolean> {
    for (const other of await clientNames()) if (other !== name && (await isAdministrator(other)) && (!onlyBrowsers || (await isBrowser(other)))) return true;
    return false;
  }

  /**
   * Whether nobody could approve others without this client. For a browser, only another browser counts, since a program that is an administrator, such as an
   * AI agent, approves nobody.
   */
  async function isLastAdministrator(name: string): Promise<boolean> {
    return (await isAdministrator(name)) && !(await hasOtherAdministrator(name, await isBrowser(name)));
  }

  /** Also one that is offline or disabled, since the installation is then in use. */
  async function hasAnyAdministrator(): Promise<boolean> {
    for (const name of await clientNames()) if ((await outputsOf(name)).administrator?.value === true) return true;
    return false;
  }

  /** Approves a new browser as an administrator when there is none, as on a new installation. Tells whether it did. */
  async function approveFirstBrowser(client: ConnectedClient<Connection>): Promise<boolean> {
    if (!onFirstBrowserApproved || client.type !== "browser" || hasFirstBrowser) return false;
    hasFirstBrowser = true;
    try {
      if (await hasAnyAdministrator()) return false;
      await approve(client, administratorRole, { outputs: { ...connectionsNow(client), type: { value: client.type } } });
    } finally {
      // Whether there is an administrator is asked again the next time.
      hasFirstBrowser = false;
    }
    onFirstBrowserApproved(client.name, client.address);
    return true;
  }

  /** Without a browser that can approve the new one, the user needs a code. One that has been shown is not replaced while it can be used. */
  async function showCodeIfNeeded({ name, type }: ConnectedClient<Connection>) {
    if (!showAdministratorCode || type !== "browser" || (await hasOtherAdministrator(name, true))) return;
    if (hasShownCode && (await hasAdministratorCode(coreDb))) return;
    showAdministratorCode(await createAdministratorCode(coreDb));
    hasShownCode = true;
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
        description: "Approves a client that waits for approval",
        arguments: {
          role: { valueType: "string@1", optional: true, description: "The ID of its role, such as role/developer. Without it, the client becomes a guest" },
          administrator: { valueType: "boolean@1", optional: true, description: "Whether it gets the role Administrator, when no role is given" },
          name: { valueType: nameType, optional: true, description: "Display name, such as Tablet by the door" },
        },
      },
      async carryOut(name, { administrator = false, role = administrator ? administratorRole : guestRole, name: givenName }) {
        refusePlugin(name);
        const client = connected.get(name);
        if (client?.whyWaiting !== "new") throw new F1Error("conflict", `"${name}" does not wait for approval`);
        await requireRole(role as string);
        await approve(client, role as string, { givenName: givenName as string | undefined });
      },
    },
    setRefused: {
      definition: {
        description: "Refuses a client that waits, also each time it connects again. With \"false\", it may ask again",
        arguments: { value: { valueType: "boolean@1" } },
      },
      async carryOut(name, { value }) {
        refusePlugin(name);
        const client = connected.get(name);
        if (value) {
          if (client?.whyWaiting !== "new") throw new F1Error("conflict", `"${name}" does not wait for approval`);
          client.whyWaiting = "refused";
          await patch(`client/${name}`, { persist: true, outputs: { refused: { value: true }, code: null } });
        } else {
          if (!(await isRefused(name))) throw new F1Error("conflict", `"${name}" has not been refused`);
          if (!client) return patch(`client/${name}`, null);
          client.whyWaiting = "new";
          await patch(`client/${name}`, { persist: null, outputs: { refused: null } });
          await describeNew(client);
        }
        for (const connection of client.connections) tellWaiting(connection);
      },
    },
    rename: {
      definition: {
        description: "Changes the display name of the client. Its ID and its approval stay. An empty name removes the display name",
        arguments: { name: { valueType: nameType, description: "Such as Tablet by the door" } },
      },
      async carryOut(name, { name: givenName }) {
        await requireApproved(name);
        await patch(`client/${name}`, { name: (givenName as string).trim() || null });
      },
    },
    setRole: {
      definition: {
        description: "Gives the client another role, which holds at once",
        arguments: { role: { valueType: "string@1", description: "The ID of the role, such as role/developer" } },
      },
      async carryOut(name, { role }) {
        await requireApproved(name);
        await requireRole(role as string);
        await giveRole(name, role as string);
      },
    },
    setAdministrator: {
      definition: {
        description: "Gives the client the role Administrator, or makes an administrator a guest. For programs from before there were roles",
        arguments: { value: { valueType: "boolean@1" } },
      },
      async carryOut(name, { value }) {
        await requireApproved(name);
        if (value) return giveRole(name, administratorRole);
        if ((await outputsOf(name)).role?.value === administratorRole) await giveRole(name, guestRole);
      },
    },
    setDisabled: {
      definition: {
        description: "Disables the client until it is enabled again. It keeps its approval",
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
      definition: { description: "Revokes the approval: disconnects and removes the client, which must then be approved as a new one" },
      async carryOut(name) {
        await requireApproved(name);
        await requireAnotherAdministrator(name);
        await coreDb.savePrivate(secretOf(name), null);
        await patch(`client/${name}`, null);
        await removeObjects(name);
        const client = connected.get(name);
        if (!client) return;
        // Its connections do not belong to it any more, so nothing that happens to them brings its object back.
        connected.delete(name);
        for (const connection of client.connections) clientOf.delete(connection);
        return async () => {
          for (const connection of client.connections) await disconnect(connection);
          // What it has announced while it got the answer.
          await removeObjects(name);
        };
      },
    },
  };

  async function giveRole(name: string, role: string) {
    if (role !== administratorRole) await requireAnotherAdministrator(name);
    await patch(`client/${name}`, { outputs: outputsOfRole(role) });
  }

  /** What a client that was approved before F1 had roles gets. What it could do then, it can do no more of now. */
  async function roleFromBefore(id: string, { type, administrator }: LiveObject["outputs"], agentClients: ReadonlySet<string>): Promise<string> {
    if (type?.value === "plugin") return pluginRole;
    if (administrator?.value !== true) {
      becameGuests.push(((await coreDb.get(`${id}:name`)) as string | undefined) ?? id.slice("client/".length));
      return guestRole;
    }
    return agentClients.has(id) ? agentRole : administratorRole;
  }

  /** The IDs of the clients of external AI agents, as the plugin that has them says it. */
  async function clientsOfAgents(): Promise<Set<string>> {
    const found = agents === undefined ? {} : ((await coreDb.get(queryId({ type: agents }))) as Record<string, LiveObject>);
    return new Set(Object.values(found).flatMap(({ tags }) => tags?.client ?? []));
  }

  async function approvedHash(name: string): Promise<string | undefined> {
    if (plugins.has(name)) return plugins.get(name)!.secretHash;
    return (await outputsOf(name)).waiting?.value === false ? ((await coreDb.getPrivate(secretOf(name))) as string | undefined) : undefined;
  }

  return {
    async prepare() {
      await set("type/client@1", { ...clientType, definition: { ...clientType.definition, calls: definitionOf(calls) } });
      const agentClients = await clientsOfAgents();
      // The numbers are from when F1 was last running, and it may have been an older version with other calls.
      for (const id of Object.keys((await coreDb.get(queryId({ type: "client@1" }))) as Record<string, LiveObject>)) {
        // An earlier version called the output `type` `kind`.
        const before = await outputsOf(id.slice("client/".length));
        const { disabled, type = before.kind, kind, waiting, role } = before;
        await patch(id, {
          calls: callsOn(calls),
          outputs: {
            connections: { value: 0 },
            disabled: { value: disabled?.value === true },
            ...(kind && { kind: null, type: { value: type!.value } }),
            ...(waiting?.value === false && role === undefined && outputsOfRole(await roleFromBefore(id, { ...before, ...(type && { type }) }, agentClients))),
            ...onDemandOutputs,
          },
        });
      }
    },

    admitPlugin(name, secret, onConnections) {
      plugins.set(name, { secretHash: hashOf(secret), onConnections });
    },

    async forgetPlugin(name) {
      // Also for one that F1 has not known since it was started.
      const wasPlugin = plugins.delete(name) || (await outputsOf(name)).type?.value === "plugin";
      if (!wasPlugin) return;
      const { connections = [] } = connected.get(name) ?? {};
      // Its connections do not belong to it any more, so nothing that happens to them brings its object back.
      connected.delete(name);
      for (const connection of connections) clientOf.delete(connection);
      if ((await coreDb.get(`client/${name}`)) !== undefined) await patch(`client/${name}`, null);
      for (const connection of [...connections]) await disconnect(connection);
    },

    async greet(connection, { name, description, secret, code }, { fromBrowser, address }) {
      if (secret === undefined && !approveAll) throw new F1Error("invalid", "hello must have a secret");
      const secretHash = hashOf(secret ?? "");
      const approved = await approvedHash(name);
      const known = approved ?? connected.get(name)?.secretHash;
      if (!approveAll && known !== undefined && !isSameHash(known, secretHash)) {
        throw new F1Error("not-allowed", `Another client is called "${name}", or this one has lost the secret it was approved with`);
      }

      const client = connected.getOrInsertComputed(name, () => {
        return { name, secretHash, type: plugins.has(name) ? "plugin" : fromBrowser ? "browser" : "device", introduction: {}, whyWaiting: undefined, connections: new Set(), address };
      });
      // The other connections of a client that waits already wait for the same.
      if (client.connections.size === 0) {
        const isNew = !approveAll && approved === undefined;
        client.whyWaiting = isNew ? ((await isRefused(name)) ? "refused" : "new") : (await outputsOf(name)).disabled?.value === true ? "disabled" : undefined;
      }
      client.introduction = { description, code };
      client.address = address;
      client.connections.add(connection);
      clientOf.set(connection, client);
      if (client.whyWaiting === "new") {
        if (await approveFirstBrowser(client)) return;
        await describeNew(client);
        return showCodeIfNeeded(client);
      }
      // It decides nothing, and a client must be able to connect also when the disk is full.
      await describe(name, { ...(description !== undefined && { description }), outputs: { ...connectionsNow(client), type: { value: client.type }, ...(await roleIfMissing(client)) } }, { mayWait: true });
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
      await approve(client, administratorRole);
    },

    becameGuests,
    calls,

    async leave(connection) {
      const client = clientOf.get(connection);
      if (!client) return;
      clientOf.delete(connection);
      client.connections.delete(connection);
      if (client.connections.size === 0) connected.delete(client.name);
      // A client that gives up is forgotten, so that it does not keep its name from others.
      if (client.whyWaiting === "new" && client.connections.size === 0) await patch(`client/${client.name}`, null);
      else await describe(client.name, { outputs: connectionsNow(client) }, { mayWait: true });
      plugins.get(client.name)?.onConnections?.(client.connections.size);
    },
  };
}

/** `administrator` says the same for programs that know no roles. */
function outputsOfRole(role: string): PlainRecord {
  return { role: { value: role }, administrator: { value: role === administratorRole } };
}

/** The private data in the Core DB that holds the hash of the secret. */
function secretOf(name: string): string {
  return `secret/${name}`;
}
