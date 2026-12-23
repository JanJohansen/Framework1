import type { Client } from "@f1/sdk";
import { createEntityStates } from "./entity-states.ts";
import { connectToHomeAssistant } from "./home-assistant-connection.ts";
import { announceEntity, type EntityObject } from "./entity-object.ts";
import { readRegistry } from "./registry.ts";
import type { Settings } from "./settings.ts";

export interface PluginServerOptions extends Settings {
  /** The client that owns the objects. */
  f1: Client;
  /** The connection to Home Assistant has ended, and nothing is updated any longer. */
  onEnd?(reason: string): void;
}

/**
 * Shows every entity in a Home Assistant installation as a live object, and follows them until `stop` is
 * called. It never changes anything in Home Assistant. `startPluginServer` is finished when the first
 * objects have been announced, and fails with an error that says what is wrong if it cannot connect.
 */
export interface PluginServer {
  stop(): void;
}

export async function startPluginServer({ f1, address, token, onEnd = () => {} }: PluginServerOptions): Promise<PluginServer> {
  const connection = await connectToHomeAssistant({ address, token, onEnd });
  const states = createEntityStates();
  const objects = new Map<string, EntityObject>();
  const announced = Promise.withResolvers<void>();

  try {
    const registry = await readRegistry(connection);
    const receive = (event: unknown) => {
      for (const [entityId, state] of states.receive(event)) {
        const object = objects.get(entityId);
        if (!state) {
          object?.remove();
          objects.delete(entityId);
        } else if (object) object.update(state);
        else objects.set(entityId, announceEntity(f1, entityId, registry.tagsOf(entityId), state));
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
