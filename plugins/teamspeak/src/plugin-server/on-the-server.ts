import type { QueryItem } from "./query-text.ts";

/** Who and what is on the server at one moment. */
export interface OnTheServer {
  readonly name: string;
  readonly channels: readonly Channel[];
  readonly people: readonly Person[];
}

export interface Channel {
  readonly id: string;
  readonly name: string;
  /** The channel that it is inside, if there is one. */
  readonly parent?: string;
}

/** A person keeps the ID until they leave the server. */
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly channel: string;
}

/** Only a line or a heading in the list of channels, such as `[cspacer]Games`. */
const spacer = /^\[[*clr]?spacer[^\]]*\]/i;

/** From the answers to `serverinfo`, `channellist` and `clientlist`. */
export function onTheServer(server: readonly QueryItem[], channels: readonly QueryItem[], people: readonly QueryItem[]): OnTheServer {
  return {
    name: server[0]?.virtualserver_name || "TeamSpeak 3",
    channels: channels
      .filter(({ pid, channel_name = "" }) => !(pid === "0" && spacer.test(channel_name)))
      .map(({ cid = "", pid, channel_name = "" }) => ({ id: cid, name: channel_name, ...(pid && pid !== "0" && { parent: pid }) })),
    // The others are programs that are connected as this one is.
    people: people.filter(({ client_type }) => client_type === "0").map(({ clid = "", cid = "", client_nickname = "" }) => ({ id: clid, name: client_nickname, channel: cid })),
  };
}

/** Those who are in the second list and not in the first. */
export function newIn(before: readonly Person[], after: readonly Person[]): Person[] {
  const known = new Set(before.map(({ id }) => id));
  return after.filter(({ id }) => !known.has(id));
}
