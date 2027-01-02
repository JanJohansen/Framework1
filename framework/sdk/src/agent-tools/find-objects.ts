import { mcpTools, type ObjectSummary } from "../index.ts";
import type { Tool } from "./tool.ts";

const usualLimit = 50;
/** What F1 is made of, which is seldom what somebody looks for. They are found when their type is asked for. */
const hiddenTypes = ["type@1", "value-type@1", "link@1", mcpTools.name];

/** The room that an administrator has given it comes before the one that its plugin knows. */
export function roomsOf({ tags, userTags }: Pick<ObjectSummary, "tags" | "userTags">): readonly string[] {
  return userTags?.room ?? tags?.room ?? [];
}

export const findObjects: Tool = {
  name: "find_objects",
  plugin: "f1",
  level: "look",
  title: "Find objects",
  description:
    "Finds objects in F1, with one line for each: its ID, name, room, types and whether it is offline. All conditions must fit. Without any, it lists everything. Types, value types and links are left out unless type asks for them.",
  inputSchema: {
    type: "object",
    properties: {
      text: { type: "string", description: "Words that are all in the name, ID, description, type or tags" },
      type: { type: "string", description: "Such as light, sensor, climate, flow.flow or link. A version, as in light@1, is not needed" },
      room: { type: "string", description: "The name of the room, such as Kitchen" },
      plugin: { type: "string", description: "The plugin that the objects belong to, such as home-assistant, flow or dashboard" },
      limit: { type: "integer", minimum: 1, maximum: 500, description: `The most lines to get. ${usualLimit} if it is left out` },
    },
    additionalProperties: false,
  },
  async run(f1, { text = "", type, room, plugin, limit = usualLimit }) {
    const query = { online: [true, false], ...(type !== undefined && { type }), ...(plugin !== undefined && { owner: plugin }) };
    const all = Object.values((await f1.get(query)) as Record<string, ObjectSummary>).filter((object) => type !== undefined || !object.type.some((name) => hiddenTypes.includes(name)));
    const words = (text as string).toLowerCase().split(/\s+/).filter(Boolean);
    const isInRoom = (object: ObjectSummary) => roomsOf(object).some((name) => name.toLowerCase() === room.toLowerCase());
    const found = all
      .filter((object) => (room === undefined || isInRoom(object)) && words.every((word) => textOf(object).includes(word)))
      .sort((first, second) => first.id.localeCompare(second.id));
    if (found.length === 0) {
      const rooms = [...new Set(all.flatMap(roomsOf))].sort();
      return { text: `Nothing was found.${room !== undefined && rooms.length > 0 ? ` The rooms are: ${rooms.join(", ")}` : ""}` };
    }
    const lines = found.slice(0, limit).map(lineOf);
    if (found.length > limit) lines.push(`There are ${found.length - limit} more. Ask for something narrower, or for more with limit`);
    return { text: lines.join("\n") };
  },
};

function textOf({ id, name = "", description = "", type, tags = {}, userTags = {} }: ObjectSummary): string {
  return [id, name, description, ...type, ...Object.values(tags).flat(), ...Object.values(userTags).flat()].join("\n").toLowerCase();
}

function lineOf(object: ObjectSummary): string {
  const rooms = roomsOf(object);
  return [object.id, object.name, rooms.length > 0 && `room ${rooms.join(", ")}`, object.type.join(" "), !object.online && "offline"].filter(Boolean).join(" | ");
}
