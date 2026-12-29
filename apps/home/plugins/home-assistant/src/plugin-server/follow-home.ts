import { createEntityStates, type EntityState } from "./entity-states.ts";
import type { HomeAssistantConnection } from "./home-assistant-connection.ts";
import { readRegistry, type Registry } from "./registry.ts";
import { createThrottle } from "./throttle.ts";

/** What there is to know about a home, in the order it is told: first the registry, and then the states. */
export interface HomeListener {
  /** The registry has been read, for the first time or because it has changed. */
  onRegistry(registry: Registry): void;
  /** The first time it is about every entity there is, and later about those that have changed. A removed one has no state. */
  onStates(states: ReadonlyMap<string, EntityState | undefined>): void;
  /** Home Assistant has finished starting, so an entity that has not appeared does not exist. */
  onStarted(): void;
  /** Something could not be read again after it had changed. */
  onFailure(reason: string): void;
}

export interface FollowOptions extends HomeListener {
  /** The shortest time between two readings of the registry, in milliseconds. */
  rereadAfter: number;
}

const registryEvents = ["entity_registry_updated", "device_registry_updated", "area_registry_updated"];

/**
 * Tells the listener everything about the home, and then every change for as long as the connection lasts.
 * Finished when all entities have been told about for the first time. If the connection is lost
 * before that, it may never finish.
 */
export async function followHome(connection: HomeAssistantConnection, { rereadAfter, ...listener }: FollowOptions): Promise<void> {
  const states = createEntityStates();
  const hasStates = Promise.withResolvers<void>();
  let isStarted = false;

  const onEvent = (event_type: string, listen: () => void) => connection.command("subscribe_events", { event_type }, listen);
  const orFail = (step: Promise<void>) => step.catch((error: Error) => listener.onFailure(error.message));

  const rereading = createThrottle(rereadAfter, () => orFail(readRegistry(connection).then(listener.onRegistry)));
  // Before the first reading, so that no change is missed.
  for (const eventType of registryEvents) await onEvent(eventType, rereading.request);
  listener.onRegistry(await readRegistry(connection));

  await connection.command("subscribe_entities", {}, (event) => {
    listener.onStates(states.receive(event));
    hasStates.resolve();
  });
  await hasStates.promise;

  /** Home Assistant tells that its configuration has changed when it has finished starting, among other times. */
  async function checkWhetherStarted() {
    const { state } = (await connection.command("get_config")) as { state: string };
    if (isStarted || state !== "RUNNING") return;
    isStarted = true;
    listener.onStarted();
  }
  await onEvent("core_config_updated", () => void (isStarted || orFail(checkWhetherStarted())));
  await checkWhetherStarted();
}
