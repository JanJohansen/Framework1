import { expect, test } from "bun:test";
import { historyPath } from "@f1/history-sdk";
import { listOf, mostShown, pathOf, placeIn, usualRecording, type BrowsePlace, type HistoryPlace } from "../src/ui/address.ts";
import { namedLengths } from "../src/ui/period.ts";

test("nothing in the address is the browser with nothing in it, for a day that ends now", () => {
  expect(placeIn(undefined)).toEqual({ part: "browse", shown: [], period: { length: namedLengths.day } });
  expect(pathOf(placeIn(undefined))).toBe("browse");
});

test("every place comes back from its address", () => {
  const places: HistoryPlace[] = [
    { part: "browse", shown: [{ object: "hue/lamp-3", output: "on" }, { object: "a/b.c:d,e=f%", output: "temperature" }], period: { length: namedLengths.week } },
    { part: "browse", shown: [], period: { length: 5_400_000, to: 1_700_000_000_000 } },
    { part: "browse", shown: [], period: { length: namedLengths.day }, logsNumbers: true },
    { part: "browse", shown: [], period: { length: namedLengths.day }, view: "history/view-3" },
    { part: "browse", shown: [], period: { length: namedLengths.day }, view: "history/view-3", list: "build" },
    { part: "browse", shown: [], period: { length: namedLengths.day }, view: "history/view-3", isChanged: true },
    { part: "browse", shown: [{ object: "hue/lamp-3", output: "on" }], period: { length: namedLengths.week }, list: "build" },
    { part: "recording", open: "hue/lamp-3", search: "bed room, 50%", tags: { room: "Living: room", "a=b": "c" }, type: "lamp@1", which: "gone", order: "end" },
    usualRecording,
    { part: "policies" },
  ];
  for (const place of places) expect(placeIn(pathOf(place))).toEqual(place);
});

test("an address can be read by a person", () => {
  expect(pathOf({ part: "browse", shown: [{ object: "hue/lamp-3", output: "on" }], period: { length: namedLengths.week } })).toBe("browse:show=hue/lamp-3.on:last=week");
  expect(pathOf({ ...usualRecording, search: "kitchen", tags: { room: "Hall" } })).toBe("recording:search=kitchen:tag.room=Hall");
});

test("an address from when rooms were the only tag still leads to the room", () => {
  expect(placeIn("recording:room=Living room:type=lamp@1")).toEqual({ ...usualRecording, tags: { room: "Living room" }, type: "lamp@1" });
});

test("what cannot be understood is ignored, and so is what is there twice or is too much", () => {
  expect(placeIn("nonsense:last=never:to=soon:show=no-output,hue/lamp.on,hue/lamp.on,%E0%A4%A")).toEqual({ part: "browse", shown: [{ object: "hue/lamp", output: "on" }], period: { length: namedLengths.day } });
  expect(placeIn("recording:which=x:order=y")).toEqual(usualRecording);
  const many = Array.from({ length: 12 }, (_, index) => `hue/lamp-${index}.on`).join(",");
  expect(placeIn(`browse:show=${many}`)).toMatchObject({ shown: { length: mostShown } });
});

test("the address of a saved view has only the view, until what one sees differs from it", () => {
  const seen = { part: "browse", shown: [{ object: "hue/lamp-3", output: "on" }], period: { length: namedLengths.week }, view: "history/view-3" } as const;
  expect(pathOf(seen)).toBe("browse:view=history/view-3");
  expect(pathOf({ ...seen, isChanged: true })).toBe("browse:view=history/view-3:changed=yes:show=hue/lamp-3.on:last=week");
  // Somebody has written something that does not belong there.
  expect(placeIn("browse:view=history/view-3:last=week")).toEqual(placeIn("browse:view=history/view-3"));
  expect(placeIn("browse:changed=yes:list=other")).toEqual(placeIn("browse"));
});

test("the saved views are listed, unless the address says something else", () => {
  const listAt = (path: string) => listOf(placeIn(path) as BrowsePlace);
  expect(["browse", "browse:list=saved", "browse:view=history/view-3", "browse:view=history/view-3:list=build"].map(listAt)).toEqual(["saved", "saved", "saved", "build"]);
  // Addresses from when Build was the usual one still lead to the saved views.
  expect(placeIn("browse:list=saved")).toEqual(placeIn("browse"));
});

test("what another plugin leads to is the last day of the output", () => {
  expect(placeIn(historyPath("a/b.c:d,e=f%", "temperature"))).toEqual({ part: "browse", shown: [{ object: "a/b.c:d,e=f%", output: "temperature" }], period: { length: namedLengths.day } });
  expect(historyPath("hue/lamp-3", "on")).toBe(pathOf(placeIn(historyPath("hue/lamp-3", "on"))));
});
