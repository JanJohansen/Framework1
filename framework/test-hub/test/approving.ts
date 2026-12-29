import type { Client, EnterAdministratorCode } from "@f1/sdk";
import type { TestHub } from "@f1/test-hub";

/** The secret that a client with this name has in the tests of approval. */
export function secretOf(name: string): string {
  return `secret of ${name}`;
}

export interface WaitingClient {
  code: string;
  enterAdministratorCode: EnterAdministratorCode;
  /** Finished when the client has been approved. */
  connected: Promise<Client>;
}

/** Connects a new client with the SDK, and is finished when it waits for approval. */
export function startWaiting(hub: TestHub, name: string): Promise<WaitingClient> {
  return new Promise((resolve, reject) => {
    const connected = hub.connect(name, {
      secret: secretOf(name),
      onWaiting: (code, enterAdministratorCode) => resolve({ code, enterAdministratorCode, connected }),
    });
    connected.catch(reject);
  });
}

/** Connects a new client that uses an administrator code. */
export async function connectAdministrator(hub: TestHub, name: string): Promise<Client> {
  const { enterAdministratorCode, connected } = await startWaiting(hub, name);
  await enterAdministratorCode(await hub.createAdministratorCode());
  return connected;
}

/** The values of the outputs, without timestamps. When and from where a client was last connected is different each time, and has tests of its own. */
export async function outputsOf(client: Client, id: string): Promise<Record<string, unknown>> {
  const { lastConnected, networkAddress, ...outputs } = await allOutputsOf(client, id);
  return outputs;
}

export async function allOutputsOf(client: Client, id: string): Promise<Record<string, unknown>> {
  const { outputs } = (await client.get(id)) as { outputs: Record<string, { value?: unknown }> };
  return Object.fromEntries(Object.entries(outputs).map(([name, { value }]) => [name, value]));
}
