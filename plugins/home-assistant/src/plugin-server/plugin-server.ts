import type { Client } from "@f1/sdk";
import { createEntityStates } from "./entity-states.ts";
import { connectToHomeAssistant } from "./home-assistant-connection.ts";
import { announceLamp, type Lamp } from "./lamp.ts";
import { domainOf, readRegistry } from "./registry.ts";
import type { Settings } from "./settings.ts";

export interface PluginServerOptions extends Settings {
  /** The client that owns the objects. */
  f1: Client;
  /** The connection to Home Assistant has ended, and nothing is updated any longer. */
  onEnd?(reason: string): void;
}

/**
 * Shows the lamps in a Home Assistant installation as live objects, and follows them until `stop` is
 * called. It never changes anything in Home Assistant. `startPluginServer` is finished when the first
 * lamps have been announced, and fails with an error that says what is wrong if it cannot connect.
 */
export interface PluginServer {
  stop(): void;
}

export async function startPluginServer({ f1, address, token, onEnd = () => {} }: PluginServerOptions): Promise<PluginServer> {
  const connection = await connectToHomeAssistant({ address, token, onEnd });
  const states = createEntityStates();
  const lamps = new Map<string, Lamp>();
  const announced = Promise.withResolvers<void>();

  try {
    const registry = await readRegistry(connection);
    const receive = (event: unknown) => {
      for (const [entityId, state] of states.receive(event)) {
        if (domainOf(entityId) !== "light") continue;
        const lamp = lamps.get(entityId);
        if (!state) {
          lamp?.remove();
          lamps.delete(entityId);
        } else if (lamp) lamp.update(state);
        else lamps.set(entityId, announceLamp(f1, entityId, registry.tagsOf(entityId), state));
      }
      announced.resolve();
    };
    await connection.command("subscribe_entities", receive);
    await announced.promise;
  } catch (error) {
    connection.close();
    throw error;
  }
  return { stop: connection.close };
}
