import { createServer, type Socket } from "node:net";
import { escaped } from "../src/plugin-server/query-text.ts";

export interface MadeUpPerson {
  id: number;
  name: string;
  channel: number;
  /** A program that is connected through ServerQuery, and no person. */
  isQuery?: boolean;
}
export interface MadeUpChannel {
  id: number;
  name: string;
  /** The channel that it is inside. */
  parent?: number;
}

export interface FakeTeamSpeakOptions {
  name?: string;
  people?: MadeUpPerson[];
  channels?: MadeUpChannel[];
  /** What a login needs. Without it, no login is accepted. */
  login?: { name: string; password: string };
  /** Whether somebody without a login may read. */
  allowsGuests?: boolean;
}

/**
 * A made-up TeamSpeak 3 server, which answers through ServerQuery as version 3.13.8 did in the trial. A test changes who is there with `change`, which tells
 * those who have subscribed, and looks in `commands` at what the plugin has sent.
 */
export interface FakeTeamSpeak {
  readonly port: number;
  /** Every command that has come, with everything after the first word, except of a login. */
  readonly commands: string[];
  readonly connections: number;
  /** How many times somebody has connected. */
  readonly attempts: number;
  people: MadeUpPerson[];
  channels: MadeUpChannel[];
  name: string;
  allowsGuests: boolean;
  /** Sends a notification to those who have subscribed, such as `notifyclientmoved`. */
  notify(name: string): void;
  /** From now on, it takes what it is sent and answers nothing. */
  isSilent: boolean;
  /** From now on, every command is refused with "client is flooding", or every connection since the address is banned. `extra` is what the server adds, such as the time to wait. */
  shutsOut: { by: "flooding" | "ban"; extra?: string } | undefined;
  /** Ends all connections. */
  disconnect(): void;
  /** Takes connections again, at the same port. */
  start(): Promise<void>;
  stop(): Promise<void>;
}

export async function startFakeTeamSpeak({ name = "Made-up server", people = [], channels = [{ id: 1, name: "Lobby" }], login, allowsGuests = true }: FakeTeamSpeakOptions = {}): Promise<FakeTeamSpeak> {
  let attempts = 0;
  const refusal = (id: number, message: string) => `error id=${id} msg=${escaped(message)}${fake.shutsOut?.extra ? ` extra_msg=${escaped(fake.shutsOut.extra)}` : ""}\n\r`;
  const sockets = new Map<Socket, { mayRead: boolean; isChosen: boolean; events: Set<string> }>();
  const server = createServer((socket) => {
    attempts++;
    const state = { mayRead: fake.allowsGuests, isChosen: false, events: new Set<string>() };
    sockets.set(socket, state);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    if (fake.shutsOut?.by === "ban") return socket.end(refusal(3329, "connection failed, you are banned"));
    socket.write('TS3\n\rWelcome to the TeamSpeak 3 ServerQuery interface, type "help" for a list of commands and "help <command>" for information on a specific command.\n\r');
    let text = "";
    socket.on("data", (data) => {
      text += data;
      for (let end = text.indexOf("\n"); end !== -1; end = text.indexOf("\n")) {
        const line = text.slice(0, end).trim();
        text = text.slice(end + 1);
        if (line !== "") answer(socket, state, line);
      }
    });
  });

  function answer(socket: Socket, state: { mayRead: boolean; isChosen: boolean; events: Set<string> }, line: string) {
    const [command = "", ...given] = line.split(" ");
    fake.commands.push(command === "login" ? "login" : line);
    if (fake.isSilent) return;
    if (fake.shutsOut) return socket.write(refusal(524, "client is flooding"));
    const say = (body: string | undefined, id = 0, message = "ok") => socket.write(`${body === undefined ? "" : `${body}\n\r`}error id=${id} msg=${escaped(message)}\n\r`);
    if (command === "login") {
      const isRight = login !== undefined && given[0] === escaped(login.name) && given[1] === escaped(login.password);
      state.mayRead ||= isRight;
      return isRight ? say(undefined) : say(undefined, 520, "invalid loginname or password");
    }
    if (command === "use") {
      state.isChosen = given[0] === "port=9987";
      return state.isChosen ? say(undefined) : say(undefined, 1024, "invalid serverID");
    }
    if (!state.isChosen) return say(undefined, 1024, "invalid serverID");
    if (!state.mayRead) return say(undefined, 2568, "insufficient client permissions");
    if (command === "serverinfo") return say(`virtualserver_name=${escaped(fake.name)} virtualserver_welcomemessage virtualserver_clientsonline=${fake.people.length}`);
    if (command === "channellist") return say(fake.channels.map((channel) => `cid=${channel.id} pid=${channel.parent ?? 0} channel_order=0 channel_name=${escaped(channel.name)} total_clients=0 channel_needed_subscribe_power=0`).join("|"));
    if (command === "clientlist") return say(fake.people.map((person) => `clid=${person.id} cid=${person.channel} client_database_id=${person.id} client_nickname=${escaped(person.name)} client_type=${person.isQuery ? 1 : 0}`).join("|"));
    if (command === "servernotifyregister") {
      state.events.add(given[0]!.slice("event=".length));
      return say(undefined);
    }
    say(undefined, 256, "command not found");
  }

  const listen = (port: number) => new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const fake: FakeTeamSpeak = {
    port: 0,
    commands: [],
    get connections() {
      return sockets.size;
    },
    get attempts() {
      return attempts;
    },
    name,
    people,
    channels,
    allowsGuests,
    isSilent: false,
    shutsOut: undefined,
    notify(event) {
      const type = event.startsWith("notifychannel") ? "channel" : "server";
      // People are told about to those who follow either.
      for (const [socket, { events }] of sockets) if (events.has(type) || (event.startsWith("notifyclient") && events.size > 0)) socket.write(`${event} clid=1 reasonid=0\n\r`);
    },
    disconnect() {
      for (const socket of sockets.keys()) socket.destroy();
    },
    start: () => listen(fake.port),
    stop: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        fake.disconnect();
      }),
  };
  await listen(0);
  (fake as { port: number }).port = (server.address() as { port: number }).port;
  return fake;
}
