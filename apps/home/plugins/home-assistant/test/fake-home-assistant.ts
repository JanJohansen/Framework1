import { createFakeCamera, type FakeCamera, type FakeCameraOptions } from "./fake-camera.ts";

/** The state of a made-up entity. Times are in seconds since 1970, as in Home Assistant. */
export interface FakeEntity {
  state: string;
  attributes?: Record<string, unknown>;
  changed?: number;
  updated?: number;
}

/** What differs in an entity after a change. */
export interface FakeChange {
  state?: string;
  attributes?: Record<string, unknown>;
  removedAttributes?: string[];
  changed?: number;
  updated?: number;
}

/** The three lists, with only the fields that a test needs. */
export interface FakeLists {
  registry?: Record<string, unknown>[];
  devices?: Record<string, unknown>[];
  areas?: Record<string, unknown>[];
}

/** A state from before. Times are in seconds since 1970. */
export interface FakePast {
  state: string;
  attributes?: Record<string, unknown>;
  changed: number;
  updated?: number;
}

/** What Home Assistant has summed up for an hour: an average, or only the reading at the end. */
export interface FakeHour {
  /** In milliseconds since 1970, unlike most other times. */
  start: number;
  mean?: number;
  min?: number;
  max?: number;
  state?: number;
}

export interface FakeHome extends FakeLists {
  entities: Record<string, FakeEntity>;
  /** Every change that is still kept of an entity, in the order of time. */
  past?: Record<string, FakePast[]>;
  statistics?: Record<string, FakeHour[]>;
  /** The entities that have video. */
  cameras?: Record<string, FakeCameraOptions>;
}

/** A question about history. */
export interface FakeHistoryQuestion {
  type: string;
  entityId: string;
  /** Milliseconds since 1970. */
  from: number;
  to: number;
}

/** A command that asks for something to be done. */
export interface FakeCall {
  /** The domain and the name, such as `light.turn_on`. */
  service: string;
  entityId: unknown;
  data?: Record<string, unknown>;
}

/**
 * A small Home Assistant with made-up entities, which speaks the messages described in
 * `docs/research/home-assistant.md`. Give its address and token to the plugin, change the entities, and
 * look at what has arrived at the other end.
 */
export interface FakeHomeAssistant {
  readonly address: string;
  readonly token: string;
  /** The type of every message that has been received. */
  readonly received: string[];
  /** Every command that asks for something to be done. */
  readonly calls: FakeCall[];
  readonly historyQuestions: FakeHistoryQuestion[];
  readonly cameras: Record<string, FakeCamera>;
  /** The lamps still take commands, but from now on they change only when the test says so. */
  holdLamps(): void;
  /** The next one that subscribes to the entities is told nothing about them. */
  holdFirstStates(): void;
  add(entityId: string, entity: FakeEntity): void;
  change(entityId: string, change: FakeChange): void;
  remove(entityId: string): void;
  /** Replaces the given lists, and tells about it as Home Assistant does. */
  setLists(lists: FakeLists): void;
  /** Answers every command from now on with this error, or `undefined` for none. */
  failWith(message: string | undefined): void;
  /** Takes the commands that ask for something to be done, but answers them only after `giveAnswers`. */
  holdAnswers(): void;
  giveAnswers(): void;
  disconnect(): void;
  /** Ends all connections and accepts no new ones. */
  goDown(): void;
  /** Accepts connections again. With entities, it has been restarted, has only these so far, and is still starting. */
  comeBack(entities?: Record<string, FakeEntity>): void;
  /** It has finished starting. */
  finishStarting(): void;
  /** Keeps the connections, but no longer answers. */
  freeze(): void;
  stop(): Promise<void>;
}

interface FakeSocket {
  isAccepted: boolean;
  /** The number of the command that subscribed to the entities. */
  subscription?: number;
  /** The same for each type of event. */
  eventSubscriptions: Map<string, number>;
}

const knownServices = ["light.turn_on", "light.turn_off", "switch.turn_on", "switch.turn_off", "number.set_value", "select.select_option", "button.press"];

/** The events that a user who is not an administrator may subscribe to, among those used here. */
const allowedEvents = ["entity_registry_updated", "device_registry_updated", "area_registry_updated", "core_config_updated"];

export function startFakeHomeAssistant({ entities: given, registry = [], devices = [], areas = [], past = {}, statistics = {}, cameras: videos = {} }: FakeHome): FakeHomeAssistant {
  const token = "made-up-token-5f2a";
  const received: string[] = [];
  const cameras = Object.fromEntries(Object.entries(videos).map(([entityId, options]) => [entityId, createFakeCamera(entityId, token, options)]));
  const calls: FakeCall[] = [];
  const historyQuestions: FakeHistoryQuestion[] = [];
  let areLampsHeld = false;
  let areFirstStatesHeld = false;
  let entities = { ...given };
  let isDown = false;
  let isFrozen = false;
  let failure: string | undefined;
  /** The answers that wait, while they are held. */
  let heldAnswers: (() => void)[] | undefined;
  const sockets = new Set<Bun.ServerWebSocket<FakeSocket>>();
  const results: Record<string, unknown> = {
    "config/entity_registry/list": registry,
    "config/device_registry/list": devices,
    "config/area_registry/list": areas,
    subscribe_entities: null,
    subscribe_events: null,
    get_config: { state: "RUNNING" },
  };

  function sendEvent(event: object) {
    for (const socket of sockets) {
      const { subscription } = socket.data;
      if (subscription !== undefined) socket.send(JSON.stringify({ id: subscription, type: "event", event }));
    }
  }

  function tell(eventType: string) {
    for (const socket of sockets) {
      const id = socket.data.eventSubscriptions.get(eventType);
      if (id !== undefined) socket.send(JSON.stringify({ id, type: "event", event: { event_type: eventType, data: {} } }));
    }
  }

  function change(entityId: string, { removedAttributes, ...change }: FakeChange) {
    const before = entities[entityId]!;
    const attributes = { ...before.attributes, ...change.attributes };
    for (const name of removedAttributes ?? []) delete attributes[name];
    entities[entityId] = { ...before, ...change, attributes };
    const removed = removedAttributes && { "-": { a: removedAttributes } };
    sendEvent({ c: { [entityId]: { "+": compressed(change), ...removed } } });
  }

  /** Home Assistant says nothing about a lamp that it has no contact with, and does nothing either. */
  function carryOut({ service, entityId, data }: FakeCall) {
    const lamp = entities[String(entityId)];
    if (!lamp || lamp.state === "unavailable" || areLampsHeld) return;
    const isOn = service.endsWith(".turn_on") && data?.brightness !== 0;
    const changed = Date.now() / 1000;
    if (service === "button.press") return change(String(entityId), { state: new Date().toISOString(), changed });
    if (service === "number.set_value" || service === "select.select_option") return change(String(entityId), { state: String(data?.value ?? data?.option), changed });
    if (isOn) change(String(entityId), { state: "on", attributes: data ?? {}, changed });
    else change(String(entityId), { state: "off", removedAttributes: ["brightness"], changed });
  }

  /** The states in the period, and first the one that held when it began, with that time. Home Assistant leaves out what it is asked to leave out, and what never is saved. */
  function pastOf({ entity_ids: [entityId], start_time, end_time, no_attributes, minimal_response }: Record<string, any>): object {
    const [from, to] = [Date.parse(start_time) / 1000, Date.parse(end_time) / 1000];
    historyQuestions.push({ type: "changes", entityId, from: from * 1000, to: to * 1000 });
    const all = past[entityId] ?? [];
    const timeOf = ({ changed, updated = changed }: FakePast) => updated;
    const held = all.findLast((each) => timeOf(each) < from);
    const rows = [...(held ? [{ ...held, changed: from, updated: from }] : []), ...all.filter((each) => timeOf(each) >= from && timeOf(each) < to)];
    const answered = rows
      .filter(({ state }, index) => !minimal_response || state !== rows[index - 1]?.state)
      .map(({ state, attributes = {}, changed, updated = changed }) => {
        const { supported_color_modes: _, event_types: __, ...saved } = attributes;
        return { s: state, ...(!minimal_response && { a: no_attributes ? {} : saved }), lu: updated, ...(changed !== updated && { lc: changed }) };
      });
    return answered.length > 0 ? { [entityId]: answered } : {};
  }

  function statisticsOf({ statistic_ids: [entityId], start_time, end_time }: Record<string, any>): object {
    const [from, to] = [Date.parse(start_time), Date.parse(end_time)];
    historyQuestions.push({ type: "statistics", entityId, from, to });
    const rows = (statistics[entityId] ?? []).filter(({ start }) => start >= from && start < to);
    return rows.length > 0 ? { [entityId]: rows.map(({ start, mean = null, min = null, max = null, state = null }) => ({ start, end: start + 3_600_000, mean, min, max, state })) } : {};
  }

  function disconnect() {
    for (const socket of sockets) socket.close();
  }

  const server = Bun.serve<FakeSocket>({
    hostname: "127.0.0.1",
    port: 0,
    // The answer about video can take as long as the video does.
    idleTimeout: 0,
    async fetch(request, server) {
      const isApi = new URL(request.url).pathname === "/api/websocket";
      if (isDown) return new Response("Starting", { status: 503 });
      if (isApi && server.upgrade(request, { data: { isAccepted: false, eventSubscriptions: new Map() } })) return;
      for (const camera of Object.values(cameras)) {
        const answer = await camera.answer(request);
        if (answer) return answer;
      }
      return new Response("Not found", { status: 404 });
    },
    websocket: {
      open(socket) {
        sockets.add(socket);
        socket.send(JSON.stringify({ type: "auth_required", ha_version: "2026.12.3" }));
      },
      close(socket) {
        sockets.delete(socket);
      },
      message(socket, text) {
        const message = JSON.parse(String(text));
        const { id, type, access_token, event_type, domain, service, target, service_data } = message;
        received.push(type);
        const call: FakeCall = { service: `${domain}.${service}`, entityId: target?.entity_id, ...(service_data && { data: service_data }) };
        if (type === "call_service") calls.push(call);
        if (isFrozen) return;
        const answer = (message: object) => void socket.send(JSON.stringify(message));
        if (!socket.data.isAccepted) {
          if (type === "auth" && access_token === token) {
            socket.data.isAccepted = true;
            return answer({ type: "auth_ok", ha_version: "2026.12.3" });
          }
          answer({ type: "auth_invalid", message: `Invalid access token: ${access_token}` });
          return socket.close();
        }
        if (type === "ping") return answer({ id, type: "pong" });
        const historyAnswer = { "history/history_during_period": pastOf, "recorder/statistics_during_period": statisticsOf }[type as string];
        if (historyAnswer && failure === undefined) return answer({ id, type: "result", success: true, result: historyAnswer(message) });
        if (type === "camera/stream" && failure === undefined) return answer({ id, type: "result", success: true, result: { url: cameras[message.entity_id]!.playlist } });
        const isKnown = type === "call_service" ? knownServices.includes(call.service) : Object.hasOwn(results, type) && (type !== "subscribe_events" || allowedEvents.includes(event_type));
        if (failure !== undefined || !isKnown) {
          return answer({ id, type: "result", success: false, error: { code: "unknown_error", message: failure ?? "Unknown command" } });
        }
        // The new state comes on its own, and often before the answer.
        if (type === "call_service") carryOut(call);
        const succeed = () => answer({ id, type: "result", success: true, result: results[type] });
        if (type === "call_service" && heldAnswers) return void heldAnswers.push(succeed);
        succeed();
        if (type === "subscribe_events") socket.data.eventSubscriptions.set(event_type, id);
        if (type !== "subscribe_entities") return;
        if (areFirstStatesHeld) return void (areFirstStatesHeld = false);
        socket.data.subscription = id;
        const added = Object.entries(entities).map(([entityId, entity]) => [entityId, compressed(entity)]);
        answer({ id, type: "event", event: { a: Object.fromEntries(added) } });
      },
    },
  });

  return {
    address: `http://127.0.0.1:${server.port}`,
    token,
    received,
    calls,
    historyQuestions,
    cameras,
    holdLamps() {
      areLampsHeld = true;
    },
    holdFirstStates() {
      areFirstStatesHeld = true;
    },
    add(entityId, entity) {
      entities[entityId] = entity;
      sendEvent({ a: { [entityId]: compressed(entity) } });
    },
    change,
    remove(entityId) {
      delete entities[entityId];
      sendEvent({ r: [entityId] });
    },
    setLists(lists) {
      for (const [list, name] of [["registry", "entity"], ["devices", "device"], ["areas", "area"]] as const) {
        if (!lists[list]) continue;
        results[`config/${name}_registry/list`] = lists[list];
        tell(`${name}_registry_updated`);
      }
    },
    failWith(message) {
      failure = message;
    },
    holdAnswers() {
      heldAnswers = [];
    },
    giveAnswers() {
      const held = heldAnswers ?? [];
      heldAnswers = undefined;
      for (const give of held) give();
    },
    disconnect,
    goDown() {
      isDown = true;
      disconnect();
    },
    comeBack(restarted) {
      if (restarted) {
        entities = { ...restarted };
        results.get_config = { state: "STARTING" };
      }
      isDown = false;
    },
    finishStarting() {
      results.get_config = { state: "RUNNING" };
      tell("core_config_updated");
    },
    freeze() {
      isFrozen = true;
    },
    async stop() {
      await server.stop(true);
    },
  };
}

/** The short form that Home Assistant uses. What is undefined is left out of the message. */
function compressed({ state, attributes, changed, updated }: Partial<FakeEntity>): object {
  return { s: state, a: attributes, c: "made-up-context", lc: changed, lu: updated };
}
