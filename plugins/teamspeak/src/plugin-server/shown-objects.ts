import { defineType, type Client } from "@f1/sdk";
import { newIn, type Channel, type OnTheServer, type Person } from "./on-the-server.ts";

const names = { type: "list@1", items: "string@1" } as const;
const guests = {
  people: { portType: "state", valueType: { type: "number@1", min: 0 }, name: "People", description: "How many people are there", recording: true },
  guests: { portType: "state", valueType: names, name: "Guests", description: "The names of those who are there" },
} as const;
const visits = {
  came: { portType: "event", valueType: "string@1", name: "Came", description: "Somebody has come. It carries the name" },
  left: { portType: "event", valueType: "string@1", name: "Left", description: "Somebody has left. It carries the name" },
} as const;

const serverType = defineType({
  name: "teamspeak.server@1",
  names: { one: "TeamSpeak server", several: "TeamSpeak servers" },
  description: "A TeamSpeak 3 server",
  outputs: {
    connected: { portType: "state", valueType: "boolean@1", name: "Connected", description: "Whether F1 has contact with the server" },
    ...guests,
    channels: { portType: "state", valueType: names, name: "Channels", description: "The names of all channels, also those that nobody is in" },
    ...visits,
  },
});
const channelType = defineType({ name: "teamspeak.channel@1", names: { one: "TeamSpeak channel", several: "TeamSpeak channels" }, description: "A channel on a TeamSpeak 3 server", outputs: { ...guests, ...visits } });

/**
 * The server and its channels as objects of F1. `show` is given how it is now each time it has been read, changes only what is different, and sends the
 * events of those who have come and left since the time before. `lost` is for when nobody knows any longer.
 */
export interface ShownObjects {
  show(now: OnTheServer): void;
  lost(): void;
}

export function createShownObjects(f1: Client): ShownObjects {
  const server = f1.announce("server", { type: [serverType], name: "TeamSpeak 3" });
  const announceChannel = ({ id, name, parent }: Channel) => f1.announce(`channel/${id}`, { type: [channelType], name, tags: { "part-of": [partOf(parent)] } });
  const partOf = (parent: string | undefined) => (parent === undefined ? server.id : `${f1.name}/channel/${parent}`);
  const channels = new Map<string, { object: ReturnType<typeof announceChannel>; channel: Channel }>();
  /** The last one, also while there is no contact. */
  let shown: OnTheServer | undefined;
  /** Whether F1 has contact. Nothing is known at first. */
  let connected: boolean | undefined;

  const guestsOf = (people: readonly Person[]) => ({ people: { value: people.length }, guests: { value: people.map(({ name }) => name) } });
  const peopleIn = (channel: string, { people }: OnTheServer) => people.filter((person) => person.channel === channel);
  const isSame = (first: unknown, second: unknown) => JSON.stringify(first) === JSON.stringify(second);

  function showChannel(channel: Channel, now: OnTheServer, before: OnTheServer | undefined) {
    const known = channels.get(channel.id);
    const object = known?.object ?? announceChannel(channel);
    channels.set(channel.id, { object, channel });
    if (known && !isSame(known.channel, channel)) object.patch({ name: channel.name, tags: { "part-of": [partOf(channel.parent)] } });
    showPeople(object, peopleIn(channel.id, now), known && before && peopleIn(channel.id, before));
  }

  /** `before` is missing when it was not known who was there, and then nobody has just come. */
  function showPeople(object: Pick<ReturnType<typeof announceChannel>, "patch" | "emit">, people: readonly Person[], before: readonly Person[] | undefined) {
    if (!before || !isSame(guestsOf(before), guestsOf(people))) object.patch({ outputs: guestsOf(people) });
    if (!before) return;
    for (const { name } of newIn(people, before)) object.emit("left", name);
    for (const { name } of newIn(before, people)) object.emit("came", name);
  }

  return {
    show(now) {
      const before = connected ? shown : undefined;
      if (now.name !== shown?.name) server.patch({ name: now.name });
      const list = now.channels.map(({ name }) => name);
      if (!shown || !isSame(shown.channels.map(({ name }) => name), list)) server.patch({ outputs: { channels: { value: list } } });
      if (!connected) server.patch({ outputs: { connected: { value: true } } });
      for (const channel of now.channels) showChannel(channel, now, before);
      const left = new Set(now.channels.map(({ id }) => id));
      for (const [id, { object }] of channels) {
        if (left.has(id)) continue;
        object.remove();
        channels.delete(id);
      }
      showPeople(server, now.people, before?.people);
      shown = now;
      connected = true;
    },
    lost() {
      if (connected === false) return;
      connected = false;
      const nobodyKnows = { people: { value: null }, guests: { value: null } };
      server.patch({ outputs: { connected: { value: false }, ...nobodyKnows } });
      for (const { object } of channels.values()) object.patch({ outputs: nobodyKnows });
    },
  };
}
