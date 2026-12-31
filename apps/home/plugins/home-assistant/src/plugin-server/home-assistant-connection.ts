import type { Settings } from "./settings.ts";

/**
 * What the plugin may ask of Home Assistant without changing anything. A token gives all the rights of its
 * user, so this list and the one below are what guarantees that the plugin does nothing else.
 */
const readCommands: ReadonlySet<string> = new Set([
  "config/entity_registry/list",
  "config/device_registry/list",
  "config/area_registry/list",
  "get_config",
  "history/history_during_period",
  "ping",
  // Others with the same beginning change or delete statistics.
  "recorder/statistics_during_period",
  "subscribe_entities",
  "subscribe_events",
]);

/**
 * Everything that the plugin may change. With the command `call_service` alone, it could do anything, such
 * as restarting Home Assistant, so the list has both the domain and the name of each service.
 */
const services: ReadonlySet<string> = new Set([
  "light.turn_on",
  "light.turn_off",
  "switch.turn_on",
  "switch.turn_off",
  "number.set_value",
  "select.select_option",
  "button.press",
]);

/** What is asked for only when an administrator has turned on Show video. */
const videoCommands: ReadonlySet<string> = new Set(["camera/stream"]);

/** The pictures of a camera, which Home Assistant gives to whoever has the token. */
const picturesPath = /^\/api\/camera_proxy_stream\/camera\.[a-z0-9_]+$/;
/** A video that has been asked for. Its address has a secret of its own. */
const videoPath = /^\/api\/hls\/[a-f0-9]+\/[\w./]+$/;
const notAllowed = "The video of cameras is not shown. An administrator can turn on Show video in Admin, under Configuration";

/** One entity by its full name. Home Assistant would also accept `all`, or several names with a comma between. */
const oneEntity = /^([a-z_]+)\.[a-z0-9_]+$/;

/** Whether the service is on the list, and is asked for one entity of its own domain. */
function isAllowed(service: string, entityId: unknown): boolean {
  if (!services.has(service) || typeof entityId !== "string") return false;
  return oneEntity.exec(entityId)?.[1] === service.slice(0, service.indexOf("."));
}

/**
 * The connection to Home Assistant, and the only place that sends anything to it. `command` asks for
 * something once. If the command subscribes, `onEvent` gets what comes later. `callService` changes one
 * entity, and is finished when Home Assistant has done it. `fetchVideo` gets the video of a camera. Errors never contain the token.
 */
export interface HomeAssistantConnection {
  command(type: string, fields?: object, onEvent?: (event: unknown) => void): Promise<unknown>;
  callService(service: string, entityId: string, data?: Readonly<Record<string, unknown>>): Promise<void>;
  /** `path` is the whole path on the server. Fails with words for the user when there is no video. It ends with the connection, or when `signal` says so. */
  fetchVideo(path: string, signal: AbortSignal): Promise<Response>;
  /** Nothing more is heard from it. */
  close(): void;
}

/** In milliseconds. Tests use shorter ones. */
export interface ConnectionTimes {
  /** How long to wait for Home Assistant to accept the plugin, and to carry out a command. */
  answerWithin: number;
  /** The time between two pings. The connection is lost if nothing has been heard since the one before. */
  pingEvery: number;
}

const usualTimes: ConnectionTimes = { answerWithin: 10_000, pingEvery: 30_000 };

export interface ConnectionOptions extends Settings {
  /** The connection has ended without `close` being called. */
  onEnd(reason: string): void;
  times?: Partial<ConnectionTimes>;
}

/**
 * The address or the token cannot be right. `connectToHomeAssistant` fails with it, and the plugin server
 * then stops trying, because the user has to change something first.
 */
export class WrongSettingsError extends Error {}

/** The fields of a message from Home Assistant that are used here. */
interface Message {
  id?: number;
  type: string;
  success?: boolean;
  result?: unknown;
  event?: unknown;
  error?: { code: string; message: string };
}

/** Finished when Home Assistant has accepted the token. */
export async function connectToHomeAssistant({ address, token, showsVideo, onEnd, times }: ConnectionOptions): Promise<HomeAssistantConnection> {
  const { answerWithin, pingEvery } = { ...usualTimes, ...times };
  const url = webSocketAddress(address);
  const noAnswer = `No answer from ${url.host}`;
  const socket = new WebSocket(url);
  const accepted = Promise.withResolvers<HomeAssistantConnection>();
  const waiting = new Map<number, PromiseWithResolvers<unknown>>();
  const listeners = new Map<number, (event: unknown) => void>();
  let lastId = 0;
  let isAccepted = false;
  let hasEnded = false;
  let isSilent = false;
  let pinging: Timer | undefined;
  /** Ends what is being fetched. */
  const ending = new AbortController();
  const givingUp = setTimeout(() => end(noAnswer), answerWithin);

  /** Whoever calls it has checked that the plugin may send this. */
  async function send(type: string, fields: object, onEvent?: (event: unknown) => void, id = ++lastId): Promise<unknown> {
    if (hasEnded) throw new Error("The connection to Home Assistant has ended");
    if (onEvent) listeners.set(id, onEvent);
    const answer = Promise.withResolvers<unknown>();
    waiting.set(id, answer);
    socket.send(JSON.stringify({ ...fields, id, type }));
    return answer.promise;
  }

  const connection: HomeAssistantConnection = {
    async command(type, fields = {}, onEvent) {
      if (videoCommands.has(type) && !showsVideo) throw new Error(notAllowed);
      if (!readCommands.has(type) && !videoCommands.has(type)) throw new Error(`"${type}" was not sent, because it is not on the list of what the plugin may read`);
      return send(type, fields, onEvent);
    },
    async callService(service, entityId, data) {
      if (!isAllowed(service, entityId)) {
        throw new Error(`"${service}" for "${entityId}" was not sent, because the plugin may only change one entity at a time, with the services on its list`);
      }
      const [domain, name] = service.split(".");
      const id = ++lastId;
      const waitingInVain = setTimeout(() => {
        waiting.get(id)?.reject(new Error("Home Assistant did not answer"));
        waiting.delete(id);
      }, answerWithin);
      try {
        await send("call_service", { domain, service: name, target: { entity_id: entityId }, service_data: data }, undefined, id);
      } finally {
        clearTimeout(waitingInVain);
      }
    },
    async fetchVideo(path, signal) {
      if (!showsVideo) throw new Error(notAllowed);
      const base = baseAddress(address);
      // It is checked as it is sent, without what leads to another folder.
      const wanted = URL.canParse(path, base.origin) ? new URL(path, base.origin) : undefined;
      const needsToken = picturesPath.test(wanted?.pathname ?? "");
      if (wanted?.origin !== base.origin || !(needsToken || videoPath.test(wanted.pathname))) throw new Error("It was not fetched, because it is not an address of video");
      const answer = await fetch(`${base.origin}${base.pathname}${wanted.pathname}${wanted.search}`, {
        signal: AbortSignal.any([signal, ending.signal]),
        // The token must not follow to another place.
        redirect: "error",
        ...(needsToken && { headers: { Authorization: `Bearer ${token}` } }),
      }).catch(() => {
        // What went wrong can have the address in it, which is a secret for a video.
        throw new Error(noAnswer);
      });
      if (answer.ok) return answer;
      await answer.body?.cancel();
      throw new Error(whyNoVideo(answer.status));
    },
    close: () => end(),
  };

  socket.onmessage = ({ data }) => {
    isSilent = false;
    if (!hasEnded) receive(JSON.parse(String(data)) as Message);
  };
  socket.onclose = () => end(isAccepted ? "The connection to Home Assistant has ended" : noAnswer);

  /** Without a reason when the plugin itself ends it. */
  function end(reason?: string) {
    if (hasEnded) return;
    hasEnded = true;
    clearTimeout(givingUp);
    clearInterval(pinging);
    ending.abort();
    // A computer that has disappeared would never answer a polite goodbye.
    socket.terminate();
    const error = new Error(reason ?? "The connection to Home Assistant was closed");
    accepted.reject(error);
    for (const { reject } of waiting.values()) reject(error);
    waiting.clear();
    if (isAccepted && reason !== undefined) onEnd(reason);
  }

  /** A network fault does not always end the connection, and one that only listens would never notice. */
  function ping() {
    if (isSilent) return end(noAnswer);
    isSilent = true;
    connection.command("ping").catch(() => {});
  }

  function receive(message: Message) {
    switch (message.type) {
      case "auth_required":
        return socket.send(JSON.stringify({ type: "auth", access_token: token }));
      case "auth_ok":
        isAccepted = true;
        clearTimeout(givingUp);
        pinging = setInterval(ping, pingEvery);
        return accepted.resolve(connection);
      case "auth_invalid":
        accepted.reject(new WrongSettingsError("Home Assistant did not accept the token"));
        return end();
      case "event":
        return listeners.get(message.id!)?.(message.event);
      case "pong":
        return waiting.delete(message.id!);
      case "result": {
        const answer = waiting.get(message.id!);
        waiting.delete(message.id!);
        if (message.success) return answer?.resolve(message.result);
        const text = `${message.error?.code}: ${message.error?.message}`.replaceAll(token, "<token>");
        return answer?.reject(new Error(`Home Assistant refused a command. ${text}`));
      }
    }
  }

  return accepted.promise;
}

/** What the answer of Home Assistant about a camera means. */
function whyNoVideo(status: number): string {
  if (status === 401 || status === 403) return "Home Assistant did not accept the token";
  if (status === 404) return "Home Assistant has no video of the camera now";
  if (status === 502) return "Home Assistant gets no picture from the camera";
  if (status === 503) return "The camera is turned off in Home Assistant";
  return `Home Assistant has no video of the camera, and answered with ${status}`;
}

function webSocketAddress(address: string): URL {
  const { protocol, host, pathname } = baseAddress(address);
  return new URL(`${protocol === "https:" ? "wss" : "ws"}://${host}${pathname}/api/websocket`);
}

/** Where Home Assistant is, without a slash at the end. The error does not repeat the address, since the token may have been put there by mistake. */
function baseAddress(address: string): Pick<URL, "protocol" | "host" | "origin" | "pathname"> {
  const url = URL.canParse(address) ? new URL(address) : undefined;
  if (url?.protocol !== "http:" && url?.protocol !== "https:") {
    throw new WrongSettingsError('The address of Home Assistant is not an address. It looks like "http://homeassistant.local:8123"');
  }
  const { pathname, host, protocol, origin } = url;
  return { protocol, host, origin, pathname: pathname.replace(/\/+$/, "") };
}
