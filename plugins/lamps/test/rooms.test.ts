import { expect, test } from "bun:test";
import { groupByRoom } from "../src/ui/rooms.ts";

function lamp(id: string, name?: string, room?: string) {
  return { id, type: ["light@1"], name, tags: room ? { room: [room] } : undefined, owner: "hue", online: true };
}

test("lamps are grouped by room and sorted by name, and those without a room come last", () => {
  const lamps = [
    lamp("hue/1", "Window 10", "Kitchen"),
    lamp("hue/2", "Porch"),
    lamp("hue/3", "window 2", "Kitchen"),
    lamp("hue/4", "Ceiling", "attic"),
    lamp("hue/5", undefined, "Kitchen"),
    lamp("hue/6", "Bench", "Kitchen"),
  ];
  const rooms = groupByRoom(lamps).map(({ room, objects }) => [room, objects.map(({ id }) => id)]);
  expect(rooms).toEqual([
    ["attic", ["hue/4"]],
    ["Kitchen", ["hue/6", "hue/5", "hue/3", "hue/1"]],
    [undefined, ["hue/2"]],
  ]);
});

test("a lamp in several rooms is shown in each of them", () => {
  const both = { ...lamp("hue/1", "Between"), tags: { room: ["Kitchen", "Hall"] } };
  expect(groupByRoom([both]).map(({ room }) => room)).toEqual(["Hall", "Kitchen"]);
});
