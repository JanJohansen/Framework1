import { connect } from "node:net";
import { escaped, readItems, readProblem, type QueryItem } from "./query-text.ts";
import type { Settings } from "./settings.ts";

/** In milliseconds. Tests use shorter ones. */
export interface QueryTimes {
  /** The shortest time between two commands. The server shuts out an address that sends more than about ten in three seconds. */
  commandEvery: number;
  /** How long to wait for the connection, and for the answer to a command. */
  answerWithin: number;
}

/**
 * All that the plugin may send. A login can have the right to do anything, such as removing a channel, so this list is what guarantees that the plugin
 * only reads.
 */
export type ReadCommand = "serverinfo" | "channellist" | "clientlist" | "servernotifyregister event=server" | "servernotifyregister event=channel id=0";
const readCommands: ReadonlySet<string> = new Set<ReadCommand>(["serverinfo", "channellist", "clientlist", "servernotifyregister event=server", "servernotifyregister event=channel id=0"]);

/** The user must change something first, so it makes no sense to try again. */
export class WrongSettingsError extends Error {}

/** The server has shut F1 out for a while. Connecting before `waitFor` milliseconds have passed can make it longer. */
export class ShutOutError extends Error {
  readonly waitFor: number;

  constructor(message: string, waitFor: number) {
    super(message);
    this.waitFor = waitFor;
  }
}

/** The numbers of errors that the server gives. */
const wrongLogin = 520;
const noRights = 2568;
const unknownServer = 1024;
const flooding = 524;
const banned = 3329;

/** In milliseconds. The first is for when the server does not say how long. The second is the limit of what it can ask for. */
const waitWhenNotTold = 60_000;
const longestWait = 60 * 60_000;

/** From a text such as "client is flooding, please wait 7 seconds". One second is added, since the server gives whole seconds. */
function waitToldIn(text: string): number {
  const seconds = /(\d+) seconds?/.exec(text)?.[1];
  return seconds === undefined ? waitWhenNotTold : Math.min((Number(seconds) + 1) * 1000, longestWait);
}

/**
 * A connection to ServerQuery, the text interface of a TeamSpeak 3 server, and the only place that sends anything to it. `read` gives what the server
 * answers, one command at a time. Errors never contain the password.
 */
export interface QueryConnection {
  read(command: ReadCommand): Promise<QueryItem[]>;
  /** Nothing more is heard from it. */
  close(): void;
}

export interface QueryOptions extends Settings {
  times: QueryTimes;
  /** The server tells that something has happened, such as `notifyclientmoved`. */
  onNotification(name: string): void;
  /** The connection has ended without `close` being called. */
  onEnd(reason: Error): void;
}

/** Finished when the server has accepted the login, if there is one, and the right one of its servers has been chosen. */
export async function connectToQuery({ address, queryPort, serverPort, login, times, onNotification, onEnd }: QueryOptions): Promise<QueryConnection> {
  const socket = connect({ host: address, port: queryPort });
  const decoder = new TextDecoder();
  const greeted = Promise.withResolvers<void>();
  /** The command that the server has not answered yet. */
  let waiting: (PromiseWithResolvers<QueryItem[]> & { items: QueryItem[] }) | undefined;
  /** Finished when the one before has been answered and the next may be sent. */
  let turn: Promise<unknown> = Promise.resolve();
  let lastSent = -Infinity;
  let text = "";
  let isReady = false;
  let ended: Error | undefined;

  function end(reason: string | Error, isWanted = false) {
    if (ended) return;
    ended = typeof reason === "string" ? new Error(reason) : reason;
    socket.destroy();
    greeted.reject(ended);
    waiting?.reject(ended);
    if (isReady && !isWanted) onEnd(ended);
  }
  const giveUpAfter = () => setTimeout(() => end("The TeamSpeak server did not answer"), times.answerWithin);

  socket.on("data", (data: Uint8Array) => {
    // A letter can be divided between two pieces.
    text += decoder.decode(data, { stream: true });
    for (let place = text.indexOf("\n"); place !== -1; place = text.indexOf("\n")) {
      const line = text.slice(0, place).replaceAll("\r", "");
      text = text.slice(place + 1);
      receive(line);
    }
  });
  socket.on("error", () => end("The TeamSpeak server cannot be reached"));
  socket.on("close", () => end("The connection to the TeamSpeak server has ended"));

  function receive(line: string) {
    if (line.startsWith("Welcome to the TeamSpeak 3")) greeted.resolve();
    else if (line.startsWith("notify")) onNotification(line.split(" ", 1)[0]!);
    else if (line.startsWith("error ")) finish(line);
    else if (waiting && line !== "") waiting.items = readItems(line);
  }
  function finish(line: string) {
    const answered = waiting;
    waiting = undefined;
    const problem = readProblem(line);
    // Such as that the address has been shut out, which is said without a question.
    if (!answered) return problem && end(errorFor(problem));
    if (problem) answered.reject(errorFor(problem));
    else answered.resolve(answered.items);
  }
  function errorFor({ id, text: said }: { id: number; text: string }): Error {
    if (id === wrongLogin) return new WrongSettingsError("The TeamSpeak server did not accept the query name and the query password. They must be a login for ServerQuery");
    if (id === unknownServer) return new WrongSettingsError("There is no TeamSpeak server at the server port");
    if (id === noRights) return new Error(login ? "The login may not read the TeamSpeak server" : "A guest may not read the TeamSpeak server. Give its guests the right, or make a login and set its query name and query password");
    if (id === flooding || id === banned) return new ShutOutError(`The TeamSpeak server has shut F1 out for a while: ${said}`, waitToldIn(said));
    return new Error(`The TeamSpeak server refused a command: ${said}`);
  }

  /** Whoever calls it has checked that the plugin may send this. */
  function send(command: string): Promise<QueryItem[]> {
    const answer = turn.then(async () => {
      const early = lastSent + times.commandEvery - performance.now();
      if (early > 0) await new Promise<void>((resolve) => setTimeout(resolve, early));
      if (ended) throw ended;
      lastSent = performance.now();
      waiting = { ...Promise.withResolvers<QueryItem[]>(), items: [] };
      const givingUp = giveUpAfter();
      const { promise } = waiting;
      socket.write(`${command}\n`);
      return promise.finally(() => clearTimeout(givingUp));
    });
    turn = answer.catch(() => {});
    return answer;
  }

  const givingUp = giveUpAfter();
  try {
    await greeted.promise;
    clearTimeout(givingUp);
    if (login) await send(`login ${escaped(login.name)} ${escaped(login.password)}`);
    await send(`use port=${serverPort}`);
  } catch (error) {
    end(error as Error);
    throw error;
  } finally {
    clearTimeout(givingUp);
  }
  isReady = true;
  return {
    async read(command) {
      if (!readCommands.has(command)) throw new Error(`"${command}" was not sent, because it is not on the list of what the plugin may read`);
      return send(command);
    },
    close: () => end("The connection to the TeamSpeak server was closed", true),
  };
}
