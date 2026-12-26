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

/** The numbers of errors that the server gives. */
const wrongLogin = 520;
const noRights = 2568;
const unknownServer = 1024;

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
  onEnd(reason: string): void;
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

  function end(reason: string, isWanted = false) {
    if (ended) return;
    ended = new Error(reason);
    socket.destroy();
    greeted.reject(ended);
    waiting?.reject(ended);
    if (isReady && !isWanted) onEnd(reason);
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
    if (!answered) return problem && end(`The TeamSpeak server says: ${problem.text}`);
    if (problem) answered.reject(errorFor(problem));
    else answered.resolve(answered.items);
  }
  function errorFor({ id, text: said }: { id: number; text: string }): Error {
    if (id === wrongLogin) return new WrongSettingsError("The TeamSpeak server did not accept TEAMSPEAK_QUERY_NAME and TEAMSPEAK_QUERY_PASSWORD. They must be a login for ServerQuery");
    if (id === unknownServer) return new WrongSettingsError("There is no TeamSpeak server at the port in TEAMSPEAK_SERVER_PORT");
    if (id === noRights) return new Error(login ? "The login in TEAMSPEAK_QUERY_NAME may not read the TeamSpeak server" : "A guest may not read the TeamSpeak server. Give its guests the right, or make a login and write it in TEAMSPEAK_QUERY_NAME and TEAMSPEAK_QUERY_PASSWORD");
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
    end((error as Error).message);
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
